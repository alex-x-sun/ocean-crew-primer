// Launch media from the built site, no manual screen recording:
//   npm run build && node scripts/record-demo.mjs
// Writes assets/demo-1280x720.mp4 (X / LinkedIn / Reddit), assets/demo.gif (README, 800 px, 15 fps)
// and public/og-image.png (1200x630 share image). Needs ffmpeg on PATH and a Chromium
// (set CHROME_PATH, or have Google Chrome installed). Pass --og-only to skip the video.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, rm, writeFile, readdir, rename } from 'node:fs/promises'
import { BRAND } from '../src/brand.js'

const PORT = 4398, BASE = `http://localhost:${PORT}/`
const ogOnly = process.argv.includes('--og-only')
const launch = () => chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CLEAN = '::-webkit-scrollbar{display:none} html{scrollbar-width:none}'

// A visible cursor, since headless recordings have none.
const CURSOR = `(() => {
  const c = document.createElement('div')
  c.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;margin:-3px 0 0 -3px;pointer-events:none;transition:transform .08s'
  c.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l17 9-7.5 1.8L9 20z" fill="#14213D" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true)
  addEventListener('mousedown', () => { c.style.transform = 'scale(.8)' }, true)
  addEventListener('mouseup', () => { c.style.transform = '' }, true)
  addEventListener('DOMContentLoaded', () => document.body.appendChild(c))
})()`

async function go(page, route) {
  await page.evaluate((r) => { location.hash = '#/' + r }, route)
  await page.waitForTimeout(450)
}
async function moveTo(page, box, fx = 0.5, fy = 0.5, steps = 25) {
  await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps })
}
async function slide(page, input, from, to, ms = 1600) {
  const b = await input.boundingBox()
  const x = (v) => b.x + 10 + (b.width - 20) * v / 100
  await page.mouse.move(x(from), b.y + b.height / 2, { steps: 20 })
  await page.mouse.down()
  const n = Math.max(12, Math.round(ms / 40))
  for (let i = 1; i <= n; i++) { await page.mouse.move(x(from + (to - from) * i / n), b.y + b.height / 2); await sleep(ms / n) }
  await page.mouse.up()
}

async function recordVideo(browser) {
  const dir = 'assets/.raw'
  await rm(dir, { recursive: true, force: true })
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } })
  await ctx.addInitScript(CURSOR)
  const page = await ctx.newPage()
  await page.goto(BASE + '#/')
  await page.addStyleTag({ content: CLEAN })
  await page.evaluate(() => document.fonts.ready)
  const t0 = Date.now()
  const until = async (s) => { const w = s * 1000 - (Date.now() - t0); if (w > 0) await sleep(w) }

  // 0.0–2.5 s: landing page with the quick-jump labs
  await page.mouse.move(640, 300)
  const lab = page.getByText('3D Yacht Anatomy', { exact: false }).first()
  await moveTo(page, await lab.boundingBox(), 0.5, 0.5, 30)
  await until(2.3)
  await lab.click()

  // 2.5–6.5 s: turn the 3D yacht, top view, walk the callouts
  await page.waitForTimeout(400)
  const boat = page.locator('section.stage-box svg').first()
  const bb = await boat.boundingBox()
  await page.mouse.move(bb.x + bb.width * 0.35, bb.y + bb.height * 0.5, { steps: 15 })
  await page.mouse.down()
  await page.mouse.move(bb.x + bb.width * 0.7, bb.y + bb.height * 0.52, { steps: 30 })
  await page.mouse.up()
  const top = page.getByRole('button', { name: 'Top view' })
  if (await top.count()) { await moveTo(page, await top.boundingBox()); await top.click(); await page.waitForTimeout(700) }
  const next = page.locator('section.stage-box button', { hasText: '›' }).first()
  if (await next.count()) { await moveTo(page, await next.boundingBox()); await next.click(); await page.waitForTimeout(500); await next.click() }
  await until(6.5)

  // 6.5–12.5 s: headsail trim lab, sheet in until every tell tale streams
  await go(page, 'l/2.2/2')
  const sheet = page.locator('section.stage-box input[type=range]').first()
  await slide(page, sheet, 25, 50, 2600)
  await page.waitForTimeout(800)
  const nextTask = page.getByText('Next task →').first()
  if (await nextTask.count()) { await moveTo(page, await nextTask.boundingBox()); await nextTask.click(); await page.waitForTimeout(300); await slide(page, sheet, 80, 50, 1500) }
  await until(12.5)

  // 12.5–15.5 s: COLREGS arena, tap the give-way boat
  await go(page, 'l/5.2/2')
  const giveWay = page.locator('section.stage-box [aria-label="Boat A"]').first() // first scenario: A gives way
  if (await giveWay.count()) { await moveTo(page, await giveWay.boundingBox(), 0.5, 0.5, 30); await giveWay.click() }
  await until(15.5)
  await ctx.close()

  const [raw] = (await readdir(dir)).filter((f) => f.endsWith('.webm'))
  await rename(`${dir}/${raw}`, 'assets/raw.webm')
  await rm(dir, { recursive: true, force: true })
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' })
  ff('-i', 'assets/raw.webm', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', 'assets/demo-1280x720.mp4')
  ff('-i', 'assets/raw.webm', '-vf', 'fps=15,scale=800:-1:flags=lanczos,palettegen', 'assets/palette.png')
  ff('-i', 'assets/raw.webm', '-i', 'assets/palette.png', '-lavfi', 'fps=15,scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse', 'assets/demo.gif')
  await rm('assets/palette.png'); await rm('assets/raw.webm')
}

