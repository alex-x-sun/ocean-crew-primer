// Random-sequence (monkey) test of the app itself.
// Drives a real Chromium with seeded random sequences of what different people do: clicks, phone taps,
// drags on the 3D boat, slider moves, keys, back/forward, jumping to odd URLs, rapid repeated taps,
// resizing and reloads. After every action it checks for crashes, console errors, blank or stuck
// screens, content running off the side, controls hidden under other controls and broken routes.
// Every finding keeps its seed, so `--seed N --viewport X` replays the same run.
//
//   npm run fuzz                         30 seeds × desktop + phone, 120 actions each
//   npm run fuzz -- --seeds 200 --steps 200
//   npm run fuzz -- --seed 17 --viewport phone --trace     replay one run and print every action
//   npm run fuzz -- --url https://ocean-crew-primer.vercel.app
//   npm run fuzz -- --dev                 run against the dev server (adds React's own warnings)
//
// Report: fuzz-report/report.md, report.json and a screenshot per finding. Not part of the app bundle.

import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

// ---------- options ----------
const argv = process.argv.slice(2)
const opt = (name, def) => { const i = argv.indexOf('--' + name); return i < 0 ? def : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) }
const ONE = opt('seed', null)
const SEEDS = ONE != null ? [+ONE] : Array.from({ length: +opt('seeds', 30) }, (_, k) => +opt('from', 1) + k)
const STEPS = +opt('steps', 120)
const VIEW = opt('viewport', 'both') // desktop | phone | both
const TRACE = !!opt('trace', false)
const OUT = resolve(opt('out', 'fuzz-report'))
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p))

const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
}

// ---------- seeded randomness ----------
function rng(seed) {
  let a = (seed * 2654435761) >>> 0
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  r.int = (n) => Math.floor(r() * n)
  r.pick = (arr) => arr[r.int(arr.length)]
  r.weighted = (table) => { let x = r() * table.reduce((s, [w]) => s + w, 0); for (const [w, v] of table) { if ((x -= w) < 0) return v } return table[0][1] }
  return r
}

// ---------- server ----------
async function startServer() {
  const url = opt('url', null)
  if (url) return { base: url.replace(/\/$/, ''), close: async () => {} }
  const vite = await import('vite')
  if (opt('dev', false)) {
    const s = await vite.createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
    await s.listen()
    return { base: s.resolvedUrls.local[0].replace(/\/$/, ''), close: () => s.close() }
  }
  const outDir = '.fuzz-build'
  await vite.build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
  const s = await vite.preview({ preview: { port: 0, host: '127.0.0.1' }, build: { outDir }, logLevel: 'error' })
  return { base: s.resolvedUrls.local[0].replace(/\/$/, ''), close: async () => { await new Promise((r) => s.httpServer.close(r)); rmSync(outDir, { recursive: true, force: true }) } }
}

// ---------- routes, including ones nobody should type ----------
const LESSONS = ['aboard', 'kit', 'lines', 'hardware', 'castoff', 'wind', 'points', 'keel', 'trim', 'deck', 'tack', 'gybe', 'lookout', 'rules', 'mob', 'emergency', 'anchor', 'home', 'knot.intro', 'knot.bowline', 'knot.fig8', 'knot.clove', 'knot.rtthh', 'knot.reef', 'knot.sheetbend', 'knot.rolling', 'rope.coil', 'brief', 'helm', 'apparent', 'reef', 'headsail', 'lights', 'sound', 'vhf', 'words']
function randomRoute(r) {
  return r.weighted([
    [6, () => `#/l/${r.pick(LESSONS)}/${1 + r.int(5)}`],
    [1, () => '#/'],
    [1, () => r.pick(['#/l/9.9/1', '#/l/aboard/0', '#/l/aboard/99', '#/l/aboard/-2', '#/l/aboard/abc', '#/l//', '#/l', '#/nope', '#/l/%E2%9C%93/1', '#/l/1.1/1', '#/l/capstone/7/extra', '#/print'])],
  ])()
}

