const assert = require('node:assert/strict')
const test = require('node:test')
const { parseDiffHunks, replaceHunk } = require('../out/hunkDiff.js')

test('replaces only the selected lines and preserves surrounding content', () => {
  const working = 'before\nold\nafter\n'
  const branch = 'before\nnew\nafter\n'
  const [hunk] = parseDiffHunks('@@ -2 +2 @@', working, branch)

  assert.equal(replaceHunk(working, branch, hunk, '\n').content, 'before\nnew\nafter\n')
})

test('inserts a branch block between existing lines', () => {
  const working = 'alpha\nomega\n'
  const branch = 'alpha\nadded\nomega\n'
  const [hunk] = parseDiffHunks('@@ -1,0 +2 @@', working, branch)

  assert.match(hunk.signature, /^[a-f0-9]{64}$/)
  assert.equal(hunk.oldCount, 0)
  assert.equal(hunk.oldStart, 1)
  assert.equal(replaceHunk(working, branch, hunk, '\n').content, branch)
})

test('deletes only the selected working block', () => {
  const working = 'one\ntwo\nthree\n'
  const branch = 'one\nthree\n'
  const [hunk] = parseDiffHunks('@@ -2 +1,0 @@', working, branch)

  assert.equal(hunk.newCount, 0)
  assert.equal(hunk.newStart, 1)
  assert.equal(replaceHunk(working, branch, hunk, '\n').content, branch)
})

test('keeps a contiguous working-only block as one hunk against the branch', () => {
  const working = 'before\none\ntwo\nthree\nafter\n'
  const branch = 'before\nafter\n'
  const hunks = parseDiffHunks('@@ -2,3 +1,0 @@', working, branch)

  assert.equal(hunks.length, 1)
  assert.deepEqual(hunks[0].workingLines, ['one', 'two', 'three'])
  assert.deepEqual(hunks[0].branchLines, [])
  assert.equal(hunks[0].newCount, 0)
})

test('preserves CRLF and applies a final insertion without adding an unwanted newline', () => {
  const working = 'alpha'
  const branch = 'alpha\r\nadded'
  const [hunk] = parseDiffHunks('@@ -1,0 +2 @@', working, branch)

  assert.equal(replaceHunk(working, branch, hunk, '\r\n').content, branch)
})
