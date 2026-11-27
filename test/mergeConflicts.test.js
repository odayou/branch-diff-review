const assert = require('node:assert/strict')
const test = require('node:test')
const {
  findMergeConflictRegions,
  getUnresolvedMergeConflictCount,
  parseUnmergedIndexEntries,
  resolveMergeConflict,
} = require('../out/mergeConflicts')

test('resolves current and incoming sections without changing surrounding text', () => {
  const source = [
    'before',
    '<<<<<<< HEAD',
    'current',
    '=======',
    'incoming',
    '>>>>>>> feature',
    'after',
    '',
  ].join('\n')

  assert.deepEqual(findMergeConflictRegions(source).map(({ current, incoming }) => [
    current,
    incoming,
  ]), [['current\n', 'incoming\n']])
  assert.equal(resolveMergeConflict(source, 0, 'current'), 'before\ncurrent\nafter\n')
  assert.equal(resolveMergeConflict(source, 0, 'incoming'), 'before\nincoming\nafter\n')
  assert.equal(resolveMergeConflict(source, 0, 'both'), 'before\ncurrent\nincoming\nafter\n')
  assert.equal(getUnresolvedMergeConflictCount(source), 1)
})

test('supports diff3 base sections, custom marker sizes, and CRLF files', () => {
  const source = [
    '<<<<<<<< ours',
    'current',
    '|||||||| base',
    'base',
    '========',
    'incoming',
    '>>>>>>>> theirs',
    '',
  ].join('\r\n')
  const [conflict] = findMergeConflictRegions(source)

  assert.equal(conflict.current, 'current\r\n')
  assert.equal(conflict.base, 'base\r\n')
  assert.equal(conflict.incoming, 'incoming\r\n')
  assert.equal(resolveMergeConflict(source, 0, 'base'), 'base\r\n')
  assert.equal(getUnresolvedMergeConflictCount(source), 1)
})

test('ignores malformed conflict marker sequences and rejects stale choices', () => {
  const source = '<<<<<<< ours\ncurrent\n=======\nincoming\n'

  assert.deepEqual(findMergeConflictRegions(source), [])
  assert.equal(getUnresolvedMergeConflictCount(source), 2)
  assert.throws(() => resolveMergeConflict(source, 0, 'current'), RangeError)
})

test('parses staged conflict entries without breaking paths containing spaces or tabs', () => {
  const entries = parseUnmergedIndexEntries([
    `100644 ${'a'.repeat(40)} 1\tfolder/file name.ts\0`,
    `100644 ${'b'.repeat(40)} 2\tfolder/file\tname.ts\0`,
    'malformed entry\0',
  ].join(''))

  assert.deepEqual(entries, [
    { objectId: 'a'.repeat(40), stage: 1, path: 'folder/file name.ts' },
    { objectId: 'b'.repeat(40), stage: 2, path: 'folder/file\tname.ts' },
  ])
})
