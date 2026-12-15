const assert = require('node:assert/strict')
const Module = require('node:module')
const test = require('node:test')
const vm = require('node:vm')

test('uses workspace-relative diff colors and keeps comparison-side labels visible', () => {
  const originalLoad = Module._load
  Module._load = function (request, parent, isMain) {
    if (request === 'vscode') {
      return {
        env: { language: 'en' },
        l10n: { t: message => message },
      }
    }
    return originalLoad.call(this, request, parent, isMain)
  }

  let getReviewHtml
  try {
    ;({ getReviewHtml } = require('../out/reviewPanel'))
  } finally {
    Module._load = originalLoad
  }

  const html = getReviewHtml({ cspSource: 'vscode-resource:' }, 'test-nonce')
  const script = /<script nonce="test-nonce">([\s\S]*?)<\/script>/.exec(html)?.[1]

  assert.ok(script)
  assert.doesNotThrow(() => new vm.Script(script))
  assert.match(html, /\.working \.line\.changed, \.branch \.line\.deletion-point \{ background: var\(--vscode-diffEditor-insertedLineBackground/)
  assert.match(html, /\.branch \.line\.changed, \.working \.line\.insertion-point \{ background: var\(--vscode-diffEditor-removedLineBackground/)
  assert.match(html, /\.sticky-review-header \{ position: sticky/)
  assert.match(html, />Current workspace<\/strong>/)
  assert.match(html, /id="reference-label"/)
  assert.match(html, /Workspace-only additions are here/)
  assert.match(html, /id="loading-state"[^>]*>Preparing comparison…/)
  assert.match(script, /send\('navigate-hunk', \{ direction \}\)/)
  assert.match(script, /pendingHunkDirection === 'next' \? 0 : state\.hunks\.length - 1/)
  assert.match(html, /data-action="refresh-review"/)
  assert.match(html, /data-action="change-reference"/)
  assert.match(html, /Change comparison target/)
  assert.match(script, /send\('change-reference'\)/)
  assert.match(script, /state\.emptyReview/)
  assert.match(script, /let busy = true/)
})
