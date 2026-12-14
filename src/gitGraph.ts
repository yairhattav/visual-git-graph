import { execFile } from 'child_process';

export interface GitRef {
	kind: 'head' | 'branch' | 'remote' | 'tag';
	name: string;
}

export interface GitCommit {
	hash: string;
	shortHash: string;
	parents: string[];
	refs: GitRef[];
	author: string;
	email: string;
	date: string;
	message: string;
	lane: number;
}

export interface ChangedFile {
	status: string;
	path: string;
	oldPath?: string;
	additions: number | null;
	deletions: number | null;
	binary: boolean;
}

export interface CommitDetail {
	hash: string;
	parents: string[];
	author: string;
	email: string;
	date: string;
	message: string;
	files: ChangedFile[];
}

export interface RepositoryLocation {
	repositoryPath: string;
	workspacePath: string;
}

export class UserFacingError extends Error {}

const FIELD = '\x1f';
const RECORD = '\x1e';
const LOG_FORMAT = `%H${FIELD}%h${FIELD}%P${FIELD}%D${FIELD}%an${FIELD}%ae${FIELD}%aI${FIELD}%s${RECORD}`;
const DETAIL_FORMAT = `%H${FIELD}%P${FIELD}%an${FIELD}%ae${FIELD}%aI${FIELD}%B`;
const EMPTY_REPOSITORY_MESSAGE = 'This repository has no commits yet. Make an initial commit, then refresh the graph.';

function runGit(args: string[], cwd: string): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile('git', args, {
			cwd,
			encoding: 'utf8',
			maxBuffer: 16 * 1024 * 1024,
			timeout: 15000,
			windowsHide: true,
		}, (error, stdout, stderr) => {
			if (error) {
				const detail = (stderr || error.message || '').trim().split(/\r?\n/)[0];
				reject(new UserFacingError(detail || 'Git command failed.'));
				return;
			}
			resolve(stdout);
		});
	});
}

export async function findRepository(candidatePaths: string[]): Promise<RepositoryLocation> {
	if (candidatePaths.length === 0) {
		throw new UserFacingError('Open a folder or workspace before using Visual Git Graph.');
	}

	const attempted = new Set<string>();
	for (const candidate of candidatePaths) {
		const cwd = candidate.replace(/[\\/]+$/, '');
		if (!cwd || attempted.has(cwd)) {
			continue;
		}
		attempted.add(cwd);

		try {
			const root = (await runGit(['rev-parse', '--show-toplevel'], cwd)).trim();
			if (root) {
				return { repositoryPath: root, workspacePath: cwd };
			}
		} catch {
			// Try the next workspace folder.
		}
	}

	throw new UserFacingError('The open folder is not a Git repository. Open a repository folder and try again.');
}

export async function readHeadLabel(repositoryPath: string): Promise<string> {
	try {
		const branch = (await runGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], repositoryPath)).trim();
		if (branch) {
			return branch;
		}
	} catch {
		// Detached HEAD or an unborn branch.
	}

	try {
		const hash = (await runGit(['rev-parse', '--short', 'HEAD'], repositoryPath)).trim();
		if (hash) {
			return `detached at ${hash}`;
		}
	} catch {
		// No commits are available yet.
	}

	return 'unknown';
}

function parseDecorations(decoration: string, localBranches: Set<string>): GitRef[] {
	const refs: GitRef[] = [];
	if (!decoration.trim()) {
		return refs;
	}

	for (const part of decoration.split(',')) {
		const value = part.trim();
		if (!value) {
			continue;
		}

		if (value === 'HEAD') {
			refs.push({ kind: 'head', name: 'HEAD' });
		} else if (value.startsWith('HEAD -> ')) {
			refs.push({ kind: 'head', name: 'HEAD' });
			refs.push({ kind: 'branch', name: value.slice(8).trim() });
		} else if (value.startsWith('tag: ')) {
			refs.push({ kind: 'tag', name: value.slice(5).trim() });
		} else if (value.includes(' -> ')) {
			refs.push({ kind: 'remote', name: value.slice(value.indexOf(' -> ') + 4).trim() });
		} else {
			refs.push({ kind: localBranches.has(value) ? 'branch' : 'remote', name: value });
		}
	}

	return refs;
}

