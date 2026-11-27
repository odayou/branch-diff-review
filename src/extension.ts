import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { promisify } from 'util'
import * as vscode from 'vscode'
import { dirname, extname, isAbsolute, join, relative, sep } from 'path'
import hljs from 'highlight.js'
import { DiffHunk, parseDiffHunks, replaceHunk } from './hunkDiff'
import { isStoredReviewState, StoredReviewState } from './reviewState'
import { canHighlightLines } from './reviewPresentation'
import { pruneResolvedSignatures, reconcileFileProgress } from './reviewProgress'
import { parseRevisionReferences } from './revisionReferences'
import { getReviewHtml } from './reviewPanel'

const execFileAsync = promisify(execFile)
const REVIEW_STATE_KEY = 'branchDiffReview.lastReview'
const revisionContents = new Map<string, string>()
const revisionMeta = new Map<string, RevisionMeta>()
const resolvedHunks = new Map<string, Set<string>>()
const projectSessions = new Map<string, ProjectSession>()
let reviewStateStore: vscode.Memento | undefined

interface RevisionMeta {
  status: 'M' | 'A' | 'D' | 'T'
  gitPath: string
  sessionId?: string
  branch: string
  root: string
}

interface ProjectSession {
  id: string
  root: string
  branch: string
  commit: string
  files: string[]
  index: number
  handled: Set<string>
  completed: boolean
  revisions: Map<string, string>
  panel?: vscode.WebviewPanel
  currentRevisionId?: string
  notice?: string
  noticeSeverity?: 'info' | 'error'
}

type GitCommandError = Error & {
  code?: string | number
  stderr?: string
  stdout?: string
}

async function runGit(cwd: string, args: string[]): Promise<string> {
  try {
    const result = await execFileAsync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    })
    return result.stdout
  } catch (error) {
    const gitError = error as GitCommandError
    if (gitError.code === 'ENOENT') {
      throw new Error(vscode.l10n.t('Git is not installed or is not available on PATH.'))
    }
    if (args[0] === 'diff' && args.includes('--no-index') && gitError.code === 1) {
      return gitError.stdout || ''
    }
    throw new Error(gitError.stderr?.trim() || gitError.message)
  }
}

async function calculateDiffHunks(
  root: string,
  workingContent: string,
  branchContent: string,
): Promise<DiffHunk[]> {
  const tempDirectory = await mkdtemp(join(tmpdir(), 'branch-diff-review-'))
  const workingPath = join(tempDirectory, 'working.txt')
  const branchPath = join(tempDirectory, 'branch.txt')

  try {
    await Promise.all([
      writeFile(workingPath, workingContent, 'utf8'),
      writeFile(branchPath, branchContent, 'utf8'),
    ])
    const output = await runGit(root, [
      'diff',
      '--no-index',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      '--unified=0',
      '--',
      workingPath,
      branchPath,
    ])
    return parseDiffHunks(output, workingContent, branchContent)
  } finally {
    await rm(tempDirectory, { recursive: true, force: true })
  }
}

async function getWorkingDocument(fileUri: vscode.Uri): Promise<vscode.TextDocument | undefined> {
  const openDocument = vscode.workspace.textDocuments.find(
    document => document.uri.toString() === fileUri.toString(),
  )
  if (openDocument) return openDocument

  try {
    await vscode.workspace.fs.stat(fileUri)
  } catch (error) {
    if (error instanceof vscode.FileSystemError && error.code === 'FileNotFound') return undefined
    throw error
  }
  return vscode.workspace.openTextDocument(fileUri)
}

async function getWorkingContent(fileUri: vscode.Uri): Promise<string> {
  const document = await getWorkingDocument(fileUri)
  return document?.getText() || ''
}

function highlightLines(
  lines: string[],
  language: string | undefined,
): { text: string; highlightedHtml?: string }[] {
  if (!language) return lines.map(text => ({ text }))
  return lines.map(text => ({
    text,
    highlightedHtml: hljs.highlight(text, { language, ignoreIllegals: true }).value,
  }))
}

async function persistReviewSession(session: ProjectSession): Promise<void> {
  if (!reviewStateStore) throw new Error(vscode.l10n.t('Review storage is not initialized.'))
  const resolved: Record<string, string[]> = {}
  for (const [gitPath, revisionId] of session.revisions) {
    const signatures = resolvedHunks.get(revisionId)
    if (signatures?.size) resolved[gitPath] = [...signatures]
  }
  const stored: StoredReviewState = {
    version: 2,
    root: session.root,
    branch: session.branch,
    commit: session.commit,
    files: [...session.files],
    index: session.index,
    handled: [...session.handled],
    completed: session.completed,
    resolvedHunks: resolved,
  }
  await reviewStateStore.update(REVIEW_STATE_KEY, stored)
}

