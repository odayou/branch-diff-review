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
import { isValidRevisionRef, parseRevisionReferences } from './revisionReferences'
import { getReviewHtml } from './reviewPanel'
import { selectDefaultProjectFolder } from './projectScope'
import {
  isPathInProjectScope,
  reconcileProjectFileProgress,
} from './projectReviewFiles'
import {
  findMergeConflictRegions,
  getUnresolvedMergeConflictCount,
  MergeConflictChoice,
  parseUnmergedIndexEntries,
  resolveMergeConflict,
} from './mergeConflicts'
import { getMergeResolutionHtml } from './mergeResolutionPanel'
import {
  getRepositoryRelativePath,
  getEditorTitleRepositoryState,
  hasUncommittedChanges,
} from './editorTitleAction'

const execFileAsync = promisify(execFile)
const REVIEW_STATE_KEY = 'gitDiffReview.lastReview'
const EDITOR_TITLE_ACTION_CONTEXT = 'gitDiffReview.activeFileHasUncommittedChanges'
const revisionContents = new Map<string, string>()
const revisionMeta = new Map<string, RevisionMeta>()
const resolvedHunks = new Map<string, Set<string>>()
const projectSessions = new Map<string, ProjectSession>()
const mergeResolutionSessions = new Map<string, MergeResolutionSession>()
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
  scopePath?: string
  singleFile?: boolean
  branch: string
  commit: string
  referenceRef?: string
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

interface MergeResolutionFile {
  path: string
  loaded: boolean
  resolved: boolean
  unsupported?: boolean
  baseContent?: string
  currentContent?: string
  incomingContent?: string
  originalWorkingContent?: string
  originalWorkingExists?: boolean
  draftContent?: string
}

interface MergeResolutionSession {
  root: string
  files: MergeResolutionFile[]
  index: number
  panel?: vscode.WebviewPanel
  notice?: string
  noticeSeverity?: 'info' | 'error'
}

type GitCommandError = Error & {
  code?: string | number
  stderr?: string
  stdout?: string
}

interface GitResourceState {
  uri: vscode.Uri
}

interface GitRepositoryState {
  workingTreeChanges: GitResourceState[]
  indexChanges: GitResourceState[]
  mergeChanges?: GitResourceState[]
  onDidChange: vscode.Event<void>
}

interface GitRepository {
  rootUri: vscode.Uri
  state: GitRepositoryState
}

interface GitApi {
  repositories: GitRepository[]
  onDidOpenRepository: vscode.Event<GitRepository>
  onDidCloseRepository: vscode.Event<GitRepository>
}

interface GitExtensionExports {
  getAPI(version: 1): GitApi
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

async function initializeEditorTitleAction(context: vscode.ExtensionContext): Promise<void> {
  await vscode.commands.executeCommand('setContext', EDITOR_TITLE_ACTION_CONTEXT, false)
  const gitExtension = vscode.extensions.getExtension<GitExtensionExports>('vscode.git')
  if (!gitExtension) return

  const git = gitExtension.isActive
    ? gitExtension.exports
    : await gitExtension.activate()
  const api = git.getAPI(1)
  let refreshGeneration = 0
  const refreshContext = async (): Promise<void> => {
    const generation = ++refreshGeneration
    const editor = vscode.window.activeTextEditor
    const document = editor?.document
    const repositories = api.repositories.map(repository => ({
      repository,
      state: getEditorTitleRepositoryState({
        rootPath: repository.rootUri.fsPath,
        workingTreeChanges: repository.state.workingTreeChanges,
        indexChanges: repository.state.indexChanges,
        mergeChanges: repository.state.mergeChanges,
      }),
    }))
    let hasChanges = Boolean(
      document
      && document.uri.scheme === 'file'
      && hasUncommittedChanges(
        document.uri.fsPath,
        document.isDirty,
        repositories.map(repository => repository.state),
      ),
    )
    if (!hasChanges && document?.uri.scheme === 'file') {
      const repository = repositories.find(candidate =>
        getRepositoryRelativePath(candidate.state.rootPath, document.uri.fsPath) !== undefined,
      )
      if (repository) {
        const relativePath = getRepositoryRelativePath(
          repository.state.rootPath,
          document.uri.fsPath,
        )
        if (relativePath === undefined) throw new Error('Could not resolve the active file path.')
        const status = await runGit(repository.state.rootPath, [
          'status',
          '--porcelain=v1',
          '--untracked-files=all',
          '--',
          `:(literal)${relativePath}`,
        ])
        hasChanges = status.length > 0
      }
    }
    if (generation !== refreshGeneration) return
    void vscode.commands.executeCommand(
      'setContext',
      EDITOR_TITLE_ACTION_CONTEXT,
      hasChanges,
    )
  }

  const scheduleRefresh = (): void => {
    void refreshContext().catch(error => {
      const detail = error instanceof Error ? error.message : String(error)
      void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
    })
  }
  const watchRepository = (repository: GitRepository): void => {
    context.subscriptions.push(repository.state.onDidChange(scheduleRefresh))
  }
  api.repositories.forEach(watchRepository)
  context.subscriptions.push(
    api.onDidOpenRepository(repository => {
      watchRepository(repository)
      scheduleRefresh()
    }),
    api.onDidCloseRepository(scheduleRefresh),
    vscode.window.onDidChangeActiveTextEditor(scheduleRefresh),
    vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document === vscode.window.activeTextEditor?.document) scheduleRefresh()
    }),
    vscode.workspace.onDidSaveTextDocument(document => {
      if (document === vscode.window.activeTextEditor?.document) scheduleRefresh()
    }),
  )
  scheduleRefresh()
}

