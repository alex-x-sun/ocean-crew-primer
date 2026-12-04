import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []
pg.on('pageerror', (e) => errs.push(e.message))
await pg.goto('file://' + process.cwd() + '/dist-single/index.html'); await pg.waitForTimeout(400)
await pg.getByRole('button', { name: /Start the primer|Continue/ }).click(); await pg.waitForTimeout(200)
const t = async () => (await pg.textContent('h2')) + ' | ' + (await pg.textContent('h1'))
console.log(await t())
await pg.getByRole('button', { name: /^Next:/ }).click(); console.log(await t())
await pg.keyboard.press('ArrowRight'); console.log(await t())
await pg.getByRole('button', { name: /03. Deck Choreography/ }).click(); await pg.getByRole('button', { name: /Gybing Playbook/ }).click(); console.log(await t())
await pg.getByRole('button', { name: /^Next:/ }).click(); console.log(await t(), pg.url())
console.log('errors', errs); await b.close()
