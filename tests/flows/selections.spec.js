import { test, expect } from '@playwright/test'
import { start, nav, snapshot, createCaseload } from './common.js'

async function aligned(group) {
  await expect
    .poll(() =>
      group.evaluate((element) => {
        const current = element.querySelector('[aria-pressed=true], [data-highlighted]')
        const style = getComputedStyle(element, '::before')
        if (!current || style.transform === 'none') return 99
        const pose = new DOMMatrixReadOnly(style.transform)
        return Math.max(
          Math.abs(current.offsetLeft - pose.m41),
          Math.abs(current.offsetTop - pose.m42),
          Math.abs(current.offsetWidth - parseFloat(style.width)),
          Math.abs(current.offsetHeight - parseFloat(style.height)),
        )
      }),
    )
    .toBeLessThan(1)
}

test('sliding selections follow focus, pointer and quick reversals, with an immediate reduced-motion path', async ({
  page,
}, info) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('physio-clinic-theme', 'system'))
  await start(page)
  await nav(page, 'patients')
  const group = page.getByRole('group', { name: 'Patient status' })
  const button = (name) => group.getByRole('button', { name, exact: true })
  await expect(group).toBeVisible()
  await aligned(group)
  // Observe transitions without slowing down the UI or retaining any field values.
  await page.evaluate(() => {
    window.slides = 0
    window.valueChanges = 0
    document.addEventListener('transitionrun', (e) => {
      if (e.propertyName === 'transform' && e.target.matches('[data-slide]')) window.slides++
    })
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      if (options?.id === 'selected-value') window.valueChanges++
      return animate.call(this, frames, options)
    }
  })
  await button('Archived').click()
  await expect(button('Archived')).toHaveAttribute('aria-pressed', 'true')
  await aligned(group)
  await expect.poll(() => page.evaluate(() => window.slides)).toBeGreaterThan(0)
  await group.evaluate((group) => {
    const [first, second] = group.querySelectorAll('button')
    first.click()
    requestAnimationFrame(() => second.click())
  })
  await aligned(group)
  await expect(button('Archived')).toHaveAttribute('aria-pressed', 'true')
  const trigger = page.locator('.directory-tools .select-trigger')
  await trigger.click()
  const options = page.locator('.select-viewport:visible')
  await expect(page.getByRole('option', { name: 'Name', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('option', { name: 'Most recent' })).toBeFocused()
  await aligned(options)
  await snapshot(page, info, 'sliding-options')
  await page.keyboard.press('Enter')
  await expect(trigger).toHaveText('Most recent')
  await expect.poll(() => page.evaluate(() => window.valueChanges)).toBe(1)
  await trigger.click()
  await page.getByRole('option', { name: 'No visits' }).click()
  await expect(trigger).toHaveText('No visits')
  await expect.poll(() => page.evaluate(() => window.valueChanges)).toBe(2)
  await snapshot(page, info, 'sliding-filters')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button('Active').click()
  await aligned(group)
  expect(
    await group.evaluate((group) => getComputedStyle(group, '::before').transitionDuration),
  ).toBe('0s')
  await trigger.click()
  await page.getByRole('option', { name: 'Name', exact: true }).click()
  await expect(trigger).toHaveText('Name')
  expect(await page.evaluate(() => window.valueChanges)).toBe(2)
  await page.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await nav(page, 'inventory')
  const inventory = page.getByRole('group', { name: 'Show inventory' })
  await expect(inventory).toBeVisible()
  await inventory.evaluate((element) => {
    element.style.maxWidth = '232px'
  })
  const last = inventory.getByRole('button', { name: 'Archived' })
  const top = await page.evaluate(() => scrollY)
  await last.evaluate((button) => button.click())
  await aligned(inventory)
  await expect
    .poll(() =>
      last.evaluate(
        (button) =>
          button.getBoundingClientRect().right - button.parentElement.getBoundingClientRect().right,
      ),
    )
    .toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => scrollY)).toBe(top)
  await snapshot(page, info, 'sliding-overflow')
  expect(errors).toEqual([])
})

test('the pain scale and body tools keep the selection over the right control on a grid or a vertical strip', async ({
  page,
}, info) => {
  await start(page)
  await createCaseload(page)
  await page.getByRole('link', { name: /Chris Park.*Start note/ }).click()
  const score = page.getByRole('group', { name: 'Pain score' })
  const marks = score.locator('[data-slide]')
  await score.getByRole('button', { name: 'Pain 1 out of 10' }).click()
  await score.getByRole('button', { name: 'Pain 10 out of 10' }).click()
  await expect(score.getByRole('button', { pressed: true })).toHaveText('10')
  await aligned(marks)
  await score.getByRole('button', { name: 'Clear' }).click()
  await expect(marks).not.toHaveAttribute('data-marked', '')
  await page.getByText('Body map', { exact: true }).first().click()
  const group = (name) => page.getByRole('group', { name, exact: true })
  await group('Patient view').getByRole('button', { name: 'Back', exact: true }).click()
  await group('Map tool').getByRole('button', { name: 'Draw', exact: true }).click()
  await aligned(group('Patient view'))
  await aligned(group('Map tool'))
  await snapshot(page, info, 'sliding-tools')
  await page.setViewportSize({ width: info.project.name === 'desktop' ? 480 : 1140, height: 810 })
  await aligned(group('Patient view'))
  await aligned(group('Map tool'))
})
