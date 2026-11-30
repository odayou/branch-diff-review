## Requirements

- Visual Studio Code 1.73.0 or later.
- Git installed and available on `PATH`.

## Install

After publication, search for **Git Diff Review** in the VS Code Extensions view.

To install a locally built VSIX, use **Extensions: Install from VSIX...** in VS Code, or run:

```sh
code --install-extension git-diff-review-0.1.0.vsix
```

## Build a VSIX

Install the development dependencies and create the package:

```sh
npm ci
npm test
npm run package:vsix
```

Development, tests, and VSIX packaging were verified with Node.js v18.20.2.

The generated `.vsix` file is written to the project folder. Before publishing to the Marketplace, create a publisher account and replace the placeholder `publisher` value in `package.json` with its exact Marketplace ID. Repository and MIT license metadata are configured; verify the copyright holder in `LICENSE` is correct.

## Debug the extension

### Launch an Extension Development Host

1. Open this extension's folder in VS Code.
2. Run `npm install` once if dependencies are not installed.
3. Open **Run and Debug** (`Ctrl+Shift+D`), select **Run Git Diff Review**, and press `F5`. The launch configuration runs `npm run compile` first and starts a separate Extension Development Host with this extension loaded.
4. In the new host window, open a Git repository to use as the test project. The easiest safe setup is a disposable repository with at least two branches and a few changed files. You can also use this project if it has suitable branches and changes.
5. In the host, run **Git Diff Review: Compare Active File with Branch or Tag** from the Command Palette, or right-click a file/folder in Explorer. Select the comparison reference when prompted.
6. To debug, set breakpoints in `src/extension.ts`, `src/hunkDiff.ts`, `src/hunkNavigation.ts`, `src/reviewPanel.ts`, `src/mergeConflicts.ts`, or `src/mergeResolutionPanel.ts`. The original VS Code window is the extension development environment; the launched window is the Extension Development Host. Use the original window's debugger controls to step, continue, and stop.

The extension host's **Output** panel and **Developer: Toggle Developer Tools** are useful for runtime diagnostics. TypeScript compilation errors appear in the original window's **Problems** panel.

### Rebuild while developing

`F5` compiles once before launch. After changing code, run **Terminal: Run Task** → **npm: compile**, or start the watcher in a terminal:

```powershell
npm run watch
```

Then use **Developer: Reload Window** in the Extension Development Host to load the latest compiled extension. Stop the debug session when finished.

### Quick validation

Run the TypeScript build from the extension folder:

```powershell
npm run compile
```

Run focused tests for difference-block selection and replacement:

```powershell
npm test
```

For manual behavior checks, use a disposable Git repository and verify file comparison, folder/project navigation, per-block and whole-file actions, no-difference and completion messages, and binary-file skipping. To test conflict resolution, create a merge conflict in a text file and verify current/incoming/base choices, draft saving, explicit confirmation before staging, and that only the selected conflict file is staged.
