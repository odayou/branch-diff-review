export function filterReviewFiles(
  files: Array<{ path: string }>,
  query: string,
  limit: number,
): { matches: Array<{ path: string }>; visibleFiles: Array<{ path: string }> } {
  const normalizedQuery = query.trim().toLowerCase()
  const matches = files.filter(file => file.path.toLowerCase().includes(normalizedQuery))
  return { matches, visibleFiles: matches.slice(0, limit) }
}

export function getWebviewFileFilteringScript(): string {
  return `const filterFiles = ${filterReviewFiles.toString()};`
}