async function sendReviewState(session: ProjectSession, knownHunks?: DiffHunk[]): Promise<void> {
  cancelPendingDocumentRefresh()
  const panel = session.panel
  const revisionId = session.currentRevisionId
  if (!panel || !revisionId) return

  const gitPath = session.files[session.index]
  const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
  const meta = revisionMeta.get(revisionId)
  const branchContent = revisionContents.get(revisionId) || ''
  if (!meta) throw new Error(vscode.l10n.t('Review metadata is missing. Restart the comparison.'))

  const workingDocument = await getWorkingDocument(fileUri)
  const workingContent = workingDocument?.getText() || ''
  const hunks = knownHunks || await calculateDiffHunks(session.root, workingContent, branchContent)
  const resolved = resolvedHunks.get(revisionId) || new Set<string>()
  pruneResolvedSignatures(resolved, hunks.map(hunk => hunk.signature))
  resolvedHunks.set(revisionId, resolved)
  const language = extname(gitPath).slice(1).toLowerCase()
  const highlightLanguage = hljs.getLanguage(language) ? language : undefined
  const highlightGroups: string[][] = []
  for (const hunk of hunks) {
    highlightGroups.push(
      hunk.workingBefore,
      hunk.workingLines,
      hunk.workingAfter,
      hunk.branchBefore,
      hunk.branchLines,
      hunk.branchAfter,
    )
  }
  const highlightingSkipped = Boolean(highlightLanguage && !canHighlightLines(highlightGroups))
  const activeHighlightLanguage = highlightingSkipped ? undefined : highlightLanguage
  const progressChange = reconcileFileProgress(
    gitPath,
    hunks.map(hunk => hunk.signature),
    resolved,
    session.handled,
  )
  if (progressChange === 'reopened') {
    session.completed = false
    session.notice = vscode.l10n.t('New changes were detected in {0}; the file is back in review.', gitPath)
    if (activeProjectSessionId === session.id) updateProjectStatusBar(session)
  }
  if (progressChange === 'processed') {
    await finishReviewIfComplete(session)
    if (!hunks.length && !session.completed) {
      session.notice = vscode.l10n.t('No differences remain in {0}.', gitPath)
    }
  }
  const files = session.files.map((path, index) => ({
    path,
    handled: session.handled.has(path),
    current: index === session.index,
  }))
  const resolvedCount = hunks.filter(hunk => resolved.has(hunk.signature)).length

  await panel.webview.postMessage({
    type: 'state',
    branch: session.branch,
    files,
    currentPath: gitPath,
    currentIndex: session.index,
    workingExists: Boolean(workingDocument),
    workingDirty: workingDocument?.isDirty || false,
    handledCount: session.handled.size,
    completed: session.completed,
    hunkProgress: { resolved: resolvedCount, total: hunks.length },
    notice: session.notice,
    noticeSeverity: session.noticeSeverity,
    highlightingSkipped,
    hunks: hunks.map(hunk => ({
      ...hunk,
      workingBefore: highlightLines(hunk.workingBefore, activeHighlightLanguage),
      workingLines: highlightLines(hunk.workingLines, activeHighlightLanguage),
      workingAfter: highlightLines(hunk.workingAfter, activeHighlightLanguage),
      branchBefore: highlightLines(hunk.branchBefore, activeHighlightLanguage),
      branchLines: highlightLines(hunk.branchLines, activeHighlightLanguage),
      branchAfter: highlightLines(hunk.branchAfter, activeHighlightLanguage),
      resolved: resolved.has(hunk.signature),
    })),
  })
  try {
    await persistReviewSession(session)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Could not save the review progress: {0}', detail))
  }
}

async function createReviewPanel(session: ProjectSession): Promise<void> {
  if (session.panel) {
    session.panel.reveal(vscode.ViewColumn.One)
    return
  }

  const panel = vscode.window.createWebviewPanel(
    'branchDiffReview.review',
    vscode.l10n.t('Branch Diff Review'),
    vscode.ViewColumn.One,
    { enableScripts: true, retainContextWhenHidden: true, enableFindWidget: true },
  )
  session.panel = panel
  let messageQueue = Promise.resolve()
  panel.webview.onDidReceiveMessage(message => {
    messageQueue = messageQueue.then(() => handleReviewMessage(session, message)).catch(error => {
      const detail = error instanceof Error ? error.message : String(error)
      void vscode.window.showErrorMessage(vscode.l10n.t('Branch Diff Review: {0}', detail))
    })
  })
  panel.onDidDispose(() => {
    session.panel = undefined
    projectSessions.delete(session.id)
    for (const revisionId of session.revisions.values()) {
      revisionContents.delete(revisionId)
      revisionMeta.delete(revisionId)
      resolvedHunks.delete(revisionId)
    }
    if (activeProjectSessionId === session.id) {
      activeProjectSessionId = undefined
      projectStatusBar?.hide()
    }
  })
  panel.webview.html = getReviewHtml(panel.webview, randomBytes(16).toString('base64'))
}

