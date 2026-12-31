import { test, expect } from '@playwright/test'
import { start, nav, call, snapshot } from './common.js'
test('the main navigation stays in place during a slow page change and rapid backtracking', async ({
  page,
}, info) => {
  await start(page)
  const desktop = info.project.name === 'desktop'
  const tablet = info.project.name === 'tablet'
  const menu = page.getByRole('navigation', {
    name: desktop || tablet ? 'Main menu' : 'Mobile menu',
  })
  const link = (name) => menu.getByRole('link', { name, exact: true })
  await expect(link('My Day')).toBeVisible()
  if (desktop) {
    await page.getByRole('button', { name: 'Collapse menu' }).click()
    await snapshot(page, info, 'compact-rail')
    await page.getByRole('button', { name: 'Expand menu' }).click()
    await expect(page.locator('.rail-label').first()).toBeVisible()
  }
  const surface = await menu.elementHandle()
  let ready
  const wait = new Promise((resolve) => (ready = resolve))
  let triggered = false
  await page.route(/\/assets\/Patients-[^/]+\.js$/, async (r) => {
    triggered = true
    await wait
    await r.continue()
  })
  const before = await menu.boundingBox()
  try {
    await link('Patients').click()
    await expect.poll(() => triggered).toBe(true)
    await expect(page.locator('main')).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('status', { name: 'Opening page' })).toBeAttached()
    await expect(page.locator('main h1')).toHaveText('My Day')
    await link('My Day').click()
  } finally {
    ready()
  }
  await expect(link('My Day')).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByRole('heading', { name: 'My Day', level: 1 })).toBeVisible()
  await link('Patients').click()
  await expect(page.getByRole('heading', { name: 'Patients', level: 1 })).toBeVisible()
  expect(await surface.evaluate((el) => el.isConnected)).toBe(true)
  expect((await menu.boundingBox()).y).toBeCloseTo(before.y, 0)
  if (desktop || tablet)
    await expect
      .poll(async () => {
        const current = await link('Patients').boundingBox()
        const marker = await page.locator('.rail-selection').boundingBox()
        return Math.abs(marker.y - current.y)
      })
      .toBeLessThan(1)
  await snapshot(page, info, 'rail-directory')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  await link('Calendar').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Calendar', exact: true })).toBeVisible()
  expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0)
})
test('opening a chart and going back restores position and search after a delayed response', async ({
  page,
}) => {
  test.setTimeout(150000)
  await start(page)
  const { member } = await call(page, 'access')
  for (let index = 1; index <= 32; index++)
    await call(page, 'patients', 'POST', {
      name: 'Test person ' + String(index).padStart(2, '0'),
      practitioner: member.id,
    })
  await nav(page, 'patients')
  const field = page.getByPlaceholder('Name, phone or diagnosis')
  await field.fill('Test person')
  const link = page.locator('.person').filter({ hasText: 'Test person 23' })
  await link.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(link).toBeInViewport()
  const y = await page.evaluate(() => scrollY)
  expect(y).toBeGreaterThan(200)
  await link.click()
  await expect(page.getByRole('heading', { name: 'Test person 23', level: 1 })).toBeVisible()
  await page.route(/\/api\/records/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 165))
    await route.continue()
  })
  await page.goBack()
  await expect(field).toHaveValue('Test person')
  await expect(link).toBeInViewport()
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => scrollY)) - y))
    .toBeLessThanOrEqual(await page.evaluate(() => innerHeight / 2))
})