export function layoutCommits(commits: GitCommit[]): GitCommit[] {
	const indexByHash = new Map<string, number>();
	commits.forEach((commit, index) => indexByHash.set(commit.hash, index));

	const childParents = new Map<string, { hash: string; parentIndex: number }[]>();
	const remainingParents = new Map<string, number>();

	for (const commit of commits) {
		const presentParents = commit.parents.filter((parent) => indexByHash.has(parent));
		remainingParents.set(commit.hash, presentParents.length);
		presentParents.forEach((parent, parentIndex) => {
			const incoming = childParents.get(parent) ?? [];
			incoming.push({ hash: commit.hash, parentIndex });
			childParents.set(parent, incoming);
		});
	}

	const laneUse = new Map<number, number>();
	const laneByHash = new Map<string, number>();
	const ownerLane = new Map<string, number>();

	const isFree = (lane: number): boolean => (laneUse.get(lane) ?? 0) === 0;
	const retain = (lane: number): void => {
		laneUse.set(lane, (laneUse.get(lane) ?? 0) + 1);
	};
	const release = (lane: number): void => {
		const remaining = (laneUse.get(lane) ?? 0) - 1;
		if (remaining <= 0) {
			laneUse.delete(lane);
		} else {
			laneUse.set(lane, remaining);
		}
	};
	const acquire = (): number => {
		let lane = 0;
		while (!isFree(lane)) {
			lane += 1;
		}
		laneUse.set(lane, 1);
		return lane;
	};

	for (const commit of commits) {
		const incoming = childParents.get(commit.hash) ?? [];
		let lane: number;
		const branch = commit.refs.find((ref) => ref.kind === 'branch');

		if (branch) {
			const key = `branch:${branch.name}`;
			const existing = ownerLane.get(key);
			if (existing !== undefined && isFree(existing)) {
				lane = existing;
				retain(lane);
			} else {
				lane = acquire();
				ownerLane.set(key, lane);
			}
		} else {
			const firstParentChild = incoming.find((edge) => edge.parentIndex === 0 && laneByHash.has(edge.hash));
			const anyChild = incoming.find((edge) => laneByHash.has(edge.hash));
			const inherited = firstParentChild ?? anyChild;

			if (inherited) {
				lane = laneByHash.get(inherited.hash)!;
				retain(lane);
			} else {
				const key = `commit:${commit.hash}`;
				const existing = ownerLane.get(key);
				if (existing !== undefined && isFree(existing)) {
					lane = existing;
					retain(lane);
				} else {
					lane = acquire();
					ownerLane.set(key, lane);
				}
			}
		}

		commit.lane = lane;
		laneByHash.set(commit.hash, lane);

		for (const edge of incoming) {
			const remaining = (remainingParents.get(edge.hash) ?? 0) - 1;
			remainingParents.set(edge.hash, remaining);
			if (remaining <= 0) {
				const childLane = laneByHash.get(edge.hash);
				if (childLane !== undefined) {
					release(childLane);
				}
			}
		}
	}

	return commits;
}

async function readLogOutput(repositoryPath: string): Promise<string> {
	let primaryError: unknown;

	try {
		const output = await runGit(['log', '--all', '--topo-order', `--pretty=format:${LOG_FORMAT}`], repositoryPath);
		if (output.trim()) {
			return output;
		}
	} catch (error) {
		primaryError = error;
	}

	try {
		const output = await runGit(['log', '--topo-order', `--pretty=format:${LOG_FORMAT}`], repositoryPath);
		if (output.trim()) {
			return output;
		}
	} catch (error) {
		if (!primaryError) {
			primaryError = error;
		}
	}

	let hasHead = false;
	try {
		await runGit(['rev-parse', '--verify', 'HEAD'], repositoryPath);
		hasHead = true;
	} catch {
		// No HEAD means the repository is genuinely empty.
	}

	if (!hasHead) {
		throw new UserFacingError(EMPTY_REPOSITORY_MESSAGE);
	}

	throw primaryError instanceof UserFacingError
		? primaryError
		: new UserFacingError('Unable to read the repository history.');
}

