import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pg = await b.newPage({ viewport: { width: 420, height: 900 } })
const errs = []; pg.on('pageerror', (e) => errs.push(e.message))
await pg.goto('file://' + process.cwd() + '/dist-single/index.html')
await pg.getByRole('button', { name: /Start/ }).click()
await pg.getByRole('button', { name: 'Next →' }).click()
for (let pass = 1; pass <= 4; pass++) {
  const chips = pg.locator('div.flex.flex-wrap.gap-1\\.5 > button')
  const n = await chips.count()
  for (let i = 0; i < n; i++) await chips.nth(i).click()
  if (pass < 4) await pg.getByRole('button', { name: /Light up pass/ }).click()
}
await pg.waitForTimeout(500); console.log('lightup next enabled:', await pg.getByRole('button', { name: 'Next →' }).isEnabled())
await pg.screenshot({ path: '/tmp/e2e1.png', fullPage: true })
// gybe failure
await pg.goto('file://' + process.cwd() + '/dist-single/index.html')
console.log('errors', errs)
await b.close()
