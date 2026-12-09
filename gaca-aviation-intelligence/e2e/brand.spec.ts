import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 1920, height: 1080 } })

test('Cloudera is the default brand and one tap switches back to SE, remembered on reload', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear()
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.goto('/#/overview?view=experts&lang=en')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-brand', 'cloudera')
  await expect(page.getByTestId('brand-logo').first()).toHaveAttribute('alt', 'Cloudera')
  await page.getByTestId('brand-switch').click()
  await expect(html).toHaveAttribute('data-brand', 'se')
  await expect(page.getByTestId('brand-logo').first()).toHaveAttribute('alt', 'Saudi Electricity')
  await expect(page).toHaveURL(/brand=se/)
  await page.goto('/#/overview?view=experts&lang=en')
  await expect(html).toHaveAttribute('data-brand', 'se')
})

test('?brand= pins the brand, also in kiosk mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/#/?kiosk=1&tour=0.1&stories=khobar&reload=0&brand=se')
  await expect(page.locator('html')).toHaveAttribute('data-brand', 'se')
  await expect(page.getByTestId('presenter-bar')).toBeVisible()
  await expect(page).toHaveURL(/brand=se/)
})