export async function readCommits(repoPath: string): Promise<GitCommit[]> {
	const output = await readLogOutput(repoPath);

	let localBranches = new Set<string>();
	try {
		const branchOutput = await runGit(['for-each-ref', '--format=%(refname:short)', 'refs/heads'], repoPath);
		localBranches = new Set(branchOutput.split(/\r?\n/).filter((name) => name.length > 0));
	} catch {
		// Decorations still work without the local branch list.
	}

	const commits: GitCommit[] = [];
	for (const record of output.split(RECORD)) {
		const clean = record.replace(/^[\r\n]+|[\r\n]+$/g, '');
		if (!clean) {
			continue;
		}

		const parts = clean.split(FIELD);
		if (parts.length < 8) {
			continue;
		}

		commits.push({
			hash: parts[0],
			shortHash: parts[1],
			parents: parts[2] ? parts[2].split(/\s+/).filter(Boolean) : [],
			refs: parseDecorations(parts[3], localBranches),
			author: parts[4],
			email: parts[5],
			date: parts[6],
			message: parts.slice(7).join(FIELD),
			lane: 0,
		});
	}

	if (commits.length === 0) {
		throw new UserFacingError('Unable to parse the repository history.');
	}

	return layoutCommits(commits);
}

function parseNameStatus(output: string): Map<string, ChangedFile> {
	const files = new Map<string, ChangedFile>();
	for (const line of output.split(/\r?\n/)) {
		if (!line) {
			continue;
		}
		const parts = line.split('\t');
		if (parts.length < 2) {
			continue;
		}
		const status = parts[0].trim();
		const isRenameOrCopy = /^[RC]/.test(status);
		const oldPath = isRenameOrCopy && parts.length >= 3 ? parts[1] : undefined;
		const filePath = isRenameOrCopy && parts.length >= 3 ? parts[2] : parts.slice(1).join('\t');
		const key = oldPath ? `${oldPath}\t${filePath}` : filePath;
		files.set(key, {
			status,
			path: filePath,
			oldPath,
			additions: null,
			deletions: null,
			binary: false,
		});
	}
	return files;
}

function parseNumstat(output: string): Map<string, { additions: number | null; deletions: number | null; binary: boolean; oldPath?: string; path: string }> {
	const stats = new Map<string, { additions: number | null; deletions: number | null; binary: boolean; oldPath?: string; path: string }>();
	for (const line of output.split(/\r?\n/)) {
		if (!line) {
			continue;
		}
		const parts = line.split('\t');
		if (parts.length < 3) {
			continue;
		}
		const binary = parts[0] === '-' || parts[1] === '-';
		const additions = binary ? null : Number.parseInt(parts[0], 10);
		const deletions = binary ? null : Number.parseInt(parts[1], 10);
		const rawPath = parts.slice(2).join('\t');
		const renameMatch = rawPath.match(/^(.*)\{(.*) => (.*)\}(.*)$/);
		let filePath = rawPath;
		let oldPath: string | undefined;
		if (renameMatch) {
			oldPath = `${renameMatch[1]}${renameMatch[2]}${renameMatch[4]}`;
			filePath = `${renameMatch[1]}${renameMatch[3]}${renameMatch[4]}`;
		} else if (rawPath.includes(' => ')) {
			const renameParts = rawPath.split(' => ');
			oldPath = renameParts[0];
			filePath = renameParts.slice(1).join(' => ');
		}
		const key = oldPath ? `${oldPath}\t${filePath}` : filePath;
		stats.set(key, {
			additions: Number.isFinite(additions as number) ? additions : null,
			deletions: Number.isFinite(deletions as number) ? deletions : null,
			binary,
			oldPath,
			path: filePath,
		});
	}
	return stats;
}