async function finishReviewIfComplete(session: ProjectSession): Promise<void> {
  if (session.handled.size < session.files.length) return
  session.completed = true
  session.notice = vscode.l10n.t(
    'All {0} files have been processed. This review remains open.',
    session.files.length,
  )
  updateProjectStatusBar(session)
}

async function processSessionHunk(
  session: ProjectSession,
  signature: string,
  action: 'applyBranch' | 'keepWorking',
): Promise<void> {
  const gitPath = session.files[session.index]
  const revisionId = session.currentRevisionId
  if (!revisionId) throw new Error(vscode.l10n.t('No file is selected in this review.'))
  const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
  const meta = revisionMeta.get(revisionId)
  const branchContent = revisionContents.get(revisionId)
  if (!meta || branchContent === undefined) {
    throw new Error(vscode.l10n.t('Review data is unavailable. Restart the comparison.'))
  }

  const document = await getWorkingDocument(fileUri)
  const workingContent = document?.getText() || ''
  const hunks = await calculateDiffHunks(session.root, workingContent, branchContent)
  const hunk = hunks.find(candidate => candidate.signature === signature)
  if (!hunk) {
    session.notice = vscode.l10n.t('That difference changed while the review was open. The view has been refreshed.')
    await sendReviewState(session)
    return
  }

  const resolved = resolvedHunks.get(revisionId) || new Set<string>()

  if (action === 'applyBranch') {
    const eol = document?.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n'
    const replacement = replaceHunk(workingContent, branchContent, hunk, eol)
    if (document) {
      const edit = new vscode.WorkspaceEdit()
      edit.replace(
        fileUri,
        new vscode.Range(document.positionAt(replacement.start), document.positionAt(replacement.end)),
        replacement.replacement,
      )
      if (!await vscode.workspace.applyEdit(edit)) {
        resolved.delete(hunk.signature)
        throw new Error(vscode.l10n.t('Could not apply the selected branch block.'))
      }
    } else {
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(dirname(fileUri.fsPath)))
      await vscode.workspace.fs.writeFile(fileUri, Buffer.from(replacement.content, 'utf8'))
    }
    if (meta.status === 'A' && replacement.content === '') {
      if (document) await document.save()
      try {
        await vscode.workspace.fs.delete(fileUri, { useTrash: false })
      } catch (error) {
        if (!(error instanceof vscode.FileSystemError && error.code === 'FileNotFound')) throw error
      }
    }
    session.notice = document
      ? vscode.l10n.t('Applied the branch block to the working file. Save the file to persist this edit.')
      : vscode.l10n.t('Applied the branch block and created the working file.')
  } else {
    session.notice = vscode.l10n.t('Kept the working block and marked it reviewed.')
  }
  resolved.add(hunk.signature)
  resolvedHunks.set(revisionId, resolved)

  const remainingHunks = action === 'keepWorking'
    ? hunks
    : await calculateDiffHunks(session.root, await getWorkingContent(fileUri), branchContent)
  if (remainingHunks.every(candidate => resolved.has(candidate.signature))) {
    session.handled.add(gitPath)
    await finishReviewIfComplete(session)
    if (!session.completed) {
      session.notice = vscode.l10n.t('All difference blocks in {0} have been processed.', gitPath)
    }
  }
  await sendReviewState(session, remainingHunks)
}

