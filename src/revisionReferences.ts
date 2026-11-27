export interface RevisionReference {
  kind: 'branch' | 'tag'
  name: string
  ref: string
}

export function parseRevisionReferences(output: string): RevisionReference[] {
  const references: RevisionReference[] = []
  for (const ref of output.split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
    if (ref.startsWith('refs/tags/')) {
      references.push({ kind: 'tag', name: ref.slice('refs/tags/'.length), ref })
    } else if (ref.startsWith('refs/heads/')) {
      references.push({ kind: 'branch', name: ref.slice('refs/heads/'.length), ref })
    } else if (ref.startsWith('refs/remotes/') && !ref.endsWith('/HEAD')) {
      references.push({ kind: 'branch', name: ref.slice('refs/remotes/'.length), ref })
    }
  }
  return references
}
