# Visual Git Graph

An open-source Visual Studio Code extension for exploring Git history as an interactive graph in either a full editor tab or a Side Bar view.

## Overview

Visual Git Graph reads the active repository's Git history and renders it in a theme-aware Webview.

- **Two views:** Open the full graph in an editor tab with **Visual Git Graph: Open Graph**, or use the compact graph in the **Visual Git Graph** Side Bar view (`Commit Graph`). The Side Bar includes an **Open in editor** button.
- **Commit graph:** Branch/merge lanes and commit nodes; click a parent hash to navigate to that commit.
- **Branch/HEAD badges:** Commits show `HEAD`, local branch, remote, and tag badges; the header shows the active repository/project.
- **Commit details:** Click a commit to view its full hash, parents, author, date, message, and changed files.
- **Changed files and diffs:** Files show status (`A`, `M`, `D`, `R`) plus `+added / -deleted` counts; click a file to inspect its diff inline.
- **Search, filtering, and navigation:** Search by message, author, or hash; filter by branch/tag; jump to `HEAD`.
- **Copy commit hash:** The details panel has a copy icon that copies the full commit hash and shows a `Copied` confirmation.
- **Refresh and themes:** Reload the graph on demand; VS Code theme variables (`--vscode-*`) keep it readable in light and dark themes.

## Prerequisites

- [Visual Studio Code](https://code.visualstudio.com/) 1.148 or newer (`engines.vscode` is `^1.148.0`)
- [Node.js](https://nodejs.org/) and npm
- [Git](https://git-scm.com/) available in your `PATH`

Clone the repository once:

```bash
git clone https://github.com/yairhattav/visual-git-graph.git
cd visual-git-graph
```

Then choose one of the two options below.

## Option A — Permanent installation in VS Code

Use this option to make the extension available in every VS Code window and across any opened project, without `F5`.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Build the extension with the production build script from `package.json`:

   ```bash
   npm run package
   ```

   This runs type checking, linting, and the production esbuild bundle. (`npm run compile` is the development build; `vsce` also runs `npm run package` automatically through the `vscode:prepublish` script.)

3. Package a `.vsix`:

   ```bash
   npx @vscode/vsce package
   ```

   The installer is written to the project root as `visual-git-graph-0.0.1.vsix` unless you pass `-o` / `--out` to choose another name, for example:

   ```bash
   npx @vscode/vsce package -o visual-git-graph.vsix
   ```

   `@vscode/vsce` is a devDependency, so `npx` uses the local copy. The manifest's `engines.vscode` is `^1.148.0`, so the package supports VS Code `1.148.0` and newer releases. `npm run package:vsix` is a shortcut that builds and runs `vsce package --out visual-git-graph.vsix`.

4. Install the generated `.vsix` permanently:

   - In VS Code, open the **Extensions** view (`Ctrl+Shift+X` / `Cmd+Shift+X`), click `...`, select **Install from VSIX...**, and choose the `.vsix` from the project root.
   - Or install from a terminal:

     ```bash
     code --install-extension visual-git-graph-0.0.1.vsix
     ```

Reload VS Code if prompted. The extension is then available on any folder or project containing a Git repository; open it via the Side Bar view or the Command Palette as described in [Opening the graph](#opening-the-graph).

## Option B — Run from source in VS Code (`F5`)

Use this option to develop or test changes directly from the cloned source.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Compile with the project's script from `package.json`:

   ```bash
   npm run compile
   ```

   This type-checks, lints, and creates the esbuild bundle. Use `npm run watch` for continuous rebuilds during development.

3. Open the `visual-git-graph` folder in VS Code and press `F5` (or run **Run and Debug: Run Extension**).

4. VS Code launches an **Extension Development Host** window with the extension loaded. Open a folder containing a Git repository in that window and use the extension as described below.

This development window is temporary; the extension is not installed permanently and is unavailable outside the `F5` session.

## Opening the graph

In a normal VS Code window with the extension installed, or in the `F5` Extension Development Host:

- Click the **Visual Git Graph** icon in the Activity Bar and use the **Commit Graph** Side Bar view. The view includes an **Open in editor** button for the full tab view.
- Or open the Command Palette (`F1` / `Ctrl+Shift+P`, or `Cmd+Shift+P` on macOS) and run:

  ```text
  Visual Git Graph: Open Graph
  ```

The graph loads for the active workspace repository. With no workspace, no Git repository, or no commits yet, the view shows a clear status message instead of a blank screen.

## Development

Useful scripts:

```bash
npm run compile       # Type-check, lint, and development build
npm run watch         # Watch TypeScript/esbuild during development
npm run package       # Type-check, lint, and production build
npm run package:vsix  # Production build + .vsix package
npm run check-types   # TypeScript type check only
npm run lint          # ESLint
npm test              # Compile tests + build + lint + run extension tests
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
