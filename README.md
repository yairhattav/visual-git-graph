# Visual Git Graph

An open-source Visual Studio Code extension for exploring Git history as an interactive graph in either a full editor tab or a Side Bar view.

## Overview

Visual Git Graph helps you understand a repository's history without leaving VS Code. It reads commit history from the active Git repository and shows it in a theme-aware Webview.

- **Two places to view the graph:** Open the full graph in an editor tab with **Visual Git Graph: Open Graph**, or browse the compact graph in the **Visual Git Graph** Side Bar view. The Side Bar includes an **Open in editor** action when you want the full tab view.
- **Visual commit graph:** Renders commits with branch/merge lines and commit nodes.
- **Branch/HEAD context:** Shows branch, tag, remote, and `HEAD` badges, plus the active repository/project in the header.
- **Commit details:** Click a commit to view full hash, parents, author, date, message, and changed files.
- **Diff inspection:** Changed files show status (`A`, `M`, `D`, `R`) and `+added / -deleted` stats; click a file to view its diff.
- **Navigation and filtering:** Search by message/author/hash, filter by branch/ref, jump to `HEAD`, click parent hashes, and copy a commit hash.
- **Refresh and theme support:** Reload the graph on demand and use VS Code theme variables (`--vscode-*`) for light/dark theme compatibility.

## Install and Run Locally

### Prerequisites

- [Visual Studio Code](https://code.visualstudio.com/) 1.148 or newer
- [Node.js](https://nodejs.org/) and npm
- [Git](https://git-scm.com/) available in your `PATH`

### 1. Clone and open the repository

```bash
git clone https://github.com/yairhattav/visual-git-graph.git
cd visual-git-graph
```

Open the `visual-git-graph` folder in VS Code.

### 2. Install dependencies

```bash
npm install
```

### 3. Compile the extension

```bash
npm run compile
```

This runs type checking, linting, and the esbuild bundle. For active development, you can use:

```bash
npm run watch
```

### 4. Run in VS Code (Extension Development Host)

1. Open the repository in VS Code.
2. Press `F5` (or run **Run and Debug: Run Extension**).
3. VS Code launches an **Extension Development Host** window with the extension loaded.
4. In that window, open a folder that contains a Git repository.
5. Open the graph in either of two ways:
   - Click the **Visual Git Graph** icon in the Activity Bar and use the **Commit Graph** Side Bar view. Use the **Open in editor** button in the view header (or the view title action) to switch to the full tab view.
   - Open the Command Palette (`Ctrl+Shift+P` / `F1`, or `Cmd+Shift+P` on macOS) and run:

     ```text
     Visual Git Graph: Open Graph
     ```

The graph will load for the active workspace repository. If there is no workspace, no Git repository, or no commits yet, the view shows a clear status message instead of a blank screen.

### Packaging

This repository includes a production build script:

```bash
npm run package
```

`npm run package` creates a production extension bundle; it does not create a `.vsix` installer by itself. There is currently no `vsce` packaging script in `package.json`.

## Development

Useful scripts:

```bash
npm run compile      # Type-check, lint, and build
npm run watch        # Watch TypeScript/esbuild during development
npm run check-types  # TypeScript type check only
npm run lint         # ESLint
npm test             # Compile tests + build + lint + run extension tests
```

## Testing

Run the full test flow:

```bash
npm test
```

Test files live in `src/test/` and run through `@vscode/test-cli` / `@vscode/test-electron`.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md) before opening an issue or pull request.

## License

This project is released under the [MIT License](LICENSE).
