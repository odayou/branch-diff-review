import { createHash } from 'crypto'

export interface DiffHunk {
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  signature: string
  preview: string
  workingLineStart: number
  branchLineStart: number
  workingBefore: string[]
  workingLines: string[]
  workingAfter: string[]
  branchBefore: string[]
  branchLines: string[]
  branchAfter: string[]
}

export function parseDiffHunks(
  output: string,
  workingContent: string,
  branchContent: string,
): DiffHunk[] {
  const workingLines = splitFileLines(workingContent)
  const branchLines = splitFileLines(branchContent)
  const hunks: DiffHunk[] = []

  for (const line of output.split(/\r?\n/)) {
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (!match) continue
    const oldStart = Number(match[1])
    const oldCount = match[2] === undefined ? 1 : Number(match[2])
    const newStart = Number(match[3])
    const newCount = match[4] === undefined ? 1 : Number(match[4])
    const oldIndex = oldCount === 0 ? oldStart : oldStart - 1
    const newIndex = newCount === 0 ? newStart : newStart - 1
    const oldBlock = workingLines.slice(oldIndex, oldIndex + oldCount)
    const newBlock = branchLines.slice(newIndex, newIndex + newCount)
    const oldContextStart = Math.max(0, oldIndex - 3)
    const newContextStart = Math.max(0, newIndex - 3)
    const oldAfterIndex = oldIndex + oldCount
    const newAfterIndex = newIndex + newCount
    const contextBefore = workingLines[oldIndex - 1] || ''
    const contextAfter = workingLines[oldIndex + oldCount] || ''
    const signature = createHash('sha256')
      .update(JSON.stringify([oldBlock, newBlock, contextBefore, contextAfter]))
      .digest('hex')
    const preview = [
      oldBlock.length ? `Working: ${previewLines(oldBlock)}` : 'Working: (no lines)',
      newBlock.length ? `Branch: ${previewLines(newBlock)}` : 'Branch: (no lines)',
    ].join(' · ')

    hunks.push({
      oldStart,
      oldCount,
      newStart,
      newCount,
      signature,
      preview,
      workingLineStart: oldContextStart + 1,
      branchLineStart: newContextStart + 1,
      workingBefore: workingLines.slice(oldContextStart, oldIndex),
      workingLines: oldBlock,
      workingAfter: workingLines.slice(oldAfterIndex, oldAfterIndex + 3),
      branchBefore: branchLines.slice(newContextStart, newIndex),
      branchLines: newBlock,
      branchAfter: branchLines.slice(newAfterIndex, newAfterIndex + 3),
    })
  }

  return hunks
}

export function replaceHunk(
  workingContent: string,
  branchContent: string,
  hunk: DiffHunk,
  eol: string,
): { start: number; end: number; replacement: string; content: string } {
  const workingLines = splitFileLines(workingContent)
  const branchLines = splitFileLines(branchContent)
  const oldStart = hunk.oldCount === 0 ? hunk.oldStart : hunk.oldStart - 1
  const oldEnd = oldStart + hunk.oldCount
  const newStart = hunk.newCount === 0 ? hunk.newStart : hunk.newStart - 1
  const newEnd = newStart + hunk.newCount
  const start = lineOffset(workingContent, oldStart)
  const end = lineOffset(workingContent, oldEnd)
  const oldSegment = workingContent.slice(start, end)
  const newLines = branchLines.slice(newStart, newEnd)
  let replacement = newLines.join(eol)

  if (
    hunk.oldCount === 0
    && oldStart >= workingLines.length
    && workingContent.length > 0
    && !/(?:\r\n|\n|\r)$/.test(workingContent)
  ) {
    replacement = `${eol}${replacement}`
  }
  if (end < workingContent.length) {
    if (newLines.length) replacement += eol
  } else if (
    newLines.length
    && newEnd >= branchLines.length
    && /(?:\r\n|\n|\r)$/.test(branchContent)
  ) {
    replacement += eol
  } else if (
    newLines.length
    && newEnd < branchLines.length
    && /(?:\r\n|\n|\r)$/.test(oldSegment)
  ) {
    replacement += eol
  }

  return {
    start,
    end,
    replacement,
    content: `${workingContent.slice(0, start)}${replacement}${workingContent.slice(end)}`,
  }
}

function splitFileLines(content: string): string[] {
  if (!content) return []
  const lines = content.split(/\r\n|\n|\r/)
  if (/(?:\r\n|\n|\r)$/.test(content)) lines.pop()
  return lines
}

function lineOffset(content: string, lineIndex: number): number {
  let offset = 0
  for (let line = 0; line < lineIndex; line += 1) {
    const match = /\r\n|\n|\r/.exec(content.slice(offset))
    if (!match) return content.length
    offset += match.index + match[0].length
  }
  return offset
}

function previewLines(lines: string[]): string {
  const summary = lines.slice(0, 2).join(' ↵ ')
  return lines.length > 2 ? `${summary} …` : summary
}
