// Walkthrough for a static figure: steps through the terms in the text, one at a time, on the figure.
//   items: [{ term, t, part?, hl?, pin?: [x, y] (figure's own viewBox units), props? }]
//   part / hl → 3D boat: highlight that part (a small one gets a magnifier)
//   pin       → numbered marker on a flat SVG figure
//   props     → merged into the figure for this stop (e.g. a different mode)
import { cloneElement, isValidElement, useLayoutEffect, useRef, useState } from 'react'
import { cx, emph } from './ui.jsx'

// Push props into the innermost figure (through simple wrappers like <Fig>).
function withProps(el, props) {
  if (!props || !isValidElement(el)) return el
  const kid = el.props.children
  if (isValidElement(kid) && !el.props.highlight && el.type !== 'svg') return cloneElement(el, {}, withProps(kid, props))
  return cloneElement(el, props)
}

function usePins(wrap, deps) {
  const [box, setBox] = useState(null)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => {
      const svg = el.querySelector('svg:not(.y3d)')
      const vb = svg?.viewBox?.baseVal
      if (!svg || !vb || !vb.width) return setBox(null)
      const r = svg.getBoundingClientRect(), w = el.getBoundingClientRect()
      const k = Math.min(r.width / vb.width, r.height / vb.height)
      setBox({ top: vb.y + vb.height * 0.16, k, ox: r.left - w.left + (r.width - vb.width * k) / 2 - vb.x * k, oy: r.top - w.top + (r.height - vb.height * k) / 2 - vb.y * k })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, deps)
  return box
}

// Pins that would land on top of each other (small figures, phones) are nudged apart just enough
// that every number stays visible and tappable.
function spread(pts) {
  const rem = typeof document !== 'undefined' ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 : 16
  const gap = rem * (typeof window !== 'undefined' && innerWidth <= 640 ? 1.4 : 1.75) + 8
  const p = pts.map((q) => q && [...q])
  for (let pass = 0; pass < 12; pass++) {
    let moved = false
    for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) {
      if (!p[a] || !p[b]) continue
      let dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1]
      const d = Math.hypot(dx, dy)
      if (d >= gap) continue
      if (d < 0.01) { dx = 1; dy = 0 } else { dx /= d; dy /= d }
      const push = (gap - d) / 2
      p[a][0] -= dx * push; p[a][1] -= dy * push; p[b][0] += dx * push; p[b][1] += dy * push
      moved = true
    }
    if (!moved) break
  }
  return p
}

export default function Tour({ visual, items }) {
  const [i, setI] = useState(0)
  const wrap = useRef()
  const it = items[i]
  const N = items.length
  let fig = visual
  if (it.part || it.hl) fig = cloneElement(fig, { highlight: it.hl || [it.part] })
  if (it.props) fig = withProps(fig, it.props)
  const box = usePins(wrap, [i])
  const hasPins = items.some((x) => x.pin)
  const spots = hasPins && box ? spread(items.map((x) => x.pin && [box.ox + x.pin[0] * box.k, box.oy + x.pin[1] * box.k])) : []

  return (
    <div className="tour flex flex-col gap-3">
      <div ref={wrap} className="relative">
        {fig}
        {hasPins && box && items.map((x, k) => x.pin && (
          <button key={k} onClick={() => setI(k)} aria-label={`${k + 1}. ${x.term}`}
            className={cx('tour-pin absolute -translate-x-1/2 -translate-y-1/2', k === i && 'on')}
            style={{ left: spots[k][0], top: spots[k][1] }}>
            <span>{k + 1}</span>
            {k === i && <em className={cx('tour-tag', x.pin[1] < box.top && 'below')}>{x.term}</em>}
          </button>
        ))}
      </div>
      <div className="tour-bar card px-3 py-2.5" aria-live="polite">
        <div className="flex items-center gap-2.5">
          <span className="tour-n lbl shrink-0">{i + 1}<span className="opacity-50">/{N}</span></span>
          <b className="tour-term min-w-0 flex-1 leading-tight">{it.term}</b>
          <button className="soft rounded-lg w-9 h-8 font-bold shrink-0 disabled:opacity-35" onClick={() => setI(i - 1)} disabled={i === 0} aria-label="Previous point">‹</button>
          <button className="pop bg-pop rounded-lg w-9 h-8 font-bold shrink-0 disabled:opacity-35" onClick={() => setI(i + 1)} disabled={i === N - 1} aria-label="Next point">›</button>
        </div>
        <p className="tour-t mt-1 leading-snug">{emph(it.t, false)}</p>
      </div>
      <div className="flex justify-center gap-1.5 -mt-1" aria-hidden="true">
        {items.map((_, k) => <button key={k} tabIndex={-1} onClick={() => setI(k)} className={cx('tour-dot h-1.5 rounded-full transition-[width,background-color]', k === i ? 'w-5 on' : 'w-1.5')} />)}
      </div>
    </div>
  )
}
