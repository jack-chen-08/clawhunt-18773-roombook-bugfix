import { chromium } from '@playwright/test'

const base = process.env.SHOTS_BASE || 'http://127.0.0.1:3211'
const out = process.env.SHOTS_OUT || 'evidence/screenshots'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 960 } })

await page.goto(base)
await page.waitForSelector('[data-testid^="booking-row-"]')
await page.screenshot({ path: `${out}/home_2026-03-02.png`, fullPage: true })

await page.getByTestId('date-input').fill('2026-03-03')
await page.waitForSelector('[data-testid="status-10"]')
await page.getByTestId('cancel-10').click()
await page.waitForFunction(
  () => document.querySelector('[data-testid="status-10"]')?.textContent?.includes('已取消'),
)
await page.screenshot({ path: `${out}/cancelled_2026-03-03.png`, fullPage: true })

await browser.close()
console.log('shots written to', out)
