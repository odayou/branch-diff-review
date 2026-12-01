export interface ProjectFileProgress {
  files: string[]
  index: number
  handled: Set<string>
  completed: boolean
}

export function reconcileProjectFileProgress(
  previous: Pick<ProjectFileProgress, 'files' | 'index' | 'handled'>,
  files: string[],
): ProjectFileProgress {
  const fileSet = new Set(files)
  const handled = new Set([...previous.handled].filter(path => fileSet.has(path)))
  const currentPath = previous.files[previous.index]
  const currentIndex = currentPath ? files.indexOf(currentPath) : -1

  return {
    files,
    index: currentIndex >= 0
      ? currentIndex
      : Math.min(previous.index, Math.max(files.length - 1, 0)),
    handled,
    completed: files.length > 0 && handled.size === files.length,
  }
}

export function isValidProjectScopePath(value: unknown): value is string {
  return typeof value === 'string'
    && (value === '' || (
      !value.startsWith('/')
      && !/^[a-z]:/i.test(value)
      && !value.includes('\\')
      && !value.includes('\0')
      && !value.split('/').some(segment => segment === '..' || segment === '')
    ))
}

export function isPathInProjectScope(
  gitPath: string,
  scopePath: string | undefined,
  singleFile = false,
): boolean {
  if (singleFile) return gitPath === scopePath
  return !scopePath || gitPath === scopePath || gitPath.startsWith(`${scopePath}/`)
}
