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
// The lessons are WebGL: these flags let a headless Chromium without a GPU draw them in software.
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const launch = () => chromium.launch({ args: GL, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) })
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

async function recordVideo(browser) {
  const dir = 'assets/.raw'
  await rm(dir, { recursive: true, force: true })
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } })
  await ctx.addInitScript(CURSOR)
  const page = await ctx.newPage()
  await page.goto(BASE + '#/l/aboard/1')
  await page.addStyleTag({ content: CLEAN })
  await page.evaluate(() => document.fonts.ready)
  const t0 = Date.now()
  const until = async (s) => { const w = s * 1000 - (Date.now() - t0); if (w > 0) await sleep(w) }
  // Drag across the 3D stage: turns the camera round the boat.
  const orbit = async (fx0, fx1, steps = 40) => {
    const bb = await page.locator('.w3d').first().boundingBox()
    await page.mouse.move(bb.x + bb.width * fx0, bb.y + bb.height * 0.5, { steps: 15 })
    await page.mouse.down()
    await page.mouse.move(bb.x + bb.width * fx1, bb.y + bb.height * 0.54, { steps })
    await page.mouse.up()
  }

  // 0–5 s: the app opens on the boat at the dock; walk round her
  await page.mouse.move(640, 300)
  await until(2)
  await orbit(0.3, 0.7)
  await until(5)

  // 5–10 s: under sail, steering round the wind
  await go(page, 'l/points/1')
  await page.waitForTimeout(1200)
  await orbit(0.6, 0.4, 30)
  await until(10)

  // 10–15 s: the tack, from the headsail winches
  await go(page, 'l/tack/2')
  await page.waitForTimeout(1200)
  await orbit(0.4, 0.55, 30)
  await until(15)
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
    await page.goto(BASE + '#/' + route); await page.addStyleTag({ content: CLEAN }); await page.evaluate(() => document.fonts.ready)
    await page.waitForSelector('.w3d-ready', { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(2500)
    return 'data:image/png;base64,' + (await page.locator('.w3d').first().screenshot({ timeout: 90000 })).toString('base64')
  }
  const boat = await shot('l/aboard/1'), trim = await shot('l/trim/1')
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
.boat{left:556px;top:44px;width:430px;height:272px;background:url(${boat}) center/cover no-repeat}
.trim{left:800px;top:330px;width:360px;height:262px;background:url(${trim}) center/cover no-repeat}
</style><div class="bar"></div><div class="l"><div class="mark">⛵ ${N.before} <b>${N.mark}</b> ${N.after}</div>
<h1>One day sail, on a boat you can touch.</h1><p>A free, hands-on 3D primer for new sailing crew.</p>
<div class="tags"><span>3D yacht</span><span>Trim</span><span>Tack &amp; gybe</span></div></div>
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
