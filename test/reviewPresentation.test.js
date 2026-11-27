const assert = require('node:assert/strict')
const test = require('node:test')
const { canHighlightLines } = require('../out/reviewPresentation')

test('allows syntax highlighting within the line and character budgets', () => {
  assert.equal(canHighlightLines([Array.from({ length: 400 }, () => 'x')]), true)
  assert.equal(canHighlightLines([['x'.repeat(40_000)]]), true)
})

test('skips syntax highlighting when either budget is exceeded', () => {
  assert.equal(canHighlightLines([Array.from({ length: 401 }, () => 'x')]), false)
  assert.equal(canHighlightLines([['x'.repeat(40_001)]]), false)
})
