const MAX_HIGHLIGHTED_LINES = 400
const MAX_HIGHLIGHTED_CHARACTERS = 40_000

export function canHighlightLines(groups: readonly string[][]): boolean {
  let lineCount = 0
  let characterCount = 0
  for (const lines of groups) {
    lineCount += lines.length
    for (const line of lines) characterCount += line.length
    if (lineCount > MAX_HIGHLIGHTED_LINES || characterCount > MAX_HIGHLIGHTED_CHARACTERS) return false
  }
  return true
}
