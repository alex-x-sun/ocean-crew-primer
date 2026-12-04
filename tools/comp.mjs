import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pg = await b.newPage({ viewport: { width: 1280, height: 800 } })
await pg.goto('http://localhost:4173/'); await pg.evaluate(() => localStorage.clear())
await pg.goto('http://localhost:4173/#/l/1.3/5'); await pg.reload(); await pg.waitForTimeout(500)
console.log('after visiting:', await pg.textContent('header'))
await pg.screenshot({ path: '/tmp/c135.png' })
await b.close()
