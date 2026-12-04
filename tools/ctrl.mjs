import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const [w, h, path] of [[1440, 900, 'l/1.1/1'], [1440, 900, 'l/1.1/2'], [1200, 650, 'l/1.2/3'], [390, 844, 'l/1.1/2']]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } })
  await pg.goto('http://localhost:4173/#/' + path); await pg.waitForTimeout(500)
  const y = async () => (await pg.getByRole('button', { name: 'Top view' }).boundingBox()).y.toFixed(0)
  const ys = [await y()]
  const box = await pg.locator('svg.y3d').boundingBox()
  await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await pg.mouse.down()
  for (let i = 1; i <= 6; i++) { await pg.mouse.move(box.x + box.width / 2 + i * 40, box.y + box.height / 2 + i * 6); ys.push(await y()) }
  await pg.mouse.up()
  await pg.getByRole('button', { name: 'Top view' }).click(); await pg.waitForTimeout(900); ys.push(await y())
  await pg.getByRole('button', { name: '3D view' }).click(); await pg.waitForTimeout(900); ys.push(await y())
  console.log(w, path, ys.join(' '))
  if (path === 'l/1.1/1' ) await pg.screenshot({ path: '/tmp/c1.png' })
  await pg.close()
}
await b.close()