async function calculateDiffHunks(
  root: string,
  workingContent: string,
  branchContent: string,
): Promise<DiffHunk[]> {
  const tempDirectory = await mkdtemp(join(tmpdir(), 'git-diff-review-'))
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
    referenceRef: session.referenceRef,
    scopePath: session.scopePath,
    singleFile: session.singleFile,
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
  if (!panel) return
  if (!session.files.length) {
    await panel.webview.postMessage({
      type: 'state',
      branch: session.branch,
      files: [],
      currentPath: '',
      currentIndex: 0,
      workingExists: false,
      workingDirty: false,
      handledCount: 0,
      completed: false,
      emptyReview: true,
      hunkProgress: { resolved: 0, total: 0 },
      notice: session.notice,
      noticeSeverity: session.noticeSeverity,
      highlightingSkipped: false,
      hunks: [],
    })
    if (reviewStateStore) await reviewStateStore.update(REVIEW_STATE_KEY, undefined)
    if (activeProjectSessionId === session.id) projectStatusBar?.hide()
    return
  }
  const revisionId = session.currentRevisionId
  if (!revisionId) return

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
    'gitDiffReview.review',
    vscode.l10n.t('Git Diff Review'),
    vscode.ViewColumn.One,
    { enableScripts: true, retainContextWhenHidden: true, enableFindWidget: true },
  )
  session.panel = panel
  let messageQueue = Promise.resolve()
  panel.webview.onDidReceiveMessage(message => {
    messageQueue = messageQueue.then(() => handleReviewMessage(session, message)).catch(error => {
      const detail = error instanceof Error ? error.message : String(error)
      void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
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
  const data = message as {
    type: string
    index?: unknown
    signature?: unknown
    direction?: unknown
  }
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
      case 'navigate-hunk': {
        if (data.direction !== 'next' && data.direction !== 'previous') break
        const nextIndex = session.index + (data.direction === 'next' ? 1 : -1)
        if (nextIndex < 0 || nextIndex >= session.files.length) {
          await session.panel?.webview.postMessage({
            type: 'hunk-navigation-boundary',
            direction: data.direction,
          })
          break
        }
        await openProjectFile(session, nextIndex)
        break
      }
      case 'refresh-review':
        await refreshProjectSession(session)
        break
      case 'change-reference':
        await changeComparisonReference(session)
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
    void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
  }
}

async function selectReference(
  repositoryRoot: string,
  target: 'file' | 'project',
): Promise<{ branch: string; commit: string; referenceRef: string } | undefined> {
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
  return { branch, commit, referenceRef: selected.reference.ref }
}

function clearSessionRevisionData(session: ProjectSession): void {
  for (const revisionId of session.revisions.values()) {
    revisionContents.delete(revisionId)
    revisionMeta.delete(revisionId)
    resolvedHunks.delete(revisionId)
  }
  session.revisions.clear()
  session.currentRevisionId = undefined
}

async function changeComparisonReference(session: ProjectSession): Promise<void> {
  const selection = await selectReference(
    session.root,
    session.singleFile ? 'file' : 'project',
  )
  if (!selection) {
    await session.panel?.webview.postMessage({ type: 'action-complete' })
    return
  }

  if (
    selection.referenceRef === session.referenceRef
    && selection.commit === session.commit
  ) {
    await session.panel?.webview.postMessage({ type: 'action-complete' })
    return
  }

  const files = await discoverProjectTextFiles(
    session.root,
    selection.commit,
    session.scopePath,
    session.singleFile,
  )
  if (projectSessions.get(session.id) !== session) return

  clearSessionRevisionData(session)
  session.branch = selection.branch
  session.commit = selection.commit
  session.referenceRef = selection.referenceRef
  session.files = files
  session.index = 0
  session.handled = new Set<string>()
  session.completed = false
  session.notice = files.length
    ? vscode.l10n.t('Comparison target changed. Review progress has been reset.')
    : vscode.l10n.t('No text file differences for this comparison target.')
  session.noticeSeverity = undefined

  if (files.length) {
    await openProjectFile(session, 0)
    session.notice = vscode.l10n.t('Comparison target changed. Review progress has been reset.')
    session.noticeSeverity = undefined
  }
  await sendReviewState(session)
  updateProjectStatusBar(session)
}

async function openProjectFile(session: ProjectSession, requestedIndex: number): Promise<void> {
  if (!session.files.length) {
    void vscode.window.showInformationMessage(
      vscode.l10n.t('Git Diff Review: No text file differences found.'),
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

  if (projectSessions.get(session.id) !== session) return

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
  if (!session.files.length) {
    projectStatusBar?.hide()
    return
  }
  if (!projectStatusBar) {
    projectStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100)
    projectStatusBar.command = 'gitDiffReview.openProjectChanges'
  }
  projectStatusBar.text = session.completed
    ? `$(check) ${vscode.l10n.t('Git Diff Complete')} (${session.files.length})`
    : `$(git-compare) ${vscode.l10n.t('Git Diff')} ${session.index + 1}/${session.files.length}`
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

  let session: ProjectSession | undefined
  try {
    const stat = await vscode.workspace.fs.stat(folderUri)
    const startPath = stat.type === vscode.FileType.Directory ? folderUri.fsPath : dirname(folderUri.fsPath)
    const root = (await runGit(startPath, ['rev-parse', '--show-toplevel'])).trim()
    const selection = await selectReference(root, 'project')
    if (!selection) return

    let scopePath = relative(root, stat.type === vscode.FileType.Directory ? folderUri.fsPath : dirname(folderUri.fsPath))
    if (!scopePath || scopePath === '.') scopePath = ''

    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    session = {
      id: sessionId,
      root,
      scopePath: scopePath.split(sep).join('/'),
      branch: selection.branch,
      commit: selection.commit,
      referenceRef: selection.referenceRef,
      files: [],
      index: 0,
      handled: new Set<string>(),
      completed: false,
      revisions: new Map<string, string>(),
    }
    projectSessions.set(sessionId, session)
    activeProjectSessionId = sessionId
    await createReviewPanel(session)

    const textFiles = await discoverProjectTextFiles(root, selection.commit, scopePath)
    if (projectSessions.get(sessionId) !== session) return
    if (!textFiles.length) {
      session.panel?.dispose()
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Git Diff Review: No text file differences found for this scope.'),
      )
      return
    }

    session.files = textFiles
    await openProjectFile(session, 0)
  } catch (error) {
    session?.panel?.dispose()
    const message = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', message))
  }
}

async function compareFileWithBranch(fileUri: vscode.Uri): Promise<void> {
  if (fileUri.scheme !== 'file') {
    void vscode.window.showErrorMessage(vscode.l10n.t('Select a file from a Git working tree.'))
    return
  }

  let session: ProjectSession | undefined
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
    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    session = {
      id: sessionId,
      root: repositoryRoot,
      scopePath: gitPath,
      singleFile: true,
      branch,
      commit,
      referenceRef: selection.referenceRef,
      files: [gitPath],
      index: 0,
      handled: new Set<string>(),
      completed: false,
      revisions: new Map<string, string>(),
    }
    projectSessions.set(sessionId, session)
    activeProjectSessionId = sessionId
    await createReviewPanel(session)
    await openProjectFile(session, 0)
  } catch (error) {
    session?.panel?.dispose()
    const message = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', message))
  }
}

async function discoverProjectTextFiles(
  root: string,
  commit: string,
  scopePath?: string,
  singleFile = false,
): Promise<string[]> {
  const diffArgs = ['--literal-pathspecs', 'diff', '--name-status', '--find-renames', commit, '--']
  if (scopePath) diffArgs.push(scopePath)
  const diffOutput = await runGit(root, diffArgs)
  const files: string[] = []

  for (const line of diffOutput.split(/\r?\n/)) {
    if (!line) continue
    const parts = line.split('\t')
    const status = parts[0]
    const gitPath = (status.startsWith('R') || status.startsWith('C') ? parts[2] : parts[1])?.trim()
    if (gitPath) files.push(gitPath)
  }

  const untrackedArgs = ['--literal-pathspecs', 'ls-files', '--others', '--exclude-standard', '--']
  if (scopePath) untrackedArgs.push(scopePath)
  const untracked = await runGit(root, untrackedArgs)
  for (const gitPath of untracked.split(/\r?\n/).map(path => path.trim()).filter(Boolean)) {
    if (!files.includes(gitPath)) files.push(gitPath)
  }

  for (const document of vscode.workspace.textDocuments) {
    if (!document.isDirty || document.uri.scheme !== 'file') continue
    const filePath = relative(root, document.uri.fsPath)
    if (
      !filePath
      || filePath === '..'
      || filePath.startsWith(`..${sep}`)
      || isAbsolute(filePath)
    ) {
      continue
    }
    const gitPath = filePath.split(sep).join('/')
    if (
      isPathInProjectScope(gitPath, scopePath, singleFile)
      && !files.includes(gitPath)
    ) {
      files.push(gitPath)
    }
  }

  const textFiles: string[] = []
  for (const gitPath of files) {
    if (!isPathInProjectScope(gitPath, scopePath, singleFile)) continue
    const fileUri = vscode.Uri.file(join(root, ...gitPath.split('/')))
    try {
      const document = vscode.workspace.textDocuments.find(
        openDocument => openDocument.uri.toString() === fileUri.toString(),
      )
      if (document ? document.getText().includes('\0') : (await vscode.workspace.fs.readFile(fileUri)).includes(0)) {
        continue
      }
    } catch {
      // Deleted files have no working-copy bytes; they may still be text.
    }

    try {
      const branchContent = await runGit(root, ['show', `${commit}:${gitPath}`])
      if (branchContent.includes('\0')) continue
    } catch {
      // Added files are not present on the reference.
    }
    textFiles.push(gitPath)
  }
  return textFiles
}

async function refreshProjectSession(session: ProjectSession): Promise<void> {
  const latestCommit = session.referenceRef && isValidRevisionRef(session.referenceRef)
    ? (await runGit(
      session.root,
      ['rev-parse', '--verify', `${session.referenceRef}^{commit}`],
    )).trim()
    : session.commit
  const files = await discoverProjectTextFiles(
    session.root,
    latestCommit,
    session.scopePath,
    session.singleFile,
  )
  if (!files.length) {
    clearSessionRevisionData(session)
    session.commit = latestCommit
    session.files = []
    session.index = 0
    session.handled.clear()
    session.completed = false
    session.notice = vscode.l10n.t('Refresh complete. No text file differences remain.')
    session.noticeSeverity = undefined
    await sendReviewState(session)
    return
  }

  const progress = reconcileProjectFileProgress({
    files: session.files,
    index: session.index,
    handled: latestCommit === session.commit ? session.handled : new Set<string>(),
  }, files)
  if (latestCommit !== session.commit) {
    clearSessionRevisionData(session)
    session.commit = latestCommit
  } else {
    const retainedFiles = new Set(files)
    for (const [gitPath, revisionId] of session.revisions) {
      if (retainedFiles.has(gitPath)) continue
      session.revisions.delete(gitPath)
      revisionContents.delete(revisionId)
      revisionMeta.delete(revisionId)
      resolvedHunks.delete(revisionId)
    }
  }
  session.files = progress.files
  session.index = progress.index
  session.handled = progress.handled
  session.completed = progress.completed
  session.notice = vscode.l10n.t('Review refreshed. Found {0} changed text files.', files.length)
  session.noticeSeverity = undefined
  await openProjectFile(session, session.index)
  session.notice = vscode.l10n.t('Review refreshed. Found {0} changed text files.', files.length)
  await sendReviewState(session)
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
      scopePath: saved.scopePath,
      singleFile: saved.singleFile,
      branch: saved.branch,
      commit: saved.commit,
      referenceRef: saved.referenceRef,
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
    await createReviewPanel(session)
    await openProjectFile(session, session.index)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Could not resume the saved review: {0}', detail))
  }
}

