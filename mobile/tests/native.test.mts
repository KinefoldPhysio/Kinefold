import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVault } from '../src/vault.ts'
import {
  tone,
  eventColors,
  intakeBody,
  appointmentDraft,
  bookingBody,
  isClinician,
  matches,
  fitDrawnCircle,
  safeWebLink,
  tabSwipeOutcome,
  when,
} from '../src/logic.ts'
import { permissions } from '../../src/lib/roles.js'
import { paymentSummary, parseUsd } from '../../src/lib/revenue.js'
import { reportDates, seriesFor } from '../../src/lib/reporting.js'
import { pricePayload } from '../../src/lib/visits.js'
import { nextBalance, stockStatus } from '../../src/lib/operations.js'
import { importTabs } from '../../src/lib/template-transfer.js'
import { watchLink } from '../../src/lib/prescriptions.js'
import { library } from '../../src/lib/movements.js'
import { videoFor } from '../../src/lib/library-videos.js'
function storage() {
  const data = new Map<string, string>()
  let failed = ''
  return {
    data,
    fail: (key: string) => (failed = key),
    vault: createVault({
      setItemAsync: async (key, value) => {
        if (failed === key) throw Error('Interrupted')
        data.set(key, value)
      },
      getItemAsync: async (key) => data.get(key) ?? null,
      deleteItemAsync: async (key) => {
        data.delete(key)
      },
    }),
  }
}
test('Secure storage commits complete chunks and cleans up a replaced session', async () => {
  const { data, vault } = storage()
  const raw = 'مرحبا 🏥'.repeat(600)
  await vault.setItem('one', raw)
  assert.equal(await vault.getItem('one'), raw)
  assert.ok(data.size > 2)
  for (const v of data.values()) assert.ok(Buffer.byteLength(v) <= 1800)
  await vault.setItem('one', 'shorter')
  assert.equal(data.size, 2)
  await vault.removeItem('one')
  assert.equal(data.size, 0)
})
test('interruption while rotating credentials keeps the last complete session', async () => {
  const { data, vault, fail } = storage()
  await vault.setItem('x', 'first')
  fail('x')
  await assert.rejects(vault.setItem('x', 'next'.repeat(800)))
  assert.equal(await vault.getItem('x'), 'first')
  assert.equal(data.size, 2)
  data.delete([...data.keys()].find((k) => k !== 'x')!)
  assert.equal(await vault.getItem('x'), null)
})
test('a pending session write cannot relogin after logout', async () => {
  const { vault, data } = storage()
  await Promise.all([
    vault.setItem('key', 'A'.repeat(700)),
    vault.setItem('key', 'B'.repeat(1000)),
    vault.removeItem('key'),
  ])
  assert.equal(data.size, 0)
})
const doctor = { id: 'a', job: 'admin' },
  other = { id: 'b', job: 'junior' },
  desk = { id: 'c', job: 'secretary' }
