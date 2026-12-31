// Uses the in-memory clinic created by npm run test:server. Only localhost and the QA emulator.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const assert = require('node:assert/strict')
const { run } = require('./emulator.cjs')
const origin = 'http://127.0.0.1:5189'
async function test() {
  const { admin } = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../artifacts/mobile-qa/fixture.json'), 'utf8'),
  )
  assert.equal(admin.email, 'admin@mobile.test')
  let auth = ''
  async function request(
    route,
    body,
    method = body ? 'POST' : 'GET',
    authorization = auth,
    status = 200,
  ) {
    const headers = {
      Accept: 'application/json',
      ...(authorization ? { Authorization: authorization } : {}),
      ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() } : {}),
    }
    const r = await fetch(origin + '/api' + route, {
      headers,
      body: body ? JSON.stringify(body) : undefined,
      method,
      redirect: 'error',
    })
    if (status === 200 ? !r.ok : r.status !== status)
      throw Error(method + ' ' + route + ' unexpected status ' + r.status)
    return r.status === 204 ? null : r.json()
  }
  const account = await request('/local/login', admin)
  auth = 'Bearer ' + account.access_token
  const { today } = await request('/day')
  const { patients } = await request('/records?view=visits')
  const p = patients.find((p) => p.name === 'Casey Hill')
  assert.ok(p, 'Start the synthetic clinic first')
  const { library } = await import('../../src/lib/movements.js')
  const { videoFor } = await import('../../src/lib/library-videos.js')
  const entry = library.find((e) => e.name === 'Band external rotation')
  const visit = await request('/visits', {
    patient_id: p.id,
    session_date: today,
    status: 'complete',
    treatment: 'Synthetic exercise link test',
    program: {
      instructions: '',
      items: [
        {
          reference: entry.id,
          name: entry.name,
          cue: entry.cue,
          sets: 2,
          reps: 8,
          seconds: null,
          frequency: 'Daily',
          resistance: '',
          video: videoFor(entry.id)?.id || '',
        },
      ],
    },
  })
  const url = '/visits/' + visit.id + '/sharing'
  let grant
  try {
    grant = await request(url, { version: visit.version, consent: true, replace_id: null, days: 7 })
    if (!grant.link.startsWith(origin + '/home-exercises#'))
      throw Error('Only loopback plans are allowed')
    const plan = (body, status) =>
      request('/program', body, 'POST', 'Program ' + new URL(grant.link).hash.slice(1), status)
    const result = await plan({})
    assert.deepEqual(Object.keys(result).sort(), [
      'done',
      'expires',
      'practice',
      'program',
      'today',
    ])
    assert.deepEqual(result.done, [])
    if (process.argv.includes('--emulator')) {
      await run(
        [
          'launch',
          'tap:Open my exercise plan',
          'tap:#0',
          'testPlan',
          'wait:550',
          'tap:Open plan',
          'check:Band external rotation',
          'tap:Done today',
          'check:1 of 1 done',
          'shot:handout',
        ],
        grant.link,
      )
    } else await plan({ index: 0, checked: true })
    assert.deepEqual((await plan({})).done, [0])
    assert.deepEqual((await request(url)).days[0].done, [0])
    assert.deepEqual((await plan({ index: 0, checked: false })).done, [])
    await request(url, { id: grant.id }, 'DELETE')
    await plan({}, 404)
    if (process.argv.includes('--emulator'))
      await run(['down', 'check:expired or was withdrawn', 'shot:expired'])
    console.log('Private handout, completion, clinician feedback and revocation passed')
  } finally {
    await request('/visits/' + visit.id, { version: visit.version }, 'DELETE')
  }
}
test().catch((error) => {
  console.error(error.message.replace(/#[\w-]{43}/g, '[redacted]'))
  process.exitCode = 1
})
