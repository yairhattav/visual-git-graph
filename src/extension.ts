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

interface GraphTarget {
	webview: vscode.Webview;
	setTitle: (title: string) => void;
}

let currentPanel: vscode.WebviewPanel | undefined;
let currentView: vscode.WebviewView | undefined;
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

function getActiveTargets(): GraphTarget[] {
	const targets: GraphTarget[] = [];

	if (currentPanel) {
		const panel = currentPanel;
		targets.push({
			webview: panel.webview,
			setTitle: (title) => { panel.title = title; },
		});
	}

	if (currentView) {
		const view = currentView;
		targets.push({
			webview: view.webview,
			setTitle: (title) => { view.title = title; },
		});
	}

	return targets;
}

async function postToTargets(targets: GraphTarget[], message: unknown): Promise<void> {
	for (const target of targets) {
		try {
			await target.webview.postMessage(message);
		} catch (error) {
			log(`Unable to post webview message: ${toMessage(error)}`);
		}
	}
}

async function loadGraphData(): Promise<WebviewData> {
	const candidates = getCandidatePaths();
	log(`Loading graph. Candidates: ${candidates.length ? candidates.join(' | ') : '(none)'}`);
	const location = await findRepository(candidates);
	currentRepoPath = location.repositoryPath;
	log(`Repository resolved: workspace="${location.workspacePath}" repo="${location.repositoryPath}"`);

	const [commits, head] = await Promise.all([
		readCommits(location.repositoryPath),
		readHeadLabel(location.repositoryPath),
	]);

	const data: WebviewData = {
		commits,
		repoPath: location.repositoryPath,
		projectName: path.basename(location.workspacePath),
		head,
	};
	lastUpdate = {
		type: 'update',
		commits,
		repoPath: data.repoPath,
		projectName: data.projectName ?? '',
		head: data.head ?? '',
	};
	log(`Loaded ${commits.length} commit(s) for "${data.projectName}" (HEAD: ${head}).`);
	return data;
}

function getErrorData(error: unknown, showOutput = false): WebviewData {
	const message = toMessage(error);
	currentRepoPath = undefined;
	lastUpdate = undefined;
	log(`Graph load failed: ${message}`);
	if (error instanceof Error && error.stack) {
		log(error.stack);
	}
	if (showOutput) {
		getOutputChannel().show(true);
	}
	return { commits: [], repoPath: '', error: message };
}

function applyTitles(data: WebviewData): void {
	const title = data.projectName && !data.error
		? `Visual Git Graph: ${data.projectName}`
		: 'Visual Git Graph';
	for (const target of getActiveTargets()) {
		target.setTitle(title);
	}
}

async function postGraphState(targets: GraphTarget[], data: WebviewData): Promise<void> {
	if (data.error) {
		await postToTargets(targets, { type: 'update', commits: [], repoPath: '', projectName: '', head: '' });
		await postToTargets(targets, { type: 'error', message: data.error });
		return;
	}
	if (lastUpdate) {
		await postToTargets(targets, lastUpdate);
	}
}

async function refresh(): Promise<void> {
	log('Refresh requested from webview.');
	let data: WebviewData;
	try {
		data = await loadGraphData();
	} catch (error) {
		data = getErrorData(error);
	}
	applyTitles(data);
	await postGraphState(getActiveTargets(), data);
}

