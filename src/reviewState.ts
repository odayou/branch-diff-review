import { isAbsolute } from 'path'
import { isValidProjectScopePath } from './projectReviewFiles'
import { isValidRevisionRef } from './revisionReferences'

export interface StoredReviewState {
  version: 2
  root: string
  branch: string
  commit: string
  referenceRef?: string
  scopePath?: string
  singleFile?: boolean
  files: string[]
  index: number
  handled: string[]
  completed: boolean
  resolvedHunks: Record<string, string[]>
}

export function isStoredReviewState(value: unknown): value is StoredReviewState {
  if (!value || typeof value !== 'object') return false
  const state = value as Partial<StoredReviewState>
  if (
    state.version !== 2
    || typeof state.root !== 'string'
    || !isAbsolute(state.root)
    || typeof state.branch !== 'string'
    || typeof state.commit !== 'string'
    || (state.referenceRef !== undefined && !isValidRevisionRef(state.referenceRef))
    || (state.scopePath !== undefined && !isValidProjectScopePath(state.scopePath))
    || (state.singleFile !== undefined && typeof state.singleFile !== 'boolean')
    || !Array.isArray(state.files)
    || !state.files.length
    || !state.files.every(isSafeGitPath)
    || new Set(state.files).size !== state.files.length
    || !Number.isInteger(state.index)
    || state.index! < 0
    || state.index! >= state.files.length
    || !Array.isArray(state.handled)
    || !state.handled.every(path => typeof path === 'string' && state.files!.includes(path))
    || new Set(state.handled).size !== state.handled.length
    || typeof state.completed !== 'boolean'
    || (state.completed && state.handled.length !== state.files.length)
    || !state.resolvedHunks
    || typeof state.resolvedHunks !== 'object'
    || Array.isArray(state.resolvedHunks)
  ) {
    return false
  }

  return Object.entries(state.resolvedHunks).every(([path, signatures]) =>
    state.files!.includes(path)
    && Array.isArray(signatures)
    && signatures.every(signature => typeof signature === 'string'),
  )
}

function isSafeGitPath(value: unknown): value is string {
  return typeof value === 'string'
    && value.length > 0
    && !isAbsolute(value)
    && !value.startsWith('/')
    && !value.includes('\\')
    && !value.split('/').some(segment => segment === '..' || segment === '')
}
