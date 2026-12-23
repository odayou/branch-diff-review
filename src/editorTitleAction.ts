import { isAbsolute, relative, resolve, sep } from 'path'

export interface EditorTitleRepositoryState {
  rootPath: string
  workingTreeChanges: readonly string[]
  indexChanges: readonly string[]
  mergeChanges?: readonly string[]
}

export interface EditorTitleGitRepositoryState {
  rootPath: string
  workingTreeChanges: readonly { uri: { fsPath: string } }[]
  indexChanges: readonly { uri: { fsPath: string } }[]
  mergeChanges?: readonly { uri: { fsPath: string } }[]
}

export function getEditorTitleRepositoryState(
  repository: EditorTitleGitRepositoryState,
): EditorTitleRepositoryState {
  return {
    rootPath: repository.rootPath,
    workingTreeChanges: repository.workingTreeChanges.map(change => change.uri.fsPath),
    indexChanges: repository.indexChanges.map(change => change.uri.fsPath),
    mergeChanges: repository.mergeChanges?.map(change => change.uri.fsPath),
  }
}

export function getRepositoryRelativePath(rootPath: string, filePath: string): string | undefined {
  const relativePath = relative(resolve(rootPath), resolve(filePath))
  if (
    relativePath !== ''
    && (
      relativePath === '..'
      || relativePath.startsWith(`..${sep}`)
      || isAbsolute(relativePath)
    )
  ) return undefined
  return relativePath.split(sep).join('/')
}

function pathsMatch(left: string, right: string): boolean {
  const resolvedLeft = resolve(left)
  const resolvedRight = resolve(right)
  return sep === '\\'
    ? resolvedLeft.toLowerCase() === resolvedRight.toLowerCase()
    : resolvedLeft === resolvedRight
}

export function hasUncommittedChanges(
  filePath: string,
  documentIsDirty: boolean,
  repositories: readonly EditorTitleRepositoryState[],
): boolean {
  for (const repository of repositories) {
    if (getRepositoryRelativePath(repository.rootPath, filePath) === undefined) continue
    if (documentIsDirty) return true

    const changedPaths = [
      ...repository.workingTreeChanges,
      ...repository.indexChanges,
      ...(repository.mergeChanges || []),
    ]
    if (changedPaths.some(changedPath => pathsMatch(changedPath, filePath))) return true
  }
  return false
}
