// Hitstop: the moment an answer lands, everything that is animating freezes for a few frames while the
// hit element punches, then the feedback plays out. Works for every widget without wiring: after each
// click or slider move we look for elements that have just turned right (green) or wrong (red / shaking).
// Off when the reader asks for reduced motion.

const OK = '.bg-emerald-600, .bg-emerald-50, [data-hs="ok"]'
const BAD = '.shake, .bg-alert, .bg-red-50, [data-hs="bad"]'
const FREEZE = { ok: 120, bad: 90 }

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function marks(root) {
  const m = new Map()
  for (const el of root.querySelectorAll(OK)) m.set(el, 'ok')
  for (const el of root.querySelectorAll(BAD)) m.set(el, 'bad')
  return m
}

let thaw = 0
function freeze(ms) {
  const html = document.documentElement
  html.classList.add('hs-freeze')
  clearTimeout(thaw)
  thaw = setTimeout(() => html.classList.remove('hs-freeze'), ms)
}

function punch(el, kind, ms) {
  if (!el?.animate) return
  let t = el
  if (t instanceof SVGElement) {
    if (t.matches('[data-hs]') && t.firstElementChild) t = t.firstElementChild // keep the part's own enlargement
    t.style.transformBox = 'fill-box'; t.style.transformOrigin = 'center'
  }
  const hold = ms / (ms + 200)
  const frames = kind === 'ok'
    ? [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.07)', filter: 'brightness(1.15)', offset: 0.08 },
      { transform: 'scale(1.07)', filter: 'brightness(1.15)', offset: hold }, { transform: 'scale(1)', filter: 'brightness(1)' }]
    : kind === 'bad'
      ? [{ transform: 'scale(1)' }, { transform: 'scale(0.96)', offset: 0.08 }, { transform: 'scale(0.96)', offset: hold },
        { transform: 'translateX(-6px)', offset: hold + (1 - hold) * 0.25 }, { transform: 'translateX(5px)', offset: hold + (1 - hold) * 0.5 },
        { transform: 'translateX(-3px)', offset: hold + (1 - hold) * 0.75 }, { transform: 'none' }]
      : [{ transform: 'scale(1)' }, { transform: 'scale(0.95)', offset: 0.35 }, { transform: 'scale(1)' }]
  t.animate(frames, { duration: kind === 'tap' ? 150 : ms + 200, easing: 'cubic-bezier(.2,.8,.2,1)' })
}

export function installHitstop() {
  if (typeof document === 'undefined') return
  let before = null, target = null, hash = '', lastInput = null
  const snap = (e) => { before = marks(document.body); target = e.target; hash = location.hash }
  const check = (e, tapToo) => {
    if (!before || reduced()) return
    const was = before, tgt = target, from = hash
    before = null
    setTimeout(() => {
      const button = tgt?.closest?.('button, [role="button"], a, input')
      if (location.hash !== from) { if (button?.isConnected) punch(button, 'tap'); return } // a page change is not a hit
      const now = marks(document.body)
      const fresh = []
      // Sliders re-render their feedback on every step, so for them compare what the marks say, not which nodes they are.
      const sig = (el, k) => k + el.tagName + (el.textContent || '').slice(0, 40)
      const seen = e.type === 'input' ? (lastInput || new Set([...was].map(([el, k]) => sig(el, k)))) : null
      lastInput = e.type === 'input' ? new Set([...now].map(([el, k]) => sig(el, k))) : null
      for (const [el, k] of now) if (el.isConnected && (seen ? !seen.has(sig(el, k)) : was.get(el) !== k)) fresh.push([el, k])
      if (!fresh.length) { if (tapToo && button && !button.disabled) punch(button, 'tap'); return }
      const kind = fresh.some(([, k]) => k === 'ok') ? 'ok' : 'bad'
      // Punch the thing that was hit: the clicked control if it changed, else the part or card that did.
      const own = fresh.find(([el, k]) => k === kind && button && (el === button || button.contains(el) || el.contains(button)))
      const svgHit = fresh.find(([el, k]) => k === kind && el.matches('[data-hs]'))
      const hit = own?.[0] || svgHit?.[0] || (button && button.isConnected ? button : fresh.find(([, k]) => k === kind)[0])
      freeze(FREEZE[kind])
      punch(hit, kind, FREEZE[kind])
    }, 0)
  }
  document.addEventListener('click', snap, true)
  document.addEventListener('click', (e) => check(e, true))
  document.addEventListener('input', snap, true)
  document.addEventListener('input', (e) => check(e, false))
}
