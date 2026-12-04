import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const errs = []
for (const fs of ['0', '3']) for (const path of (process.env.P || 'l/2.1/1,l/1.3/1').split(',')) {
  const pg = await b.newPage({ viewport: { width: +(process.env.W || 390), height: +(process.env.H || 844) }, deviceScaleFactor: 1 })
  pg.on('pageerror', (e) => errs.push(e.message))
  await pg.goto('http://localhost:4173/'); await pg.evaluate(([k, v]) => localStorage.setItem(k + ':fs', v), [process.env.KEY || 'ocean-crew-primer', fs])
  await pg.goto('http://localhost:4173/#/' + path); await pg.reload(); await pg.waitForTimeout(600)
  const m = await pg.evaluate(() => ({ svgW: Math.round(document.querySelector('.stage svg').getBoundingClientRect().width), txt: getComputedStyle(document.querySelector('.stage svg text')).fontSize, pad: getComputedStyle(document.querySelector('.stage')).paddingLeft, body: getComputedStyle(document.querySelector('.explain') || document.body).fontSize }))
  const out = `/tmp/fs${fs}-${path.replace(/\//g, '_')}.png`; await pg.screenshot({ path: out }); console.log(out, JSON.stringify(m)); await pg.close()
}
console.log('errors', errs); await b.close()