async function applyWholeFile(session: ProjectSession, side: 'working' | 'branch'): Promise<void> {
  const gitPath = session.files[session.index]
  const revisionId = session.currentRevisionId
  if (!revisionId) throw new Error(vscode.l10n.t('No file is selected in this review.'))
  const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
  const meta = revisionMeta.get(revisionId)
  const branchContent = revisionContents.get(revisionId)
  if (!meta || branchContent === undefined) {
    throw new Error(vscode.l10n.t('Review data is unavailable.'))
  }

  if (side === 'branch') {
    const confirmationMessage = meta.status === 'A'
      ? vscode.l10n.t('Adopting the branch version will delete the working-only file "{0}". Continue?', gitPath)
      : meta.status === 'D'
        ? vscode.l10n.t('Adopting the branch version will restore the missing file "{0}". Continue?', gitPath)
        : vscode.l10n.t('Adopting the branch version will replace the entire working file "{0}". Continue?', gitPath)
    const confirmation = await vscode.window.showWarningMessage(
      confirmationMessage,
      { modal: true },
      vscode.l10n.t('Adopt branch version'),
    )
    if (confirmation !== vscode.l10n.t('Adopt branch version')) {
      session.notice = vscode.l10n.t('Whole-file adoption was cancelled.')
      await sendReviewState(session)
      return
    }
  }

  if (side === 'working') {
    if (meta.status === 'D') {
      try {
        await vscode.workspace.fs.delete(fileUri, { useTrash: false })
      } catch (error) {
        if (!(error instanceof vscode.FileSystemError && error.code === 'FileNotFound')) throw error
      }
    } else {
      const document = await vscode.workspace.openTextDocument(fileUri)
      await document.save()
    }
  } else if (meta.status === 'A') {
    const document = await getWorkingDocument(fileUri)
    if (document) {
      const range = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length))
      const edit = new vscode.WorkspaceEdit()
      edit.replace(fileUri, range, '')
      if (!await vscode.workspace.applyEdit(edit)) {
        throw new Error(vscode.l10n.t('Could not remove the working-only file.'))
      }
      await document.save()
    }
    try {
      await vscode.workspace.fs.delete(fileUri, { useTrash: false })
    } catch (error) {
      if (!(error instanceof vscode.FileSystemError && error.code === 'FileNotFound')) throw error
    }
  } else if (meta.status === 'D') {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(dirname(fileUri.fsPath)))
    await vscode.workspace.fs.writeFile(fileUri, Buffer.from(branchContent, 'utf8'))
  } else {
    const document = await vscode.workspace.openTextDocument(fileUri)
    const range = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length))
    const edit = new vscode.WorkspaceEdit()
    edit.replace(fileUri, range, branchContent)
    if (!await vscode.workspace.applyEdit(edit)) {
      throw new Error(vscode.l10n.t('Could not replace the working file.'))
    }
    await document.save()
  }

  session.handled.add(gitPath)
  await finishReviewIfComplete(session)
  if (!session.completed) {
    session.notice = vscode.l10n.t('Processed {0}. Continue to the next file when ready.', gitPath)
  }
  await sendReviewState(session)
}

function getReviewFilePath(session: ProjectSession, index: unknown): string {
  if (
    typeof index !== 'number'
    || !Number.isInteger(index)
    || index < 0
    || index >= session.files.length
  ) {
    throw new Error(vscode.l10n.t('No file is selected in this review.'))
  }
  return session.files[index]
}

