import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const [w, h, path, out] of [[1440, 900, 'l/3.1/2', '/tmp/nav-wide.png'], [1024, 768, 'l/5.2/2', '/tmp/nav-narrow.png'], [1440, 900, 'l/1.1/2', '/tmp/deck.png'], [390, 844, 'l/1.3/4', '/tmp/mobile.png']]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } })
  await pg.goto('http://localhost:4173/#/' + path); await pg.waitForTimeout(300)
  
  await pg.screenshot({ path: out, fullPage: out.includes('mobile') }); await pg.close()
}
await b.close()
