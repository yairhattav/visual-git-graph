import * as vscode from 'vscode';
import { GitCommit } from './gitGraph';

export interface WebviewData {
	commits: GitCommit[];
	repoPath: string;
	projectName?: string;
	head?: string;
	error?: string;
	viewMode?: 'panel' | 'sidebar';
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

const openIconSvg = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M13 1h2v5h-1V3.707L8.354 10.354l-.708-.708L13.293 2H13V1zM11 2H3v12h12V9h1v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h8V2z"/></svg>';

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
	const bodyClass = data.viewMode === 'sidebar' ? ' class="sidebar-view"' : '';
	const openAction = data.viewMode === 'sidebar'
		? `<button id="openFull" type="button" class="btn-subtle btn-icon-only" title="Open graph in editor tab" aria-label="Open graph in editor tab">${openIconSvg}</button>`
		: '';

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
			border: 1px solid transparent;
			border-radius: 2px;
			padding: 4px 10px;
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
			cursor: pointer;
			font: inherit;
			font-size: 12px;
			line-height: 20px;
			min-height: 28px;
		}

		button:hover {
			background: var(--vscode-button-hoverBackground);
		}

		button:disabled {
			opacity: 0.6;
			cursor: default;
		}

		.btn-subtle {
			padding: 4px 10px;
			background: var(--vscode-button-secondaryBackground, transparent);
			color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
			border: 1px solid var(--vscode-button-border, var(--vscode-panel-border));
			font-size: 12px;
			line-height: 20px;
			min-height: 28px;
			white-space: nowrap;
		}

		.btn-subtle:hover {
			background: var(--vscode-button-secondaryHoverBackground, var(--vscode-toolbar-hoverBackground, var(--vscode-list-hoverBackground)));
		}

		.btn-icon {
			display: inline-flex;
			align-items: center;
			gap: 6px;
			padding: 4px 10px;
			background: var(--vscode-button-secondaryBackground, transparent);
			color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
			border: 1px solid var(--vscode-button-border, var(--vscode-panel-border));
			font-size: 12px;
			line-height: 20px;
			min-height: 28px;
			white-space: nowrap;
		}

		.btn-icon:hover {
			background: var(--vscode-button-secondaryHoverBackground, var(--vscode-toolbar-hoverBackground, var(--vscode-list-hoverBackground)));
		}

		.btn-icon svg {
			width: 14px;
			height: 14px;
			fill: currentColor;
			flex: 0 0 auto;
		}

		.header-actions {
			display: flex;
			gap: 6px;
			align-items: center;
			flex: 0 0 auto;
		}

		.btn-icon-only {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			padding: 4px 6px;
		}

		.btn-icon-only svg {
			width: 14px;
			height: 14px;
			fill: currentColor;
		}

		.sidebar-view header {
			padding: 8px 10px;
			gap: 8px;
		}

		.sidebar-view h1 {
			font-size: 1em;
		}

		.sidebar-view .repo {
			font-size: 0.75em;
		}

		.sidebar-view .toolbar,
		.sidebar-view .toolbar-status {
			padding-left: 10px;
			padding-right: 10px;
		}

		.sidebar-view .detail-pane {
			padding: 10px;
		}

		.sidebar-view .layout {
			grid-template-columns: 1fr;
			height: auto;
		}

		.sidebar-view .graph-pane {
			border-right: 0;
			border-bottom: 1px solid var(--vscode-panel-border);
		}

		.toolbar {
			display: flex;
			gap: 8px;
			align-items: center;
			padding: 8px 16px;
			border-bottom: 1px solid var(--vscode-panel-border);
			background: var(--vscode-panel-background);
			flex-wrap: wrap;
		}

		.toolbar-status {
			display: flex;
			gap: 8px;
			align-items: center;
			padding: 6px 16px;
			border-bottom: 1px solid var(--vscode-panel-border);
			background: var(--vscode-panel-background);
			min-height: 32px;
		}

		.toolbar-input,
		.toolbar-select {
			min-height: 28px;
			padding: 4px 8px;
			border: 1px solid var(--vscode-input-border, var(--vscode-panel-border));
			background: var(--vscode-input-background);
			color: var(--vscode-input-foreground);
			font: inherit;
			font-size: 12px;
			line-height: 18px;
			border-radius: 2px;
			outline: none;
		}

		.toolbar-input::placeholder {
			color: var(--vscode-input-placeholderForeground);
		}

		.toolbar-input:focus,
		.toolbar-select:focus {
			border-color: var(--vscode-focusBorder);
		}

		.toolbar-input {
			flex: 1 1 220px;
			min-width: 0;
		}

		.toolbar-select {
			flex: 0 1 180px;
			min-width: 140px;
			background: var(--vscode-dropdown-background, var(--vscode-input-background));
			color: var(--vscode-dropdown-foreground, var(--vscode-input-foreground));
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
			padding: 0;
		}

		.file-link {
			all: unset;
			cursor: pointer;
			display: grid;
			grid-template-columns: 42px minmax(0, 1fr) auto;
			gap: 10px;
			align-items: baseline;
			width: 100%;
			padding: 6px 0;
			border-bottom: 1px solid var(--vscode-panel-border);
		}

		.file-link:hover {
			background: var(--vscode-list-hoverBackground);
		}

		.file-link:focus-visible,
		.parent-link:focus-visible,
		.btn-subtle:focus-visible,
		.btn-icon:focus-visible {
			outline: 1px solid var(--vscode-focusBorder);
			outline-offset: 1px;
		}

		.file-status {
			color: var(--vscode-charts-blue);
			font-weight: 600;
		}

		.file-path {
			min-width: 0;
			overflow-wrap: anywhere;
		}

		.file-stats {
			opacity: 0.85;
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
		}

		.parent-link {
			all: unset;
			cursor: pointer;
			color: var(--vscode-textLink-foreground);
			text-decoration: underline;
			margin-right: 8px;
		}

		.diff-view {
			margin-top: 10px;
			border: 1px solid var(--vscode-panel-border);
			border-radius: 2px;
			overflow: hidden;
		}

		.diff-view-title {
			padding: 6px 8px;
			font-size: 0.8em;
			opacity: 0.85;
			border-bottom: 1px solid var(--vscode-panel-border);
			background: var(--vscode-editorWidget-background, var(--vscode-panel-background));
		}

		.diff-line {
			margin: 0;
			padding: 1px 8px;
			white-space: pre-wrap;
			word-break: break-word;
			font-family: var(--vscode-editor-font-family);
			font-size: 0.85em;
			line-height: 1.45;
		}

		.diff-line.add {
			background: var(--vscode-diffEditor-insertedLineBackground, rgba(46, 160, 67, 0.15));
			color: var(--vscode-gitDecoration-addedResourceForeground, var(--vscode-editor-foreground));
		}

		.diff-line.del {
			background: var(--vscode-diffEditor-removedLineBackground, rgba(248, 81, 73, 0.15));
			color: var(--vscode-gitDecoration-deletedResourceForeground, var(--vscode-editor-foreground));
		}

		.diff-line.hunk {
			background: var(--vscode-diffEditor-unchangedRegionBackground, var(--vscode-editorWidget-background, transparent));
			color: var(--vscode-textLink-foreground);
		}

		.diff-line.meta {
			opacity: 0.65;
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
<body${bodyClass}>
	<header>
		<div>
			<h1>Visual Git Graph</h1>
			<div class="repo" id="repoPath">${initialRepoLabel}</div>
		</div>
		<div class="header-actions">
			<button id="refresh" type="button" class="btn-subtle" title="Refresh graph">Refresh</button>
			${openAction}
		</div>
	</header>
	<div class="toolbar">
		<input id="search" class="toolbar-input" type="text" placeholder="Search message, author, or hash" aria-label="Search commits" />
		<select id="refFilter" class="toolbar-select" aria-label="Filter by branch or tag">
			<option value="">All branches</option>
		</select>
		<button id="jumpHead" type="button" class="btn-subtle" title="Jump to HEAD commit">Jump to HEAD</button>
	</div>
	<div class="toolbar-status">
		<div id="commitCount" style="opacity:0.8;font-size:0.85em;">${escapeHtml(initialStatus)}</div>
		<button id="resetFilters" type="button" class="btn-subtle" hidden>Reset filters</button>
	</div>
	<div class="error" id="error"${errorHidden}>${data.error ? escapeHtml(data.error) : ''}</div>
	<div class="layout">
		<main class="graph-pane">
			<div id="loading" class="loading" hidden></div>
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
			var openFullButton = document.getElementById('openFull');
			var repoLabel = document.getElementById('repoPath');
			var searchInput = document.getElementById('search');
			var refFilter = document.getElementById('refFilter');
			var jumpHeadButton = document.getElementById('jumpHead');
			var commitCount = document.getElementById('commitCount');
			var resetFiltersButton = document.getElementById('resetFilters');
			var filteredCommits = [];
			var currentDetail = null;
			var activeDiffPath = '';

			function escapeHtml(value) {
				return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (character) {
					return htmlReplacements[character];
				});
			}

			function copyIcon() {
				return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4h2V2.5A1.5 1.5 0 0 1 7.5 1h5A1.5 1.5 0 0 1 14 2.5v7a1.5 1.5 0 0 1-1.5 1.5H10v2A1.5 1.5 0 0 1 8.5 15h-6A1.5 1.5 0 0 1 1 13.5v-8A1.5 1.5 0 0 1 2.5 4H4zm1 0h3.5A1.5 1.5 0 0 1 10 5.5V10h2.5a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.5-.5h-5a.5.5 0 0 0-.5.5V4zM2.5 5a.5.5 0 0 0-.5.5v8a.5.5 0 0 0 .5.5h6a.5.5 0 0 0 .5-.5v-8a.5.5 0 0 0-.5-.5h-6z"/></svg>';
			}

			function checkIcon() {
				return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M13.485 3.146a.5.5 0 0 1 .04.706l-7 8a.5.5 0 0 1-.737.02l-3.5-3.5a.5.5 0 1 1 .707-.707l3.12 3.12 6.644-7.594a.5.5 0 0 1 .706-.045z"/></svg>';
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
				currentDetail = null;
				activeDiffPath = '';
				details.className = 'detail-empty';
				details.textContent = 'Select a commit to view its details.';
			}

			function markSelected(hash) {
				var elements = rows.querySelectorAll('.commit-row');
				for (var i = 0; i < elements.length; i += 1) {
					elements[i].classList.toggle('selected', elements[i].getAttribute('data-hash') === hash);
				}
			}

			function getRefValue(ref) {
				return ref.kind + ':' + ref.name;
			}

			function getRefLabel(ref) {
				if (ref.kind === 'head') {
					return 'HEAD';
				}
				if (ref.kind === 'tag') {
					return 'tag: ' + ref.name;
				}
				if (ref.kind === 'remote') {
					return ref.name;
				}
				return ref.name;
			}

			function updateRefOptions() {
				var selected = refFilter.value;
				var seen = new Set();
				var options = [];
				commits.forEach(function (commit) {
					(commit.refs || []).forEach(function (ref) {
						if (ref.kind === 'head') {
							return;
						}
						var value = getRefValue(ref);
						if (seen.has(value)) {
							return;
						}
						seen.add(value);
						options.push({ value: value, label: getRefLabel(ref) });
					});
				});
				options.sort(function (a, b) {
					return a.label.localeCompare(b.label);
				});
				refFilter.innerHTML = '<option value="">All branches</option>' + options.map(function (option) {
					return '<option value="' + escapeHtml(option.value) + '">' + escapeHtml(option.label) + '</option>';
				}).join('');
				if (selected && seen.has(selected)) {
					refFilter.value = selected;
				}
			}

			function commitMatches(commit) {
				var query = (searchInput.value || '').trim().toLowerCase();
				var refValue = refFilter.value;
				if (refValue) {
					var hasRef = (commit.refs || []).some(function (ref) {
						return getRefValue(ref) === refValue;
					});
					if (!hasRef) {
						return false;
					}
				}
				if (!query) {
					return true;
				}
				var haystack = [commit.message || '', commit.author || '', commit.hash || '', commit.shortHash || ''].join('\\n').toLowerCase();
				return haystack.indexOf(query) !== -1;
			}

			function updateCount() {
				commitCount.textContent = 'Showing ' + filteredCommits.length + ' of ' + commits.length + ' commits';
				var hasFilters = !!((searchInput.value || '').trim() || refFilter.value);
				resetFiltersButton.hidden = !(hasFilters && filteredCommits.length === 0);
			}

			function render() {
				filteredCommits = commits.filter(commitMatches);
				byHash = new Map();
				indexByHash = new Map();
				filteredCommits.forEach(function (commit, index) {
					byHash.set(commit.hash, commit);
					indexByHash.set(commit.hash, index);
				});

				var maxLane = filteredCommits.reduce(function (max, commit) {
					return Math.max(max, commit.lane || 0);
				}, 0);
				var width = 24 + (maxLane + 1) * 30;
				var height = filteredCommits.length * ROW_HEIGHT;

				document.documentElement.style.setProperty('--graph-width', width + 'px');
				edges.setAttribute('width', String(width));
				edges.setAttribute('height', String(height));
				edges.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

				var paths = '';
				var nodes = '';

				filteredCommits.forEach(function (commit, index) {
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

				if (filteredCommits.length === 0) {
					if (commits.length === 0) {
						rows.innerHTML = '<div class="loading">No commits to display yet.</div>';
					} else {
						rows.innerHTML = '<div class="loading">No commits match the current filters. Use “Reset filters” to show all commits.</div>';
					}
				} else {
					rows.innerHTML = filteredCommits.map(function (commit) {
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
				}

				updateCount();
				if (selectedHash && byHash.has(selectedHash)) {
					markSelected(selectedHash);
				}
			}

			function renderFileStats(file) {
				if (file.binary) {
					return 'binary';
				}
				var additions = typeof file.additions === 'number' ? file.additions : 0;
				var deletions = typeof file.deletions === 'number' ? file.deletions : 0;
				return '+' + additions + ' / -' + deletions;
			}

			function renderDetails(detail) {
				currentDetail = detail;
				var files = detail.files.length
					? '<ul class="file-list">' + detail.files.map(function (file) {
						var label = escapeHtml(file.path) + (file.oldPath ? ' <span style="opacity:0.75;">(from ' + escapeHtml(file.oldPath) + ')</span>' : '');
						return '<li><button type="button" class="file-link" data-file-path="' + escapeHtml(file.path) + '" title="View diff for ' + escapeHtml(file.path) + '">' +
							'<span class="file-status">' + escapeHtml(file.status) + '</span>' +
							'<span class="file-path">' + label + '</span>' +
							'<span class="file-stats">' + escapeHtml(renderFileStats(file)) + '</span>' +
						'</button></li>';
					}).join('') + '</ul>' +
					'<div id="fileDiff" class="detail-empty" style="margin-top:10px;padding:10px 0;">Select a file to view its diff.</div>'
					: '<div class="detail-empty">No changed files.</div>';
				var parents = detail.parents.length
					? detail.parents.map(function (parent) {
						var short = parent.slice(0, 7);
						return '<button type="button" class="parent-link" data-hash="' + escapeHtml(parent) + '" title="Open parent commit ' + escapeHtml(parent) + '">' + escapeHtml(short) + '</button>';
					}).join('')
					: '(none)';

				details.className = '';
				details.innerHTML = '<div style="display:flex;gap:8px;align-items:flex-start;justify-content:space-between;margin-bottom:16px;">' +
						'<div class="detail-title" style="margin:0;">' + escapeHtml(detail.message.split('\\n')[0]) + '</div>' +
						'<button id="copyHash" type="button" class="btn-icon" data-copy-hash="' + escapeHtml(detail.hash) + '" aria-label="Copy full commit hash" title="Copy full commit hash">' + copyIcon() + '<span>Copy</span></button>' +
					'</div>' +
					section('Commit', escapeHtml(detail.hash)) +
					section('Parents', parents) +
					section('Author', escapeHtml(detail.author + ' <' + detail.email + '>')) +
					section('Date', escapeHtml(formatExact(detail.date))) +
					section('Message', escapeHtml(detail.message)) +
					section('Changed files', files);
			}

			function renderDiffLines(diff) {
				var lines = String(diff || '').replace(/\\r\\n/g, '\\n').split('\\n');
				return lines.map(function (line) {
					if (line === '') {
						return '<div class="diff-line context"> </div>';
					}
					var kind = 'context';
					if (line.indexOf('diff --git ') === 0 || line.indexOf('index ') === 0 || line.indexOf('--- ') === 0 || line.indexOf('+++ ') === 0 || line.indexOf('new file mode ') === 0 || line.indexOf('deleted file mode ') === 0 || line.indexOf('similarity index ') === 0 || line.indexOf('rename from ') === 0 || line.indexOf('rename to ') === 0 || line.indexOf('Binary files ') === 0) {
						kind = 'meta';
					} else if (line.indexOf('@@') === 0) {
						kind = 'hunk';
					} else if (line.charAt(0) === '+' && line.indexOf('+++ ') !== 0) {
						kind = 'add';
					} else if (line.charAt(0) === '-' && line.indexOf('--- ') !== 0) {
						kind = 'del';
					}
					return '<div class="diff-line ' + kind + '">' + escapeHtml(line) + '</div>';
				}).join('');
			}

			function renderFileDiff(hash, filePath, diff, errorMessage) {
				if (!currentDetail || currentDetail.hash !== hash) {
					return;
				}
				var target = document.getElementById('fileDiff');
				if (!target) {
					return;
				}
				activeDiffPath = filePath;
				target.className = 'diff-view';
				if (errorMessage) {
					target.innerHTML = '<div class="diff-view-title">Diff: ' + escapeHtml(filePath) + '</div><div class="detail-empty">Unable to load diff: ' + escapeHtml(errorMessage) + '</div>';
					return;
				}
				var content = diff || 'No diff output.';
				target.innerHTML = '<div class="diff-view-title">Diff: ' + escapeHtml(filePath) + '</div>' + renderDiffLines(content);
			}

			function selectCommit(hash, options) {
				if (!hash) {
					return;
				}
				var commit = commits.find(function (item) { return item.hash === hash; });
				if (!commit) {
					details.className = 'detail-empty';
					details.textContent = 'Commit ' + hash.slice(0, 7) + ' is not in the currently loaded graph. Refresh to reload commits.';
					return;
				}
				if (!byHash.has(hash)) {
					searchInput.value = '';
					refFilter.value = '';
					render();
				}
				selectedHash = hash;
				markSelected(hash);
				if (options && options.scroll) {
					var row = rows.querySelector('[data-hash="' + hash.replace(/"/g, '\\"') + '"]');
					if (row && row.scrollIntoView) {
						row.scrollIntoView({ block: 'center' });
					}
				}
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

			details.addEventListener('click', function (event) {
				var copyButton = event.target.closest('[data-copy-hash]');
				if (copyButton) {
					var hash = copyButton.getAttribute('data-copy-hash');
					if (hash) {
						vscode.postMessage({ type: 'copyHash', hash: hash });
					}
					return;
				}
				var parentButton = event.target.closest('.parent-link');
				if (parentButton) {
					var parentHash = parentButton.getAttribute('data-hash');
					if (parentHash) {
						selectCommit(parentHash, { scroll: true });
					}
					return;
				}
				var fileButton = event.target.closest('.file-link');
				if (fileButton && currentDetail) {
					var filePath = fileButton.getAttribute('data-file-path');
					if (filePath) {
						var target = document.getElementById('fileDiff');
						if (target) {
							target.className = 'detail-empty';
							target.textContent = 'Loading diff for ' + filePath + '…';
						}
						vscode.postMessage({ type: 'getFileDiff', hash: currentDetail.hash, path: filePath });
					}
				}
			});

			refreshButton.addEventListener('click', function () {
				refreshButton.disabled = true;
				refreshButton.textContent = 'Refreshing…';
				vscode.postMessage({ type: 'refresh' });
			});

			if (openFullButton) {
				openFullButton.addEventListener('click', function () {
					vscode.postMessage({ type: 'openFullView' });
				});
			}

			searchInput.addEventListener('input', function () {
				render();
			});

			refFilter.addEventListener('change', function () {
				render();
			});

			resetFiltersButton.addEventListener('click', function () {
				searchInput.value = '';
				refFilter.value = '';
				render();
			});

			jumpHeadButton.addEventListener('click', function () {
				var headCommit = commits.find(function (commit) {
					return (commit.refs || []).some(function (ref) { return ref.kind === 'head'; });
				});
				if (!headCommit) {
					return;
				}
				if (!commitMatches(headCommit)) {
					searchInput.value = '';
					refFilter.value = '';
					render();
				}
				selectCommit(headCommit.hash, { scroll: true });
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
						updateRefOptions();
						render();
						if (selectedHash && commits.some(function (c) { return c.hash === selectedHash; })) {
							selectCommit(selectedHash);
						} else {
							selectedHash = null;
							resetDetails();
						}
					} else if (message.type === 'details') {
						if (message.detail && message.hash === selectedHash) {
							renderDetails(message.detail);
						}
					} else if (message.type === 'fileDiff') {
						renderFileDiff(message.hash, message.path, message.diff || '', message.error || '');
					} else if (message.type === 'copyHashResult') {
						var copyButton = document.getElementById('copyHash');
						if (copyButton) {
							if (message.ok) {
								copyButton.innerHTML = checkIcon() + '<span>Copied</span>';
								copyButton.setAttribute('title', 'Copied full commit hash');
								setTimeout(function () {
									var current = document.getElementById('copyHash');
									if (current) {
										current.innerHTML = copyIcon() + '<span>Copy</span>';
										current.setAttribute('title', 'Copy full commit hash');
									}
								}, 1500);
							} else {
								copyButton.innerHTML = copyIcon() + '<span>Copy failed</span>';
								setTimeout(function () {
									var current = document.getElementById('copyHash');
									if (current) {
										current.innerHTML = copyIcon() + '<span>Copy</span>';
										current.setAttribute('title', 'Copy full commit hash');
									}
								}, 1500);
							}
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
				updateRefOptions();
				render();
				if (initialError) {
					settled = true;
					showError(initialError);
				} else if (commits.length > 0) {
					settled = true;
					errorBox.hidden = true;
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
