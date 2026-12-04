import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pg = await b.newPage({ viewport: { width: 1000, height: 1000 } })
const errs = []; pg.on('pageerror', (e) => errs.push(e.message))
const U = 'http://localhost:4173/#/'
// Gybe drill with failure
await pg.goto(U + 'l/3.2'); await pg.getByRole('button', { name: 'Next →' }).click()
await pg.getByText('Flake the sheet clear to run — KEEP the safety turn').click(); await pg.getByRole('button', { name: /Next call/ }).click()
await pg.getByText('“Yes!” — or “No!” with an arm in the air').click(); await pg.getByRole('button', { name: /Next call/ }).click()
await pg.getByText('Release the headsail sheet now to get ahead').click()
await pg.waitForTimeout(300); await pg.screenshot({ path: '/tmp/e2-gybe.png', fullPage: true })
// arena
await pg.goto(U + 'l/5.2'); await pg.getByRole('button', { name: 'Next →' }).click()
await pg.locator('svg g.hit').first().click(); await pg.waitForTimeout(300)
await pg.screenshot({ path: '/tmp/e2-arena.png', fullPage: true })
// trim lab: set slider
await pg.goto(U + 'l/2.2'); await pg.getByRole('button', { name: 'Next →' }).click()
const set = async (i, v) => pg.locator('input[type=range]').nth(i).evaluate((el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, v)
await set(0, 50); await pg.waitForTimeout(200)
await pg.getByRole('button', { name: /Next task/ }).click(); await set(0, 50); await pg.waitForTimeout(200)
await pg.getByRole('button', { name: /Next task/ }).click()
await pg.getByRole('button', { name: /Luff up/ }).click(); await pg.waitForTimeout(200)
await pg.screenshot({ path: '/tmp/e2-trim.png', fullPage: true })
await set(1, 50); await pg.waitForTimeout(300)
console.log('trim next enabled', await pg.getByRole('button', { name: 'Next →' }).isEnabled())
console.log(errs); await b.close()
