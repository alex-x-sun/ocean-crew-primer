import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const errs = []
const shots = (process.env.SHOTS || 'l/1.1/1:3,l/2.1/1:1,l/1.2/1:1,l/4.1/1:0').split(',')
for (const s of shots) {
  const [path, clicks] = s.split(':')
  const pg = await b.newPage({ viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) } }); pg.on('pageerror', (e) => errs.push(e.message))
  await pg.goto('http://localhost:4173/#/' + path); await pg.waitForTimeout(500)
  for (let i = 0; i < +clicks; i++) { await pg.click('[aria-label="Next point"]'); await pg.waitForTimeout(150) }
  await pg.waitForTimeout(300)
  const out = '/tmp/t-' + path.replace(/\//g, '_') + '-' + clicks + (process.env.W || '') + '.png'
  await pg.screenshot({ path: out }); console.log(out); await pg.close()
}
console.log('errors', errs); await b.close()
