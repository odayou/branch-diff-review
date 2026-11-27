export function selectDefaultProjectFolder<T>(
  activeEditorWorkspaceFolder: T | undefined,
  workspaceFolders: readonly T[],
  repositoryRoot: T | undefined,
): T | undefined {
  return activeEditorWorkspaceFolder || workspaceFolders[0] || repositoryRoot
}