async function handleReviewMessage(session: ProjectSession, message: unknown): Promise<void> {
  if (!message || typeof message !== 'object' || !('type' in message) || typeof message.type !== 'string') return
  const data = message as { type: string; index?: unknown; signature?: unknown }
  try {
    session.notice = undefined
    session.noticeSeverity = undefined
    switch (data.type) {
      case 'ready':
        await sendReviewState(session)
        break
      case 'select-file':
        if (typeof data.index === 'number' && Number.isInteger(data.index)) {
          await openProjectFile(session, data.index)
        }
        break
      case 'copy-relative-path': {
        const gitPath = getReviewFilePath(session, data.index)
        const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
        await vscode.env.clipboard.writeText(relative(session.root, fileUri.fsPath))
        void vscode.window.showInformationMessage(vscode.l10n.t('Copied path to clipboard.'))
        await session.panel?.webview.postMessage({ type: 'action-complete' })
        break
      }
      case 'copy-absolute-path': {
        const gitPath = getReviewFilePath(session, data.index)
        const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
        await vscode.env.clipboard.writeText(fileUri.fsPath)
        void vscode.window.showInformationMessage(vscode.l10n.t('Copied path to clipboard.'))
        await session.panel?.webview.postMessage({ type: 'action-complete' })
        break
      }
      case 'open-file-in-editor': {
        const gitPath = getReviewFilePath(session, data.index)
        await vscode.commands.executeCommand(
          'vscode.open',
          vscode.Uri.file(join(session.root, ...gitPath.split('/'))),
          { viewColumn: vscode.ViewColumn.Beside, preview: false },
        )
        await session.panel?.webview.postMessage({ type: 'action-complete' })
        break
      }
      case 'open-containing-folder': {
        const gitPath = getReviewFilePath(session, data.index)
        await vscode.commands.executeCommand(
          'revealFileInOS',
          vscode.Uri.file(join(session.root, ...gitPath.split('/'))),
        )
        await session.panel?.webview.postMessage({ type: 'action-complete' })
        break
      }
      case 'previous-file':
        await openProjectFile(session, session.index - 1)
        break
      case 'next-file':
        if (session.completed) {
          if (session.index < session.files.length - 1) {
            await openProjectFile(session, session.index + 1)
          } else {
            session.notice = vscode.l10n.t(
              'All {0} files have been reviewed. This final comparison remains open.',
              session.files.length,
            )
            await sendReviewState(session)
          }
          break
        }
        if (session.index < session.files.length - 1) {
          await openProjectFile(session, session.index + 1)
        } else {
          const remaining = session.files.length - session.handled.size
          session.notice = remaining === 1
            ? vscode.l10n.t('End of the file list. 1 file still needs review.')
            : vscode.l10n.t('End of the file list. {0} files still need review.', remaining)
          await sendReviewState(session)
        }
        break
      case 'apply-hunk':
      case 'keep-hunk':
        if (typeof data.signature === 'string') {
          await processSessionHunk(
            session,
            data.signature,
            data.type === 'apply-hunk' ? 'applyBranch' : 'keepWorking',
          )
        }
        break
      case 'keep-file':
        await applyWholeFile(session, 'working')
        break
      case 'adopt-file':
        await applyWholeFile(session, 'branch')
        break
      case 'open-working-file':
        await vscode.commands.executeCommand(
          'vscode.open',
          vscode.Uri.file(join(session.root, ...session.files[session.index].split('/'))),
          { viewColumn: vscode.ViewColumn.Beside, preview: false },
        )
        await sendReviewState(session)
        break
      case 'save-file': {
        const document = await getWorkingDocument(
          vscode.Uri.file(join(session.root, ...session.files[session.index].split('/'))),
        )
        if (!document || !document.isDirty) {
          session.notice = vscode.l10n.t('There are no unsaved working-file edits.')
        } else if (await document.save()) {
          session.notice = vscode.l10n.t('Working-file edits saved.')
        } else {
          throw new Error(vscode.l10n.t('Could not save the working file.'))
        }
        await sendReviewState(session)
        break
      }
      default:
        return
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    session.notice = vscode.l10n.t('Error: {0}', detail)
    session.noticeSeverity = 'error'
    await sendReviewState(session)
    void vscode.window.showErrorMessage(vscode.l10n.t('Branch Diff Review: {0}', detail))
  }
}

async function selectReference(
  repositoryRoot: string,
  target: 'file' | 'project',
): Promise<{ branch: string; commit: string } | undefined> {
  const referenceOutput = await runGit(repositoryRoot, [
    'for-each-ref',
    '--format=%(refname)',
    'refs/heads',
    'refs/remotes',
    'refs/tags',
  ])
  const references = parseRevisionReferences(referenceOutput)

  if (!references.length) {
    throw new Error(vscode.l10n.t('No local or remote-tracking branches or tags were found.'))
  }

  const targetLabel = vscode.l10n.t(target)
  const selected = await vscode.window.showQuickPick(
    references.map(reference => ({
      label: reference.name,
      description: vscode.l10n.t(reference.kind),
      reference,
    })),
    {
      placeHolder: vscode.l10n.t('Select a branch or tag to compare the {0} with', targetLabel),
      matchOnDescription: true,
    },
  )
  if (!selected) return undefined

  const commit = (
    await runGit(repositoryRoot, ['rev-parse', '--verify', `${selected.reference.ref}^{commit}`])
  ).trim()
  const branch = selected.reference.kind === 'tag'
    ? vscode.l10n.t('Tag: {0}', selected.reference.name)
    : selected.reference.name
  return { branch, commit }
}

async function openProjectFile(session: ProjectSession, requestedIndex: number): Promise<void> {
  if (!session.files.length) {
    void vscode.window.showInformationMessage(
      vscode.l10n.t('Branch Diff Review: No text file differences found.'),
    )
    return
  }

  let index = requestedIndex
  if (index < 0) index = 0
  if (index >= session.files.length) index = session.files.length - 1
  session.index = index
  session.notice = undefined
  session.noticeSeverity = undefined

  const gitPath = session.files[index]
  const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
  let revisionId = session.revisions.get(gitPath)
  const existingMeta = revisionId ? revisionMeta.get(revisionId) : undefined
  const status = await getProjectFileStatus(session, gitPath, existingMeta)
  let branchContent = ''
  if (status !== 'A') {
    branchContent = revisionId && revisionContents.has(revisionId)
      ? revisionContents.get(revisionId)!
      : await runGit(session.root, ['show', `${session.commit}:${gitPath}`])
  }

  if (branchContent.includes('\0')) {
    void vscode.window.showWarningMessage(vscode.l10n.t('Skipped binary file: {0}', gitPath))
    await openProjectFile(session, index + 1)
    return
  }

  if (!revisionId) {
    revisionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    session.revisions.set(gitPath, revisionId)
  }
  revisionContents.set(revisionId, branchContent)
  revisionMeta.set(revisionId, {
    status,
    gitPath,
    sessionId: session.id,
    branch: session.branch,
    root: session.root,
  })

  session.currentRevisionId = revisionId
  activeProjectSessionId = session.id
  await createReviewPanel(session)
  await sendReviewState(session)
  updateProjectStatusBar(session)
}

let activeProjectSessionId: string | undefined
let projectStatusBar: vscode.StatusBarItem | undefined
let pendingDocumentRefresh: ReturnType<typeof setTimeout> | undefined

function cancelPendingDocumentRefresh(): void {
  if (pendingDocumentRefresh) clearTimeout(pendingDocumentRefresh)
  pendingDocumentRefresh = undefined
}

function updateProjectStatusBar(session: ProjectSession): void {
  if (!projectStatusBar) {
    projectStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100)
    projectStatusBar.command = 'branchDiffReview.openProjectChanges'
  }
  projectStatusBar.text = session.completed
    ? `$(check) ${vscode.l10n.t('Branch Diff Complete')} (${session.files.length})`
    : `$(git-compare) ${vscode.l10n.t('Branch Diff')} ${session.index + 1}/${session.files.length}`
  projectStatusBar.tooltip = session.completed
    ? vscode.l10n.t(
      'All files reviewed against {0}. Click to revisit the changes list.',
      session.branch,
    )
    : vscode.l10n.t(
      'Comparing files with {0}. Click to open the changes list.',
      session.branch,
    )
  projectStatusBar.show()
}

