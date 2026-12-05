// 3D view of a 70 ft ocean racer, drawn as SVG from simple 3D geometry (no WebGL library), so it stays
// light, works offline in the single file and on phones. Same props as the plan-view DeckMap
// (highlight, accent, onTap, tappable, targets, feedback, showDrings) so every tap drill keeps working.
// Drag (or use the buttons) to turn the boat; "Top" eases into the bird's-eye plan view.
import { useEffect, useId, useRef, useState } from 'react'
import { colors } from '../tokens.js'
import { DECK_PARTS, DRINGS, PART } from './DeckMap.jsx'
import { useTextScale } from '../../textScale.js'
import { asButton } from '../a11y.js'
import { BRAND as B } from '../../brand.js'

const S = colors
const NAUT = import.meta.env.VITE_THEME === 'nautical'
const H = 520 // mast height above deck (stylised: shorter than real so the hull stays big)
const FB = 44
const SH_TOP = 30 // freeboard: deck edge to waterline

// ---------- plan-view hull outline (same curve as DeckMap.HULL), sampled ----------
const cubic = (a, b, c, d, t) => a.map((_, i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i])
const quad = (a, b, c, t) => a.map((_, i) => (1 - t) ** 2 * a[i] + 2 * (1 - t) * t * b[i] + t * t * c[i])
const lerp = (a, b, t) => a.map((_, i) => a[i] + (b[i] - a[i]) * t)
const seg = (f, n, skipFirst = true) => Array.from({ length: n + 1 }, (_, i) => f(i / n)).slice(skipFirst ? 1 : 0)
const OUTLINE = [
  [180, 70],
  ...seg((t) => cubic([180, 70], [238, 130], [292, 270], [298, 470], t), 14),
  ...seg((t) => lerp([298, 470], [292, 700], t), 4),
  ...seg((t) => quad([292, 700], [288, 788], [272, 800], t), 4),
  [88, 800],
  ...seg((t) => quad([88, 800], [72, 788], [68, 700], t), 4).slice(0),
  ...seg((t) => lerp([68, 700], [62, 470], t), 4),
  ...seg((t) => cubic([62, 470], [68, 270], [122, 130], [180, 70], t), 14).slice(0, -1),
]
const WATERLINE = OUTLINE.map(([x, y]) => [180 + (x - 180) * 0.84, 470 + (y - 470) * 0.9 + 18])

// Clip a plan polygon to an axis-aligned half-plane (Sutherland–Hodgman).
function clip(poly, axis, val, keepLess) {
  const inside = (p) => (keepLess ? p[axis] <= val : p[axis] >= val)
  const out = []
  poly.forEach((cur, i) => {
    const prev = poly[(i + poly.length - 1) % poly.length]
    const ci = inside(cur), pi = inside(prev)
    if (ci !== pi) { const t = (val - prev[axis]) / (cur[axis] - prev[axis]); out.push(lerp(prev, cur, t)) }
    if (ci) out.push(cur)
  })
  return out
}
const band = (y0, y1) => clip(clip(OUTLINE, 1, y0, false), 1, y1, true)
const ZONES = {
  bow: band(0, 150), foredeck: band(150, 318), stern: band(760, 900),
  port: clip(OUTLINE, 0, 180, true), starboard: clip(OUTLINE, 0, 180, false),
  cockpit: [[100, 520], [260, 520], [260, 740], [100, 740]],
}

// Rig geometry (plan x, plan y, height z)
const MASTHEAD = [180, 330, H]
const FORESTAY_LOW = [180, 82, 4]
const INNER_LOW = [180, 200, 4]
const INNER_TOP = [180, 330, H * 0.72]
const onStay = (lo, hi, t) => lerp(lo, hi, t)
const BOOM0 = [184, 342, 62], BOOM1 = [226, 640, 62]
const SPREAD = [[112, 334, H * 0.46], [248, 334, H * 0.46]]
const CHAIN = [[86, 352, 0], [274, 352, 0]]

function sailPoly(tack, head, clew, bulge, n = 10) {
  const mid = lerp(head, clew, 0.5)
  const ctrl = [mid[0] + bulge, mid[1], mid[2]]
  return [tack, head, ...seg((t) => quad(head, ctrl, clew, t), n)]
}
const MAIN = sailPoly([180, 330, 66], [180, 330, H * 0.95], BOOM1, 42)
const YANKEE = sailPoly(FORESTAY_LOW, onStay(FORESTAY_LOW, MASTHEAD, 0.86), [262, 420, 28], 46)
const STAYSAIL = sailPoly(INNER_LOW, onStay(INNER_LOW, INNER_TOP, 0.82), [244, 385, 18], 26)
const centroid = (pts) => pts.reduce((a, p) => a.map((v, i) => v + p[i] / pts.length), [0, 0, 0])

