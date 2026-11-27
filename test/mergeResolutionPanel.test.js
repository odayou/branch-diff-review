const assert = require('node:assert/strict')
const Module = require('node:module')
const vm = require('node:vm')
const test = require('node:test')

test('generates a syntactically valid conflict-resolution Webview script', () => {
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

  let getMergeResolutionHtml
  try {
    ;({ getMergeResolutionHtml } = require('../out/mergeResolutionPanel'))
  } finally {
    Module._load = originalLoad
  }

  const html = getMergeResolutionHtml({ cspSource: 'vscode-resource:' }, 'test-nonce')
  const script = /<script nonce="test-nonce">([\s\S]*?)<\/script>/.exec(html)?.[1]

  assert.ok(script)
  assert.doesNotThrow(() => new vm.Script(script))
  assert.match(html, /Save and Stage Resolved File/)
})
