import * as path from 'path';
import * as vscode from 'vscode';
import {
	findRepository,
	readCommitDetail,
	readCommitFileDiff,
	readCommits,
	readHeadLabel,
	UserFacingError,
	GitCommit,
} from './gitGraph';
import { getWebviewHtml, WebviewData } from './graphWebview';

interface UpdateMessage {
	type: 'update';
	commits: GitCommit[];
	repoPath: string;
	projectName: string;
	head: string;
}

let currentPanel: vscode.WebviewPanel | undefined;
let currentRepoPath: string | undefined;
let lastUpdate: UpdateMessage | undefined;
let outputChannel: vscode.OutputChannel | undefined;

function getOutputChannel(): vscode.OutputChannel {
	if (!outputChannel) {
		outputChannel = vscode.window.createOutputChannel('Visual Git Graph');
	}
	return outputChannel;
}

function log(message: string): void {
	const timestamp = new Date().toISOString();
	getOutputChannel().appendLine(`[${timestamp}] ${message}`);
}

function toMessage(error: unknown): string {
	if (error instanceof UserFacingError) {
		return error.message;
	}
	if (error instanceof Error && error.message) {
		return error.message;
	}
	return 'Something went wrong while reading the repository.';
}

function getCandidatePaths(): string[] {
	const paths: string[] = [];
	const activeUri = vscode.window.activeTextEditor?.document.uri;

	if (activeUri && activeUri.scheme === 'file') {
		const folder = vscode.workspace.getWorkspaceFolder(activeUri);
		paths.push(folder ? folder.uri.fsPath : path.dirname(activeUri.fsPath));
	}

	for (const folder of vscode.workspace.workspaceFolders ?? []) {
		if (!paths.includes(folder.uri.fsPath)) {
			paths.push(folder.uri.fsPath);
		}
	}

	return paths;
}

async function refresh(panel: vscode.WebviewPanel): Promise<void> {
	try {
		const candidates = getCandidatePaths();
		log(`Refreshing graph. Candidates: ${candidates.length ? candidates.join(' | ') : '(none)'}`);
		const location = await findRepository(candidates);
		currentRepoPath = location.repositoryPath;
		log(`Repository resolved: workspace="${location.workspacePath}" repo="${location.repositoryPath}"`);
		const [commits, head] = await Promise.all([
			readCommits(location.repositoryPath),
			readHeadLabel(location.repositoryPath),
		]);
		lastUpdate = {
			type: 'update',
			commits,
			repoPath: location.repositoryPath,
			projectName: path.basename(location.workspacePath),
			head,
		};
		panel.title = `Visual Git Graph: ${lastUpdate.projectName}`;
		log(`Loaded ${commits.length} commit(s) for "${lastUpdate.projectName}" (HEAD: ${head}).`);
		await panel.webview.postMessage(lastUpdate);
	} catch (error) {
		const message = toMessage(error);
		currentRepoPath = undefined;
		lastUpdate = undefined;
		log(`Refresh failed: ${message}`);
		if (error instanceof Error && error.stack) {
			log(error.stack);
		}
		await panel.webview.postMessage({ type: 'error', message });
	}
}

