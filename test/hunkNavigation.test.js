const assert = require('node:assert/strict')
const test = require('node:test')
const { getHunkNavigation } = require('../out/hunkNavigation')

test('moves through hunks in the current file before crossing file boundaries', () => {
  assert.deepEqual(getHunkNavigation(0, 3, 'next', 0, 2), { type: 'hunk', index: 1 })
  assert.deepEqual(getHunkNavigation(1, 3, 'previous', 1, 2), { type: 'hunk', index: 0 })
  assert.deepEqual(getHunkNavigation(2, 3, 'next', 0, 2), { type: 'file', direction: 'next' })
  assert.deepEqual(getHunkNavigation(0, 3, 'previous', 1, 2), { type: 'file', direction: 'previous' })
})

test('skips empty files while within project bounds and reports project boundaries', () => {
  assert.deepEqual(getHunkNavigation(0, 0, 'next', 0, 2), { type: 'file', direction: 'next' })
  assert.deepEqual(getHunkNavigation(0, 0, 'previous', 1, 2), { type: 'file', direction: 'previous' })
  assert.deepEqual(getHunkNavigation(0, 1, 'previous', 0, 2), { type: 'boundary', direction: 'previous' })
  assert.deepEqual(getHunkNavigation(0, 1, 'next', 1, 2), { type: 'boundary', direction: 'next' })
})