function getFileUriArgument(argument: unknown): vscode.Uri | undefined {
  let value = argument
  if (typeof value === 'object' && value !== null && 'resourceUri' in value) {
    value = value.resourceUri
  }
  if (
    typeof value !== 'object'
    || value === null
    || !('scheme' in value)
    || !('fsPath' in value)
    || typeof value.scheme !== 'string'
    || typeof value.fsPath !== 'string'
  ) {
    return undefined
  }
  const uri = value as vscode.Uri
  return uri.scheme === 'file' ? uri : undefined
}

function getRelativeGitPath(root: string, fileUri: vscode.Uri): string {
  const filePath = relative(root, fileUri.fsPath)
  if (
    !filePath
    || filePath === '..'
    || filePath.startsWith(`..${sep}`)
    || isAbsolute(filePath)
  ) {
    throw new Error(vscode.l10n.t('The selected file is not inside the Git working tree.'))
  }
  return filePath.split(sep).join('/')
}

async function getUnmergedFilePaths(root: string): Promise<string[]> {
  const output = await runGit(root, ['ls-files', '--unmerged', '-z'])
  return [...new Set(parseUnmergedIndexEntries(output).map(entry => entry.path))]
}

async function getConflictStages(root: string, gitPath: string): Promise<Map<number, string>> {
  const output = await runGit(root, [
    '--literal-pathspecs',
    'ls-files',
    '--unmerged',
    '-z',
    '--',
    gitPath,
  ])
  const stages = new Map<number, string>()
  for (const entry of parseUnmergedIndexEntries(output)) {
    if (entry.path === gitPath) stages.set(entry.stage, entry.objectId)
  }
  return stages
}

