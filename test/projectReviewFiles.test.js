const assert = require('node:assert/strict')
const test = require('node:test')
const {
  isPathInProjectScope,
  isValidProjectScopePath,
  reconcileProjectFileProgress,
} = require('../out/projectReviewFiles')

test('refresh keeps current position and completed files that remain in scope', () => {
  const result = reconcileProjectFileProgress({
    files: ['src/a.ts', 'src/b.ts'],
    index: 1,
    handled: new Set(['src/a.ts']),
  }, ['src/a.ts', 'src/b.ts', 'src/c.ts'])

  assert.deepEqual(result.files, ['src/a.ts', 'src/b.ts', 'src/c.ts'])
  assert.equal(result.index, 1)
  assert.deepEqual([...result.handled], ['src/a.ts'])
  assert.equal(result.completed, false)
})

test('refresh moves to a nearby remaining file and drops stale progress', () => {
  const result = reconcileProjectFileProgress({
    files: ['src/a.ts', 'src/b.ts', 'src/c.ts'],
    index: 1,
    handled: new Set(['src/a.ts', 'src/b.ts']),
  }, ['src/a.ts', 'src/c.ts'])

  assert.equal(result.index, 1)
  assert.deepEqual([...result.handled], ['src/a.ts'])
  assert.equal(result.completed, false)
})

test('accepts repository-root scope and rejects unsafe scope paths', () => {
  assert.equal(isValidProjectScopePath(''), true)
  assert.equal(isValidProjectScopePath('src/components'), true)
  assert.equal(isValidProjectScopePath('../outside'), false)
  assert.equal(isValidProjectScopePath('src\\components'), false)
  assert.equal(isValidProjectScopePath('C:/outside'), false)
})

test('matches project directory scopes without including similarly-prefixed siblings', () => {
  assert.equal(isPathInProjectScope('src/components/Form.vue', 'src/components'), true)
  assert.equal(isPathInProjectScope('src/components-old/Form.vue', 'src/components'), false)
  assert.equal(isPathInProjectScope('src/other/Form.vue', ''), true)
  assert.equal(isPathInProjectScope('src/other/Other.vue', 'src/other/Form.vue', true), false)
  assert.equal(isPathInProjectScope('src/other/Form.vue', 'src/other/Form.vue', true), true)
})
