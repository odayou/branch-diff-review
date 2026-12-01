const assert = require('node:assert/strict')
const path = require('node:path')
const test = require('node:test')
const { isStoredReviewState } = require('../out/reviewState')

const validState = {
  version: 2,
  root: path.resolve('test-workspace'),
  branch: 'main',
  commit: 'abc123',
  files: ['src/app.ts', 'README.md'],
  index: 0,
  handled: ['src/app.ts'],
  completed: false,
  resolvedHunks: { 'src/app.ts': ['signature'] },
}

test('accepts a compact, valid resumable review state', () => {
  assert.equal(isStoredReviewState(validState), true)
})

test('rejects unsafe paths and inconsistent session indices', () => {
  assert.equal(isStoredReviewState({ ...validState, files: ['../outside.txt'] }), false)
  assert.equal(isStoredReviewState({ ...validState, index: 2 }), false)
  assert.equal(isStoredReviewState({ ...validState, handled: ['missing.ts'] }), false)
})

test('accepts legacy states and validates optional refresh scope', () => {
  assert.equal(isStoredReviewState(validState), true)
  assert.equal(isStoredReviewState({ ...validState, scopePath: '' }), true)
  assert.equal(isStoredReviewState({ ...validState, scopePath: 'src/components' }), true)
  assert.equal(isStoredReviewState({ ...validState, scopePath: '../outside' }), false)
  assert.equal(isStoredReviewState({ ...validState, singleFile: 'yes' }), false)
})

test('persists only safe refs for refreshing moving branches or tags', () => {
  assert.equal(isStoredReviewState({ ...validState, referenceRef: 'refs/remotes/origin/master' }), true)
  assert.equal(isStoredReviewState({ ...validState, referenceRef: 'refs/tags/v1.2.0' }), true)
  assert.equal(isStoredReviewState({ ...validState, referenceRef: 'refs/heads/../outside' }), false)
})