async function getProjectFileStatus(
  session: ProjectSession,
  gitPath: string,
  cachedMeta?: RevisionMeta,
): Promise<'M' | 'A' | 'D' | 'T'> {
  const abs = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
  let workingExists = true
  try {
    await vscode.workspace.fs.stat(abs)
  } catch (error) {
    if (error instanceof vscode.FileSystemError && error.code === 'FileNotFound') {
      workingExists = false
    } else {
      throw error
    }
  }
  const branchHasFile = cachedMeta
    ? cachedMeta.status !== 'A'
    : (await runGit(session.root, [
      '--literal-pathspecs',
      'ls-tree',
      '-r',
      '--name-only',
      session.commit,
      '--',
      gitPath,
    ]))
      .split(/\r?\n/)
      .includes(gitPath)
  return workingExists
    ? branchHasFile ? 'M' : 'A'
    : branchHasFile ? 'D' : 'A'
}

async function compareFolderWithBranch(folderUri: vscode.Uri): Promise<void> {
  if (folderUri.scheme !== 'file') {
    void vscode.window.showErrorMessage(vscode.l10n.t('Select a folder from a Git working tree.'))
    return
  }

  try {
    const stat = await vscode.workspace.fs.stat(folderUri)
    const startPath = stat.type === vscode.FileType.Directory ? folderUri.fsPath : dirname(folderUri.fsPath)
    const root = (await runGit(startPath, ['rev-parse', '--show-toplevel'])).trim()
    const selection = await selectReference(root, 'project')
    if (!selection) return

    let scopePath = relative(root, stat.type === vscode.FileType.Directory ? folderUri.fsPath : dirname(folderUri.fsPath))
    if (!scopePath || scopePath === '.') scopePath = ''

    const diffArgs = ['diff', '--name-status', '--find-renames', `${selection.commit}`, '--']
    if (scopePath) diffArgs.push(scopePath.split(sep).join('/'))
    const diffOutput = await runGit(root, diffArgs)

    const files: string[] = []
    for (const line of diffOutput.split(/\r?\n/)) {
      if (!line) continue
      const parts = line.split('\t')
      const status = parts[0]
      const gitPath = (status.startsWith('R') || status.startsWith('C') ? parts[2] : parts[1])?.trim()
      if (gitPath) files.push(gitPath)
    }

    const untrackedArgs = ['ls-files', '--others', '--exclude-standard', '--']
    if (scopePath) untrackedArgs.push(scopePath.split(sep).join('/'))
    const untracked = await runGit(root, untrackedArgs)
    for (const gitPath of untracked.split(/\r?\n/).map(path => path.trim()).filter(Boolean)) {
      if (!files.includes(gitPath)) files.push(gitPath)
    }

    const textFiles: string[] = []
    for (const gitPath of files) {
      const fileUri = vscode.Uri.file(join(root, ...gitPath.split('/')))
      try {
        const content = await vscode.workspace.fs.readFile(fileUri)
        if (content.includes(0)) continue
      } catch {
        // A deleted file has no working-copy bytes; it may still be text.
      }

      try {
        const branchContent = await runGit(root, ['show', `${selection.commit}:${gitPath}`])
        if (branchContent.includes('\0')) continue
      } catch {
        // Added files are not present on the branch.
      }
      textFiles.push(gitPath)
    }

    if (!textFiles.length) {
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Branch Diff Review: No text file differences found for this scope.'),
      )
      return
    }

    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const session: ProjectSession = {
      id: sessionId,
      root,
      branch: selection.branch,
      commit: selection.commit,
      files: textFiles,
      index: 0,
      handled: new Set<string>(),
      completed: false,
      revisions: new Map<string, string>(),
    }
    projectSessions.set(sessionId, session)
    await openProjectFile(session, 0)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Branch Diff Review: {0}', message))
  }
}

