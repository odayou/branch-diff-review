export interface RevisionReference {
  kind: 'branch' | 'tag'
  name: string
  ref: string
}

export function isValidRevisionRef(value: unknown): value is string {
  if (
    typeof value !== 'string'
    || !/^(refs\/heads|refs\/remotes|refs\/tags)\//.test(value)
    || /[\u0000-\u0020\u007f~^:?*\\[]/.test(value)
    || value.includes('..')
    || value.includes('//')
    || value.includes('@{')
    || value.endsWith('/')
    || value.endsWith('.')
  ) {
    return false
  }
  return value.split('/').every(segment =>
    segment.length > 0
    && !segment.startsWith('.')
    && !segment.toLowerCase().endsWith('.lock'),
  )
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
