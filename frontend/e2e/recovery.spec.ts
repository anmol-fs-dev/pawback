import { expect, test } from '@playwright/test'

/**
 * End-to-End Recovery Journey covering PRD §15.4 scenarios 1–14.
 * Runs the finder steps inside a fresh unauthenticated browser context.
 */
test('full pet QR recovery lifecycle (owner + unauthenticated finder)', async ({
  page,
  browser,
}) => {
  const uniqueEmail = `e2e-${Date.now()}@example.com`

  // 1. Register owner
  await page.goto('/register')
  await page.getByLabel(/Full name/i).fill('E2E Owner')
  await page.getByLabel(/Email address/i).fill(uniqueEmail)
  await page.getByLabel(/Mobile number/i).fill('9876543210')
  await page.getByLabel(/^Password$/i).fill('StrongPass123')
  await page.getByLabel(/Confirm password/i).fill('StrongPass123')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: /Create Account/i }).click()
  await expect(page).toHaveURL(/\/dashboard/)

  // 2. Create pet with minimal valid PNG photo
  await page.goto('/dashboard/pets/new')
  await page.getByLabel(/Pet name/i).fill('MiloE2E')
  await page.getByLabel(/Show direct CALL OWNER button/i).check()
  await page.getByLabel(/Show direct WhatsApp button/i).check()

  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  await page.locator('input[type="file"]').setInputFiles({
    name: 'milo.png',
    mimeType: 'image/png',
    buffer: tinyPng,
  })
  await page.getByRole('button', { name: /Save Pet Profile/i }).click()
  await expect(page).toHaveURL(/\/dashboard\/pets\//)
  await expect(page.getByRole('heading', { name: 'MiloE2E' })).toBeVisible()

  // 3. Generate QR tag
  await page.getByRole('link', { name: /Manage QR Tags/i }).click()
  await page.getByRole('button', { name: /Generate QR Tag/i }).click()
  const qrUrlText = (await page.locator('code').first().textContent())?.trim() ?? ''
  expect(qrUrlText).toContain('/p/')

  // 4. Verify unauthenticated finder context
  const finderCtx = await browser.newContext()
  const finderPage = await finderCtx.newPage()
  await finderPage.goto(qrUrlText)
  await expect(finderPage.getByRole('heading', { name: 'MiloE2E' })).toBeVisible()
  await expect(finderPage.getByRole('link', { name: /WHATSAPP OWNER/i })).toBeVisible()
  await expect(finderPage.getByRole('link', { name: /CALL OWNER/i })).toBeVisible()

  // 5. Submit found-pet report without account or GPS
  await finderPage.getByRole('link', { name: /I Have Found This Pet/i }).click()
  await finderPage.getByLabel(/Your name/i).fill('Kind Finder')
  await finderPage.getByLabel(/Mobile number/i).fill('9811122233')
  await finderPage.getByLabel(/Message for the owner/i).fill('Safe with me near the park gate.')
  await finderPage.getByRole('button', { name: /Send Found-Pet Report/i }).click()
  await expect(finderPage.getByRole('heading', { name: /Report Submitted/i })).toBeVisible()

  // 6. Owner sees report & activates Lost Mode
  await page.getByRole('link', { name: /Back to MiloE2E/i }).click()
  await page.getByRole('link', { name: /Scans & Reports/i }).click()
  await expect(page.getByText('Kind Finder')).toBeVisible()

  await page.getByRole('link', { name: /Back to MiloE2E/i }).click()
  await page.getByRole('button', { name: /Activate Lost Mode/i }).click()
  await page.getByRole('button', { name: /Confirm Missing Alert/i }).click()
  await expect(page.getByText(/Missing/i).first()).toBeVisible()

  // 7. Finder reloads -> sees Missing banner
  await finderPage.goto(qrUrlText)
  await expect(finderPage.getByText(/Missing Pet — Please Help/i)).toBeVisible()

  // 8. Owner revokes QR tag -> old URL no longer exposes profile
  await page.getByRole('link', { name: /Manage QR Tags/i }).click()
  await page.getByRole('button', { name: /Revoke/i }).first().click()
  await page.getByRole('button', { name: /Confirm Revoke/i }).click()

  await finderPage.goto(qrUrlText)
  await expect(finderPage.getByText(/QR Tag Inactive/i)).toBeVisible()
  await expect(finderPage.getByRole('heading', { name: 'MiloE2E' })).toHaveCount(0)

  await finderCtx.close()
})
