import * as vscode from 'vscode';
import { GitCommit } from './gitGraph';

export interface WebviewData {
	commits: GitCommit[];
	repoPath: string;
	projectName?: string;
	head?: string;
	error?: string;
}

function getNonce(): string {
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	let text = '';
	for (let i = 0; i < 32; i += 1) {
		text += chars.charAt(Math.floor(Math.random() * chars.length));
	}
	return text;
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function buildInitialRepoLabel(data: WebviewData): string {
	const parts: string[] = [];
	if (data.projectName) {
		parts.push(data.projectName);
	}
	if (data.repoPath) {
		parts.push(data.repoPath);
	}
	if (data.head) {
		parts.push(`HEAD: ${data.head}`);
	}
	return parts.length > 0 ? parts.join('  •  ') : 'No repository selected';
}

export function getWebviewHtml(webview: vscode.Webview, data: WebviewData): string {
	const nonce = getNonce();
	const state = JSON.stringify(data)
		.replace(/</g, '\\u003c')
		.replace(/>/g, '\\u003e')
		.replace(/&/g, '\\u0026');
	const initialRepoLabel = escapeHtml(buildInitialRepoLabel(data));
	const initialStatus = data.error
		? escapeHtml(data.error)
		: data.commits.length > 0
			? `Loaded ${data.commits.length} commit${data.commits.length === 1 ? '' : 's'}.`
			: 'Loading repository graph…';
	const errorHidden = data.error ? '' : ' hidden';
	const loadingHidden = data.error ? ' hidden' : '';

	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';" />
	<title>Visual Git Graph</title>
	<style nonce="${nonce}">
		:root {
			--graph-width: 114px;
		}

		* {
			box-sizing: border-box;
		}

		body {
			margin: 0;
			font-family: var(--vscode-font-family);
			font-size: var(--vscode-font-size);
			color: var(--vscode-editor-foreground);
			background: var(--vscode-editor-background);
		}

		header {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 16px;
			padding: 12px 16px;
			border-bottom: 1px solid var(--vscode-panel-border);
			background: var(--vscode-panel-background);
		}

		h1 {
			margin: 0;
			font-size: 1.1em;
			font-weight: 600;
		}

		.repo {
			margin-top: 4px;
			opacity: 0.75;
			font-size: 0.85em;
			word-break: break-all;
		}

		button {
			border: 0;
			border-radius: 2px;
			padding: 6px 12px;
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
			cursor: pointer;
		}

		button:hover {
			background: var(--vscode-button-hoverBackground);
		}

		button:disabled {
			opacity: 0.6;
			cursor: default;
		}

		.layout {
			display: grid;
			grid-template-columns: minmax(420px, 1fr) minmax(280px, 360px);
			height: calc(100vh - 64px);
		}

		.graph-pane,
		.detail-pane {
			min-width: 0;
			overflow: auto;
		}

		.graph-pane {
			border-right: 1px solid var(--vscode-panel-border);
		}

		.detail-pane {
			padding: 16px;
			background: var(--vscode-panel-background);
		}

		#graphCanvas {
			position: relative;
			min-height: 100%;
		}

		#edges {
			position: absolute;
			left: 0;
			top: 0;
			z-index: 2;
			pointer-events: none;
		}

		#rows {
			position: relative;
			z-index: 1;
		}

		.commit-row {
			display: flex;
			align-items: center;
			gap: 10px;
			height: 48px;
			padding: 0 12px 0 var(--graph-width);
			border-bottom: 1px solid var(--vscode-panel-border);
			cursor: pointer;
		}

		.commit-row:hover {
			background: var(--vscode-list-hoverBackground);
		}

		.commit-row.selected {
			background: var(--vscode-list-activeSelectionBackground);
			color: var(--vscode-list-activeSelectionForeground);
		}

		.message {
			flex: 1;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-weight: 600;
		}

		.meta {
			display: flex;
			gap: 10px;
			opacity: 0.85;
			font-size: 0.85em;
			white-space: nowrap;
		}

		.hash {
			font-family: var(--vscode-editor-font-family);
		}

		.badges {
			display: flex;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: 4px;
			max-width: 180px;
		}

		.badge {
			padding: 1px 6px;
			border: 1px solid var(--vscode-panel-border);
			border-radius: 10px;
			background: var(--vscode-badge-background);
			color: var(--vscode-badge-foreground);
			font-size: 0.75em;
			white-space: nowrap;
		}

		.badge.head {
			border-color: var(--vscode-charts-green);
		}

		.badge.branch {
			border-color: var(--vscode-charts-blue);
		}

		.badge.tag {
			border-color: var(--vscode-charts-yellow);
		}

		.badge.remote {
			opacity: 0.8;
		}

		.loading,
		.detail-empty {
			padding: 16px;
			opacity: 0.75;
		}

		.error {
			padding: 12px 16px;
			color: var(--vscode-errorForeground);
			border-bottom: 1px solid var(--vscode-panel-border);
		}

		.detail-title {
			margin: 0 0 16px;
			font-size: 1.05em;
			font-weight: 600;
			word-break: break-word;
		}

		.detail-section {
			margin-bottom: 16px;
		}

		.detail-label {
			margin-bottom: 6px;
			opacity: 0.7;
			font-size: 0.75em;
			letter-spacing: 0.06em;
			text-transform: uppercase;
		}

		.detail-value {
			white-space: pre-wrap;
			word-break: break-word;
			font-family: var(--vscode-editor-font-family);
		}

		.file-list {
			margin: 0;
			padding: 0;
			list-style: none;
			font-family: var(--vscode-editor-font-family);
			font-size: 0.9em;
		}

		.file-list li {
			display: flex;
			gap: 8px;
			padding: 3px 0;
			word-break: break-all;
		}

		.file-status {
			min-width: 42px;
			color: var(--vscode-charts-blue);
		}

		@media (max-width: 760px) {
			.layout {
				grid-template-columns: 1fr;
				height: auto;
			}

			.graph-pane {
				border-right: 0;
				border-bottom: 1px solid var(--vscode-panel-border);
			}
		}
	</style>
