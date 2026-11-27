const assert = require('node:assert/strict')
const test = require('node:test')
const { selectDefaultProjectFolder } = require('../out/projectScope')

test('prefers the active editor workspace over other workspace folders', () => {
  const activeProject = { name: 'active' }
  const otherProject = { name: 'other' }

  assert.equal(selectDefaultProjectFolder(activeProject, [otherProject], undefined), activeProject)
})

test('falls back to the first workspace folder and then the repository root', () => {
  const workspaceProject = { name: 'workspace' }
  const repositoryRoot = { name: 'repository' }

  assert.equal(selectDefaultProjectFolder(undefined, [workspaceProject], repositoryRoot), workspaceProject)
  assert.equal(selectDefaultProjectFolder(undefined, [], repositoryRoot), repositoryRoot)
  assert.equal(selectDefaultProjectFolder(undefined, [], undefined), undefined)
})
