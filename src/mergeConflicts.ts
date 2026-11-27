export type MergeConflictChoice = 'current' | 'incoming' | 'both' | 'base'

export interface MergeConflictRegion {
  start: number
  end: number
  current: string
  incoming: string
  base?: string
}

export interface UnmergedIndexEntry {
  objectId: string
  stage: 1 | 2 | 3
  path: string
}

interface SourceLine {
  start: number
  end: number
  text: string
}

function getLines(content: string): SourceLine[] {
  const lines: SourceLine[] = []
  let start = 0
  while (start < content.length) {
    const newline = content.indexOf('\n', start)
    const end = newline === -1 ? content.length : newline + 1
    const text = content.slice(start, end).replace(/\r?\n$/, '')
    lines.push({ start, end, text })
    start = end
  }
  return lines
}

function getMarkerSize(line: string, marker: '<' | '|' | '>' | '='): number | undefined {
  const pattern = marker === '='
    ? /^(={7,})$/
    : new RegExp(`^([${marker}]{7,})(?:\\s.*)?$`)
  const match = pattern.exec(line)
  return match?.[1].length
}

export function findMergeConflictRegions(content: string): MergeConflictRegion[] {
  const lines = getLines(content)
  const regions: MergeConflictRegion[] = []

  for (let startIndex = 0; startIndex < lines.length; startIndex++) {
    const markerSize = getMarkerSize(lines[startIndex].text, '<')
    if (!markerSize) continue

    let separatorIndex = -1
    let baseIndex = -1
    for (let index = startIndex + 1; index < lines.length; index++) {
      if (getMarkerSize(lines[index].text, '|') === markerSize && baseIndex === -1) {
        baseIndex = index
      } else if (getMarkerSize(lines[index].text, '=') === markerSize) {
        separatorIndex = index
        break
      }
    }
    if (separatorIndex === -1 || (baseIndex !== -1 && baseIndex > separatorIndex)) continue

    let endIndex = separatorIndex + 1
    while (
      endIndex < lines.length
      && getMarkerSize(lines[endIndex].text, '>') !== markerSize
    ) {
      endIndex++
    }
    if (endIndex === lines.length) continue

    const currentEnd = baseIndex === -1 ? separatorIndex : baseIndex
    regions.push({
      start: lines[startIndex].start,
      end: lines[endIndex].end,
      current: content.slice(lines[startIndex].end, lines[currentEnd - 1]?.end ?? lines[startIndex].end),
      incoming: content.slice(lines[separatorIndex].end, lines[endIndex].start),
      base: baseIndex === -1
        ? undefined
        : content.slice(lines[baseIndex].end, lines[separatorIndex - 1]?.end ?? lines[baseIndex].end),
    })
    startIndex = endIndex
  }

  return regions
}

export function getUnresolvedMergeConflictCount(content: string): number {
  const regions = findMergeConflictRegions(content)
  let unresolvedMarkers = 0
  let regionIndex = 0
  for (const line of getLines(content)) {
    while (regionIndex < regions.length && regions[regionIndex].end <= line.start) {
      regionIndex++
    }
    if (
      regionIndex < regions.length
      && line.start >= regions[regionIndex].start
      && line.start < regions[regionIndex].end
    ) {
      continue
    }
    if (
      getMarkerSize(line.text, '<')
      || getMarkerSize(line.text, '|')
      || getMarkerSize(line.text, '>')
      || getMarkerSize(line.text, '=')
    ) {
      unresolvedMarkers++
    }
  }
  return regions.length + unresolvedMarkers
}

export function resolveMergeConflict(
  content: string,
  conflictIndex: number,
  choice: MergeConflictChoice,
): string {
  const conflict = findMergeConflictRegions(content)[conflictIndex]
  if (!conflict) throw new RangeError('The selected merge conflict no longer exists.')

  let replacement: string
  switch (choice) {
    case 'current':
      replacement = conflict.current
      break
    case 'incoming':
      replacement = conflict.incoming
      break
    case 'both':
      replacement = conflict.current + conflict.incoming
      break
    case 'base':
      if (conflict.base === undefined) {
        throw new RangeError('The selected merge conflict has no base section.')
      }
      replacement = conflict.base
      break
    default: {
      const exhaustive: never = choice
      throw new Error(`Unknown merge conflict choice: ${exhaustive}`)
    }
  }

  return content.slice(0, conflict.start) + replacement + content.slice(conflict.end)
}

export function parseUnmergedIndexEntries(output: string): UnmergedIndexEntry[] {
  const entries: UnmergedIndexEntry[] = []
  for (const record of output.split('\0')) {
    if (!record) continue
    const tab = record.indexOf('\t')
    if (tab === -1) continue
    const match = /^\d+ ([0-9a-f]+) ([123])$/.exec(record.slice(0, tab))
    if (!match) continue
    entries.push({
      objectId: match[1],
      stage: Number(match[2]) as 1 | 2 | 3,
      path: record.slice(tab + 1),
    })
  }
  return entries
}