async function readWorkingFile(fileUri: vscode.Uri): Promise<{
  exists: boolean
  content: string
  document?: vscode.TextDocument
}> {
  const openDocument = vscode.workspace.textDocuments.find(
    document => document.uri.toString() === fileUri.toString(),
  )
  if (openDocument) {
    return { exists: true, content: openDocument.getText(), document: openDocument }
  }
  try {
    await vscode.workspace.fs.stat(fileUri)
  } catch (error) {
    if (error instanceof vscode.FileSystemError && error.code === 'FileNotFound') {
      return { exists: false, content: '' }
    }
    throw error
  }
  const document = await getWorkingDocument(fileUri)
  if (!document) throw new Error(vscode.l10n.t('Could not read the conflicted working file.'))
  return { exists: true, content: document.getText(), document }
}

async function loadMergeResolutionFile(
  session: MergeResolutionSession,
  file: MergeResolutionFile,
): Promise<void> {
  if (file.loaded) return
  const stages = await getConflictStages(session.root, file.path)
  const fileUri = vscode.Uri.file(join(session.root, ...file.path.split('/')))
  const working = await readWorkingFile(fileUri)
  if (stages.size === 0) {
    file.resolved = true
    file.unsupported = false
    file.baseContent = ''
    file.currentContent = ''
    file.incomingContent = ''
    file.originalWorkingContent = working.content
    file.originalWorkingExists = working.exists
    file.draftContent = working.content
    file.loaded = true
    return
  }

  const readStage = async (stage: number): Promise<string | undefined> => {
    const objectId = stages.get(stage)
    if (!objectId) return undefined
    return runGit(session.root, ['cat-file', 'blob', objectId])
  }
  const [baseContent, currentContent, incomingContent] = await Promise.all([
    readStage(1),
    readStage(2),
    readStage(3),
  ])
  file.resolved = false
  file.baseContent = baseContent
  file.currentContent = currentContent || ''
  file.incomingContent = incomingContent || ''
  file.originalWorkingContent = working.content
  file.originalWorkingExists = working.exists
  file.draftContent = working.content
  if (
    baseContent?.includes('\0')
    || currentContent?.includes('\0')
    || incomingContent?.includes('\0')
    || working.content.includes('\0')
  ) {
    file.unsupported = true
    file.baseContent = undefined
    file.currentContent = ''
    file.incomingContent = ''
    file.draftContent = ''
    file.loaded = true
    session.notice = vscode.l10n.t('Binary merge conflicts cannot be resolved in this panel.')
    session.noticeSeverity = 'error'
    return
  }

  file.unsupported = false
  file.loaded = true
}