async function compareFileWithBranch(fileUri: vscode.Uri): Promise<void> {
  if (fileUri.scheme !== 'file') {
    void vscode.window.showErrorMessage(vscode.l10n.t('Select a file from a Git working tree.'))
    return
  }

  try {
    const filePath = fileUri.fsPath
    const fileStat = await vscode.workspace.fs.stat(fileUri)
    if (fileStat.type === vscode.FileType.Directory) {
      throw new Error(vscode.l10n.t('Select a file, not a folder.'))
    }

    const repositoryRoot = (await runGit(dirname(filePath), ['rev-parse', '--show-toplevel'])).trim()
    const relativePath = relative(repositoryRoot, filePath)

    if (
      !relativePath ||
      relativePath === '..' ||
      relativePath.startsWith(`..${sep}`) ||
      isAbsolute(relativePath)
    ) {
      throw new Error(vscode.l10n.t('The selected file is not inside the Git working tree.'))
    }

    const selection = await selectReference(repositoryRoot, 'file')
    if (!selection) return
    const { branch, commit } = selection
    const gitPath = relativePath.split(sep).join('/')
    try {
      await runGit(repositoryRoot, ['cat-file', '-e', `${commit}:${gitPath}`])
    } catch {
      throw new Error(vscode.l10n.t('"{0}" does not exist in reference "{1}".', gitPath, branch))
    }
    const content = await runGit(repositoryRoot, ['show', `${commit}:${gitPath}`])

    if (content.includes('\0')) {
      throw new Error(vscode.l10n.t('This file appears to be binary and cannot be shown in a text diff.'))
    }

    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const session: ProjectSession = {
      id: sessionId,
      root: repositoryRoot,
      branch,
      commit,
      files: [gitPath],
      index: 0,
      handled: new Set<string>(),
      completed: false,
      revisions: new Map<string, string>(),
    }
    projectSessions.set(sessionId, session)
    await openProjectFile(session, 0)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Branch Diff Review: {0}', message))
  }
}

async function resumeLastReview(): Promise<void> {
  const saved = reviewStateStore?.get<unknown>(REVIEW_STATE_KEY)
  if (saved === undefined) {
    void vscode.window.showInformationMessage(vscode.l10n.t('No saved review is available for this workspace.'))
    return
  }
  if (!isStoredReviewState(saved)) {
    void vscode.window.showErrorMessage(vscode.l10n.t('The saved review state is invalid and cannot be resumed.'))
    return
  }

  const activeSession = activeProjectSessionId
    ? projectSessions.get(activeProjectSessionId)
    : undefined
  if (activeSession?.panel) {
    activeSession.panel.reveal(vscode.ViewColumn.One)
    return
  }

  try {
    await runGit(saved.root, ['cat-file', '-e', `${saved.commit}^{commit}`])
    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const session: ProjectSession = {
      id: sessionId,
      root: saved.root,
      branch: saved.branch,
      commit: saved.commit,
      files: [...saved.files],
      index: saved.index,
      handled: new Set(saved.handled),
      completed: saved.completed,
      revisions: new Map<string, string>(),
    }

    for (const gitPath of session.files) {
      const revisionId = `${sessionId}-${Math.random().toString(36).slice(2)}`
      session.revisions.set(gitPath, revisionId)
      resolvedHunks.set(revisionId, new Set(saved.resolvedHunks[gitPath] || []))
    }
    projectSessions.set(sessionId, session)
    activeProjectSessionId = sessionId
    await openProjectFile(session, session.index)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Could not resume the saved review: {0}', detail))
  }
}