const person = { id: 'p', name: 'Casey Hill', practitioner: 'a', phone: '+1 202 555 0100' }
test('the assigned clinician and cover have clinical access, reception does not', () => {
  assert.equal(isClinician(person, doctor), true)
  assert.equal(isClinician(person, other), false)
  assert.equal(isClinician({ ...person, cover: 'b' }, other), true)
  assert.equal(isClinician({ ...person, cover: 'c' }, desk), false)
  assert.equal(permissions(desk).clinical, false)
  assert.equal(permissions(desk).payments, true)
  assert.equal(permissions(other).prescribe, false)
  assert.equal(permissions({ ...other, prescribe: true }).prescribe, true)
  assert.equal(matches(person, '202555'), true)
  assert.equal(matches(person, 'cAsEy'), true)
  assert.equal(matches(person, 'unknown'), false)
})
test('a receptionist gets a clinician for bookings, never themselves', () => {
  const draft = appointmentDraft(undefined, undefined, desk, [desk, doctor], 'UTC', '2026-01-15')
  assert.equal(draft.practitioner, 'a')
  assert.throws(() => bookingBody(draft), /Select a patient/)
  assert.equal(bookingBody({ ...draft, status: 'blocked' }).patient_id, null)
})
test('new bookings and series obey the same bounds as the API', () => {
  const f = appointmentDraft(undefined, person, doctor, [doctor], 'UTC', '2026-01-12', '13:30')
  assert.deepEqual(bookingBody(f), {
    day: '2026-01-12',
    time: '13:30',
    duration: 60,
    practitioner: 'a',
    patient_id: 'p',
    service: 'Physiotherapy',
    room_id: null,
    status: 'pending',
    repeat: 1,
    interval: 1,
  })
  for (const duration of [0, 4, 481, 5.1, NaN]) assert.throws(() => bookingBody({ ...f, duration }))
  for (const repeat of [0, 53, NaN]) assert.throws(() => bookingBody({ ...f, repeat }))
  assert.equal(bookingBody({ ...f, repeat: '12', interval: '2' }).repeat, 12)
})
test('existing booking uses clinic time, revision and immutable patient', () => {
  const prior = {
    starts_at: '2026-05-01T21:00:00Z',
    ends_at: '2026-05-01T21:45:00Z',
    patient_id: 'p',
    version: 4,
    room_id: null,
    practitioner: 'a',
    status: 'confirmed',
  }
  const d = appointmentDraft(prior, person, doctor, [doctor], 'Asia/Beirut')
  assert.equal(d.day, '2026-05-02')
  assert.equal(d.time, '00:00')
  assert.equal(d.duration, 45)
  const change = bookingBody(d, prior)
  assert.equal(change.version, 4)
  assert.equal('patient_id' in change, false)
  assert.equal('repeat' in change, false)
  assert.ok(when(prior.starts_at, 'Asia/Beirut').includes('12:00'))
})
test('intake keeps zero, false and existing summaries while validating required fields', () => {
  const value = {
    tabs: [
      {
        questions: [
          { id: 'flag', label: 'Follow-up', type: 'boolean', required: true },
          { id: 'n', label: 'Number', type: 'number' },
          { id: 'skip', type: 'text' },
        ],
      },
    ],
    answers: { flag: false, n: '0', skip: '  ' },
    summary: 'Keep this',
  }
  assert.deepEqual(intakeBody(value).answers, { flag: false, n: 0 })
  assert.equal(value.answers.n, '0')
  assert.throws(() => intakeBody({ ...value, answers: {} }), /required/)
  assert.throws(() => intakeBody({ ...value, answers: { flag: true, n: 'abc' } }), /number/)
})
test('only the expected HTTPS destinations receive an authorization link', () => {
  const api = 'https://clinic.example'
  assert.equal(safeWebLink(api + '/start', api), api + '/start')
  for (const link of [
    'http://clinic.example',
    'https://clinic.example.other.example/',
    'https://s@clinic.example',
    'javascript:alert(0)',
  ])
    assert.throws(() => safeWebLink(link, api))
})
test('soft calendar colors retain WCAG AA contrast in both palettes', () => {
  const luma = (hex: string) =>
    hex
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  for (const state of [...Object.keys(eventColors), 'unknown'])
    for (const mode of [true, false]) {
      const { fg, bg } = tone(state, mode)
      const a = luma(fg),
        b = luma(bg)
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, state)
    }
})
test('service charges and partial receipts retain cent precision', () => {
  assert.equal(parseUsd('29.90'), 2990)
  const pay = pricePayload(
    { amount: '45.25', received: 'yes', method: 'cash', paid_at: '2026-01-01' },
    1,
  )
  assert.equal(pay.amount_cents, 4525)
  assert.throws(() => parseUsd('45.254'))
  const totals = paymentSummary([
    pay,
    { payment_received: false, amount_cents: 10000, collected_cents: 3000 },
  ])
  assert.equal(totals.received, 7525)
  assert.equal(totals.pendingTotal, 7000)
})
test('daily, weekly and monthly reports stop at today and preserve totals', () => {
  for (const period of ['day', 'week', 'month'])
    assert.equal(reportDates({ period }, '2026-12-29').end, '2026-12-29')
  const daily = Array.from({ length: 18 }, (_, i) => ({
    day: '2026-03-' + String(i + 1).padStart(2, '0'),
    receipts: 123,
  }))
  assert.equal(
    seriesFor(daily).points.reduce((s, v) => s + v.receipts, 0),
    18 * 123,
  )
})
test('inventory prevents overspending and marks expiry and low stock', () => {
  assert.equal(nextBalance(3, 'used', 4), null)
  assert.equal(nextBalance(3, 'received', 4), 7)
  assert.equal(
    stockStatus(
      { archived: false, expires_on: '2026-11-01', quantity: 1, reorder_at: 1 },
      '2026-12-01',
    ).alerts.length,
    2,
  )
})
test('the shared library contains real demonstration links and no placeholders', () => {
  assert.ok(library.length > 30)
  for (const e of library) {
    const video = videoFor(e.id)
    assert.match(watchLink(video?.id) || '', /^https:\/\/(www\.)?youtube\.com\//, e.name)
  }
})
test('template import skips duplicate questions and stops conflicting types', () => {
  const t = {
    id: 't',
    title: 'History',
    questions: [{ id: 'q', label: 'Duration?', type: 'text', options: [] }],
  }
  assert.equal(importTabs([t], [t], 'append')[0].questions.length, 1)
  assert.throws(() =>
    importTabs([t], [{ ...t, questions: [{ ...t.questions[0], type: 'boolean' }] }], 'append'),
  )
})
test('tab swipes advance inner tabs and hand off at the edges', () => {
  assert.deepEqual(tabSwipeOutcome(0, 3, -60, 5), { kind: 'tab', index: 1 })
  assert.deepEqual(tabSwipeOutcome(1, 3, -60, 5), { kind: 'tab', index: 2 })
  assert.deepEqual(tabSwipeOutcome(2, 3, -60, 5), { kind: 'page', delta: 1 })
  assert.deepEqual(tabSwipeOutcome(0, 3, 60, 5), { kind: 'page', delta: -1 })
  assert.deepEqual(tabSwipeOutcome(2, 3, 60, 5), { kind: 'tab', index: 1 })
  assert.deepEqual(tabSwipeOutcome(0, 3, 60, 5, true), { kind: 'tab', index: 1 })
  assert.deepEqual(tabSwipeOutcome(2, 3, -60, 5, true), { kind: 'tab', index: 1 })
  assert.deepEqual(tabSwipeOutcome(2, 3, 60, 5, true), { kind: 'page', delta: 1 })
  assert.deepEqual(tabSwipeOutcome(0, 3, -60, 5, true), { kind: 'page', delta: -1 })
  assert.deepEqual(tabSwipeOutcome(1, 3, -10, 0), { kind: 'none' })
  assert.deepEqual(tabSwipeOutcome(1, 3, -40, 40), { kind: 'none' })
  assert.deepEqual(tabSwipeOutcome(-1, 3, -60, 0), { kind: 'none' })
})
test('body map circle fitting snaps rough loops and supports radial drag fallback', () => {
  // Rough loop around (50, 30) with radius ~10% x 5%
  const loop = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 15) * Math.PI * 2
    return [50 + Math.cos(a) * 10, 30 + Math.sin(a) * 5]
  })
  const snapped = fitDrawnCircle(loop)
  assert.ok(snapped)
  assert.ok(Math.abs(snapped.x - 50) <= 0.5)
  assert.ok(Math.abs(snapped.y - 30) <= 0.5)
  assert.ok(Math.abs(snapped.shape.rx - 10) <= 0.5)
  assert.ok(Math.abs(snapped.shape.ry - 5) <= 0.5)
  // Straight radial drag from (40, 40) to (55, 40) -> true visual circle centered at (40, 40)
  const radial = fitDrawnCircle([
    [40, 40],
    [47, 40],
    [55, 40],
  ])
  assert.ok(radial)
  assert.equal(radial.x, 40)
  assert.equal(radial.y, 40)
  assert.ok(Math.abs(radial.shape.rx - 15) <= 0.2)
  assert.ok(Math.abs(radial.shape.ry - 7.5) <= 0.2)
})
