# Git Diff Review

English | [中文](https://github.com/odayou/branch-diff-review/blob/master/README_zh.md) | [![zread](https://img.shields.io/badge/Ask_Zread-_.svg?style=for-the-badge&color=00b0aa&labelColor=000000&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAxNiAxNiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTQuOTYxNTYgMS42MDAxSDIuMjQxNTZDMS44ODgxIDEuNjAwMSAxLjYwMTU2IDEuODg2NjQgMS42MDE1NiAyLjI0MDFWNC45NjAxQzEuNjAxNTYgNS4zMTM1NiAxLjg4ODEgNS42MDAxIDIuMjQxNTYgNS42MDAxSDQuOTYxNTZDNS4zMTUwMiA1LjYwMDEgNS42MDE1NiA1LjMxMzU2IDUuNjAxNTYgNC45NjAxVjIuMjQwMUM1LjYwMTU2IDEuODg2NjQgNS4zMTUwMiAxLjYwMDEgNC45NjE1NiAxLjYwMDFaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00Ljk2MTU2IDEwLjM5OTlIMi4yNDE1NkMxLjg4ODEgMTAuMzk5OSAxLjYwMTU2IDEwLjY4NjQgMS42MDE1NiAxMS4wMzk5VjEzLjc1OTlDMS42MDE1NiAxNC4xMTM0IDEuODg4MSAxNC4zOTk5IDIuMjQxNTYgMTQuMzk5OUg0Ljk2MTU2QzUuMzE1MDIgMTQuMzk5OSA1LjYwMTU2IDE0LjExMzQgNS42MDE1NiAxMy43NTk5VjExLjAzOTlDNS42MDE1NiAxMC42ODY0IDUuMzE1MDIgMTAuMzk5OSA0Ljk2MTU2IDEwLjM5OTlaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik0xMy43NTg0IDEuNjAwMUgxMS4wMzg0QzEwLjY4NSAxLjYwMDEgMTAuMzk4NCAxLjg4NjY0IDEwLjM5ODQgMi4yNDAxVjQuOTYwMUMxMC4zOTg0IDUuMzEzNTYgMTAuNjg1IDUuNjAwMSAxMS4wMzg0IDUuNjAwMUgxMy43NTg0QzE0LjExMTkgNS42MDAxIDE0LjM5ODQgNS4zMTM1NiAxNC4zOTg0IDQuOTYwMVYyLjI0MDFDMTQuMzk4NCAxLjg4NjY0IDE0LjExMTkgMS42MDAxIDEzLjc1ODQgMS42MDAxWiIgZmlsbD0iI2ZmZiIvPgo8cGF0aCBkPSJNNCAxMkwxMiA0TDQgMTJaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00IDEyTDEyIDQiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIxLjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K&logoColor=ffffff)](https://zread.ai/odayou/branch-diff-review)

Review working-tree changes against a local or remote-tracking Git branch, or a Git tag, in a dedicated side-by-side panel. If you are used to IntelliJ IDEA's diff and merge workflow, this extension brings a similar, focused review experience to VS Code.

## Why install it

- **Review diffs the way you think.** Compare working and branch versions side by side, then apply a branch block or keep your own block per hunk instead of editing raw patches.
- **Handle a whole branch, not just one file.** Pick a branch or tag as the baseline, then review a single file, a folder, or the whole project with a changed-file list, filters, and progress.
- **Resolve text merge conflicts with confidence.** See current, incoming, and optional base text for each conflict, choose a side or both, edit the result, and stage only the file you resolved after explicit confirmation.
- **Stay in flow.** Resume the last review after a reload, navigate files and hunks with commands or `F7` / `Shift+F7`, and keep the final diff open until you decide to close it.

## Quick start

1. Run **Git Diff Review: Compare Active File with Branch or Tag**, or use the editor-title / Explorer context action.
2. For a whole project, run **Git Diff Review: Compare Folder or Project with Branch or Tag**.
3. In the review panel, use the actions next to each block to apply the branch version or keep and mark your working block reviewed. Use `F7` / `Shift+F7` to jump between hunks.
4. When Git reports text conflicts, run **Git Diff Review: Resolve Merge Conflicts** from the Command Palette, or use a conflicted file's Source Control context menu.
5. After closing the panel or reloading VS Code, run **Git Diff Review: Resume Last Review** to pick up where you left off.

## Resolve Merge Conflicts

When Git reports unresolved text conflicts, this extension opens a panel that lists unresolved files and shows each conflict's current (`ours`), incoming (`theirs`), and—when available—base (`base`) sections. Choose current, incoming, both, or base for a block, then edit the full result directly in the panel. This is an alternative resolution flow; it does not forcibly intercept normal editor opening.

Use **Save Draft** to write the result to the working file without staging it. Once all conflict markers are removed, **Save and Stage Resolved File** asks for confirmation, saves the result, and runs `git add` only for that file. Other conflicted files remain untouched. Binary merge conflicts are not supported; use VS Code or another tool for those.

## Notes

- In branch/tag review, the left side is the working tree and the right side is the selected reference. Unsaved changes in an already-open working file are included. Applying a branch block updates the working editor buffer; use **Save working changes** to persist it. Whole-file adoption saves the selected state. Branch/tag review does not check out branches or change the Git index.
- Resume state stores one last-review snapshot per workspace, overwritten as progress changes. It contains repository/branch identifiers, file paths, progress, and compact difference fingerprints, but no source contents; fingerprints for obsolete hunks are pruned.
- Diff calculation uses short-lived temporary copies in the operating system's temp directory, which are removed when the calculation finishes.
- Syntax highlighting is provided by Highlight.js for recognized file extensions; this lightweight rendering is not the full VS Code language service, and multiline syntax constructs may not color exactly as they do in the native editor.
- For responsiveness, syntax highlighting is skipped when a file's visible differences exceed 400 lines or 40,000 characters. Difference sides over 400 rendered lines are initially truncated and can be expanded.
- Explorer context-menu actions and the editor-title compare action are enabled by default and can be hidden independently with `gitDiffReview.showExplorerContextMenu` and `gitDiffReview.showEditorTitleAction`. Command Palette commands remain available.
- Binary files are skipped in folder/project reviews.

## Detailed features

- Compare the active file from the Command Palette or editor title, or a file/folder from Explorer.
- Resolve text merge conflicts from **Git Diff Review: Resolve Merge Conflicts** or the conflicted file's Source Control context menu.
- Compare the current, incoming, and optional base text for each conflict block, choose a side or both, and edit the full result in the panel.
- Save a draft to the working file without staging, or explicitly confirm **Save and Stage Resolved File** to run `git add` for that file; conflict markers must be removed first. Binary conflicts are not supported.
- Compare a whole project by running the folder/project command from the Command Palette. It defaults to the active editor's workspace folder, or the first workspace folder if no editor is active; without an open workspace, it uses the active file's Git repository root. Explorer actions continue to use the selected folder.
- Choose either a branch or tag as the comparison baseline; annotated tags are resolved to their target commit.
- Click **Change target** beside the pinned comparison reference in the review panel to choose another branch or tag; the scope and working-tree contents stay in place, while review progress is reset for the new target.
- Resume the last review in the workspace from **Git Diff Review: Resume Last Review** after closing the panel or reloading VS Code.
- Refresh the current file/folder/project review on demand with the panel button or **Git Diff Review: Refresh Review**; edits to the open file continue to refresh automatically.
- Review folder/project differences in a dedicated panel with a changed-file list, previous/next navigation, and progress.
- Show the review panel immediately after selecting a branch or tag, with a loading state while project files are scanned and the first diff is prepared.
- Filter large changed-file lists; very large diffs use plain text and long blocks can be expanded on demand to keep the panel responsive.
- Right-click a changed file to copy its relative or absolute path, open it in an editor, or reveal it in the file manager.
- Navigate between difference hunks across the project; crossing a file boundary opens the next file at its first difference (or the previous file at its last difference).
- See working and branch versions side by side, with per-block actions to apply the branch block or keep and mark the working block reviewed.
- Use green for additions in the current workspace and red for removals relative to the selected branch or tag; pinned side labels remain visible while scrolling long files.
- See explicit insertion and deletion markers when one side has no lines at the change location.
- See basic syntax highlighting for supported file types in the review panel.
- Keep the working-tree version or explicitly adopt the selected branch version for the current file.
- Open the working file in a normal VS Code editor for full language and editing support.
- Save buffer edits from the review panel, and navigate hunks with `F7` / `Shift+F7`.
- See clear messages when there are no text differences or the review is complete.
- If edits introduce new differences in a processed file, that file returns to the review queue.
- Refresh the project file list manually after adding, deleting, or staging files; unchanged review progress is retained and newly changed files, including dirty open documents, are added. Refresh also resolves the selected branch or tag again, so it picks up newly fetched commits.
- Keep the final diff open when the review completes; close it only when you choose to.
- The review panel keeps changed files and navigation visible beside the difference blocks. Difference-block actions are next to the corresponding side-by-side block; whole-file actions are separate. Keeping a working block does not change file contents; it marks that block reviewed for the current comparison.
- When every project file has been reviewed or processed, the extension announces completion and leaves the final review panel open.

## License

This project is distributed under the MIT License. See [LICENSE](./LICENSE).

## Development

See [DEVELOP.md](./DEVELOP.md).

---

## 中文文档

在专用的并排审查面板中，将工作区与本地或远程跟踪 Git 分支、或 Git 标签进行比较。如果你习惯 IntelliJ IDEA 的 diff / merge 工作流，这个插件会把类似、专注的审查体验带到 VS Code。

## 为什么推荐

- **按你的思路审查差异。** 并排查看工作区与分支版本，对每个差异块应用分支版本，或保留你自己的版本，而不是直接改原始补丁。
- **处理整个分支，而不只是单个文件。** 选择分支或标签作为基准，可以审查单个文件、文件夹或整个项目，并配有变更文件列表、过滤和进度。
- **更安心地解决文本合并冲突。** 每个冲突展示当前、传入以及可选的基准文本；选择一侧或两者，编辑结果，并在明确确认后只暂存你解决的文件。
- **保持工作流不中断。** 重载后恢复上次审查，用命令或 `F7` / `Shift+F7` 在文件和差异块间跳转，最终差异会保持打开直到你主动关闭。

## 快速开始

1. 运行 **Git Diff Review: Compare Active File with Branch or Tag**，或使用编辑器标题 / 资源管理器右键操作。
2. 审查整个项目时，运行 **Git Diff Review: Compare Folder or Project with Branch or Tag**。
3. 在审查面板中，使用每个差异块旁的操作应用分支版本，或保留工作区块并标记为已审查；用 `F7` / `Shift+F7` 在差异块间跳转。
4. Git 报告文本冲突时，从命令面板运行 **Git Diff Review: Resolve Merge Conflicts**，或使用冲突文件的源代码管理右键菜单。
5. 关闭面板或重新加载 VS Code 后，运行 **Git Diff Review: Resume Last Review** 继续上次审查。

## 解决合并冲突

当 Git 报告未解决文本冲突时，插件会打开面板列出未解决文件，并显示每个冲突的当前（`ours`）、传入（`theirs`）以及（如有）基准（`base`）部分。为某个块选择当前、传入、两者或基准版本，然后直接在面板中编辑完整结果。这是另一种解决流程，不会强行拦截正常打开文件。

使用 **Save Draft** 可将结果写入工作文件而不暂存。移除所有冲突标记后，**Save and Stage Resolved File** 会先请求确认，保存结果，并仅对该文件执行 `git add`。其他冲突文件不受影响。不支持二进制合并冲突；这类冲突请使用 VS Code 或其他工具处理。

## 注意事项

- 分支/标签审查面板左侧为工作区，右侧为所选引用。已打开工作文件中未保存的更改也会包含在内。应用分支块会更新工作编辑器缓冲区；使用 **Save working changes** 可将其持久化。整文件采用会保存所选状态。分支/标签审查不会检出分支，也不会更改 Git 索引。
- 恢复状态为每个工作区保存一份上次审查快照，并随进度更新而覆盖。其中包含仓库/分支标识、文件路径、进度和紧凑的差异指纹，但不包含源文件内容；已失效差异块的指纹会被清理。
- 差异计算使用操作系统临时目录中的短期临时副本，计算完成后即删除。
- 语法高亮由 Highlight.js 针对可识别的扩展名提供；这种轻量渲染并非完整的 VS Code 语言服务，多行语法结构着色可能与原生编辑器不完全一致。
- 为保证响应速度，当文件可见差异超过 400 行或 40,000 字符时会跳过语法高亮。超过 400 渲染行的差异两侧会先截断，可按需展开。
- 资源管理器右键菜单操作和编辑器标题比较操作默认启用，可分别通过 `gitDiffReview.showExplorerContextMenu` 和 `gitDiffReview.showEditorTitleAction` 隐藏。命令面板中的命令始终可用。
- 文件夹/项目审查会跳过二进制文件。

## 详细功能

- 从命令面板或编辑器标题比较当前活动文件，或从资源管理器比较文件/文件夹。
- 通过 **Git Diff Review: Resolve Merge Conflicts**，或从冲突文件的源代码管理右键菜单，解决文本合并冲突。
- 对每个冲突块比较当前（`ours`）、传入（`theirs`）以及可选的基准（`base`）文本；选择一侧、两侧或基准版本，并在面板中直接编辑完整结果。
- 可将草稿保存到工作文件而不暂存，或明确确认 **Save and Stage Resolved File**，对该文件执行 `git add`；必须先移除冲突标记。不支持二进制冲突。
- 从命令面板运行文件夹/项目命令可比较整个项目。默认使用当前活动编辑器的工作区文件夹；若没有活动编辑器，则使用第一个工作区文件夹；未打开工作区时，使用活动文件所在的 Git 仓库根目录。资源管理器中的操作始终使用所选文件夹。
- 可选择分支或标签作为比较基准；附注标签会解析到其目标提交。
- 关闭面板或重新加载 VS Code 后，可通过 **Git Diff Review: Resume Last Review** 恢复工作区中上一次的审查。
- 在专用面板中审查文件夹/项目差异，包含变更文件列表、上一个/下一个导航和进度显示。
- 可过滤大型变更文件列表；超大差异使用纯文本显示，长块可按需展开，以保持面板响应速度。
- 右键变更文件可复制相对或绝对路径、在编辑器中打开，或在文件管理器中显示。
- 跨项目在差异块之间导航；跨越文件边界时，会在下一个文件的首个差异处（或上一个文件的最后一个差异处）打开。
- 并排查看工作区版本与分支版本，通过每个差异块的操作应用分支块，或保留工作区块并标记为已审查。
- 当前工作区中的新增内容用绿色表示，相对于所选分支或标签的删除内容用红色表示；滚动长文件时，固定的侧边标签保持可见。
- 当某一侧在变更位置没有内容时，会显示明确的插入/删除标记。
- 审查面板对受支持的文件类型提供基础语法高亮。
- 保留工作区版本，或明确采用所选分支版本作为当前文件。
- 在正常 VS Code 编辑器中打开工作文件，获得完整的语言和编辑支持。
- 在审查面板中保存缓冲区编辑，并用 `F7` / `Shift+F7` 在差异块之间导航。
- 无文本差异或审查完成时显示明确提示。
- 如果编辑在处理过的文件中引入新差异，该文件会重新回到审查队列。
- 审查完成后保持最终差异打开，仅在你选择时关闭。
- 审查面板将变更文件和导航与差异块并排显示。差异块操作位于对应侧块旁边，整文件操作单独放置。保留工作区块不会改变文件内容；它只是在当前比较中将该块标记为已审查。
- 当项目中所有文件都已审查或处理，插件会提示完成，并保持最终审查面板打开。

## 许可证

本项目基于 MIT 许可证发布。详见 [LICENSE](./LICENSE)。

## 开发

详见 [DEVELOP.md](./DEVELOP.md)。