// ---------- what's on screen that a person could poke ----------
// Runs in the page. Returns visible targets inside the viewport with a stable description.
function collectTargets() {
  const W = innerWidth, H = innerHeight
  const sel = 'button, a[href], [role="button"], [role="tab"], input, summary, .hit, [tabindex]:not([tabindex="-1"])'
  const out = []
  for (const el of document.querySelectorAll(sel)) {
    if (el.closest('[aria-hidden="true"]') && el.tagName !== 'BUTTON') continue
    const href = el.getAttribute?.('href') || ''
    if (/^https?:|\.pdf$/.test(href) || el.target === '_blank' || el.hasAttribute('download')) continue // leaves the app
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > H || r.left > W) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || +cs.opacity === 0) continue
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50)
    out.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, label, tag: el.tagName.toLowerCase(), type: el.type || '', disabled: !!el.disabled })
  }
  return out
}

// Runs in the page after every action: things that should never be true.
function invariants() {
  const W = innerWidth, H = innerHeight, issues = []
  const root = document.getElementById('root')
  const text = (document.body.innerText || '').trim()
  if (!root || !root.children.length || text.length < 15) issues.push({ kind: 'blank-screen', detail: `body text: "${text.slice(0, 60)}"` })
  if (/Lesson not found/.test(text)) issues.push({ kind: 'route-not-found', detail: location.hash })
  const sw = document.documentElement.scrollWidth
  if (sw > W + 2) {
    // name the widest offender
    let worst = null
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      if (r.width && r.right > W + 2 && (!worst || r.right > worst.r)) worst = { r: r.right, d: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 3).join('.') : '') }
    }
    issues.push({ kind: 'horizontal-overflow', detail: `page is ${sw}px wide in a ${W}px window; widest: ${worst?.d}` })
  }
  // Controls that sit inside the window but are hidden under something else (ignoring the sticky bars, which
  // cover content on purpose while scrolling, and the drawer backdrop).
  const sticky = (el) => !!el.closest('header, .rail, nav[aria-label="Step navigation"], .fixed')
  for (const el of document.querySelectorAll('main button, main a[href], main input, aside button, .guide button')) {
    if (el.disabled || sticky(el)) continue
    const r = el.getBoundingClientRect()
    if (r.width < 8 || r.height < 8 || r.top < 60 || r.bottom > H - 70 || r.left < 0 || r.right > W) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || +cs.opacity < 0.05 || cs.pointerEvents === 'none') continue
    // Points clipped away by a scrolling ancestor are scrolled out of sight, not covered.
    const clips = []
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowY; if (o === 'auto' || o === 'scroll' || o === 'hidden') clips.push(a.getBoundingClientRect()) }
    const shown = ([x, y]) => clips.every((c) => x >= c.left && x <= c.right && y >= c.top && y <= c.bottom)
    const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width * 0.3, r.top + r.height * 0.3], [r.left + r.width * 0.7, r.top + r.height * 0.7]].filter(shown)
    if (pts.length < 3) continue
    const hidden = pts.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return t && t !== el && !el.contains(t) && !t.contains(el) && !sticky(t) })
    if (hidden.length >= 2) {
      const t = document.elementFromPoint(...pts[0])
      if (t?.closest('.tour-tag')) continue // a walkthrough's name tag floats over the figure on purpose
      const name = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)
      issues.push({ kind: 'control-covered', detail: `"${name}" is under ${t?.tagName.toLowerCase()}${t?.className && typeof t.className === 'string' ? '.' + t.className.split(' ').slice(0, 2).join('.') : ''} "${(t?.textContent || '').trim().slice(0, 30)}"` })
    }
  }
  // Text spilling out of its own button.
  for (const el of document.querySelectorAll('main button, aside button')) {
    if (el.scrollWidth > el.clientWidth + 3 && getComputedStyle(el).overflow === 'visible' && !el.closest('.fixed') && !el.matches('.tour-pin, [aria-current="step"], .rail button')) {
      issues.push({ kind: 'text-overflow', detail: `"${(el.textContent || '').trim().slice(0, 40)}" is ${el.scrollWidth}px of text in a ${el.clientWidth}px button` })
    }
  }
  try { JSON.parse(localStorage.getItem('ocean-crew-primer:v2') || '{}') } catch { issues.push({ kind: 'bad-storage', detail: 'saved progress is not valid JSON' }) }
  return issues
}

