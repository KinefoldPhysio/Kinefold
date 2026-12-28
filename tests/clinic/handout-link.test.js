import assert from 'node:assert/strict'
import { test } from 'node:test'
import { programGrant } from '../../src/lib/handout-link.js'

const origin = 'https://clinic.example.test'
const token = 'a_B-' + '2'.repeat(39)
const link = origin + '/home-exercises#' + token

test('a pasted handout is accepted only at this clinic origin and the exact grant path', () => {
  assert.equal(programGrant('  ' + link + '\n', origin), token)
  assert.equal(programGrant(link, ''), '')
  for (const url of [
    token,
    link.slice(0, -1),
    link + '_',
    link.replace('#', '?token='),
    link.replace('#', '?other=1#'),
    link.replace('home-', 'other/../home-'),
    link.replace('https', 'http'),
    link.replace(origin, origin + '.example.test'),
    link.replace(origin, origin + ':443'),
    link.replace('clinic', 'person@clinic'),
    link.replace('_', ' '),
    link.replace('_', '='),
    link.replace('https://', 'javascript:'),
  ])
    assert.equal(programGrant(url, origin), '')
})
