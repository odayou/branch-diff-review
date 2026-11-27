# Project Charter: Git Diff Review

## Purpose

Provide a fast, discoverable way to review differences between the working tree and the same paths at a selected Git branch or tag, for one file, a folder, or an entire repository. Also provide a purpose-built panel for resolving text merge conflicts without forcing users into VS Code's default merge interface.

## Product and UX standards

Use the familiar, efficient review flow found in mature IDEs such as WebStorm as a quality bar. Prefer VS Code-native interactions when they meet the UX goal, but do not rule out a purpose-built interface when it materially improves review speed, clarity, or control:

- **IDEA-inspired review flow:** treat IntelliJ IDEA/WebStorm's diff and merge experience as the product benchmark. Reproduce useful interaction patterns in an original implementation; functional parity is more important than forcing every interaction into an existing VS Code surface.
- **Low-friction entry points:** expose comparisons from the Command Palette, editor title, and Explorer context menus.
- **Configurable shortcuts:** keep contextual entry points enabled by default, but allow users to hide Explorer and editor-title actions independently; keep Command Palette commands available.
- **Clear scope and direction:** identify the selected branch or tag and make the left (working tree) versus right (reference) sides explicit.
- **Follow VS Code language:** localize the extension manifest and runtime UI using VS Code's current display locale; keep English as the fallback and include Simplified Chinese.
- **Continuous review:** folder/project comparisons keep changed files in one session, show position/progress, and provide previous/next navigation and a changed-file picker.
- **Useful file actions:** the changed-file list offers path copying, editor opening, and file-manager reveal through a contextual menu rather than adding persistent toolbar clutter.
- **Two-level navigation:** provide separate controls for moving between difference hunks in the current file and moving between files in the project session.
- **Granular and whole-file decisions:** prefer actions to adopt one difference block at a time, and retain separate explicit actions to adopt the entire working-tree or branch version. Explain when an action writes or removes a file.
- **Merge conflict resolution:** expose a dedicated command and Source Control conflict-file action. Show the current, incoming, and optional base versions with per-block choices and an editable full-file result; only an explicit confirmation may save and `git add` that file.
- **Readable code review:** syntax-highlight common recognized file types in the custom panel, while keeping native VS Code editor access for full language support.
- **Visible review state:** choosing the working-tree block keeps its content and marks that block reviewed for the current comparison; applying a branch block changes only that block in the working file.
- **No silent endings:** report when there are no text differences, when binary files are skipped, and when all files in a review session have been processed.
- **Preserve review context:** completion must not close the final diff; leave it open until the user chooses to close or navigate away.
- **Recoverable review:** persist only the workspace root, branch/commit, changed paths, completed paths, current position, and compact hunk fingerprints; offer an explicit resume command.
- **Safe by default:** never check out a branch or alter unrelated files. Branch review writes only after explicit adopt actions; merge resolution stages only the selected conflict file after explicit confirmation.
- **Actionable failures:** report Git, repository, missing-path, and write errors with enough context for the user to recover.

Choose UI per workflow. Native VS Code editors and commands are the default where they preserve editor capabilities and feel natural. A custom interface is appropriate when native APIs cannot provide an important interaction, provided its usability gain justifies the engineering and maintenance cost.

## UI implementation options

| Option | Effort | Usability | Main risks |
| --- | --- | --- | --- |
| Native diff editor with title-bar commands and Quick Picks | Low | Familiar editor, but block actions require a separate picker and are less discoverable than inline controls | Native diff editor exposes limited extension hooks for custom per-hunk controls |
| Native diff editor with CodeLens or another in-editor per-hunk affordance | Medium | Could provide direct block actions while retaining native rendering and editor features | Must prototype in the Extension Development Host; placement, visibility, and behavior inside both diff panes may be constrained by VS Code APIs |
| Dedicated Webview review surface | High | Maximum control over IDEA-like inline block actions, file list, progress, and keyboard flow | Must own diff rendering, accessibility, theme integration, large-file performance, state synchronization, and Webview security (CSP, escaped content, validated messages) |

### Selected direction

Use a dedicated Webview review panel now. The user has found the native diff plus Quick Pick flow uncomfortable and prefers a purpose-built interface over another native-API prototype. The panel owns changed-file navigation, side-by-side hunk presentation, review progress, and per-hunk/whole-file actions. Keep an **Open working file in editor** action so native VS Code editing and language features remain available when needed.

## Supported behavior

