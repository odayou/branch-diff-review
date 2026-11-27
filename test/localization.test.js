const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const ts = require('typescript')

const root = path.join(__dirname, '..')

function readJson(fileName) {
  return JSON.parse(fs.readFileSync(path.join(root, fileName), 'utf8'))
}

function collectLocalizationKeys(fileName) {
  const filePath = path.join(root, fileName)
  const source = ts.createSourceFile(
    filePath,
    fs.readFileSync(filePath, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  )
  const keys = new Set()

  function visit(node) {
    if (
      ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 't'
      && node.expression.expression.getText(source).endsWith('l10n')
    ) {
      const [message] = node.arguments
      if (message && (ts.isStringLiteral(message) || ts.isNoSubstitutionTemplateLiteral(message))) {
        keys.add(message.text)
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(source)
  return keys
}

test('runtime and package localization bundles cover every referenced message', () => {
  const runtimeKeys = new Set([
    ...collectLocalizationKeys('src/extension.ts'),
    ...collectLocalizationKeys('src/reviewPanel.ts'),
    ...collectLocalizationKeys('src/mergeResolutionPanel.ts'),
  ])
  runtimeKeys.add('file')
  runtimeKeys.add('project')

  const manifest = readJson('package.json')
  const manifestKeys = [...JSON.stringify(manifest).matchAll(/%([^%]+)%/g)].map(match => match[1])
  const runtimeBundles = [
    readJson('l10n/bundle.l10n.json'),
    readJson('l10n/bundle.l10n.zh-cn.json'),
  ]
  const packageBundles = [
    readJson('package.nls.json'),
    readJson('package.nls.zh-cn.json'),
  ]

  for (const [index, bundle] of runtimeBundles.entries()) {
    for (const key of runtimeKeys) {
      assert.equal(typeof bundle[key], 'string', `runtime bundle ${index} is missing "${key}"`)
    }
  }
  for (const [index, bundle] of packageBundles.entries()) {
    for (const key of manifestKeys) {
      assert.equal(typeof bundle[key], 'string', `package bundle ${index} is missing "${key}"`)
    }
  }
})

test('Chinese package settings group title follows the VS Code display language', () => {
  const english = readJson('package.nls.json')
  const chinese = readJson('package.nls.zh-cn.json')

  assert.notEqual(chinese['configuration.title'], english['configuration.title'])
  assert.match(chinese['configuration.title'], /[\u4e00-\u9fff]/)
})
