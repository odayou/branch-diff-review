export type HunkNavigationDirection = 'next' | 'previous'

export type HunkNavigation =
  | { type: 'hunk'; index: number }
  | { type: 'file'; direction: HunkNavigationDirection }
  | { type: 'boundary'; direction: HunkNavigationDirection }

export function getHunkNavigation(
  currentHunk: number,
  hunkCount: number,
  direction: HunkNavigationDirection,
  currentFile: number,
  fileCount: number,
): HunkNavigation {
  if (direction === 'next' && currentHunk < hunkCount - 1) {
    return { type: 'hunk', index: currentHunk + 1 }
  }
  if (direction === 'previous' && currentHunk > 0) {
    return { type: 'hunk', index: currentHunk - 1 }
  }
  if (direction === 'next' && currentFile < fileCount - 1) {
    return { type: 'file', direction }
  }
  if (direction === 'previous' && currentFile > 0) {
    return { type: 'file', direction }
  }
  return { type: 'boundary', direction }
}

export function getHunkNavigationScript(): string {
  return `const getHunkNavigation = ${getHunkNavigation.toString()};`
}