- Resolve Git's unmerged text files in a dedicated webview entered from the Command Palette or a conflicted Source Control resource.
- Read merge base/current/incoming blobs from index stages 1/2/3, parse standard conflict marker blocks, allow side selection or editing the complete result, and explicitly confirm before saving and staging only that file.
- Keep unresolved markers out of the stage action; leave binary conflict resolution to VS Code or another tool.
- Compare an open or Explorer-selected file with that path on a local or remote-tracking branch, or at a Git tag.
- Compare a selected folder, or the workspace root from the Command Palette, as a sequential review session.
- Include tracked differences and untracked, non-ignored files in folder/project review; skip binary files.
- Navigate through changed files, jump to a file, and see the current position.
- Copy a changed file's relative/absolute path, open it in an editor, or open its containing folder from the file-list context menu.
- Navigate between individual difference hunks within the currently open file.
- Keep the working-tree version or adopt the selected branch version for the current file.
- Apply an individual difference block from either side without replacing unrelated parts of the file; keep whole-file adoption as a separate operation.
- Selecting the working-tree side marks the selected block reviewed without changing the working file; selecting the branch side applies only that block to the working file.
- Keep unsaved changes in an already-open working file visible in the diff.
- Report no-difference and completion states explicitly.

## Out of scope

- Comparing unrelated paths, arbitrary commits, or other worktrees.
- Checking out branches or making changes without an explicit adopt action.
- Binary diff or binary file adoption.
- Merging both versions in one automatically resolved result.

## Technical approach

Use the Git CLI with argument arrays (no shell interpolation) to discover refs and read branch content. The review Webview presents hunk data derived from Git and sends validated actions to the extension host; the extension host remains responsible for file access and edits. Use Highlight.js for lightweight syntax colors rather than embedding Monaco or duplicating VS Code's editor. Highlight.js escapes source text; the Webview copies only text nodes and span classes into the DOM. Keep a restrictive Content Security Policy and validate every Webview message. Persist only one compact review snapshot per workspace: overwrite it as progress changes, never persist source contents, prune obsolete hunk fingerprints, and validate restored paths and indices. Diff calculation uses temporary source copies that are removed in a `finally` block. Limit highlighting and initially rendered long hunks to keep large reviews responsive; re-open a completed file if edits introduce unreviewed differences. Do not modify the Git index or switch branches.

## Acceptance criteria

- A user can start a file comparison from the Command Palette, Explorer, or editor title.
- A user can start a folder/project comparison, select a branch or tag once, and review its text-file differences sequentially. Without an explicit Explorer selection, the command defaults to the active editor's workspace folder, the first workspace folder, or (when no workspace is open) the active file's Git repository root.
- The last review can be resumed after panel closure or VS Code reload without persisting file contents.
- Commands, review-panel labels, status messages, and errors use the VS Code display language, with English fallback.
- The dedicated review panel presents a changed-file list, side-by-side difference blocks, progress, and explicit actions without requiring a Quick Pick for each block.
- The review exposes previous/next navigation, a changed-file picker, and a visible position indicator.
- The review supports keyboard navigation between hunks and files and an explicit save action for buffer edits.
- In-file hunk navigation is distinct from previous/next file navigation.
- Per-hunk adoption changes only the selected difference block; whole-file adoption remains clearly labeled and separate.
- Difference-block replacements preserve unrelated lines and the file's line-ending style.
- The user can explicitly keep the working-tree version or adopt the branch version for the current file.
- Large diffs remain responsive: highlighting is skipped beyond 400 displayed lines or 40,000 characters, and hunks exceeding 400 rendered lines can be expanded.
- If edits introduce new unreviewed hunks in a previously processed file, that file returns to the review queue.
- Pure insertions/deletions show an explicit location marker on the side without changed lines.
- The user receives a clear message when no text differences exist and when all files have been reviewed/processed.
- The final project diff remains open after completion.
- The user can open the working file in a normal VS Code editor for full language/editor support.
- Binary files are not opened as text diffs, and operational failures are surfaced rather than silently ignored.
- `npm run compile` succeeds before a change is considered ready.

## Manual verification checklist

Use a disposable Git repository with two branches and verify:

1. A changed text file opens with working tree on the left and selected branch or tag on the right.
2. Select both a lightweight tag and an annotated tag and verify each compares against its target commit.
3. Folder and project comparisons include multiple changed files and untracked, non-ignored text files.
4. Previous/next, changed-file selection, position display, and completion messages work.
5. Adopting one difference block leaves unrelated content unchanged; whole-file adoption produces that side's complete file state. Verify added/deleted files carefully.
6. Resolve blocks, close/reload the panel, and resume; verify the file position and review progress return without restoring source contents.
7. Edit a previously processed file to introduce a new difference and verify it becomes unprocessed again.
8. Check pure insertion/deletion markers and large-diff highlighting/truncation thresholds.
9. Binary files are skipped with a useful notice; no-difference scopes get an explicit message.
10. Git-unavailable, non-repository, and failed-write cases show actionable errors.