async function sendMergeResolutionState(session: MergeResolutionSession): Promise<void> {
  const file = session.files[session.index]
  if (file) await loadMergeResolutionFile(session, file)
  const conflicts = file?.draftContent === undefined
    ? []
    : findMergeConflictRegions(file.draftContent)
  await session.panel?.webview.postMessage({
    type: 'state',
    files: session.files.map(item => ({ path: item.path, resolved: item.resolved })),
    currentIndex: session.index,
    currentPath: file?.path || '',
    resolved: file?.resolved || false,
    unsupported: file?.unsupported || false,
    completed: session.files.length > 0 && session.files.every(item => item.resolved),
    resolvedCount: session.files.filter(item => item.resolved).length,
    currentContent: file?.currentContent || '',
    incomingContent: file?.incomingContent || '',
    baseContent: file?.baseContent,
    draftContent: file?.draftContent || '',
    conflicts,
    unresolvedCount: file?.draftContent === undefined
      ? 0
      : getUnresolvedMergeConflictCount(file.draftContent),
    notice: session.notice,
    noticeSeverity: session.noticeSeverity,
  })
}

async function createMergeResolutionPanel(session: MergeResolutionSession): Promise<void> {
  if (session.panel) {
    session.panel.reveal(vscode.ViewColumn.One)
    return
  }
  const panel = vscode.window.createWebviewPanel(
    'gitDiffReview.mergeResolution',
    vscode.l10n.t('Resolve Merge Conflicts'),
    vscode.ViewColumn.One,
    { enableScripts: true, retainContextWhenHidden: true },
  )
  session.panel = panel
  let messageQueue = Promise.resolve()
  panel.webview.onDidReceiveMessage(message => {
    messageQueue = messageQueue.then(() => handleMergeResolutionMessage(session, message)).catch(error => {
      const detail = error instanceof Error ? error.message : String(error)
      session.notice = vscode.l10n.t('Error: {0}', detail)
      session.noticeSeverity = 'error'
      void panel.webview.postMessage({ type: 'error', message: session.notice })
      void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
    })
  })
  panel.onDidDispose(() => {
    session.panel = undefined
    for (const file of session.files) {
      if (file.unsupported || file.draftContent === file.originalWorkingContent) {
        file.loaded = false
        file.baseContent = undefined
        file.currentContent = undefined
        file.incomingContent = undefined
        file.originalWorkingContent = undefined
        file.originalWorkingExists = undefined
        file.draftContent = undefined
      }
    }
  })
  panel.webview.html = getMergeResolutionHtml(panel.webview, randomBytes(16).toString('base64'))
}

