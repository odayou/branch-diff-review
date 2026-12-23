# Git Diff Review Changelog

## 0.1.7

- Show the editor-title compare action only when the active Git file has uncommitted changes.
- Fix the editor-title compare action not appearing for changed files by reading file URIs from the Git extension API correctly.
- Confirm file status directly with Git and display the editor-title action as a toolbar button.

## 0.1.6

- Allow selecting a different branch or tag directly from the review panel.
- Keep the review scope and working-tree contents when changing targets, and reset progress for the new comparison.
- Keep the panel open and show an explicit empty state when the selected target has no text-file differences.

## 0.1.5

- Refresh comparisons against the latest commit of the selected branch or tag, including after fetching remote-tracking refs.
- Re-evaluate review progress when the selected reference moves, without carrying forward whole-file completion for the previous commit.
- Show the review panel with a loading state before scanning project files or reading the initial file contents.
- Open the review panel with a localized loading state before project scanning or initial file reads complete.

## 0.1.4

- Add manual refresh for the active review from the panel or Command Palette.
- Rescan the original file/folder/project scope against the selected reference, including dirty open documents, while preserving progress for files that remain in scope.
- Keep automatic refresh for edits in the currently open review file.
- Clarify that the empty reference-side position marks content added in the current workspace.

## 0.1.2

- Continue previous/next difference navigation across files, landing on the adjacent file's nearest difference.
- Skip files with no remaining difference blocks during cross-file navigation and report project boundaries.
- Improve light/dark theme fallback colors for added and removed lines.
- Keep current-workspace additions green and reference-only lines red, including insertion/deletion markers.
- Pin the current-workspace and comparison-reference labels while scrolling long diffs.

## 0.1.0

- Compare working-tree files with local/remote-tracking branches and Git tags.
- Review file, folder, and project changes in a side-by-side panel.
- Apply or keep individual difference blocks, track review progress, and resume the last review.
- Add file-list context actions for copying paths, opening files, and revealing containing folders.
- Add a dedicated merge-conflict panel with per-conflict choices, editable output, and explicit save-and-stage confirmation.
- Default Command Palette project comparisons to the whole active workspace folder or Git repository, not the active file's containing directory.
- Color changes by current-workspace add/remove semantics and keep the workspace/reference labels pinned while scrolling.
- Include English and Simplified Chinese localization.
