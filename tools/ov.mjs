import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } })
await pg.goto('http://localhost:4173/#/l/1.1/3'); await pg.waitForTimeout(400)
if (process.env.TOP) { await pg.getByRole('button', { name: 'Top view' }).click(); await pg.waitForTimeout(1200) }
for (const pass of [1,2,3,4]) {
  if (pass > 1) { /* reveal all passes via chips is slow; read tappable only */ }
}
const r = await pg.$$eval('g.hit', (gs) => gs.map((g) => { const c = g.querySelector('circle'); return [g.getAttribute('aria-label'), +c.getAttribute('cx'), +c.getAttribute('cy'), +c.getAttribute('r')] }))
for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const d = Math.hypot(r[i][1]-r[j][1], r[i][2]-r[j][2]); if (d < 22) console.log(r[i][0], r[j][0], d.toFixed(1)) }
await b.close()
