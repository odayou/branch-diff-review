const assert = require('node:assert/strict')
const test = require('node:test')
const { pruneResolvedSignatures, reconcileFileProgress } = require('../out/reviewProgress')

test('prunes resolved difference fingerprints that no longer exist', () => {
  const resolved = new Set(['current', 'stale'])

  pruneResolvedSignatures(resolved, ['current'])

  assert.deepEqual([...resolved], ['current'])
})

test('reopens a processed file when a new difference is found', () => {
  const handled = new Set(['src/file.ts'])
  const result = reconcileFileProgress(
    'src/file.ts',
    ['previously-reviewed', 'new-difference'],
    new Set(['previously-reviewed']),
    handled,
  )

  assert.equal(result, 'reopened')
  assert.equal(handled.has('src/file.ts'), false)
})

test('marks files with no remaining unresolved differences as processed', () => {
  const handled = new Set()
  const result = reconcileFileProgress('src/file.ts', [], new Set(), handled)

  assert.equal(result, 'processed')
  assert.equal(handled.has('src/file.ts'), true)
})

test('leaves unprocessed files open while unresolved differences remain', () => {
  const handled = new Set()
  const result = reconcileFileProgress('src/file.ts', ['unresolved'], new Set(), handled)

  assert.equal(result, 'unchanged')
  assert.equal(handled.has('src/file.ts'), false)
})