async function ogImage(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
  const shot = async (route) => {
    await page.goto(BASE + '#/' + route); await page.addStyleTag({ content: CLEAN }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(700)
    return 'data:image/png;base64,' + (await page.locator('section.stage-box').screenshot()).toString('base64')
  }
  const boat = await shot('l/1.1/1'), trim = await shot('l/2.2/2')
  const font = async (f) => 'data:font/woff2;base64,' + (await readFile(`src/themes/fonts/${f}`)).toString('base64')
  const [serif, sans, mono] = await Promise.all(['source-serif-4-latin-wght-normal.woff2', 'ibm-plex-sans-latin-600-normal.woff2', 'ibm-plex-mono-latin-600-normal.woff2'].map(font))
  const N = BRAND.name, host = (BRAND.siteUrl || '').replace(/^https?:\/\//, '')
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Serif;src:url(${serif})} @font-face{font-family:Plex;font-weight:600;src:url(${sans})} @font-face{font-family:Mono;font-weight:600;src:url(${mono})}
*{margin:0;box-sizing:border-box} body{width:1200px;height:630px;overflow:hidden;background:#efe6d2;background-image:linear-gradient(#e2d7bf 1px,transparent 1px),linear-gradient(90deg,#e2d7bf 1px,transparent 1px);background-size:60px 60px;font-family:Plex;color:#14213D;position:relative}
.bar{position:absolute;inset:0 0 auto 0;height:14px;background:#14213D} .l{position:absolute;left:56px;top:70px;width:470px}
.mark{font-family:Serif;font-weight:800;font-size:34px;display:flex;gap:10px;align-items:center} .mark b{background:#F2C230;padding:0 8px;border-radius:4px}
h1{font-family:Serif;font-weight:800;font-size:58px;line-height:1.04;margin-top:34px;letter-spacing:-.5px} p{font-size:23px;line-height:1.4;margin-top:24px;color:#33405a}
.tags{margin-top:28px;display:flex;flex-wrap:wrap;gap:10px} .tags span{font-family:Mono;font-size:16px;border:2px solid #14213D;border-radius:999px;padding:6px 14px;background:#fbf8f0}
.url{position:absolute;left:56px;bottom:36px;font-family:Mono;font-size:19px;color:#5a6378}
.card{position:absolute;border:3px solid #b9ab88;border-radius:10px;overflow:hidden;box-shadow:0 18px 40px -18px rgba(20,33,61,.55);background:#dde9ef}
.boat{left:556px;top:44px;width:430px;height:272px;background:url(${boat}) center 2px/480px auto no-repeat}
.trim{left:800px;top:330px;width:360px;height:262px;background:url(${trim}) 0 -18px/100% auto no-repeat}
</style><div class="bar"></div><div class="l"><div class="mark">⛵ ${N.before} <b>${N.mark}</b> ${N.after}</div>
<h1>Learn the boat, the calls and the red lines.</h1><p>A free, hands-on primer for new offshore sailing crew.</p>
<div class="tags"><span>3D yacht</span><span>Trim lab</span><span>COLREGS 8/8</span></div></div>
<div class="url">${host}</div><div class="card boat"></div><div class="card trim"></div>`
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await og.setContent(html); await og.evaluate(() => document.fonts.ready); await og.waitForTimeout(300)
  await og.screenshot({ path: 'public/og-image.png' })
}

const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' })
const browser = await launch()
try {
  await mkdir('assets', { recursive: true })
  if (!ogOnly) await recordVideo(browser)
  await ogImage(browser)
  console.log(ogOnly ? 'wrote public/og-image.png' : 'wrote assets/demo-1280x720.mp4, assets/demo.gif, public/og-image.png')
} finally {
  await browser.close()
  await new Promise((r) => server.httpServer.close(r))
}
