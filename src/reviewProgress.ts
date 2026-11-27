export type ReviewProgressChange = 'reopened' | 'processed' | 'unchanged'

export function pruneResolvedSignatures(
  resolved: Set<string>,
  currentSignatures: readonly string[],
): void {
  const current = new Set(currentSignatures)
  for (const signature of resolved) {
    if (!current.has(signature)) resolved.delete(signature)
  }
}

export function reconcileFileProgress(
  path: string,
  signatures: readonly string[],
  resolved: ReadonlySet<string>,
  handled: Set<string>,
): ReviewProgressChange {
  if (signatures.some(signature => !resolved.has(signature))) {
    return handled.delete(path) ? 'reopened' : 'unchanged'
  }
  if (handled.has(path)) return 'unchanged'
  handled.add(path)
  return 'processed'
}