async function saveMergeResolutionDraft(
  session: MergeResolutionSession,
  file: MergeResolutionFile,
  content: string,
): Promise<void> {
  const fileUri = vscode.Uri.file(join(session.root, ...file.path.split('/')))
  if (file.unsupported) {
    throw new Error(vscode.l10n.t('Binary merge conflicts cannot be resolved in this panel.'))
  }
  const working = await readWorkingFile(fileUri)
  if (
    working.exists !== file.originalWorkingExists
    || working.content !== file.originalWorkingContent
  ) {
    throw new Error(vscode.l10n.t(
      'The conflicted file changed outside this panel. Reopen it before applying this resolution.',
    ))
  }

  if (working.document) {
    const edit = new vscode.WorkspaceEdit()
    edit.replace(
      fileUri,
      new vscode.Range(
        working.document.positionAt(0),
        working.document.positionAt(working.document.getText().length),
      ),
      content,
    )
    if (!await vscode.workspace.applyEdit(edit)) {
      throw new Error(vscode.l10n.t('Could not save the resolved file.'))
    }
    file.originalWorkingContent = content
    file.originalWorkingExists = true
    file.draftContent = content
    if (!await working.document.save()) {
      throw new Error(vscode.l10n.t('Could not save the resolved file.'))
    }
  } else {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(dirname(fileUri.fsPath)))
    await vscode.workspace.fs.writeFile(fileUri, Buffer.from(content, 'utf8'))
    file.originalWorkingContent = content
    file.originalWorkingExists = true
    file.draftContent = content
  }
}

async function saveAndStageMergeResolution(
  session: MergeResolutionSession,
  file: MergeResolutionFile,
  content: string,
): Promise<void> {
  file.draftContent = content
  if (getUnresolvedMergeConflictCount(content)) {
    session.notice = vscode.l10n.t(
      'Resolve all conflict blocks before saving and staging this file.',
    )
    session.noticeSeverity = 'error'
    return
  }
  if (file.resolved) return

  const confirmLabel = vscode.l10n.t('Save and Stage')
  const confirmation = await vscode.window.showWarningMessage(
    vscode.l10n.t(
      'Save the resolved content and run git add for "{0}"? This marks the file as resolved in the merge.',
      file.path,
    ),
    { modal: true },
    confirmLabel,
  )
  if (confirmation !== confirmLabel) {
    session.notice = vscode.l10n.t('Saving and staging were cancelled.')
    session.noticeSeverity = 'info'
    return
  }

  const stages = await getConflictStages(session.root, file.path)
  if (!stages.size) {
    throw new Error(vscode.l10n.t(
      'This conflict was resolved outside the panel. Reopen the conflict list before continuing.',
    ))
  }

  await saveMergeResolutionDraft(session, file, content)
  try {
    await runGit(session.root, ['add', '--', file.path])
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(vscode.l10n.t(
      'The resolved file was saved, but Git could not stage it: {0}',
      detail,
    ))
  }
  if ((await getConflictStages(session.root, file.path)).size) {
    throw new Error(vscode.l10n.t(
      'Git still reports this file as conflicted after staging. Check the repository status.',
    ))
  }

  file.resolved = true
  file.originalWorkingContent = content
  file.originalWorkingExists = true
  file.draftContent = content
  session.notice = vscode.l10n.t('Resolved and staged {0}.', file.path)
  session.noticeSeverity = 'info'
  const nextUnresolved = session.files.findIndex(item => !item.resolved)
  if (nextUnresolved !== -1) session.index = nextUnresolved
  if (session.files.every(item => item.resolved)) {
    session.notice = vscode.l10n.t('All merge conflicts have been resolved and staged.')
  }
}

