const assert = require('node:assert/strict')
const test = require('node:test')
const { getWebviewFormattingScript } = require('../out/webviewFormatting')

function getFormatter() {
  return new Function(`${getWebviewFormattingScript()}; return format;`)()
}

test('formats localized placeholders in Webview messages', () => {
  const format = getFormatter()

  assert.equal(format('{0} · {1}/{2}', 'src/file.vue', 2, 5), 'src/file.vue · 2/5')
  assert.equal(format('Reviewed {0}/{1} blocks', 3, 5), 'Reviewed 3/5 blocks')
  assert.equal(format('Difference {0}', 4), 'Difference 4')
  assert.equal(format('Working tree · line {0}', 17), 'Working tree · line 17')
})

test('preserves placeholders without values and does not reformat inserted values', () => {
  const format = getFormatter()

  assert.equal(format('{0} · {1}', '{1}'), '{1} · {1}')
  assert.equal(format('Tag {0}'), 'Tag {0}')
})