// ---------- one run ----------
async function run(browser, base, seed, vpName) {
  const r = rng(seed * 7 + (vpName === 'phone' ? 3 : 0))
  const ctx = await browser.newContext({ ...VIEWPORTS[vpName], reducedMotion: r() < 0.15 ? 'reduce' : 'no-preference' })
  const page = await ctx.newPage()
  const log = [], found = []
  let errs = []
  page.on('pageerror', (e) => errs.push({ kind: 'exception', detail: e.message.split('\n')[0] }))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errs.push({ kind: 'console-error', detail: m.text().split('\n')[0].slice(0, 200) }) })
  page.on('dialog', (d) => { errs.push({ kind: 'dialog', detail: d.message() }); d.dismiss() })
  const start = r() < 0.4 ? '#/' : randomRoute(r)
  await page.goto(base + '/' + start, { waitUntil: 'load' })
  await page.waitForTimeout(300)
  log.push(`goto ${start}`)
  const touch = vpName === 'phone'
  const W = VIEWPORTS[vpName].viewport.width, H = VIEWPORTS[vpName].viewport.height

  const tapAt = async (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
  const actions = [
    [30, async () => { // press something
      const t = (await page.evaluate(collectTargets)).filter((x) => !x.disabled)
      if (!t.length) return 'nothing to press'
      const el = r.pick(t)
      if (el.tag === 'input' && el.type === 'range') return actions.find((a) => a[2] === 'slider')[1]()
      await tapAt(el.x, el.y)
      return `${touch ? 'tap' : 'click'} "${el.label}"`
    }],
    [10, async () => { // somewhere random in the lesson stage (diagrams, the boat, empty space)
      const box = await page.evaluate(() => { const s = document.querySelector('.w3d-view') || document.querySelector('.stage') || document.querySelector('main'); if (!s) return null; const b = s.getBoundingClientRect(); return { x: b.left, y: Math.max(0, b.top), w: b.width, h: Math.min(b.height, innerHeight - Math.max(0, b.top)) } })
      if (!box || box.w < 4 || box.h < 4) return 'no stage'
      const x = box.x + r() * box.w, y = box.y + r() * box.h
      await tapAt(x, y)
      return `${touch ? 'tap' : 'click'} stage at ${x | 0},${y | 0}`
    }],
    [8, async () => { // drag (turn the boat, swipe, scroll by finger)
      const x = r() * W, y = 80 + r() * (H - 160), dx = (r() - 0.5) * 300, dy = (r() - 0.5) * 300
      await page.mouse.move(x, y); await page.mouse.down()
      for (let k = 1; k <= 6; k++) await page.mouse.move(x + (dx * k) / 6, y + (dy * k) / 6)
      await page.mouse.up()
      return `drag ${x | 0},${y | 0} by ${dx | 0},${dy | 0}`
    }],
    [6, async () => { // slider
      const n = await page.locator('input[type=range]').count()
      if (!n) return 'no slider'
      const k = r.int(n), v = r()
      await page.locator('input[type=range]').nth(k).evaluate((el, v) => {
        const min = +el.min || 0, max = +el.max || 100, step = +el.step || 1
        const val = Math.round((min + v * (max - min)) / step) * step
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        set.call(el, String(val)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))
      }, v)
      return `slider #${k} to ${(v * 100) | 0}%`
    }, 'slider'],
    [6, async () => { // impatient: same control again and again
      const t = (await page.evaluate(collectTargets)).filter((x) => !x.disabled)
      if (!t.length) return 'nothing to mash'
      const el = r.pick(t), n = 3 + r.int(5)
      for (let k = 0; k < n; k++) await tapAt(el.x, el.y)
      return `mash "${el.label}" ×${n}`
    }],
    [7, async () => { const k = r.pick(['ArrowRight', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Tab', 'Space', 'Home', 'End']); await page.keyboard.press(k); return `key ${k}` }],
    [5, async () => { const back = r() < 0.6; await (back ? page.goBack({ timeout: 3000 }) : page.goForward({ timeout: 3000 })).catch(() => {}); return back ? 'back' : 'forward' }],
    [5, async () => { const to = randomRoute(r); await page.evaluate((h) => { location.hash = h }, to); return `url ${to}` }],
    [5, async () => { const y = (r() - 0.3) * 1400; await page.mouse.wheel(0, y); return `scroll ${y | 0}` }],
    [2, async () => { // rotate the phone / resize the window
      const portrait = r() < 0.5
      const size = touch ? (portrait ? { width: 390, height: 844 } : { width: 844, height: 390 }) : r.pick([{ width: 1440, height: 900 }, { width: 1024, height: 700 }, { width: 800, height: 900 }, { width: 1920, height: 1080 }])
      await page.setViewportSize(size)
      return `resize ${size.width}×${size.height}`
    }],
    [1, async () => { await page.reload(); return 'reload' }],
    [1, async () => { const t = await page.evaluate(collectTargets); const f = t.find((x) => /Larger text|Smaller text/.test(x.label)); if (!f) return 'no text size'; await tapAt(f.x, f.y); return `text size "${f.label}"` }],
  ].map(([w, f, name]) => [w, f, name])
  const table = actions.map(([w, f]) => [w, f])

  for (let step = 1; step <= STEPS; step++) {
    let what
    try { what = await r.weighted(table)() } catch (e) { what = `action failed: ${e.message.split('\n')[0]}` }
    await page.waitForTimeout(40 + r.int(160))
    const url = await page.evaluate(() => location.hash).catch(() => '?')
    log.push(`${step}. ${what}  →  ${url}`)
    if (TRACE) console.log(`  [${vpName} ${seed}] ${step}. ${what}  →  ${url}`)
    // Back/forward past the first page leaves the app: note it and come back.
    if (!page.url().startsWith(base)) { log.push('   (left the app, reopening)'); await page.goto(base + '/#/').catch(() => {}); await page.waitForTimeout(250); if (!page.url().startsWith(base)) { await page.waitForTimeout(800); await page.goto(base + '/#/').catch(() => {}) } if (!page.url().startsWith(base)) continue }
    let bad = []
    try { bad = await page.evaluate(invariants) } catch (e) { bad = [{ kind: 'page-dead', detail: e.message.split('\n')[0] }] }
    // A screen that is blank for a moment while a page loads is fine; one that stays blank is not.
    if (bad.some((b) => b.kind === 'blank-screen')) { await page.waitForTimeout(1500); bad = await page.evaluate(invariants).catch(() => bad) }
    bad.push(...errs.splice(0))
    for (const b of bad) {
      const sig = `${b.kind}|${b.detail.replace(/\d+px/g, 'Npx').replace(/#\/l\/[^ ]+/g, '#/l/…')}`
      if (found.some((f) => f.sig === sig)) continue
      const shot = `${vpName}-s${seed}-step${step}-${b.kind}.png`
      await page.screenshot({ path: join(OUT, shot) }).catch(() => {})
      found.push({ ...b, sig, seed, viewport: vpName, step, url, shot, recent: log.slice(-6) })
    }
  }
  await ctx.close()
  return found
}

// ---------- main ----------
mkdirSync(OUT, { recursive: true })
const server = await startServer()
// The lessons are WebGL: these flags let a headless Chromium without a GPU draw them in software.
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const views = VIEW === 'both' ? ['desktop', 'phone'] : [VIEW]
const all = []
console.log(`Fuzzing ${server.base}: ${SEEDS.length} seed(s) × ${views.join(' + ')}, ${STEPS} actions each`)
for (const seed of SEEDS) for (const vp of views) {
  const f = await run(browser, server.base, seed, vp)
  all.push(...f)
  console.log(`seed ${seed} ${vp}: ${f.length ? f.map((x) => x.kind).join(', ') : 'clean'}`)
}
await browser.close()
await server.close()

// Group the same problem seen on many seeds; keep the shortest repro.
const groups = new Map()
for (const f of all) {
  const g = groups.get(f.sig) || { ...f, seeds: [] }
  g.seeds.push(`${f.viewport} ${f.seed}@${f.step}`)
  if (f.step < g.step) Object.assign(g, { ...f, seeds: g.seeds })
  groups.set(f.sig, g)
}
const list = [...groups.values()].sort((a, b) => b.seeds.length - a.seeds.length)
writeFileSync(join(OUT, 'report.json'), JSON.stringify(list, null, 2))
const md = [`# Random-sequence test`, '', `${SEEDS.length} seed(s) × ${views.join(' + ')}, ${STEPS} actions each, against ${server.base}. ${list.length} distinct finding(s).`, '']
for (const g of list) {
  md.push(`## ${g.kind}: ${g.detail}`, '', `- Seen in ${g.seeds.length} run(s): ${g.seeds.slice(0, 8).join(', ')}${g.seeds.length > 8 ? ' …' : ''}`,
    `- Replay: \`npm run fuzz -- --seed ${g.seed} --viewport ${g.viewport} --steps ${g.step} --trace\``, `- At ${g.url}, screenshot \`${g.shot}\``, '- Last actions:', ...g.recent.map((x) => `  - ${x}`), '')
}
writeFileSync(join(OUT, 'report.md'), md.join('\n'))
console.log(`\n${list.length} distinct finding(s). Report: ${join(OUT, 'report.md')}`)
process.exit(0)
