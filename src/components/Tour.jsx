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

// Width of an element, kept up to date.
function useWidth(ref) {
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const f = () => setW(el.getBoundingClientRect().width)
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return w
}

// The note for the current point is a text box placed on the figure's page: beside the figure on wide
// screens (level with its pin, joined to it by a leader line), under the figure on narrow ones (with a
// notch pointing up at the pin).
export default function Tour({ visual, items }) {
  const [i, setI] = useState(0)
  const wrap = useRef(), outer = useRef(), note = useRef()
  const it = items[i]
  const N = items.length
  let fig = visual
  if (it.part || it.hl) fig = cloneElement(fig, { highlight: it.hl || [it.part] })
  if (it.props) fig = withProps(fig, it.props)
  const box = usePins(wrap, [i])
  const hasPins = items.some((x) => x.pin)
  const spots = hasPins && box ? spread(items.map((x) => x.pin && [box.ox + x.pin[0] * box.k, box.oy + x.pin[1] * box.k])) : []
  const side = useWidth(outer) >= 700
  const spot = spots[i]
  // Where the note sits (side layout) and the leader line from the pin to it, in the tour's own pixels.
  const [pos, setPos] = useState(null)
  useLayoutEffect(() => {
    const o = outer.current, w = wrap.current, n = note.current
    if (!o || !w || !n) return
    const ro = o.getBoundingClientRect(), rw = w.getBoundingClientRect()
    const h = n.offsetHeight, figH = rw.height
    let next
    if (side) {
      const py = spot ? spot[1] : null
      const top = py == null ? Math.max(0, (figH - h) / 2) : Math.max(0, Math.min(py - h / 2, figH - h))
      const colX = n.getBoundingClientRect().left - ro.left
      let line = null
      if (spot) {
        // from the edge of the pin (not its centre) to the note's edge
        const x1 = rw.left - ro.left + spot[0], y1 = rw.top - ro.top + spot[1], x2 = colX, y2 = rw.top - ro.top + top + Math.max(18, Math.min(py - top, h - 18))
        const d = Math.hypot(x2 - x1, y2 - y1) || 1, r0 = 20
        line = [x1 + ((x2 - x1) * r0) / d, y1 + ((y2 - y1) * r0) / d, x2, y2].map(Math.round)
      }
      next = { top: Math.round(top), line }
    } else {
      next = { nx: spot ? Math.round(Math.max(18, Math.min(spot[0], rw.width - 18))) : null }
    }
    if (JSON.stringify(next) !== JSON.stringify(pos)) setPos(next)
  })

  const head = (
    <div className="flex items-center gap-2.5">
      <span className="tour-n lbl shrink-0">{String(i + 1).padStart(2, '0')}<span className="opacity-50">/{String(N).padStart(2, '0')}</span></span>
      <b className="tour-term min-w-0 flex-1 leading-tight">{it.term}</b>
      <button className="tour-nav soft rounded-lg w-9 h-8 font-bold shrink-0 disabled:opacity-35" onClick={() => setI(i - 1)} disabled={i === 0} aria-label="Previous point">‹</button>
      <button className="tour-nav pop bg-pop rounded-lg w-9 h-8 font-bold shrink-0 disabled:opacity-35" onClick={() => setI(i + 1)} disabled={i === N - 1} aria-label="Next point">›</button>
    </div>
  )
  const noteBox = (
    <div ref={note} className={cx('tour-bar tour-note', !side && pos?.nx != null && 'notched')} aria-live="polite"
      style={side ? { marginTop: pos?.top ?? 0 } : pos?.nx != null ? { '--nx': pos.nx + 'px' } : undefined}>
      {head}
      <p className="tour-t mt-1.5 leading-snug">{emph(it.t, false)}</p>
    </div>
  )

  return (
    <div ref={outer} className={cx('tour relative', side ? 'tour-side flex items-stretch gap-10' : 'flex flex-col gap-3')}>
      <div className={cx('flex flex-col gap-2', side && 'flex-1 min-w-0')}>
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
        {!side && noteBox}
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {items.map((_, k) => <button key={k} tabIndex={-1} onClick={() => setI(k)} className={cx('tour-dot h-1.5 rounded-full transition-[width,background-color]', k === i ? 'w-5 on' : 'w-1.5')} />)}
        </div>
      </div>
      {side && <div className="tour-col shrink-0 w-[min(19rem,34%)]">{noteBox}</div>}
      {side && pos?.line && (
        <svg className="tour-lead absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          <line x1={pos.line[0]} y1={pos.line[1]} x2={pos.line[2]} y2={pos.line[3]} />
          <circle cx={pos.line[2]} cy={pos.line[3]} r="3" />
        </svg>
      )}
    </div>
  )
}