</head>
<body>
	<header>
		<div>
			<h1>Visual Git Graph</h1>
			<div class="repo" id="repoPath">${initialRepoLabel}</div>
		</div>
		<button id="refresh" type="button">Refresh</button>
	</header>
	<div class="error" id="error"${errorHidden}>${data.error ? escapeHtml(data.error) : ''}</div>
	<div class="layout">
		<main class="graph-pane">
			<div id="loading" class="loading"${loadingHidden}>${initialStatus}</div>
			<div id="graphCanvas">
				<svg id="edges" aria-hidden="true"></svg>
				<div id="rows"></div>
			</div>
		</main>
		<aside class="detail-pane">
			<div id="details" class="detail-empty">Select a commit to view its details.</div>
		</aside>
	</div>
	<script nonce="${nonce}">
		(function () {
			var vscode = acquireVsCodeApi();
			var initial = ${state};
			var commits = initial.commits || [];
			var repoPath = initial.repoPath || '';
			var projectName = initial.projectName || '';
			var head = initial.head || '';
			var initialError = initial.error || '';
			var selectedHash = null;
			var settled = false;
			var byHash = new Map();
			var indexByHash = new Map();
			var ROW_HEIGHT = 48;
			var LANE_COLORS = [
				'var(--vscode-charts-blue)',
				'var(--vscode-charts-green)',
				'var(--vscode-charts-purple)',
				'var(--vscode-charts-orange)',
				'var(--vscode-charts-yellow)',
				'var(--vscode-charts-red)',
				'var(--vscode-charts-cyan)'
			];
			var htmlReplacements = {
				'&': '&amp;',
				'<': '&lt;',
				'>': '&gt;',
				'"': '&quot;',
				"'": '&#39;'
			};

			var rows = document.getElementById('rows');
			var edges = document.getElementById('edges');
			var details = document.getElementById('details');
			var errorBox = document.getElementById('error');
			var loading = document.getElementById('loading');
			var refreshButton = document.getElementById('refresh');
			var repoLabel = document.getElementById('repoPath');

			function escapeHtml(value) {
				return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (character) {
					return htmlReplacements[character];
				});
			}

			function laneColor(lane) {
				return LANE_COLORS[Math.abs(lane || 0) % LANE_COLORS.length];
			}

			function laneX(lane) {
				return 18 + (lane || 0) * 30;
			}

			function formatExact(iso) {
				var date = new Date(iso);
				return isNaN(date.getTime()) ? String(iso || '') : date.toLocaleString();
			}

			function formatDate(iso) {
				var date = new Date(iso);
				if (isNaN(date.getTime())) {
					return String(iso || '');
				}
				var seconds = Math.floor((Date.now() - date.getTime()) / 1000);
				if (seconds < 60) {
					return 'just now';
				}
				var units = [
					['y', 31536000],
					['mo', 2592000],
					['d', 86400],
					['h', 3600],
					['m', 60]
				];
				for (var i = 0; i < units.length; i += 1) {
					if (seconds >= units[i][1]) {
						return Math.floor(seconds / units[i][1]) + units[i][0] + ' ago';
					}
				}
				return date.toLocaleString();
			}

			function section(label, value) {
				return '<div class="detail-section"><div class="detail-label">' + label + '</div><div class="detail-value">' + value + '</div></div>';
			}

			function buildRepoLabel() {
				var parts = [];
				if (projectName) {
					parts.push(projectName);
				}
				if (repoPath) {
					parts.push(repoPath);
				}
				if (head) {
					parts.push('HEAD: ' + head);
				}
				return parts.length ? parts.join('  •  ') : 'No repository selected';
			}

			function resetDetails() {
				details.className = 'detail-empty';
				details.textContent = 'Select a commit to view its details.';
			}

			function markSelected(hash) {
				var elements = rows.querySelectorAll('.commit-row');
				for (var i = 0; i < elements.length; i += 1) {
					elements[i].classList.toggle('selected', elements[i].getAttribute('data-hash') === hash);
				}
			}

			function render() {
				byHash = new Map();
				indexByHash = new Map();
				commits.forEach(function (commit, index) {
					byHash.set(commit.hash, commit);
					indexByHash.set(commit.hash, index);
				});

				var maxLane = commits.reduce(function (max, commit) {
					return Math.max(max, commit.lane || 0);
				}, 0);
				var width = 24 + (maxLane + 1) * 30;
				var height = commits.length * ROW_HEIGHT;

				document.documentElement.style.setProperty('--graph-width', width + 'px');
				edges.setAttribute('width', String(width));
				edges.setAttribute('height', String(height));
				edges.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

				var paths = '';
				var nodes = '';

				commits.forEach(function (commit, index) {
					var childY = index * ROW_HEIGHT + ROW_HEIGHT / 2;
					var color = laneColor(commit.lane);
					var childX = laneX(commit.lane);

					(commit.parents || []).forEach(function (parentHash) {
						var parent = byHash.get(parentHash);
						var parentIndex = indexByHash.get(parentHash);
						if (!parent || parentIndex === undefined) {
							return;
						}
						var parentY = parentIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
						var parentX = laneX(parent.lane);
						var path;
						if (childX === parentX) {
							path = 'M ' + childX + ' ' + childY + ' L ' + parentX + ' ' + parentY;
						} else {
							var middle = (childY + parentY) / 2;
							path = 'M ' + childX + ' ' + childY + ' C ' + childX + ' ' + middle + ' ' + parentX + ' ' + middle + ' ' + parentX + ' ' + parentY;
						}
						paths += '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-opacity="0.75" />';
					});

					var isHead = (commit.refs || []).some(function (ref) {
						return ref.kind === 'head';
					});
					var radius = (commit.parents || []).length > 1 ? 6 : 5;
					nodes += '<circle cx="' + childX + '" cy="' + childY + '" r="' + radius + '" fill="var(--vscode-editor-background)" stroke="' + color + '" stroke-width="' + (isHead ? 3 : 2) + '" />';
					if (isHead) {
						nodes += '<circle cx="' + childX + '" cy="' + childY + '" r="2" fill="' + color + '" />';
					}
				});

				edges.innerHTML = paths + nodes;

				rows.innerHTML = commits.map(function (commit) {
					var badges = (commit.refs || []).map(function (ref) {
						var kind = ref.kind === 'head' ? 'head' : ref.kind === 'tag' ? 'tag' : ref.kind === 'remote' ? 'remote' : 'branch';
						return '<span class="badge ' + kind + '" title="' + escapeHtml(ref.kind) + '">' + escapeHtml(ref.name) + '</span>';
					}).join('');
					return '<div class="commit-row" tabindex="0" role="button" data-hash="' + escapeHtml(commit.hash) + '">' +
						'<div class="message" title="' + escapeHtml(commit.message) + '">' + escapeHtml(commit.message) + '</div>' +
						'<div class="meta">' +
							'<span class="hash" title="' + escapeHtml(commit.hash) + '">' + escapeHtml(commit.shortHash) + '</span>' +
							'<span>' + escapeHtml(commit.author) + '</span>' +
							'<span title="' + escapeHtml(formatExact(commit.date)) + '">' + escapeHtml(formatDate(commit.date)) + '</span>' +
						'</div>' +
						'<div class="badges">' + badges + '</div>' +
					'</div>';
				}).join('');

				if (selectedHash && byHash.has(selectedHash)) {
					markSelected(selectedHash);
				} else {
					selectedHash = null;
					resetDetails();
				}
			}

			function renderDetails(detail) {
				var files = detail.files.length
					? '<ul class="file-list">' + detail.files.map(function (file) {
						return '<li><span class="file-status">' + escapeHtml(file.status) + '</span><span>' + escapeHtml(file.path) + '</span></li>';
					}).join('') + '</ul>'
					: '<div class="detail-empty">No changed files.</div>';
				var parents = detail.parents.length
					? detail.parents.map(function (parent) { return escapeHtml(parent); }).join('<br />')
					: '(none)';

				details.className = '';
				details.innerHTML = '<div class="detail-title">' + escapeHtml(detail.message.split('\\n')[0]) + '</div>' +
					section('Commit', escapeHtml(detail.hash)) +
					section('Parents', parents) +
					section('Author', escapeHtml(detail.author + ' <' + detail.email + '>')) +
					section('Date', escapeHtml(formatExact(detail.date))) +
					section('Message', escapeHtml(detail.message)) +
					section('Changed files', files);
			}

			function selectCommit(hash) {
				if (!hash || !byHash.has(hash)) {
					return;
				}
				selectedHash = hash;
				markSelected(hash);
				details.className = 'detail-empty';
				details.textContent = 'Loading commit details…';
				vscode.postMessage({ type: 'selectCommit', hash: hash });
			}

			function showError(message) {
				errorBox.textContent = message || 'Something went wrong.';
				errorBox.hidden = false;
				loading.hidden = true;
				refreshButton.disabled = false;
				refreshButton.textContent = 'Refresh';
				vscode.postMessage({ type: 'webviewError', message: String(message || 'Unknown webview error') });
			}

			rows.addEventListener('click', function (event) {
				var row = event.target.closest('.commit-row');
				if (row) {
					selectCommit(row.getAttribute('data-hash'));
				}
			});

			rows.addEventListener('keydown', function (event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				var row = event.target.closest('.commit-row');
				if (row) {
					event.preventDefault();
					selectCommit(row.getAttribute('data-hash'));
				}
			});

			refreshButton.addEventListener('click', function () {
				refreshButton.disabled = true;
				refreshButton.textContent = 'Refreshing…';
				vscode.postMessage({ type: 'refresh' });
			});

			window.addEventListener('message', function (event) {
				try {
					var message = event.data;
					if (!message || typeof message.type !== 'string') {
						return;
					}
					if (message.type === 'update') {
						settled = true;
						commits = Array.isArray(message.commits) ? message.commits : [];
						repoPath = typeof message.repoPath === 'string' ? message.repoPath : repoPath;
						projectName = typeof message.projectName === 'string' ? message.projectName : projectName;
						head = typeof message.head === 'string' ? message.head : head;
						repoLabel.textContent = buildRepoLabel();
						errorBox.hidden = true;
						loading.hidden = true;
						refreshButton.disabled = false;
						refreshButton.textContent = 'Refresh';
						render();
						if (selectedHash && byHash.has(selectedHash)) {
							selectCommit(selectedHash);
						}
					} else if (message.type === 'details') {
						if (message.detail && message.hash === selectedHash) {
							renderDetails(message.detail);
						}
					} else if (message.type === 'error') {
						settled = true;
						showError(message.message);
					}
				} catch (error) {
					settled = true;
					showError('Webview failed to render the graph: ' + (error && error.message ? error.message : String(error)));
				}
			});

			try {
				repoLabel.textContent = buildRepoLabel();
				render();
				if (initialError) {
					settled = true;
					showError(initialError);
				} else if (commits.length > 0) {
					settled = true;
					loading.hidden = true;
				} else {
					settled = true;
					showError('No commits to display yet. Open a repository with commits, then refresh.');
				}
				vscode.postMessage({ type: 'ready' });
			} catch (error) {
				settled = true;
				showError('Webview failed to initialize: ' + (error && error.message ? error.message : String(error)));
			}

			setTimeout(function () {
				if (!settled) {
					showError('Timed out waiting for Git graph data. Try Refresh.');
				}
			}, 5000);
		}());
	</script>
</body>
</html>`;
}