async function handleMergeResolutionMessage(
  session: MergeResolutionSession,
  message: unknown,
): Promise<void> {
  if (!message || typeof message !== 'object' || !('type' in message) || typeof message.type !== 'string') return
  const data = message as {
    type: string
    index?: unknown
    choice?: unknown
    content?: unknown
  }
  session.notice = undefined
  session.noticeSeverity = undefined

  switch (data.type) {
    case 'ready':
      await sendMergeResolutionState(session)
      break
    case 'select-file':
      if (
        typeof data.index === 'number'
        && Number.isInteger(data.index)
        && data.index >= 0
        && data.index < session.files.length
      ) {
        session.index = data.index
        await sendMergeResolutionState(session)
      }
      break
    case 'previous-file':
    case 'next-file': {
      const delta = data.type === 'next-file' ? 1 : -1
      session.index = Math.min(Math.max(session.index + delta, 0), session.files.length - 1)
      await sendMergeResolutionState(session)
      break
    }
    case 'draft-changed': {
      const file = session.files[session.index]
      if (!file || file.resolved || file.unsupported || typeof data.content !== 'string') break
      file.draftContent = data.content
      await session.panel?.webview.postMessage({
        type: 'draft-status',
        draftContent: data.content,
        unresolvedCount: getUnresolvedMergeConflictCount(data.content),
        conflicts: findMergeConflictRegions(data.content),
      })
      break
    }
    case 'resolve-conflict': {
      const file = session.files[session.index]
      if (!file || file.resolved || file.unsupported || typeof data.content !== 'string') break
      if (
        typeof data.index !== 'number'
        || !Number.isInteger(data.index)
        || !['current', 'incoming', 'both', 'base'].includes(String(data.choice))
      ) {
        throw new Error(vscode.l10n.t('Invalid merge conflict selection.'))
      }
      file.draftContent = resolveMergeConflict(
        data.content,
        data.index,
        data.choice as MergeConflictChoice,
      )
      await sendMergeResolutionState(session)
      break
    }
    case 'save-draft': {
      const file = session.files[session.index]
      if (!file || file.resolved || file.unsupported || typeof data.content !== 'string') break
      await saveMergeResolutionDraft(session, file, data.content)
      session.notice = vscode.l10n.t('Draft saved to the working file. It has not been staged.')
      session.noticeSeverity = 'info'
      await sendMergeResolutionState(session)
      break
    }
    case 'save-stage': {
      const file = session.files[session.index]
      if (!file || file.resolved || typeof data.content !== 'string') break
      await saveAndStageMergeResolution(session, file, data.content)
      await sendMergeResolutionState(session)
      break
    }
  }
}

async function resolveMergeConflicts(argument?: unknown): Promise<void> {
  const selectedUri = getFileUriArgument(argument)
  if (argument !== undefined && !selectedUri) {
    void vscode.window.showErrorMessage(vscode.l10n.t('Select a conflicted file in Source Control.'))
    return
  }
  const editorUri = vscode.window.activeTextEditor?.document.uri
  const activeUri = selectedUri || (editorUri?.scheme === 'file' ? editorUri : undefined)
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0]
  if (!activeUri && !workspaceFolder) {
    void vscode.window.showErrorMessage(vscode.l10n.t('Open a Git working tree to resolve merge conflicts.'))
    return
  }
  const startPath = activeUri ? dirname(activeUri.fsPath) : workspaceFolder!.uri.fsPath

  try {
    const root = (await runGit(startPath, ['rev-parse', '--show-toplevel'])).trim()
    const paths = await getUnmergedFilePaths(root)
    let session = mergeResolutionSessions.get(root)
    if (!paths.length && !session) {
      void vscode.window.showInformationMessage(vscode.l10n.t('No unresolved merge conflicts were found.'))
      return
    }
    if (!session) {
      session = { root, files: [], index: 0 }
      mergeResolutionSessions.set(root, session)
    }

    const pathSet = new Set(paths)
    for (const file of session.files) {
      if (!pathSet.has(file.path)) file.resolved = true
      else if (file.resolved) {
        file.resolved = false
        file.loaded = false
      }
    }
    for (const gitPath of paths) {
      if (!session.files.some(file => file.path === gitPath)) {
        session.files.push({ path: gitPath, loaded: false, resolved: false })
      }
    }

    if (selectedUri) {
      const target = getRelativeGitPath(root, selectedUri)
      const index = session.files.findIndex(file => file.path === target)
      if (index === -1) {
        void vscode.window.showInformationMessage(
          vscode.l10n.t('The selected file has no unresolved merge conflict.'),
        )
        return
      }
      session.index = index
    } else if (activeUri) {
      const activePath = relative(root, activeUri.fsPath).split(sep).join('/')
      const index = session.files.findIndex(file => file.path === activePath && !file.resolved)
      if (index !== -1) session.index = index
      else {
        const firstUnresolved = session.files.findIndex(file => !file.resolved)
        if (firstUnresolved !== -1) session.index = firstUnresolved
      }
    } else {
      const firstUnresolved = session.files.findIndex(file => !file.resolved)
      if (firstUnresolved !== -1) session.index = firstUnresolved
    }

    session.notice = undefined
    session.noticeSeverity = undefined
    await createMergeResolutionPanel(session)
    await sendMergeResolutionState(session)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
  }
}

