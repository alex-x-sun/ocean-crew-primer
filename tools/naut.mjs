import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const errs = []
for (const [w, h, path, out] of [[1440, 900, 'l/1.1/1', '/tmp/n1.png'], [1440, 900, 'l/2.2/2', '/tmp/n2.png'], [1200, 650, 'l/1.1/2', '/tmp/n3.png'], [1440, 900, 'l/3.1/2', '/tmp/n4.png'], [1440, 900, 'l/1.3/1', '/tmp/n5.png']]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', (e) => errs.push(e.message))
  await pg.goto('http://localhost:4174/#/' + path); await pg.waitForTimeout(600)
  await pg.screenshot({ path: out }); await pg.close()
}
console.log('errors', errs); await b.close()