async function handleMessage(panel: vscode.WebviewPanel, message: unknown): Promise<void> {
	if (!message || typeof message !== 'object') {
		return;
	}

	const data = message as { type?: unknown; hash?: unknown; message?: unknown; path?: unknown };
	if (typeof data.type !== 'string') {
		return;
	}

	if (data.type === 'ready') {
		log('Webview reported ready.');
		if (lastUpdate) {
			await panel.webview.postMessage(lastUpdate);
		}
		return;
	}

	if (data.type === 'refresh') {
		log('Refresh requested from webview.');
		await refresh(panel);
		return;
	}

	if (data.type === 'selectCommit') {
		if (typeof data.hash !== 'string') {
			return;
		}
		try {
			if (!currentRepoPath) {
				throw new UserFacingError('Open a Git repository before selecting a commit.');
			}
			const detail = await readCommitDetail(currentRepoPath, data.hash);
			await panel.webview.postMessage({ type: 'details', hash: data.hash, detail });
		} catch (error) {
			const message = toMessage(error);
			log(`Commit details failed for ${data.hash}: ${message}`);
			await panel.webview.postMessage({ type: 'error', message });
		}
		return;
	}

	if (data.type === 'getFileDiff') {
		if (typeof data.hash !== 'string' || typeof data.path !== 'string') {
			return;
		}
		try {
			if (!currentRepoPath) {
				throw new UserFacingError('Open a Git repository before selecting a commit.');
			}
			const diff = await readCommitFileDiff(currentRepoPath, data.hash, data.path);
			await panel.webview.postMessage({ type: 'fileDiff', hash: data.hash, path: data.path, diff });
		} catch (error) {
			const message = toMessage(error);
			log(`File diff failed for ${data.hash} ${data.path}: ${message}`);
			await panel.webview.postMessage({ type: 'fileDiff', hash: data.hash, path: data.path, diff: '', error: message });
		}
		return;
	}

	if (data.type === 'copyHash') {
		if (typeof data.hash !== 'string') {
			return;
		}
		try {
			await vscode.env.clipboard.writeText(data.hash);
			await panel.webview.postMessage({ type: 'copyHashResult', hash: data.hash, ok: true });
		} catch (error) {
			const message = toMessage(error);
			log(`Copy hash failed: ${message}`);
			await panel.webview.postMessage({ type: 'copyHashResult', hash: data.hash, ok: false, message });
		}
		return;
	}

	if (data.type === 'webviewError') {
		const detail = typeof data.message === 'string' ? data.message : 'Unknown webview error';
		log(`Webview error: ${detail}`);
	}
}

export function activate(context: vscode.ExtensionContext): void {
	const openGraph = vscode.commands.registerCommand('visual-git-graph.openGraph', async () => {
		let initialData: WebviewData;
		try {
			const candidates = getCandidatePaths();
			log(`Open Graph requested. Candidates: ${candidates.length ? candidates.join(' | ') : '(none)'}`);
			const location = await findRepository(candidates);
			currentRepoPath = location.repositoryPath;
			log(`Repository resolved: workspace="${location.workspacePath}" repo="${location.repositoryPath}"`);
			const [commits, head] = await Promise.all([
				readCommits(location.repositoryPath),
				readHeadLabel(location.repositoryPath),
			]);
			initialData = {
				commits,
				repoPath: location.repositoryPath,
				projectName: path.basename(location.workspacePath),
				head,
			};
			lastUpdate = {
				type: 'update',
				commits,
				repoPath: initialData.repoPath,
				projectName: initialData.projectName ?? '',
				head: initialData.head ?? '',
			};
			log(`Loaded ${commits.length} commit(s) for "${initialData.projectName}" (HEAD: ${head}).`);
		} catch (error) {
			const message = toMessage(error);
			currentRepoPath = undefined;
			lastUpdate = undefined;
			initialData = { commits: [], repoPath: '', error: message };
			log(`Open Graph failed: ${message}`);
			if (error instanceof Error && error.stack) {
				log(error.stack);
			}
			getOutputChannel().show(true);
		}

		if (currentPanel) {
			currentPanel.reveal(currentPanel.viewColumn ?? vscode.ViewColumn.One);
			if (initialData.error) {
				currentPanel.title = 'Visual Git Graph';
				await currentPanel.webview.postMessage({ type: 'update', commits: [], repoPath: '', projectName: '', head: '' });
				await currentPanel.webview.postMessage({ type: 'error', message: initialData.error });
			} else if (lastUpdate) {
				await currentPanel.webview.postMessage(lastUpdate);
			}
			return;
		}

		const panel = vscode.window.createWebviewPanel('visualGitGraph', 'Visual Git Graph', vscode.ViewColumn.One, {
			enableScripts: true,
			retainContextWhenHidden: true,
		});
		currentPanel = panel;

		panel.onDidDispose(() => {
			currentPanel = undefined;
			currentRepoPath = undefined;
			lastUpdate = undefined;
		});

		panel.webview.onDidReceiveMessage(async (message) => {
			await handleMessage(panel, message);
		});

		if (!initialData.error && initialData.projectName) {
			panel.title = `Visual Git Graph: ${initialData.projectName}`;
		}
		panel.webview.html = getWebviewHtml(panel.webview, initialData);
		log(`Webview opened for ${initialData.projectName || 'error state'}.`);
	});

	context.subscriptions.push(openGraph, getOutputChannel());
}

export function deactivate(): void {}
