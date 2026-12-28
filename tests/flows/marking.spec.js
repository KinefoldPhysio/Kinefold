import { test, expect } from '@playwright/test'
import { start, createCaseload, snapshot } from './common.js'
import AxeBuilder from '@axe-core/playwright'
test('a single touch marks an area, confirms side and restores an accidental removal', async ({
  page,
}, info) => {
  await start(page)
  await createCaseload(page)
  await page.getByRole('link', { name: /Chris Park.*Start note/ }).click()
  await page.locator('[data-visit-tool=mapping]').click()
  const map = page.locator('.body-chart')
  const btn = (name) => map.getByRole('button', { name, exact: true })
  await snapshot(page, info, 'map-empty')
  const drawing = btn('Place a body marker')
  await btn('Circle').click()
  const box = await drawing.boundingBox()
  const pos = { x: Math.round(box.width * 0.72), y: Math.round(box.height * 0.21) }
  if (info.project.use.hasTouch) await drawing.tap({ position: pos })
  else await drawing.click({ position: pos })
  await expect(map.locator('.pin-list button')).toHaveCount(1)
  await expect(map.locator('ellipse')).toHaveCount(1)
  const region = page.getByPlaceholder('e.g. Left knee')
  await expect(region).toHaveValue('')
  await btn('Use Left shoulder').click()
  await expect(region).toHaveValue('Left shoulder')
  await page.getByLabel('Intensity / 10').fill('0')
  await btn('Remove marker').click()
  await expect(map.locator('ellipse')).toHaveCount(0)
  await btn('Undo last mark').click()
  await expect(region).toHaveValue('Left shoulder')
  await expect(page.getByLabel('Intensity / 10')).toHaveValue('0')
  await drawing.press('ArrowRight')
  await btn('Back').click()
  await btn('Circle').click()
  await drawing.press('Enter')
  await expect(map.locator('.pin-list button')).toHaveCount(2)
  await btn('Undo last mark').click()
  await expect(region).toHaveValue('Left shoulder')
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await map.scrollIntoViewIfNeeded()
  await snapshot(page, info, 'map-dark')
  if (info.project.name === 'desktop') {
    const scan = await new AxeBuilder({ page })
      .include('.body-chart')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  }
})
