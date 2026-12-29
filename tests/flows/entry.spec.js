import { test, expect } from '@playwright/test'
import { snapshot, start, createCaseload, call } from './common.js'
import { library } from '../../src/lib/movements.js'
import { drafted, parseExercise } from '../../src/lib/prescriptions.js'
test('patients can use a private link without signing up or following an arbitrary destination', async ({
  page,
}, info) => {
  const btn = (name) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await page.getByRole('button', { name: /^Clinic/ }).click()
  await page.getByLabel('Email address').fill('staff@example.test')
  await btn('Change access').click()
  await page.getByRole('button', { name: /^Patient/ }).click()
  await expect(page.getByText('Your exercise plan', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveCount(0)
  await snapshot(page, info, 'patient-entry')
  const rejected = []
  page.on('request', (r) => {
    if (r.url().includes('other-clinic.invalid') || r.url().includes('/api/program'))
      rejected.push('unexpected request')
  })
  await page
    .getByLabel('Exercise link')
    .fill('https://other-clinic.invalid/home-exercises#' + 'k'.repeat(43))
  await btn('Open exercises').click()
  await expect(page.getByRole('alert')).toContainText('complete private')
  expect(rejected).toEqual([])
  await btn('Change access').click()
  await page.getByRole('button', { name: /^Clinic/ }).click()
  await expect(page.getByLabel('Email address')).toHaveValue('')
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password')
  await btn('Show password').click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await btn('Hide password').click()
  await btn('Change access').click()
  await page.evaluate(() => localStorage.setItem('physio-clinic-theme', 'dark'))
  await page.reload()
  await expect(page.getByRole('button', { name: /^Clinic/ })).toBeVisible()
  await snapshot(page, info, 'welcome-dark')
  await page.getByRole('button', { name: /^Clinic/ }).click()
  await snapshot(page, info, 'entry-dark')
  await start(page)
  const { patients, today } = await createCaseload(page)
  const exercise = parseExercise({
    ...drafted(library[0]),
    sets: '1',
    reps: '5',
    frequency: 'Weekly',
  })
  const s = await call(page, 'visits', 'POST', {
    patient_id: patients[0].id,
    session_date: today,
    status: 'complete',
    treatment: 'Test',
    program: { items: [exercise], instructions: 'A private exercise' },
  })
  const { link } = await call(page, 'visits/' + s.id + '/sharing', 'POST', {
    days: 7,
    consent: true,
    version: 1,
    replace_id: null,
  })
  const visitor = await page.context().browser().newPage({ viewport: page.viewportSize() })
  try {
    await visitor.goto(new URL(link).origin)
    await visitor.getByRole('button', { name: /^Patient/ }).click()
    await visitor.getByLabel('Exercise link').fill(link)
    await visitor.getByRole('button', { name: 'Open exercises' }).click()
    await expect(visitor.getByText('A private exercise')).toBeVisible()
    expect(visitor.url()).toBe(new URL(link).origin + '/')
    await visitor.getByRole('button', { name: 'Close plan' }).click()
    await expect(visitor.getByLabel('Exercise link')).toHaveValue('')
    expect(
      await visitor.evaluate(() => JSON.stringify([sessionStorage, localStorage])),
    ).not.toContain(new URL(link).hash.slice(1))
  } finally {
    await visitor.close()
  }
})