function mergeChangedFiles(nameStatusOutput: string, numstatOutput: string): ChangedFile[] {
	const byName = parseNameStatus(nameStatusOutput);
	const byNum = parseNumstat(numstatOutput);
	const merged: ChangedFile[] = [];

	for (const [key, file] of byName) {
		const stat = byNum.get(key) ?? byNum.get(file.path);
		if (stat) {
			file.additions = stat.additions;
			file.deletions = stat.deletions;
			file.binary = stat.binary;
			if (!file.oldPath && stat.oldPath) {
				file.oldPath = stat.oldPath;
			}
		}
		merged.push(file);
		byNum.delete(key);
		byNum.delete(file.path);
	}

	for (const [key, stat] of byNum) {
		merged.push({
			status: 'M',
			path: stat.path,
			oldPath: stat.oldPath,
			additions: stat.additions,
			deletions: stat.deletions,
			binary: stat.binary,
		});
	}

	return merged;
}

export async function readCommitDetail(repoPath: string, hash: string): Promise<CommitDetail> {
	if (!/^[0-9a-f]{7,40}$/i.test(hash)) {
		throw new UserFacingError('Invalid commit hash.');
	}

	let meta: string;
	try {
		meta = await runGit(['show', '-s', `--format=${DETAIL_FORMAT}`, hash], repoPath);
	} catch {
		throw new UserFacingError('This commit is no longer available in the repository.');
	}

	const parts = meta.replace(/^\r?\n/, '').split(FIELD);
	if (parts.length < 6) {
		throw new UserFacingError('Unable to read this commit.');
	}

	const parents = parts[1] ? parts[1].split(/\s+/).filter(Boolean) : [];
	let nameStatusOutput = '';
	let numstatOutput = '';
	try {
		if (parents.length > 1) {
			[nameStatusOutput, numstatOutput] = await Promise.all([
				runGit(['diff-tree', '--no-commit-id', '--name-status', '-r', '-M', parents[0], hash], repoPath),
				runGit(['diff-tree', '--no-commit-id', '--numstat', '-r', '-M', parents[0], hash], repoPath),
			]);
		} else {
			[nameStatusOutput, numstatOutput] = await Promise.all([
				runGit(['diff-tree', '--root', '--no-commit-id', '--name-status', '-r', '-M', hash], repoPath),
				runGit(['diff-tree', '--root', '--no-commit-id', '--numstat', '-r', '-M', hash], repoPath),
			]);
		}
	} catch {
		throw new UserFacingError('Unable to read the changed files for this commit.');
	}

	return {
		hash: parts[0],
		parents,
		author: parts[2],
		email: parts[3],
		date: parts[4],
		message: parts.slice(5).join(FIELD).replace(/\s+$/, ''),
		files: mergeChangedFiles(nameStatusOutput, numstatOutput),
	};
}

export async function readCommitFileDiff(repoPath: string, hash: string, filePath: string): Promise<string> {
	if (!/^[0-9a-f]{7,40}$/i.test(hash)) {
		throw new UserFacingError('Invalid commit hash.');
	}
	if (!filePath || filePath.includes('\0')) {
		throw new UserFacingError('Invalid file path.');
	}

	try {
		const output = await runGit([
			'show',
			'--format=',
			'--unified=3',
			'--find-renames',
			hash,
			'--',
			filePath,
		], repoPath);
		const trimmed = output.trim();
		if (!trimmed) {
			return 'No textual diff available for this file (it may be binary, empty, or unchanged in this comparison).';
		}
		return output.replace(/\r?\n$/, '');
	} catch (error) {
		if (error instanceof UserFacingError) {
			throw error;
		}
		throw new UserFacingError('Unable to read the diff for this file.');
	}
}
