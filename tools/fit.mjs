// every tour step: is the tour bar fully inside the stage (no scrolling needed)?
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const W = +(process.env.W || 1440), H = +(process.env.H || 900)
const pg = await b.newPage({ viewport: { width: W, height: H } })
const errs = []; pg.on('pageerror', (e) => errs.push(e.message))
await pg.goto('http://localhost:4173/'); await pg.evaluate(([k, fs]) => localStorage.setItem(k + ':fs', fs), [process.env.KEY || 'ocean-crew-primer', process.env.FS || '2'])
const ids = ['1.1','1.2','1.3','2.1','2.2','2.3','3.1','3.2','3.3','3.4','4.1','5.1','5.2','6.2','6.3']
for (const id of ids) {
  await pg.goto('http://localhost:4173/#/l/' + id + '/1'); await pg.reload(); await pg.waitForTimeout(400)
  const n = await pg.locator('.tour-dot').count()
  let worst = 0
  for (let i = 0; i < n; i++) {
    const o = await pg.evaluate(() => { const st = document.querySelector('.stage-box').getBoundingClientRect(); const bar = document.querySelector('.tour-bar').getBoundingClientRect(); return Math.round(bar.bottom - st.bottom) })
    worst = Math.max(worst, o)
    if (i < n - 1) { await pg.click('[aria-label="Next point"]'); await pg.waitForTimeout(80) }
  }
  console.log(id, 'stops', n, 'overflow px', worst)
}
console.log('errors', errs); await b.close()
