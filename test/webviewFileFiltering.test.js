const assert = require('node:assert/strict')
const test = require('node:test')
const { getWebviewFileFilteringScript } = require('../out/webviewFileFiltering')

function getFilterFiles() {
  return new Function(`${getWebviewFileFilteringScript()}; return filterFiles;`)()
}

test('shows only files matching the final query text', () => {
  const files = [
    { path: 'src/ActiveFile.vue' },
    { path: 'src/OtherFile.vue' },
    { path: 'docs/guide.md' },
  ]
  const { matches, visibleFiles } = getFilterFiles()(files, ' otherfile ', 100)

  assert.deepEqual(matches.map(file => file.path), ['src/OtherFile.vue'])
  assert.deepEqual(visibleFiles.map(file => file.path), ['src/OtherFile.vue'])
})

test('keeps the result count while limiting the rendered list', () => {
  const files = Array.from({ length: 105 }, (_, index) => ({ path: `src/file-${index}.ts` }))
  const { matches, visibleFiles } = getFilterFiles()(files, 'src/file-', 100)

  assert.equal(matches.length, 105)
  assert.equal(visibleFiles.length, 100)
  assert.equal(visibleFiles[99].path, 'src/file-99.ts')
})