export function activate(context: vscode.ExtensionContext): void {
  reviewStateStore = context.workspaceState
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument(event => {
      if (!activeProjectSessionId) return
      const session = projectSessions.get(activeProjectSessionId)
      if (!session?.panel) return
      const gitPath = session.files[session.index]
      const fileUri = vscode.Uri.file(join(session.root, ...gitPath.split('/')))
      if (event.document.uri.toString() !== fileUri.toString()) return

      cancelPendingDocumentRefresh()
      pendingDocumentRefresh = setTimeout(() => {
        pendingDocumentRefresh = undefined
        void sendReviewState(session).catch(error => {
          const detail = error instanceof Error ? error.message : String(error)
          void vscode.window.showErrorMessage(vscode.l10n.t('Branch Diff Review: {0}', detail))
        })
      }, 400)
    }),
  )
  context.subscriptions.push(
    vscode.commands.registerCommand('branchDiffReview.resumeLastReview', resumeLastReview),
    vscode.commands.registerCommand(
      'branchDiffReview.nextProjectFile',
      async () => {
        if (!activeProjectSessionId) {
          void vscode.window.showInformationMessage(
            vscode.l10n.t('Open a folder or project Branch Diff Review first.'),
          )
          return
        }
        const session = projectSessions.get(activeProjectSessionId)
        if (!session) return
        if (session.completed) {
          if (session.index < session.files.length - 1) {
            await openProjectFile(session, session.index + 1)
          } else {
            session.notice = vscode.l10n.t(
              'All {0} files have been reviewed. This final comparison remains open.',
              session.files.length,
            )
            await sendReviewState(session)
          }
          return
        }
        if (session.index < session.files.length - 1) {
          await openProjectFile(session, session.index + 1)
        } else {
          const remaining = session.files.length - session.handled.size
          session.notice = remaining === 1
            ? vscode.l10n.t('End of the file list. 1 file still needs review.')
            : vscode.l10n.t('End of the file list. {0} files still need review.', remaining)
          await sendReviewState(session)
        }
      },
    ),
    vscode.commands.registerCommand(
      'branchDiffReview.previousProjectFile',
      async () => {
        if (!activeProjectSessionId) {
          void vscode.window.showInformationMessage(
            vscode.l10n.t('Open a folder or project Branch Diff Review first.'),
          )
          return
        }
        const session = projectSessions.get(activeProjectSessionId)
        if (!session) return
        await openProjectFile(session, session.index - 1)
      },
    ),
    vscode.commands.registerCommand(
      'branchDiffReview.openProjectChanges',
      async () => {
        if (!activeProjectSessionId) return
        const session = projectSessions.get(activeProjectSessionId)
        if (!session) return
        session.panel?.reveal(vscode.ViewColumn.One)
      },
    ),
    vscode.commands.registerCommand(
      'branchDiffReview.closeProjectDiff',
      async () => {
        const session = activeProjectSessionId
          ? projectSessions.get(activeProjectSessionId)
          : undefined
        session?.panel?.dispose()
      },
    ),
    vscode.commands.registerCommand(
      'branchDiffReview.compareFolderWithBranch',
      async (uri?: vscode.Uri) => {
        const target = uri
          || vscode.window.activeTextEditor?.document.uri
          || (vscode.workspace.workspaceFolders?.[0]?.uri)
        if (!target) {
          void vscode.window.showErrorMessage(
            vscode.l10n.t('Open or select a folder in a Git working tree first.'),
          )
          return
        }
        await compareFolderWithBranch(target)
      },
    ),
    vscode.commands.registerCommand(
      'branchDiffReview.compareActiveFileWithBranch',
      async (uri?: vscode.Uri) => {
        const fileUri = uri || vscode.window.activeTextEditor?.document.uri
        if (!fileUri) {
          void vscode.window.showErrorMessage(
            vscode.l10n.t('Open a file in a Git working tree first.'),
          )
          return
        }
        await compareFileWithBranch(fileUri)
      },
    ),
    vscode.commands.registerCommand(
      'branchDiffReview.compareFileWithBranch',
      async (uri?: vscode.Uri) => {
        if (!uri) {
          void vscode.window.showErrorMessage(vscode.l10n.t('Select a file in the Explorer first.'))
          return
        }
        await compareFileWithBranch(uri)
      },
    ),
  )
}

export function deactivate(): void {}