// 3D tap/label points for every part (default: on deck at its plan position)
const HIT3 = {
  port: [70, 300, 4], starboard: [290, 300, 4], topsides: [300, 600, -16], bow: [180, 92, 2], stern: [180, 800, -10],
  pulpit: [206, 116, 28], pushpit: [135, 792, 26], guardwire: [283, 380, 28], stanchions: [77, 610, 16],
  mast: [180, 330, H * 0.17], boom: lerp(BOOM0, BOOM1, 0.8), spreaders: [244, 334, H * 0.46],
  shrouds: [90, 348, H * 0.2], forestay: onStay(FORESTAY_LOW, MASTHEAD, 0.22), innerforestay: onStay(INNER_LOW, INNER_TOP, 0.25),
  backstay: lerp(MASTHEAD, [180, 798, 0], 0.62), runner: lerp(INNER_TOP, [96, 742, 0], 0.6), bowsprit: [180, 40, 8],
  mainsail: centroid([MAIN[0], MAIN[1], BOOM1]).map((v, i) => (i === 0 ? v + 14 : v)), yankee: centroid([YANKEE[0], YANKEE[1], [262, 420, 28]]).map((v, i) => (i === 0 ? v + 16 : v)),
  staysail: centroid([STAYSAIL[0], STAYSAIL[1], [244, 385, 18]]).map((v, i) => (i === 0 ? v + 8 : v)),
  vang: lerp([181, 336, 12], lerp(BOOM0, BOOM1, 0.22), 0.5), mainsheet: [229, 652, 30], lifebuoy: [225, 792, 24], danbuoy: [262, 776, 46],
  primary: [264, 578, 16], grinder: [180, 560, 20], halyardwinch: [150, 385, 12], liferaft: [180, 766, 10], epirb: [98, 768, 12],
  helm: [128, 745, 26], sheet: [268, 520, 16], drings: [148, 470, 2],
}
const hit3 = (p) => HIT3[p.id] || [p.hit[0], p.hit[1], 4]
// Parts big enough to read at normal size: everything else gets a magnifier when it is singled out.
const BIG = new Set(['bow', 'foredeck', 'cockpit', 'stern', 'port', 'starboard', 'topsides', 'mast', 'boom', 'shrouds', 'forestay',
  'innerforestay', 'backstay', 'runner', 'mainsail', 'yankee', 'staysail', 'jackstays', 'guardwire', 'stanchions'])

// ---------- camera ----------
function camera(yawDeg, pitchDeg) {
  const t = (yawDeg * Math.PI) / 180, f = (pitchDeg * Math.PI) / 180
  const c = Math.cos(t), s = Math.sin(t), cp = Math.cos(f), sp = Math.sin(f)
  const P = ([x, y, z]) => {
    const u = x - 180, v = 470 - y
    const xr = u * c - v * s, yr = u * s + v * c
    return [xr, -z * cp - yr * sp, yr * cp - z * sp] // screen x, screen y, depth (bigger = farther)
  }
  return P
}
const pts = (P, list) => list.map((p) => P(p).slice(0, 2).map((v) => v.toFixed(1)).join(',')).join(' ')
const area = (sp) => sp.reduce((a, p, i) => { const q = sp[(i + 1) % sp.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0)
const circle3 = (cx, cy, z, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI), z])
const vcircle3 = (cx, cy, cz, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy, cz + r * Math.sin((i / n) * 2 * Math.PI)])

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))))
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('')
}

