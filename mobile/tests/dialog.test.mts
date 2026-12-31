import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attachDialogHost, openDialog, type Prompt } from '../src/dialog-actions.ts'

test('destructive confirmations require a single explicit approval on the current host', () => {
  const seen: Prompt[] = []
  let count = 0
  const action = { title: 'Delete?', destructive: true, onConfirm: () => count++ }
  assert.equal(openDialog(action), false)
  assert.equal(count, 0)
  const detach = attachDialogHost(item => seen.push(item))
  assert.equal(openDialog(action), true)
  assert.equal(openDialog(action), false)
  assert.equal(seen.length, 1)
  seen[0].resolve(false)
  assert.equal(seen[0].resolve(true), false)
  openDialog(action)
  detach()
  assert.equal(seen[1].resolve(true), false)
  assert.equal(count, 0)
  const stop = attachDialogHost(item => seen.push(item))
  openDialog(action)
  assert.equal(seen[2].resolve(true), true)
  assert.equal(seen[2].resolve(true), false)
  assert.equal(count, 1)
  stop()
})
