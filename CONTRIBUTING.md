# Contributing to Visual Git Graph

Thanks for helping improve Visual Git Graph. This project is an open-source VS Code extension, and contributions of all sizes are welcome, including bug reports, documentation fixes, tests, and code changes.

## Code of Conduct

By participating in this project, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Be respectful and constructive in issues, pull requests, reviews, and discussions.

## Reporting Issues

- Search existing issues before opening a new one.
- Include your VS Code version, operating system, Node.js version, and Git version.
- Describe the steps to reproduce the problem, the expected behavior, and the actual behavior.
- Include relevant logs, error messages, or screenshots when available.

## Suggesting Features

Open a GitHub issue describing the problem the feature solves and the proposed behavior. For larger changes, discuss the approach in an issue before starting implementation so effort is not duplicated.

## Development Workflow

1. Fork the repository and clone your fork.
2. Install dependencies with `npm install`.
3. Build with `npm run compile`, or run `npm run watch` while developing.
4. Press `F5` in VS Code to launch the Extension Development Host. See the [README](README.md#debugging-the-extension-f5) for debugging details.
5. Make your changes in `src/`.
6. Run the checks before submitting:

   ```bash
   npm run check-types
   npm run lint
   npm test
   ```

7. Add or update tests in `src/test/` when changing behavior.

## Pull Requests

- Keep each pull request focused on a single change or closely related set of changes.
- Use a clear title and describe what changed, why it changed, and how you tested it.
- Link related issues with `Fixes #<issue>` or `Related to #<issue>` when applicable.
- Include screenshots or recordings for user-visible UI changes.
- Update documentation or the changelog when a change affects users.
- Make sure type checks, lint, and tests pass before requesting review.

Maintainers may ask for changes, suggest a different approach, or close contributions that are out of scope or do not follow these guidelines.

## Coding Guidelines

- Follow the existing TypeScript style and project structure.
- Keep changes minimal and avoid unrelated refactoring.
- Do not commit generated output such as `node_modules/`, `out/`, `dist/`, or `.vscode-test/`.
- Prefer clear, readable code over clever solutions, and leave comments only where they add useful context.

## License

By contributing, you agree that your contributions are licensed under the project's [MIT License](LICENSE).