function useAnimatedView(target) {
  const [view, setView] = useState(target)
  const cur = useRef(target)
  useEffect(() => {
    let raf
    const step = () => {
      const [y, p] = cur.current
      const dy = target[0] - y, dp = target[1] - p
      if (Math.abs(dy) < 0.3 && Math.abs(dp) < 0.3) { cur.current = target; setView(target); return }
      cur.current = [y + dy * 0.18, p + dp * 0.18]; setView(cur.current); raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target[0], target[1]])
  return [view, (v) => { cur.current = v; setView(v) }]
}

export default function Yacht3D({
  highlight = [], accent = S.L1, onTap, tappable, targets, feedback = {}, showDrings = false, className = '',
  title = `3D view of a ${B.boat} yacht`, loupe, fit, initialView = [32, 30],
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [target, setTarget] = useState(initialView)
  const [view, setViewNow] = useAnimatedView(target)
  const [yaw, pitch] = view
  const drag = useRef(null)
  const boxRef = useRef(null)
  const [boxSize, setBoxSize] = useState(null)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const f = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) setBoxSize([r.width, r.height]) }
    f()
    const ro = new ResizeObserver(f); ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const moved = useRef(false)
  const svgRef = useRef(null)
  const [hov, setHov] = useState(null)
  const P = camera(yaw, pitch)
  const hl = new Set([...highlight, ...(hov ? [hov] : []), ...Object.keys(feedback)])
  // Each tappable part's drawing is kept, so the hovered or answered part can be redrawn on top, enlarged and outlined.
  const parts = {}
  const pt = (id, el) => { if (el) (parts[id] ||= []).push(el); return el ? <g data-part={id}>{el}</g> : el }
  const on = (id) => hl.has(id)
  const col = (id, base) => (on(id) ? accent : base)
  const sw = (id, w) => (on(id) ? w + 2.5 : w)
  const tapList = targets || (tappable ? DECK_PARTS.filter((p) => tappable === true || tappable.includes(p.id)) : [])

  // Fit the frame to the boat as seen right now (continuous while turning, so no jumps).
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
  // fit="targets": frame the hull and the tap targets only, so a tap drill shows the deck much larger.
  const frame = fit === 'targets' && tapList.length ? tapList.map(hit3) : [MASTHEAD, [180, 18, 9]]
  for (const p of [...OUTLINE.map(([x, y]) => [x, y, SH_TOP]), ...WATERLINE.map(([x, y]) => [x, y, -FB]), ...frame, [180, -14, 0]]) {
    const [sx, sy] = P(p); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
  }
  const padX = fit === 'targets' ? 40 : 70, padY = fit === 'targets' ? 36 : 28
  const vb = [x0 - padX, y0 - padY, x1 - x0 + 2 * padX, y1 - y0 + 2 * padY]
  const tk = useTextScale()
  // Label size in real screen pixels: ~16px at the default text size, whatever size the boat is drawn at.
  const pxPerUnit = boxSize ? Math.min(boxSize[0] / vb[2], boxSize[1] / vb[3]) : 0.5
  const u = (14 * tk) / pxPerUnit

  // Hull sides: quads between deck edge and waterline, back faces culled, far to near.
  const n = OUTLINE.length
  const sides = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const q = [[...OUTLINE[i], 0], [...OUTLINE[j], 0], [...WATERLINE[j], -FB], [...WATERLINE[i], -FB]]
    const sp = q.map(P)
    if (area(sp) >= 0) continue
    const nx = OUTLINE[j][1] - OUTLINE[i][1], ny = -(OUTLINE[j][0] - OUTLINE[i][0]) // outward plan normal
    const len = Math.hypot(nx, ny) || 1
    const light = ((nx / len) * -0.55 + (ny / len) * -0.45) // light from port bow, fixed to the world
    sides.push({ sp, d: sp.reduce((a, p) => a + p[2], 0) / 4, k: light * 0.22 })
  }
  sides.sort((a, b) => b.d - a.d)

  const deck = OUTLINE.map(([x, y]) => [x, y, 0])
  const poly3 = (list, { key, ...props } = {}) => <polygon key={key} points={pts(P, list)} {...props} />
  const line3 = (a, b, { key, ...props } = {}) => { const [x1, y1] = P(a), [x2, y2] = P(b); return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="round" {...props} /> }
  const path3 = (list, { key, ...props } = {}) => <polyline key={key} points={pts(P, list)} fill="none" strokeLinejoin="round" strokeLinecap="round" {...props} />

  // Vertical cylinder: bottom, side band, top.
  const cyl = (key, x, y, r, h, fill, z0 = 0) => {
    const b = circle3(x, y, z0, r).map(P), t = circle3(x, y, z0 + h, r).map(P)
    const all = [...b, ...t]
    const L = all.reduce((m, p) => (p[0] < m[0] ? p : m)), R = all.reduce((m, p) => (p[0] > m[0] ? p : m))
    const bl = b.reduce((m, p) => (p[0] < m[0] ? p : m)), br = b.reduce((m, p) => (p[0] > m[0] ? p : m))
    const tl = t.reduce((m, p) => (p[0] < m[0] ? p : m)), tr = t.reduce((m, p) => (p[0] > m[0] ? p : m))
    void L; void R
    const fmt = (l) => l.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')
    return (
      <g key={key}>
        <polygon points={fmt(b)} fill={shade(fill, -0.35)} stroke={S.charcoal} strokeWidth="1" />
        <polygon points={fmt([bl, br, tr, tl])} fill={shade(fill, -0.2)} />
        <polygon points={fmt(t)} fill={fill} stroke={S.charcoal} strokeWidth="1" />
      </g>
    )
  }
  // Box with culled faces.
  const box = (key, x0, y0, x1, y1, z0, z1, fill, stroke = S.charcoal) => {
    const v = (x, y, z) => [x, y, z]
    const faces = [
      [v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)],
      [v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)].reverse(),
      [v(x1, y1, z0), v(x0, y1, z0), v(x0, y1, z1), v(x1, y1, z1)].reverse(),
      [v(x0, y1, z0), v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1)].reverse(),
      [v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), v(x1, y0, z1)].reverse(),
    ]
    return (
      <g key={key}>
        {faces.map((f, i) => {
          const sp = f.map(P)
          if (area(sp) <= 0) return null
          return <polygon key={i} points={sp.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')} fill={i === 0 ? fill : shade(fill, -0.22 - i * 0.04)} stroke={stroke} strokeWidth="1" strokeLinejoin="round" />
        })}
      </g>
    )
  }

  // Pointer: drag to rotate, tap still works.
  const down = (e) => { drag.current = [e.clientX, e.clientY, yaw, pitch]; moved.current = false }
  useEffect(() => {
    const mv = (e) => {
      if (!drag.current) return
      const [x0, y0, ya, pa] = drag.current
      const dx = e.clientX - x0, dy = e.clientY - y0
      if (Math.abs(dx) + Math.abs(dy) > 5) moved.current = true
      if (!moved.current) return
      const v = [ya - dx * 0.45, Math.max(8, Math.min(88, pa + dy * 0.3))]
      setViewNow(v); setTarget(v)
    }
    const up = () => { drag.current = null }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
  })
  // Which tappable part is under the pointer: a near hit point first, then the drawn shape itself, then a wider radius.
  const pick = (e) => {
    const svg = svgRef.current, m = svg && svg.getScreenCTM()
    if (!tapList.length || !m) return null
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    const px = 1 / pxPerUnit
    let best = null, bd = Infinity
    for (const p of tapList) { const [x, y] = P(hit3(p)); const d = Math.hypot(x - q.x, y - q.y); if (d < bd) { bd = d; best = p.id } }
    if (bd < 16 * px) return best
    const id = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-part]')?.getAttribute('data-part')
    if (id && tapList.some((t) => t.id === id)) return id
    return bd < (e.pointerType === 'mouse' ? 26 : 34) * px ? best : null
  }
  const move = (e) => {
    if (drag.current && moved.current) { if (hov) setHov(null); return }
    if (e.pointerType === 'mouse') { const id = pick(e); if (id !== hov) setHov(id) }
  }
  const press = (e) => { down(e); if (e.pointerType !== 'mouse') setHov(pick(e)) }
  const release = (e) => { if (e.pointerType !== 'mouse') setTimeout(() => setHov(null), 350) }
  const click = (e) => { if (moved.current || !onTap) return; const id = pick(e); if (id) onTap(id) }

  const stanchions = [[128, 160], [104, 220], [88, 290], [79, 370], [76, 450], [77, 530], [79, 610], [81, 690], [86, 745]]
  const stL = stanchions, stR = stanchions.map(([x, y]) => [360 - x, y])
  const SH = 26 // stanchion height
  const label = (p3, text, id) => { const [x, y] = P(p3); return <text x={x} y={y} textAnchor="middle"  fontWeight="800" fill={on(id) ? accent : S.slate500} style={{ fontSize: u, paintOrder: 'stroke' }} stroke="#faf3e9" strokeWidth={u * 0.28}>{text}</text> }

  const btn = 'soft rounded-lg px-2.5 py-1 text-[0.75rem] font-bold'
  return (
    <div className={'select-none ' + className}>
      <div className="y3d-box" ref={boxRef}>
      <svg ref={svgRef} viewBox={vb.map((v) => v.toFixed(1)).join(' ')} role="img" aria-label={title} onPointerDown={press} onPointerMove={move}
        onPointerUp={release} onPointerLeave={() => setHov(null)} onClick={click}
        style={{ touchAction: 'none', cursor: drag.current && moved.current ? 'grabbing' : hov ? 'pointer' : 'grab', overflow: 'visible' }} className="y3d w-full h-full block">
        <g id={uid + 'scene'}>
        {/* nautical theme: a chart compass rose lying on the water, centred where the boat turns */}
        {NAUT && (() => {
          const C = [180, 470], z = -FB, ink = '#0f2236'
          const at = (deg, r) => [C[0] + r * Math.sin((deg * Math.PI) / 180), C[1] - r * Math.cos((deg * Math.PI) / 180), z]
          const ring = (r) => Array.from({ length: 72 }, (_, i) => at(i * 5, r))
          const pt = (deg, r, w) => [[C[0], C[1], z], at(deg - 90, w), at(deg, r)]
          const pt2 = (deg, r, w) => [[C[0], C[1], z], at(deg + 90, w), at(deg, r)]
          return (
            <g opacity=".85" pointerEvents="none">
              {poly3(ring(330), { fill: 'none', stroke: ink, strokeWidth: 1.4, opacity: 0.55 })}
              {poly3(ring(312), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.45 })}
              {poly3(ring(215), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.35 })}
              {Array.from({ length: 72 }, (_, i) => line3(at(i * 5, 312), at(i * 5, i % 18 === 0 ? 330 : i % 2 === 0 ? 324 : 318), { key: 't' + i, stroke: ink, strokeWidth: 0.9, opacity: 0.5 }))}
              {[0, 90, 180, 270].map((d) => <g key={'c' + d}>{poly3(pt(d, 300, 22), { fill: ink, opacity: 0.32 })}{poly3(pt2(d, 300, 22), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.4 })}</g>)}
              {[45, 135, 225, 315].map((d) => <g key={'i' + d}>{poly3(pt(d, 230, 16), { fill: ink, opacity: 0.22 })}{poly3(pt2(d, 230, 16), { fill: 'none', stroke: ink, strokeWidth: 0.7, opacity: 0.35 })}</g>)}
              {(() => { const [x, y] = P(at(0, 352)); return <text style={{ fontSize: 'calc(20px * var(--tk, 1) * var(--fit, 1))' }} x={x} y={y + 6} textAnchor="middle"  fontWeight="700" fontFamily="'Source Serif 4', Georgia, serif" fill={ink} opacity=".6">N</text> })()}
            </g>
          )
        })()}
        {/* water */}
        {poly3(Array.from({ length: 48 }, (_, i) => [180 + 190 * Math.cos((i / 48) * 2 * Math.PI), 450 + 440 * Math.sin((i / 48) * 2 * Math.PI), -FB]), { fill: S.sea, opacity: NAUT ? 0.45 : 0.8, stroke: '#b9cfdc', strokeWidth: 1.5 })}
        {poly3(WATERLINE.map(([x, y]) => [x + 6, y + 10, -FB]), { fill: '#b9cfdc', opacity: 0.6 })}

        {/* hull sides */}
        {pt('topsides', sides.map((f, i) => <polygon key={i} points={f.sp.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}
          fill={on('topsides') ? shade(accent, f.k) : shade('#2b3a5c', f.k)} stroke={on('topsides') ? shade(accent, f.k) : shade('#2b3a5c', f.k)} strokeWidth="0.8" />))}
        {/* boot stripe just above the waterline */}
        {path3(WATERLINE.map(([x, y]) => [x, y, -FB + 6]).concat([[...WATERLINE[0], -FB + 6]]), { stroke: S.red, strokeWidth: 3, opacity: 0.85 })}

        {/* deck */}
        {poly3(deck, { fill: S.deck, stroke: S.charcoal, strokeWidth: 2 })}
        {Object.entries(ZONES).map(([id, z]) => { const el = poly3(z.map(([x, y]) => [x, y, 0.5]), { key: id, fill: accent, opacity: id === 'port' || id === 'starboard' ? 0.25 : 0.38 }); parts[id] = [el]; return on(id) && el })}
        {/* cockpit well, snake pit, hatches */}
        {pt('cockpit', poly3([[100, 520, 0], [260, 520, 0], [260, 740, 0], [100, 740, 0]], { fill: on('cockpit') ? shade(accent, 0.45) : '#e3dccd', stroke: S.slate300 }))}
        {pt('snakepit', poly3([[138, 372, 0], [222, 372, 0], [222, 452, 0], [138, 452, 0]], { fill: on('snakepit') ? shade(accent, 0.4) : '#e3dccd', stroke: col('snakepit', S.slate300), strokeWidth: sw('snakepit', 1) }))}
        {pt('mainhatch', box('hatch', 160, 252, 200, 284, 0, 5, col('mainhatch', '#cfd6de')))}
        {pt('companionway', box('comp', 162, 462, 198, 502, 0, 9, col('companionway', '#cfd6de')))}

        {/* jackstays, tracks, traveller */}
        {pt('jackstays', path3([[98, 712, 1], [92, 450, 1], [96, 330, 1], [132, 190, 1]], { stroke: col('jackstays', '#B45309'), strokeWidth: sw('jackstays', 2.5), strokeDasharray: '8 6' }))}
        {pt('jackstays', path3([[262, 712, 1], [268, 450, 1], [264, 330, 1], [228, 190, 1]], { stroke: col('jackstays', '#B45309'), strokeWidth: sw('jackstays', 2.5), strokeDasharray: '8 6' }))}
        {pt('drings', showDrings && DRINGS.map(([x, y], i) => <g key={i}>{poly3(circle3(x, y, 1, 7, 12), { fill: 'none', stroke: '#B45309', strokeWidth: 2.5 })}</g>))}
        {line3([90, 380, 1], [86, 470, 1], { stroke: S.slate500, strokeWidth: 3 })}
        {line3([270, 380, 1], [274, 470, 1], { stroke: S.slate500, strokeWidth: 3 })}
        {pt('cars', box('carL', 82, 418, 92, 432, 0, 6, col('cars', S.charcoal), 'none'))}
        {pt('cars', box('carR', 267, 418, 277, 432, 0, 6, col('cars', S.charcoal), 'none'))}
        {pt('traveller', line3([112, 655, 3], [248, 655, 3], { stroke: col('traveller', S.charcoal), strokeWidth: sw('traveller', 4) }))}
        {pt('traveller', box('tcar', 219, 650, 233, 660, 2, 8, col('traveller', S.charcoal), 'none'))}

        {/* winches, clutches, grinders */}
        {pt('halyardwinch', [150, 210].map((x) => cyl('hw' + x, x, 385, 9, 12, col('halyardwinch', '#9aa5b1'))))}
        {pt('halyardwinch', [160, 168, 176, 184, 192, 200].map((x) => box('cl' + x, x - 3, 360, x + 3, 370, 0, 6, col('halyardwinch', S.charcoal), 'none')))}
        {pt('primary', [96, 264].map((x) => cyl('pw' + x, x, 585, 13, 16, col('primary', '#9aa5b1'))))}
        {pt('grinder', [560, 612].map((y) => <g key={'g' + y}>{cyl('gr' + y, 180, y, 7, 22, col('grinder', '#9aa5b1'))}{line3([164, y, 24], [196, y, 24], { stroke: S.charcoal, strokeWidth: 3 })}</g>))}

        {/* stern gear: helms, liferaft, EPIRB, lifebuoy, danbuoy */}
        {pt('helm', [128, 232].map((x) => <g key={'h' + x}>{line3([x, 745, 0], [x, 745, 24], { stroke: S.charcoal, strokeWidth: 3 })}{path3([...vcircle3(x, 745, 26, 22), vcircle3(x, 745, 26, 22)[0]], { stroke: S.charcoal, strokeWidth: 3 })}</g>))}
        {pt('liferaft', box('raft', 160, 757, 200, 775, 0, 14, col('liferaft', '#e8e3da')))}
        {pt('epirb', box('epirb', 92, 760, 104, 776, 0, 16, col('epirb', '#FACC15')))}
        {pt('lifebuoy', path3([...vcircle3(225, 792, 24, 10), vcircle3(225, 792, 24, 10)[0]], { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5) }))}
        {pt('danbuoy', line3([262, 776, 0], [262, 776, 62], { stroke: col('danbuoy', S.charcoal), strokeWidth: sw('danbuoy', 2.5) }))}
        {pt('danbuoy', poly3([[262, 776, 62], [262, 776, 48], [278, 776, 55]], { fill: col('danbuoy', '#EA580C') }))}

        {/* stanchions, guard wires, pulpit, pushpit */}
        {pt('stanchions', [...stL, ...stR].map(([x, y], i) => <g key={'s' + i}>{line3([x, y, 0], [x, y, SH], { stroke: col('stanchions', S.charcoal), strokeWidth: sw('stanchions', 1.8) })}</g>))}
        {pt('guardwire', [stL, stR].map((side, k) => path3(side.map(([x, y]) => [x, y, SH]), { key: 'gw' + k, stroke: col('guardwire', S.slate500), strokeWidth: sw('guardwire', 1.5) })))}
        {pt('pulpit', path3(seg((t) => quad([150, 122, SH], [180, 70, SH + 6], [210, 122, SH], t), 10, false), { stroke: col('pulpit', S.slate500), strokeWidth: sw('pulpit', 3) }))}
        {pt('pushpit', path3([[92, 772, SH], [100, 792, SH], [260, 792, SH], [268, 772, SH]], { stroke: col('pushpit', S.slate500), strokeWidth: sw('pushpit', 3) }))}
        {pt('bowsprit', line3([180, 74, 6], [180, 18, 9], { stroke: col('bowsprit', S.charcoal), strokeWidth: sw('bowsprit', 6) }))}

        {/* standing rigging */}
        {pt('backstay', line3(MASTHEAD, [180, 798, 0], { stroke: col('backstay', S.slate500), strokeWidth: sw('backstay', 1.5) }))}
        {pt('runner', line3(INNER_TOP, [96, 742, 0], { stroke: col('runner', S.slate500), strokeWidth: sw('runner', 1.5), strokeDasharray: '8 5' }))}
        {pt('runner', line3(INNER_TOP, [264, 742, 0], { stroke: col('runner', S.slate500), strokeWidth: sw('runner', 1.5), strokeDasharray: '8 5' }))}
        {pt('shrouds', [0, 1].map((k) => path3([MASTHEAD, SPREAD[k], CHAIN[k]], { key: 'sh' + k, stroke: col('shrouds', S.slate500), strokeWidth: sw('shrouds', 1.5) })))}
        {pt('spreaders', line3(SPREAD[0], SPREAD[1], { stroke: col('spreaders', S.charcoal), strokeWidth: sw('spreaders', 3.5) }))}

        {/* sails (translucent so the deck stays readable) */}
        {pt('staysail', poly3(STAYSAIL, { fill: on('staysail') ? accent : '#ffffff', fillOpacity: on('staysail') ? 0.75 : 0.72, stroke: col('staysail', '#7c8b9c'), strokeWidth: sw('staysail', 1.5), strokeLinejoin: 'round' }))}
        {pt('innerforestay', line3(INNER_LOW, INNER_TOP, { stroke: col('innerforestay', S.charcoal), strokeWidth: sw('innerforestay', 1.8) }))}
        {pt('yankee', poly3(YANKEE, { fill: on('yankee') ? accent : '#ffffff', fillOpacity: on('yankee') ? 0.75 : 0.72, stroke: col('yankee', '#7c8b9c'), strokeWidth: sw('yankee', 1.5), strokeLinejoin: 'round' }))}
        {pt('forestay', line3(FORESTAY_LOW, MASTHEAD, { stroke: col('forestay', S.charcoal), strokeWidth: sw('forestay', 1.8) }))}
        {pt('sheet', line3([262, 420, 28], [266, 585, 14], { stroke: S.slate500, strokeWidth: 1 }))}
        {pt('mast', line3([180, 330, 0], MASTHEAD, { stroke: col('mast', S.navy), strokeWidth: sw('mast', 6) }))}
        {pt('mainsail', poly3(MAIN, { fill: on('mainsail') ? accent : '#ffffff', fillOpacity: on('mainsail') ? 0.75 : 0.78, stroke: col('mainsail', '#7c8b9c'), strokeWidth: sw('mainsail', 1.5), strokeLinejoin: 'round' }))}
        {pt('vang', line3([181, 336, 12], lerp(BOOM0, BOOM1, 0.22), { stroke: col('vang', S.charcoal), strokeWidth: sw('vang', 3) }))}
        {pt('boom', line3(BOOM0, BOOM1, { stroke: col('boom', S.charcoal), strokeWidth: sw('boom', 6) }))}
        {pt('mainsheet', [-5, 0, 5].map((d) => <g key={'ms' + d}>{line3([BOOM1[0] - 4 + d * 0.3, BOOM1[1] + d, BOOM1[2]], [228 + d * 0.4, 655, 6], { stroke: col('mainsheet', S.charcoal), strokeWidth: sw('mainsheet', 1.3) })}</g>))}

        {/* orientation labels */}
        {/* orientation words (hidden while the same word is shown as the highlighted part's name tag) */}
        {!(highlight.length === 1 && highlight[0] === 'port') && label([30, 470, -8], 'PORT', 'port')}
        {!(highlight.length === 1 && highlight[0] === 'starboard') && label([330, 470, -8], 'STARBOARD', 'starboard')}
        {!(highlight.length === 1 && highlight[0] === 'bow') && label([180, -14, 0], 'BOW', 'bow')}
        </g>

        {/* the hovered, pressed or answered part, redrawn on top: slightly enlarged with a coloured outline */}
        {(() => {
          const px = 1 / pxPerUnit
          const ids = [...new Set([...Object.keys(feedback), ...(hov ? [hov] : [])])].filter((id) => PART[id])
          if (!ids.length) return null
          const kinds = { hover: '#F2C230', ok: S.ok, bad: S.red, hint: '#F2C230' }
          return (
            <g pointerEvents="none">
              <defs>{Object.entries(kinds).map(([k, c]) => (
                <filter key={k} id={uid + 'glow' + k} filterUnits="userSpaceOnUse" x={vb[0] - vb[2]} y={vb[1] - vb[3]} width={vb[2] * 3} height={vb[3] * 3}>
                  <feMorphology in="SourceAlpha" operator="dilate" radius={2.6 * px} result="d" />
                  <feFlood floodColor={c} /><feComposite in2="d" operator="in" result="o" />
                  <feGaussianBlur in="o" stdDeviation={3 * px} result="g" />
                  <feMerge><feMergeNode in="g" /><feMergeNode in="o" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
              ))}</defs>
              {ids.map((id) => {
                const kind = feedback[id] || 'hover'
                const [x, y] = P(hit3(PART[id]))
                const k = BIG.has(id) ? 1.04 : 1.3
                const body = parts[id]
                  ? parts[id].map((el, i) => <g key={i}>{el}</g>)
                  : <circle cx={x} cy={y} r={12 * px} fill={kinds[kind]} fillOpacity=".35" />
                return (
                  <g key={id} data-hs={kind === 'ok' || kind === 'bad' ? kind : undefined} className={'part-pop' + (kind === 'hint' ? ' part-hint' : '')} style={{ '--k': k, transformOrigin: `${x.toFixed(1)}px ${y.toFixed(1)}px` }}>
                    <g filter={`url(#${uid}glow${kind})`} className={kind === 'bad' ? 'shake' : ''}>{body}</g>
                  </g>
                )
              })}
            </g>
          )
        })()}
        {/* keyboard access: one focusable, invisible target per part */}
        {tapList.map((p) => {
          const [x, y] = P(hit3(p))
          return (
            <g key={p.id} className="hit" pointerEvents="none" onFocus={() => setHov(p.id)} onBlur={() => setHov(null)} {...asButton(() => onTap && onTap(p.id), p.label)}>
              <circle cx={x} cy={y} r={16 / pxPerUnit} fill="transparent" />
            </g>
          )
        })}
        {Object.entries(feedback).map(([id, fb]) => {
          const p = PART[id]; if (!p || !tapList.some((t) => t.id === id)) return null
          const [x, y] = P(hit3(p))
          const text = (fb === 'ok' ? '✓ ' : fb === 'bad' ? '✗ ' : '→ ') + p.label
          const bg = fb === 'ok' ? '#1f7a4d' : fb === 'bad' ? '#b3261e' : '#0f2236'
          const w = text.length * u * 0.6 + u * 1.2, h = u * 1.75
          const below = fb === 'hint' || y - h - 20 / pxPerUnit < vb[1]
          const ty = below ? y + 18 / pxPerUnit : y - h - 18 / pxPerUnit
          const tx = Math.min(Math.max(x - w / 2, vb[0] + 4), vb[0] + vb[2] - w - 4)
          return (
            <g key={'tag' + id} pointerEvents="none" className="fade-in">
              <rect x={tx} y={ty} width={w} height={h} rx={h / 2} fill={bg} />
              <text style={{ fontSize: u }} x={tx + w / 2} y={ty + h * 0.68} textAnchor="middle" fontWeight="700" fill="#fff">{text}</text>
            </g>
          )
        })}
        {/* name tag for highlighted single part */}
        {highlight.length === 1 && PART[highlight[0]] && (loupe === false || BIG.has(highlight[0])) && (() => {
          const p = PART[highlight[0]]; const [x, y] = P(hit3(p))
          return <g pointerEvents="none"><rect x={x + 10} y={y - u * 2.1} width={p.label.length * u * 0.62 + u} height={u * 1.6} rx={u * 0.4} fill="#1d1b18" /><text style={{ fontSize: u }} x={x + 10 + u * 0.5} y={y - u * 0.95}  fontWeight="700" fill="#fbf7f1">{p.label}</text></g>
        })()}
        {/* magnifier for a small part that is singled out */}
        {(() => {
          // A small part under the pointer (or just answered) gets the magnifier too, without its name so a drill stays a drill.
          const small = (k) => Object.entries(feedback).find(([i, f]) => f === k && !BIG.has(i))?.[0]
          const auto = (hov && !BIG.has(hov) && hov) || small('hint') || small('ok') || small('bad')
          const id = loupe === false ? null : typeof loupe === 'string' ? loupe : auto || (highlight.length === 1 ? highlight[0] : null)
          const part = id && PART[id]
          if (!part || (BIG.has(id) && typeof loupe !== 'string')) return null
          const named = !auto || typeof loupe === 'string'
          const [px, py] = P(hit3(part))
          const [bx, by, bw, bh] = vb
          const R = Math.min(bw * 0.25, bh * 0.2), Z = 3.2, pad = 10
          // Pick the corner farthest from the part itself and from the BOW / PORT / STARBOARD words.
          const avoid = [[px, py, 2], ...[[180, -14, 0], [30, 470, -8], [330, 470, -8]].map((q) => [...P(q).slice(0, 2), 1])]
          const corners = [[bx + R + pad, by + R + pad], [bx + bw - R - pad, by + R + pad], [bx + R + pad, by + bh - R - pad - u * 1.9], [bx + bw - R - pad, by + bh - R - pad - u * 1.9]]
          const score = ([x, y]) => Math.min(...avoid.map(([ax, ay, w]) => (Math.hypot(x - ax, y - ay) - R) * (w === 2 ? 0.8 : 1)))
          const [cx, cy] = corners.reduce((best, c) => (score(c) > score(best) ? c : best))
          const d = Math.hypot(cx - px, cy - py) || 1, ux = (cx - px) / d, uy = (cy - py) / d
          const r0 = R / Z
          return (
            <g pointerEvents="none" className="loupe">
              <defs><clipPath id={uid + 'lc'}><circle cx={cx} cy={cy} r={R} /></clipPath></defs>
              <circle cx={px} cy={py} r={r0} fill="none" stroke="#0f2236" strokeWidth="1.6" strokeDasharray="4 3" />
              <line x1={px + ux * r0} y1={py + uy * r0} x2={cx - ux * R} y2={cy - uy * R} stroke="#0f2236" strokeWidth="1.4" />
              <circle cx={cx} cy={cy + 4} r={R + 2} fill="#0f2236" opacity=".18" />
              <g clipPath={`url(#${uid}lc)`}>
                <circle cx={cx} cy={cy} r={R} fill={NAUT ? '#e4edef' : '#eef3f6'} />
                <g transform={`translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${Z}) translate(${(-px).toFixed(1)},${(-py).toFixed(1)})`}>
                  <use href={`#${uid}scene`} />
                </g>
              </g>
              <circle cx={cx} cy={cy} r={R} fill="none" stroke={NAUT ? '#a8843f' : '#1d1b18'} strokeWidth="4" />
              <circle cx={cx} cy={cy} r={R - 3} fill="none" stroke="#fff" strokeWidth="1" opacity=".6" />
              {named && <g transform={`translate(${cx.toFixed(1)},${(cy + R + 6).toFixed(1)})`}>
                <rect x={-(part.label.length * u * 0.31 + u * 0.7)} y="0" width={part.label.length * u * 0.62 + u * 1.4} height={u * 1.6} rx={u * 0.8} fill="#0f2236" />
                <text style={{ fontSize: u }} x="0" y={u * 1.1} textAnchor="middle"  fontWeight="700" fill="#fbf7f1">{part.label}</text>
              </g>}
            </g>
          )
        })()}
      </svg>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
        <button className={btn} onClick={() => setTarget([yaw + 45, pitch])} aria-label="Turn left">⟲</button>
        <button className={btn} onClick={() => setTarget([yaw - 45, pitch])} aria-label="Turn right">⟳</button>
        <button className={btn} onClick={() => setTarget(initialView)}>3D view</button>
        <button className={btn} onClick={() => setTarget([0, 88])}>Top view</button>
        <span className="text-[0.6875rem] text-muted ml-1">Drag the boat to turn it</span>
      </div>
    </div>
  )
}
