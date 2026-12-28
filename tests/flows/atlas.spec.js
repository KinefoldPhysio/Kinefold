import { test, expect } from '@playwright/test'
import { start, createCaseload } from './common.js'
test('2D findings open focused exercises without WebGL', async ({
  page,

}) => {
  await start(page)
  await createCaseload(page)
  await page.getByRole('link', { name: /Chris Park.*Start note/ }).click()
  await page.getByLabel('Treatment performed', { exact: true }).fill('Session observation')
  await page.locator('[data-visit-tool=mapping]').click()
  await expect(page.getByText('Explore in 3D')).toHaveCount(0)
  await page.getByLabel('Place a body marker').click()
  await page.getByPlaceholder('e.g. Left knee').fill('Left deltoid')
  await page.getByRole('button',{name:/Deltoids exercises/}).click()
  const library = page.locator('.library-dialog')
  await library.getByRole('button', { name: 'Forward arm raise', exact: true }).click()
  await expect(library.getByRole('button', { name: 'Use this exercise' })).toBeVisible()
})
