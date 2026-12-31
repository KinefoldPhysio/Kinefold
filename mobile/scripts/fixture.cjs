// Local emulator only. The sandbox creates a new in-memory database each run.
const { fork } = require('node:child_process')
const { randomUUID, randomBytes } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const dir = path.join(root, 'artifacts', 'mobile-qa')
const key = path.join(dir, 'fixture.json')
fs.mkdirSync(dir, { recursive: true })
const origin = 'http://127.0.0.1:5189'
const server = fork(path.join(root, 'scripts', 'local.js'), ['--device'], {
  cwd: root,
  env: { ...process.env, NODE_ENV: 'test' },
  silent: true,
})
function close() {
  if (server.connected) server.send('shutdown')
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
process.stdin.on('data', (data) => {
  if (String(data).trim() === 'stop') close()
})
server.stderr.on('data', (b) => {
  if (String(b).includes('EADDRINUSE')) console.error('Port already in use')
})
server.once('exit', (code) => {
  if (created) fs.rmSync(key, { force: true })
  process.stdin.pause()
  process.exitCode = process.exitCode || code || 0
})
let created = false
server.stdout.on('data', (b) => {
  if (!String(b).includes('synthetic data only, ' + origin) || created) return
  created = true
  setup().catch((error) => {
    console.error(error.message)
    close()
    process.exitCode = 1
  })
})
async function setup() {
  const auth = { email: 'admin@mobile.test', password: randomBytes(12).toString('hex') }
  function request(token) {
    return async (path, body, method = body ? 'POST' : 'GET') => {
      const r = await fetch(origin + '/api' + path, {
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() } : {}),
        },
        method,
        body: body ? JSON.stringify(body) : undefined,
      })
      const result = r.status === 204 ? null : await r.json()
      if (!r.ok)
        throw Error(
          path + ' fixture failed (' + r.status + ') ' + (result?.error || 'Check request'),
        )
      return result
    }
  }
  const login = await request()('/local/register', auth)
  const ask = request(login.access_token)
  await ask('/practice', { name: 'Avery Lane', practice: 'Studio Motion', zone: 'Asia/Beirut' })
  const { practice, member } = await ask('/access')
  const hours = Object.fromEntries(
    Array.from({ length: 7 }, (_, day) => [String(day), ['06:00', '23:00']]),
  )
  await ask(
    '/practice',
    {
      name: practice.name,
      zone: practice.zone,
      hours,
      address: '',
      phone: '',
      faq: '',
      partnership: '',
      reminders: false,
      reminder_hours: 24,
      revision: practice.revision,
    },
    'PUT',
  )
  const { today } = await ask('/day')
  const people = []
  for (const [name, condition, age] of [
    ['Casey Hill', 'Shoulder stiffness', 34],
    ['Morgan Park', 'Ankle rehabilitation', 42],
    ['Sam Quinn', 'Neck stiffness', 29],
    ['Jamie Ford', 'Knee rehabilitation', 48],
    ['Robin Bell', 'Elbow pain', 38],
  ]) {
    people.push(
      await ask('/patients', {
        practitioner: member.id,
        name,
        phone: '',
        age,
        condition,
        contact_allowed: false,
        goals: 'Return to daily activities',
      }),
    )
  }
  for (const [i, p] of people.entries()) {
    await ask('/appointments', {
      day: today,
      time: ['08:00', '10:30', '13:00', '17:00', '20:00'][i],
      duration: i === 1 ? 45 : 60,
      service: [
        'Follow-up',
        'Initial assessment',
        'Physiotherapy',
        'Follow-up',
        'Initial assessment',
      ][i],
      status: ['completed', 'confirmed', 'pending', 'confirmed', 'pending'][i],
      patient_id: p.id,
      practitioner: member.id,
    })
  }
  await ask('/rooms', { name: 'Room 1', shared: false, active: true })
  const recep = { email: 'desk@mobile.test', password: randomBytes(12).toString('hex') }
  await ask('/invitations', { name: 'Taylor Dean', email: recep.email, job: 'secretary' })
  const staff = request((await request()('/local/register', recep)).access_token)
  const invite = (await staff('/access')).invitations[0]
  await staff('/invitations/' + invite.id + '/respond', { accept: true })
  const staffInfo = await staff('/records')
  if (staffInfo.patients.some((p) => p.condition))
    throw Error('Clinical information in administrative response')
  fs.writeFileSync(key, JSON.stringify({ admin: auth, desk: recep, today }), { mode: 0o600 })
  console.log('Synthetic Kinefold clinic ready for local native QA')
}
