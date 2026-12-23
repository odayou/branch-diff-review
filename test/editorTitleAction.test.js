const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const {
  getRepositoryRelativePath,
  getEditorTitleRepositoryState,
  hasUncommittedChanges,
} = require('../out/editorTitleAction')
const packageJson = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'))

const rootPath = path.resolve('workspace')
const filePath = path.join(rootPath, 'src', 'index.ts')
const repository = {
  rootPath,
  workingTreeChanges: [],
  indexChanges: [],
}

test('shows the editor action for staged, unstaged, and unsaved changes in the active repository', () => {
  assert.equal(hasUncommittedChanges(filePath, false, [{
    ...repository,
    workingTreeChanges: [filePath],
  }]), true)
  assert.equal(hasUncommittedChanges(filePath, false, [{
    ...repository,
    indexChanges: [filePath],
  }]), true)
  assert.equal(hasUncommittedChanges(filePath, true, [repository]), true)
})

test('reads changed file URIs from the VS Code Git API state', () => {
  const state = getEditorTitleRepositoryState({
    rootPath,
    workingTreeChanges: [{ uri: { fsPath: filePath } }],
    indexChanges: [],
    mergeChanges: [],
  })

  assert.deepEqual(state.workingTreeChanges, [filePath])
  assert.equal(hasUncommittedChanges(filePath, false, [state]), true)
})

test('does not show the editor action for clean files or files outside Git repositories', () => {
  assert.equal(hasUncommittedChanges(filePath, false, [repository]), false)
  assert.equal(hasUncommittedChanges(filePath, true, []), false)
  assert.equal(hasUncommittedChanges(path.resolve('another-workspace', 'index.ts'), true, [repository]), false)
})

test('creates a Git path within the owning repository and rejects outside files', () => {
  assert.equal(getRepositoryRelativePath(rootPath, filePath), 'src/index.ts')
  assert.equal(
    getRepositoryRelativePath(rootPath, path.resolve('another-workspace', 'index.ts')),
    undefined,
  )
})

test('gates the editor title menu on the changed-file context', () => {
  const editorTitleAction = packageJson.contributes.menus['editor/title']
    .find(item => item.command === 'gitDiffReview.compareActiveFileWithBranch')
  const command = packageJson.contributes.commands
    .find(item => item.command === 'gitDiffReview.compareActiveFileWithBranch')
  assert.match(editorTitleAction.when, /gitDiffReview\.activeFileHasUncommittedChanges/)
  assert.equal(command.icon, '$(git-compare)')
  assert.ok(packageJson.activationEvents.includes('onStartupFinished'))
})