export function activate(context: vscode.ExtensionContext): void {
  reviewStateStore = context.workspaceState
  void initializeEditorTitleAction(context).catch(error => {
    const detail = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
  })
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
          void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
        })
      }, 400)
    }),
  )
  context.subscriptions.push(
    vscode.commands.registerCommand('gitDiffReview.resumeLastReview', resumeLastReview),
    vscode.commands.registerCommand('gitDiffReview.refreshReview', async () => {
      const session = activeProjectSessionId
        ? projectSessions.get(activeProjectSessionId)
        : undefined
      if (!session?.panel) {
        void vscode.window.showInformationMessage(
          vscode.l10n.t('Open a Git Diff Review before refreshing it.'),
        )
        return
      }
      try {
        await refreshProjectSession(session)
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
      }
    }),
    vscode.commands.registerCommand(
      'gitDiffReview.nextProjectFile',
      async () => {
        if (!activeProjectSessionId) {
          void vscode.window.showInformationMessage(
            vscode.l10n.t('Open a folder or project Git Diff Review first.'),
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
      'gitDiffReview.previousProjectFile',
      async () => {
        if (!activeProjectSessionId) {
          void vscode.window.showInformationMessage(
            vscode.l10n.t('Open a folder or project Git Diff Review first.'),
          )
          return
        }
        const session = projectSessions.get(activeProjectSessionId)
        if (!session) return
        await openProjectFile(session, session.index - 1)
      },
    ),
    vscode.commands.registerCommand(
      'gitDiffReview.openProjectChanges',
      async () => {
        if (!activeProjectSessionId) return
        const session = projectSessions.get(activeProjectSessionId)
        if (!session) return
        session.panel?.reveal(vscode.ViewColumn.One)
      },
    ),
    vscode.commands.registerCommand(
      'gitDiffReview.closeProjectDiff',
      async () => {
        const session = activeProjectSessionId
          ? projectSessions.get(activeProjectSessionId)
          : undefined
        session?.panel?.dispose()
      },
    ),
    vscode.commands.registerCommand(
      'gitDiffReview.compareFolderWithBranch',
      async (uri?: vscode.Uri) => {
        const editorUri = vscode.window.activeTextEditor?.document.uri
        const activeEditorWorkspaceFolder = editorUri
          ? vscode.workspace.getWorkspaceFolder(editorUri)?.uri
          : undefined
        const workspaceFolders = (vscode.workspace.workspaceFolders || [])
          .map(folder => folder.uri)
        let repositoryRoot: vscode.Uri | undefined
        if (
          !uri
          && !activeEditorWorkspaceFolder
          && workspaceFolders.length === 0
          && editorUri?.scheme === 'file'
        ) {
          try {
            const root = (await runGit(
              dirname(editorUri.fsPath),
              ['rev-parse', '--show-toplevel'],
            )).trim()
            repositoryRoot = vscode.Uri.file(root)
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error)
            void vscode.window.showErrorMessage(vscode.l10n.t('Git Diff Review: {0}', detail))
            return
          }
        }
        const target = uri || selectDefaultProjectFolder(
          activeEditorWorkspaceFolder,
          workspaceFolders,
          repositoryRoot,
        )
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
      'gitDiffReview.compareActiveFileWithBranch',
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
      'gitDiffReview.compareFileWithBranch',
      async (uri?: vscode.Uri) => {
        if (!uri) {
          void vscode.window.showErrorMessage(vscode.l10n.t('Select a file in the Explorer first.'))
          return
        }
        await compareFileWithBranch(uri)
      },
    ),
    vscode.commands.registerCommand(
      'gitDiffReview.resolveMergeConflicts',
      resolveMergeConflicts,
    ),
  )
}

export function deactivate(): void {}