async function handleMessage(webview: vscode.Webview, message: unknown): Promise<void> {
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
			await postToTargets([{ webview, setTitle: () => undefined }], lastUpdate);
		}
		return;
	}

	if (data.type === 'refresh') {
		await refresh();
		return;
	}

	if (data.type === 'openFullView') {
		await vscode.commands.executeCommand('visual-git-graph.openGraph');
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
			await webview.postMessage({ type: 'details', hash: data.hash, detail });
		} catch (error) {
			const errorMessage = toMessage(error);
			log(`Commit details failed for ${data.hash}: ${errorMessage}`);
			await webview.postMessage({ type: 'error', message: errorMessage });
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
			await webview.postMessage({ type: 'fileDiff', hash: data.hash, path: data.path, diff });
		} catch (error) {
			const errorMessage = toMessage(error);
			log(`File diff failed for ${data.hash} ${data.path}: ${errorMessage}`);
			await webview.postMessage({ type: 'fileDiff', hash: data.hash, path: data.path, diff: '', error: errorMessage });
		}
		return;
	}

	if (data.type === 'copyHash') {
		if (typeof data.hash !== 'string') {
			return;
		}
		try {
			await vscode.env.clipboard.writeText(data.hash);
			await webview.postMessage({ type: 'copyHashResult', hash: data.hash, ok: true });
		} catch (error) {
			const errorMessage = toMessage(error);
			log(`Copy hash failed: ${errorMessage}`);
			await webview.postMessage({ type: 'copyHashResult', hash: data.hash, ok: false, message: errorMessage });
		}
		return;
	}

	if (data.type === 'webviewError') {
		const detail = typeof data.message === 'string' ? data.message : 'Unknown webview error';
		log(`Webview error: ${detail}`);
	}
}

function createPanel(data: WebviewData): vscode.WebviewPanel {
	const panel = vscode.window.createWebviewPanel('visualGitGraph', 'Visual Git Graph', vscode.ViewColumn.One, {
		enableScripts: true,
		retainContextWhenHidden: true,
	});
	currentPanel = panel;

	panel.onDidDispose(() => {
		if (currentPanel === panel) {
			currentPanel = undefined;
		}
	});

	panel.webview.onDidReceiveMessage(async (message) => {
		await handleMessage(panel.webview, message);
	});

	if (!data.error && data.projectName) {
		panel.title = `Visual Git Graph: ${data.projectName}`;
	}
	panel.webview.html = getWebviewHtml(panel.webview, data);
	log(`Webview panel opened for ${data.projectName || 'error state'}.`);
	return panel;
}

class GraphViewProvider implements vscode.WebviewViewProvider {
	async resolveWebviewView(view: vscode.WebviewView): Promise<void> {
		currentView = view;
		view.webview.options = { enableScripts: true };
		view.webview.onDidReceiveMessage(async (message) => {
			await handleMessage(view.webview, message);
		});
		view.onDidDispose(() => {
			if (currentView === view) {
				currentView = undefined;
			}
		});

		let data: WebviewData;
		try {
			data = await loadGraphData();
		} catch (error) {
			data = getErrorData(error);
		}

		applyTitles(data);
		view.webview.html = getWebviewHtml(view.webview, { ...data, viewMode: 'sidebar' });
		log(`Side bar view opened for ${data.projectName || 'error state'}.`);

		const otherTargets = getActiveTargets().filter((target) => target.webview !== view.webview);
		await postGraphState(otherTargets, data);
	}
}

export function activate(context: vscode.ExtensionContext): void {
	const openGraph = vscode.commands.registerCommand('visual-git-graph.openGraph', async () => {
		let data: WebviewData;
		try {
			data = await loadGraphData();
		} catch (error) {
			data = getErrorData(error, true);
		}
		applyTitles(data);

		if (currentPanel) {
			currentPanel.reveal(currentPanel.viewColumn ?? vscode.ViewColumn.One);
			await postGraphState(getActiveTargets(), data);
			return;
		}

		const panel = createPanel(data);
		const otherTargets = getActiveTargets().filter((target) => target.webview !== panel.webview);
		await postGraphState(otherTargets, data);
	});

	const sidebarView = vscode.window.registerWebviewViewProvider(
		'visualGitGraph.graph',
		new GraphViewProvider(),
		{ webviewOptions: { retainContextWhenHidden: true } }
	);

	context.subscriptions.push(openGraph, sidebarView, getOutputChannel());
}

export function deactivate(): void {}
