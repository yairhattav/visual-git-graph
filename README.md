# Visual Git Graph

An open-source, interactive Git commit graph visualizer for Visual Studio Code.

Visual Git Graph makes repository history easier to understand than terminal output alone. Instead of reading a long `git log`, you can explore branches, merges, tags, and commits in a focused graph view inside VS Code.

> **Project status:** early development. The extension now provides a working interactive graph, branch/HEAD badges, commit details, and a refresh action. Filtering and deeper analysis features are still on the roadmap.

## Features and Roadmap

- Interactive commit graph with branches, tags, and merge connections
- Branch, remote, tag, and HEAD badges on each commit
- Commit details with full hash, parents, author, date, message, and changed files
- Refresh button to reload the current repository
- Planned: filtering by branch, author, date range, and commit message or hash
- Planned: visual indicators for large or unusual commits

## Requirements

- [Visual Studio Code](https://code.visualstudio.com/) 1.148 or newer
- [Node.js](https://nodejs.org/) and npm
- [Git](https://git-scm.com/) installed and available in your `PATH`

## Local Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/yairhattav/visual-git-graph.git
   cd visual-git-graph
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Build the extension:

   ```bash
   npm run compile
   ```

   For active development, use `npm run watch` to rebuild on changes.

4. Open the repository folder in VS Code.

## Debugging the Extension (F5)

1. Open the repository in VS Code and install the recommended extensions when prompted.
2. Press `F5`, or run **Debug: Start Debugging** from the Run and Debug view.
3. VS Code runs the default build task and opens a new **Extension Development Host** window with the extension loaded.
4. In that window, open the Command Palette (`Ctrl+Shift+P` on Windows/Linux, `Cmd+Shift+P` on macOS) and run **Visual Git Graph: Open Graph** to open the graph for the active workspace repository.
5. Set breakpoints in `src/extension.ts` to debug extension activation and command behavior.
6. After changing code, rerun the debug session or reload the Extension Development Host window to load the rebuilt extension.

The launch configuration and build tasks are defined in `.vscode/launch.json` and `.vscode/tasks.json`.

## Testing

Run the full check and integration test suite:

```bash
npm test
```

The `pretest` script compiles the tests, bundles the extension, and runs lint before `@vscode/test-cli` launches the tests in a VS Code instance. Test files live in `src/test/` and match `*.test.ts`.

You can also run individual checks:

```bash
npm run check-types
npm run lint
```

To run tests from the Testing view, start the `watch` task or `npm run watch-tests` first so changes compile into `out/test`.

## Contributing

Contributions are welcome. Before opening a pull request:

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow and pull request expectations.
2. Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
3. Run `npm run check-types`, `npm run lint`, and `npm test`.
4. Keep changes focused, and include tests or documentation updates when behavior changes.

Use GitHub issues for bug reports and feature proposals. For larger changes, open an issue first so the approach can be discussed.

## License

This project is released under the [MIT License](LICENSE).
