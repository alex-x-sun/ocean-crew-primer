// Smoke test: open every step of every lesson (single screen), collect console errors, screenshot each.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
const W = +(process.env.W || 1440), H = +(process.env.H || 900), OUT = process.env.OUT || '/tmp/shots'
mkdirSync(OUT, { recursive: true })
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pg = await b.newPage({ viewport: { width: W, height: H } })
const errs = []
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && !/404|Failed to load/.test(m.text()) && errs.push(m.text()))
await pg.goto('http://localhost:4173/#/l/1.1/1'); await pg.waitForTimeout(400)
const ids = await pg.$$eval('nav button[class*="w-full"]', (bs) => bs.map((b) => b.textContent))
console.log('outline entries', ids.length)
const lessons = ['lang.1','1.1','lang.3','lang.4','ph.1','ph.3','ph.2','ph.4','1.2','1.3','6.1','3.1','3.2','capstone','2.2','2.3','3.3','3.4','5.1','5.2','knot.intro','knot.bowline','knot.fig8','knot.clove','knot.rtthh','knot.reef','knot.sheetbend','knot.rolling','knots','rope.coil','brief','moor','anchor','words','helm','lights','sound','vhf','6.3','6.2','4.1','4.2','4.3']
for (const id of lessons) {
  await pg.goto(`http://localhost:4173/#/l/${id}/1`); await pg.waitForTimeout(250)
  const n = await pg.$$eval('main button.flex-1', (x) => x.length)
  for (let s = 1; s <= n; s++) {
    await pg.goto(`http://localhost:4173/#/l/${id}/${s}`); await pg.waitForTimeout(250)
    const over = await pg.evaluate(() => document.documentElement.scrollHeight > innerHeight + 2)
    if (over && W >= 1024) console.log('page scrolls at', id, s)
    await pg.screenshot({ path: `${OUT}/${id}-${s}.png` })
  }
  console.log(id, n, 'steps', errs.length ? errs.splice(0) : 'ok')
}
await b.close()
