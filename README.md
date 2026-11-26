# Branch Diff Review

Review the working tree against a local or remote-tracking Git branch in a dedicated side-by-side review panel.
The extension UI follows the VS Code display language. English and Simplified Chinese are included; other locales fall back to English.

## Features

- Compare the active file from the Command Palette or editor title, or a file/folder from Explorer.
- Compare a whole project by running the folder/project command from the Command Palette.
- Review folder/project differences in a dedicated panel with a changed-file list, previous/next navigation, and progress.
- Navigate between difference hunks inside the current file, separately from moving to another file.
- See working and branch versions side by side, with per-block actions to apply the branch block or keep and mark the working block reviewed.
- See basic syntax highlighting for supported file types in the review panel.
- Keep the working-tree version or explicitly adopt the selected branch version for the current file.
- Open the working file in a normal VS Code editor for full language and editing support.
- Save buffer edits from the review panel, and navigate hunks with `F7` / `Shift+F7`.
- See clear messages when there are no text differences or the review is complete.
- Keep the final diff open when the review completes; close it only when you choose to.
- Binary files are skipped in folder/project reviews.

The left side is the working tree; the right side is the selected branch. Unsaved changes in an already-open working file are included. Applying a branch block updates the working editor buffer; use **Save working changes** to persist it. Whole-file adoption saves the selected state. The extension does not check out branches or change the Git index.
Syntax highlighting is provided by Highlight.js for recognized file extensions; this lightweight rendering is not the full VS Code language service, and multiline syntax constructs may not color exactly as they do in the native editor.

The review panel keeps changed files and navigation visible beside the difference blocks. Difference-block actions are next to the corresponding side-by-side block; whole-file actions are separate. Keeping a working block does not change file contents; it marks that block reviewed for the current comparison.
When every project file has been reviewed or processed, the extension announces completion and leaves the final review panel open.

## Debug the extension

### Launch an Extension Development Host

1. Open this extension's folder in VS Code.
2. Run `npm install` once if dependencies are not installed.
3. Open **Run and Debug** (`Ctrl+Shift+D`), select **Run Branch Diff Review**, and press `F5`. The launch configuration runs `npm run compile` first and starts a separate Extension Development Host with this extension loaded.
4. In the new host window, open a Git repository to use as the test project. The easiest safe setup is a disposable repository with at least two branches and a few changed files. You can also use this project if it has suitable branches and changes.
5. In the host, run **Branch Diff Review: Compare Active File with Branch** from the Command Palette, or right-click a file/folder in Explorer. Select the comparison branch when prompted.
6. To debug, set breakpoints in `src/extension.ts`, `src/hunkDiff.ts`, or `src/reviewPanel.ts`. The original VS Code window is the extension development environment; the launched window is the Extension Development Host. Use the original window's debugger controls to step, continue, and stop.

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

For manual behavior checks, use a disposable Git repository and verify file comparison, folder/project navigation, per-block and whole-file actions, no-difference and completion messages, and binary-file skipping. See [PROJECT.md](./PROJECT.md) for the full acceptance criteria and checklist.

Git must be installed and available on `PATH`.
