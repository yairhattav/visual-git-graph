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

function parseChangedFiles(output: string): ChangedFile[] {
	const files: ChangedFile[] = [];
	for (const line of output.split(/\r?\n/)) {
		if (!line) {
			continue;
		}
		const parts = line.split('\t');
		if (parts.length < 2) {
			continue;
		}
		files.push({
			status: parts[0],
			path: parts.slice(1).join(' → '),
		});
	}
	return files;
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
	let diffOutput: string;
	try {
		diffOutput = parents.length > 1
			? await runGit(['diff-tree', '--no-commit-id', '--name-status', '-r', parents[0], hash], repoPath)
			: await runGit(['diff-tree', '--root', '--no-commit-id', '--name-status', '-r', hash], repoPath);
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
		files: parseChangedFiles(diffOutput),
	};
}
