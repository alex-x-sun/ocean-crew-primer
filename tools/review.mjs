// Alex's review pages at a given size: is anything below the fold inside a scroll box, and are key buttons reachable?
import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const W = +(process.env.W || 1280), H = +(process.env.H || 800)
const pg = await b.newPage({ viewport: { width: W, height: H } })
const errs = []; pg.on('pageerror', (e) => errs.push(e.message))
const pages = (process.env.P || ',l/1.3/4,l/3.1/2,l/1.3/5,l/1.1/2,l/capstone/1,l/1.3/1,l/1.1/1,l/5.2/2').split(',')
for (const path of pages) {
  await pg.goto('http://localhost:4173/#/' + path); await pg.waitForTimeout(500)
  const m = await pg.evaluate(() => {
    const st = document.querySelector('.stage-box')
    const inner = [...document.querySelectorAll('.stage-box *')].filter((e) => e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).length
    return { stageH: st && Math.round(st.getBoundingClientRect().height), docH: document.documentElement.scrollHeight, innerScroll: inner, stageVar: getComputedStyle(document.documentElement).getPropertyValue('--stage-h') }
  })
  const out = `/tmp/r${W}-${(path || 'home').replace(/\//g, '_')}.png`
  await pg.screenshot({ path: out, fullPage: true })
  console.log(path || '(home)', JSON.stringify(m), out)
}
console.log('errors', errs); await b.close()
