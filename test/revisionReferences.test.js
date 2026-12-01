const assert = require('node:assert/strict')
const test = require('node:test')
const { isValidRevisionRef, parseRevisionReferences } = require('../out/revisionReferences')

test('parses local and remote branches and tags into distinct choices', () => {
  const references = parseRevisionReferences([
    'refs/heads/main',
    'refs/remotes/origin/release',
    'refs/remotes/origin/HEAD',
    'refs/tags/v1.2.0',
    'refs/tags/main',
    'refs/notes/commits',
    '',
  ].join('\n'))

  assert.deepEqual(references, [
    { kind: 'branch', name: 'main', ref: 'refs/heads/main' },
    { kind: 'branch', name: 'origin/release', ref: 'refs/remotes/origin/release' },
    { kind: 'tag', name: 'v1.2.0', ref: 'refs/tags/v1.2.0' },
    { kind: 'tag', name: 'main', ref: 'refs/tags/main' },
  ])
})

test('validates stored branch and tag references before resolving them', () => {
  assert.equal(isValidRevisionRef('refs/remotes/origin/master'), true)
  assert.equal(isValidRevisionRef('refs/heads/feature/topic'), true)
  assert.equal(isValidRevisionRef('refs/tags/v1.2.0'), true)
  assert.equal(isValidRevisionRef('refs/heads/../outside'), false)
  assert.equal(isValidRevisionRef('refs/remotes/origin/master^{commit}'), false)
  assert.equal(isValidRevisionRef('refs/notes/commits'), false)
})
