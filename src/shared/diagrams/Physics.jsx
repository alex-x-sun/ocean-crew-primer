// Diagrams for "Why a Boat Sails: the Physics": airflow round a sail, apparent wind, the speed polar,
// the keel as an underwater wing and the heeling seesaw. Pure SVG, no assets: works offline.
import { useEffect, useMemo, useState } from 'react'
import { colors as S } from '../tokens.js'
import { TopBoat, WindArrow, norm } from './Boats.jsx'

const fs = (px) => ({ fontSize: `calc(${px}px * var(--tk, 1) * var(--fit, 1))` })
const rad = (d) => (d * Math.PI) / 180
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const LIFT = S.L3, DRAG = S.red, PUSH = S.L1

// Animation clock in seconds. Stands still when the reader asks for reduced motion.
export function usePhase(on = true) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!on || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let raf, t0
    const f = (now) => { t0 ??= now; setT((now - t0) / 1000); raf = requestAnimationFrame(f) }
    raf = requestAnimationFrame(f)
    return () => cancelAnimationFrame(raf)
  }, [on])
  return t
}

export function Arrow({ x1, y1, x2, y2, color = S.navy, w = 3.5, dash, head = 9 }) {
  const L = Math.hypot(x2 - x1, y2 - y1)
  if (L < 2) return null
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L
  const hb = Math.min(head, L * 0.6)
  const bx = x2 - ux * hb, by = y2 - uy * hb
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx + ux} y2={by + uy} stroke={color} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" />
      <path d={`M${x2},${y2} L${bx - uy * hb * 0.55},${by + ux * hb * 0.55} L${bx + uy * hb * 0.55},${by - ux * hb * 0.55} Z`} fill={color} />
    </g>
  )
}
const Label = ({ x, y, children, color = S.charcoal, size = 11, anchor = 'middle', weight = 800 }) => (
  <text style={fs(size)} x={x} y={y} textAnchor={anchor} fontWeight={weight} fill={color} paintOrder="stroke" stroke="#fff" strokeWidth="3" strokeLinejoin="round">{children}</text>
)

// ---------------------------------------------------------------------------------------------
// 1. Airflow round a sail (top-down section).
// Attached flow is ideal flow round a thin circular-arc sail (Joukowski map, Kutta condition at the
// leech): the sail turns the air, the air on the curved leeward side runs faster. Stalled flow adds a
// separated "dead air" region on the leeward side. Dots are spaced in equal time, so where they spread
// out the air is moving faster.

// Lift and drag of a soft sail against angle of attack (degrees). Rough shape, not a particular sail.
export function sailCoeffs(a) {
  if (a < 8) return { CL: 0.06 * (a / 8), CD: 0.12, regime: 'luff' }
  if (a <= 24) return { CL: Math.min(1.45, 0.35 + ((a - 8) / 14) * 1.1), CD: 0.05 + ((a - 8) / 16) ** 2 * 0.3, regime: 'flow' }
  const t = (a - 24) / 21
  return { CL: Math.max(0.7, 1.45 - 0.75 * Math.min(1, t * 1.6)), CD: 0.35 + 0.75 * t, regime: 'stall' }
}

const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]
const cd = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d] }
const csqrt = (a) => { const r = Math.hypot(a[0], a[1]); return [Math.sqrt((r + a[0]) / 2), (a[1] < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (r - a[0]) / 2))] }
const CAMBER = 0.2 // circle offset → arc depth 0.4 on a chord of 4 (10%)
const K = 30 // px per unit; the chord (4 units) is 120 px
const XL = -5.9, XR = 5.9

function arcY(x) { // sail surface in the sail frame (chord −2…2 on the x axis, bulging to +y)
  const h = 2 * CAMBER, Rr = (4 + h * h) / (2 * h)
  return Math.sqrt(Math.max(0, Rr * Rr - x * x)) - (Rr - h)
}
function field(alphaDeg, gScale = 1) {
  const a = rad(alphaDeg), ea = [Math.cos(a), Math.sin(a)], eam = [Math.cos(a), -Math.sin(a)]
  const mu = [0, CAMBER], R = Math.hypot(1, CAMBER), beta = Math.atan(CAMBER)
  const G = 4 * Math.PI * R * Math.sin(a + beta) * gScale
  const R2 = [R * R, 0]
  // velocity in screen-maths axes (x right, y up), free stream = (1, 0)
  return (X, Y) => {
    const z = cm([X, Y], ea)
    const s = csqrt([z[0] * z[0] - z[1] * z[1] - 4, 2 * z[0] * z[1]])
    let zeta = [(z[0] + s[0]) / 2, (z[1] + s[1]) / 2]
    const out = (q) => Math.hypot(q[0] - mu[0], q[1] - mu[1]) >= R
    if (!out(zeta)) zeta = [(z[0] - s[0]) / 2, (z[1] - s[1]) / 2]
    const d = [zeta[0] - mu[0], zeta[1] - mu[1]]
    let w = [eam[0], eam[1]]
    const t2 = cd(cm(R2, ea), cm(d, d)); w = [w[0] - t2[0], w[1] - t2[1]]
    const t3 = cd([0, G / (2 * Math.PI)], d); w = [w[0] + t3[0], w[1] + t3[1]]
    const J = [1, 0]; const iz2 = cd([1, 0], cm(zeta, zeta)); J[0] -= iz2[0]; J[1] -= iz2[1]
    const W = cd(w, J) // u − iv in the sail frame
    const v = cm([W[0], -W[1]], eam)
    return v
  }
}
function nearSail(X, Y, alphaDeg) {
  const a = rad(alphaDeg)
  const x = X * Math.cos(a) - Y * Math.sin(a), y = X * Math.sin(a) + Y * Math.cos(a)
  if (Math.abs(x) <= 2) return Math.abs(y - arcY(x))
  return Math.hypot(Math.abs(x) - 2, y)
}
function traceAttached(alphaDeg, y0, gScale = 1) {
  const v = field(alphaDeg, gScale)
  const pts = [], ts = []
  let X = XL, Y = y0, t = 0
  for (let i = 0; i < 3000 && X <= XR; i++) {
    pts.push([X, Y]); ts.push(t)
    const ds = nearSail(X, Y, alphaDeg) < 0.45 ? 0.012 : 0.05
    const v1 = v(X, Y), s1 = Math.hypot(v1[0], v1[1]) || 1e-6
    const mx = X + (v1[0] / s1) * ds / 2, my = Y + (v1[1] / s1) * ds / 2
    const v2 = v(mx, my), s2 = Math.hypot(v2[0], v2[1])
    if (!(s2 > 1e-4) || !isFinite(s2)) break
    X += (v2[0] / s2) * ds; Y += (v2[1] / s2) * ds; t += ds / Math.min(s2, 4)
  }
  return { pts, ts }
}
const SEEDS = [-3.5, -2.8, -2.15, -1.55, -1.0, -0.42, 0.42, 1.0, 1.55, 2.15, 2.8, 3.5]
const sailToScreen = (x, y, alphaDeg) => { const a = rad(alphaDeg); return [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)] }

function computeFlow(alphaDeg, regime) {
  if (regime === 'luff') return { lines: SEEDS.map((y0) => ({ pts: [[XL, y0], [XR, y0]], ts: [0, XR - XL] })) }
  if (regime === 'run') {
    const lines = SEEDS.map((y0) => {
      const sg = Math.sign(y0), off = Math.max(0.3, 2.3 - Math.abs(y0) * 0.55)
      const pts = [], ts = []
      for (let X = XL; X <= XR + 1e-9; X += 0.1) {
        const g = X < -2.6 ? 0 : X < 0.2 ? (1 - Math.cos(Math.PI * (X + 2.6) / 2.8)) / 2 : 1 - 0.12 * Math.min(1, (X - 0.2) / 5)
        pts.push([X, y0 + sg * off * g]); ts.push(X - XL + (X > 0 ? 0 : 0.25 * g))
      }
      return { pts, ts }
    })
    return { lines }
  }
  // Past the stall the circulation follows the falling lift (it equals the attached value at 24°)
  const gs = regime === 'stall' ? (sailCoeffs(alphaDeg).CL / 1.45) * Math.sin(rad(24) + Math.atan(CAMBER)) / Math.sin(rad(alphaDeg) + Math.atan(CAMBER)) : 1
  const lines = SEEDS.map((y0) => traceAttached(alphaDeg, y0, gs))
  if (regime !== 'stall') return { lines }
  // Separated flow. The leeward air leaves the sail at the luff and carries straight on downwind,
  // over a pocket of slow, swirling "dead air" (the wake). Each leeward streamline blends from its
  // ideal-flow path into a level path that clears the wake top. Both families are ordered top to
  // bottom and every line uses the same blend weight, so streamlines never cross.
  const surf = Array.from({ length: 41 }, (_, i) => { const x = -2 + i / 10; return sailToScreen(x, arcY(x), alphaDeg) })
  const [xle, yle] = surf[0], [xte, yte] = surf[40]
  const deep = clamp((alphaDeg - 24) / 21, 0, 1)
  const top = (X) => yle + 0.1 + (0.15 + 0.25 * deep) * clamp((X - xle) / 1.5, 0, 1)
  const base = (X) => {
    if (X <= xle) return yle
    if (X >= xte) return yte
    for (let i = 1; i < surf.length; i++) if (surf[i][0] >= X) { const [x0, y0] = surf[i - 1], [x1, y1] = surf[i]; return y0 + ((y1 - y0) * (X - x0)) / ((x1 - x0) || 1) }
    return yte
  }
  const m = 0.3 + 0.7 * clamp(deep / 0.5, 0, 1) // just past the stall the flow only half lets go
  const H = (X) => X <= xle ? 0 : m * Math.max(0, top(X) - base(X))
  const midY = surf[20][1]
  const lee = lines.map((l, k) => [l, SEEDS[k]]).filter(([l]) => {
    const mid = l.pts.reduce((b, p) => (Math.abs(p[0] - surf[20][0]) < Math.abs(b[0] - surf[20][0]) ? p : b), [99, 0])
    return mid[1] > midY
  })
  if (lee.length) {
    const y0in = Math.min(...lee.map(([, y]) => y))
    const w = (X) => { const t = clamp((X - (xle - 2.6)) / 3.0, 0, 1); return m * t * t * (3 - 2 * t) }
    const y0out = Math.max(...lee.map(([, y]) => y)), floor = top(XR) + 0.25
    const c = y0out > y0in ? clamp((y0out + 0.5 - floor) / (y0out - y0in), 0.4, 0.9) : 1 // stacked above the wake, in the same order
    for (const [l, y0] of lee) {
      const d = y0 - y0in, tgt = (X) => top(X) + 0.25 + d * c
      const old = l.pts, ots = l.ts
      l.pts = old.map(([X, Y]) => [X, Y + w(X) * (tgt(X) - Y)])
      // re-time the dots: blended lines move at a blend of their ideal-flow speed and a steady 1.1
      l.ts = [0]
      for (let i = 1; i < old.length; i++) {
        const s0 = Math.hypot(old[i][0] - old[i - 1][0], old[i][1] - old[i - 1][1]) / ((ots[i] - ots[i - 1]) || 1e-6)
        const kw = w(old[i][0]), sp = (1 - kw) * s0 + kw * 1.1
        l.ts.push(l.ts[i - 1] + Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]) / Math.max(0.15, sp))
      }
    }
  }
  return { lines, bubble: { xle, yle, xte, yte, H, base } }
}

function dotsAt(line, phase, spacing = 0.5) {
  const { pts, ts } = line, T = ts[ts.length - 1]
  const out = []
  for (let tau = ((phase % spacing) + spacing) % spacing; tau < T; tau += spacing) {
    let lo = 0, hi = ts.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ts[m] <= tau) lo = m; else hi = m }
    const f = (tau - ts[lo]) / ((ts[hi] - ts[lo]) || 1)
    out.push([pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f])
  }
  return out
}
const P = ([X, Y]) => [X * K, -Y * K]
const poly = (pts, step = 1) => pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => P(p).map((v) => v.toFixed(1)).join(',')).join(' ')

export function SailFlow({ alpha = 16, run = false, phase = 0, arrows = true, caption }) {
  const regime = run ? 'run' : sailCoeffs(alpha).regime
  const flow = useMemo(() => computeFlow(alpha, regime), [alpha, regime])
  const { CL, CD } = run ? { CL: 0, CD: 1.25 } : sailCoeffs(alpha)
  const sailPts = []
  for (let i = 0; i <= 24; i++) {
    const x = -2 + (4 * i) / 24
    let y = arcY(x)
    if (regime === 'luff') y = 0.32 * Math.sin(2 * Math.PI * (1.4 * (i / 24) - phase * 1.6)) * (0.25 + 0.75 * (i / 24))
    sailPts.push(run ? [y * 1.2 + 0.1, -x] : sailToScreen(x, y, alpha))
  }
  const ce = run ? [0.55, 0] : sailToScreen(-0.6, arcY(-0.6), alpha)
  const [cx, cy] = P(ce)
  const b = flow.bubble
  const wake = []
  if (b) for (let k = 0; k < 5; k++) wake.push([b.xle + (b.xte + 1.3 - b.xle) * ((k + 1.6) / 6.2), 0])
  return (
    <svg viewBox="-190 -150 380 300" role="img" aria-label={run ? 'Sail across the wind: the wind pushes it like a parachute' : `Airflow round a sail at ${alpha} degrees to the wind`}>
      <rect className="panel-bg" x="-190" y="-150" width="380" height="300" rx="10" fill="#eef5f8" />
      {flow.lines.map((l, i) => <polyline key={i} points={poly(l.pts, 3)} fill="none" stroke={S.slate300} strokeWidth="1.2" />)}
      {b && <path d={(() => {
        const top = []; const bot = []
        for (let X = b.xle; X <= b.xte + 1.6; X += 0.1) { top.push(P([X, b.base(X) + b.H(X) * 0.8])); bot.push(P([X, b.base(X) + 0.05])) }
        return 'M' + [...top, ...bot.reverse()].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' L') + 'Z'
      })()} fill={S.red} opacity=".09" />}
      {b && wake.map(([X], k) => {
        const Y = b.base(X) + b.H(X) * 0.45, [px, py] = P([X, Y]), r = Math.max(4, Math.min(9, b.H(X) * K * 0.3))
        return <g key={k} transform={`translate(${px} ${py}) rotate(${(phase * 220 + k * 60) % 360})`}><path d={`M${r},0 A${r},${r} 0 1 1 ${-r * 0.5},${-r * 0.87}`} fill="none" stroke={S.red} strokeWidth="1.4" opacity=".55" /></g>
      })}
      {run && [0, 1, 2, 3].map((k) => {
        const [px, py] = P([1.0 + k * 0.9, (k % 2 ? -0.6 : 0.6)]), r = 7 + k
        return <g key={k} transform={`translate(${px} ${py}) rotate(${(phase * 200 + k * 80) % 360})`}><path d={`M${r},0 A${r},${r} 0 1 1 ${-r * 0.5},${-r * 0.87}`} fill="none" stroke={S.red} strokeWidth="1.4" opacity=".5" /></g>
      })}
      {flow.lines.map((l, i) => dotsAt(l, phase * 1.25).map(([X, Y], j) => { const [px, py] = P([X, Y]); return <circle key={i + '-' + j} cx={px.toFixed(1)} cy={py.toFixed(1)} r="1.9" fill={S.navy} opacity=".75" /> }))}
      <polyline points={poly(sailPts)} fill="none" stroke={regime === 'luff' ? S.slate500 : S.navy} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={P(sailPts[0])[0]} cy={P(sailPts[0])[1]} r="4" fill={S.charcoal} />
      <WindArrow x={-164} y={-131} dir={90} len={30} label="" />
      <Label x={-142} y={-127} anchor="start" color={S.navy}>WIND</Label>
      {arrows && !run && CL > 0.1 && <><Arrow x1={cx} y1={cy} x2={cx} y2={cy - CL * 62} color={LIFT} w={4.5} /><Label x={cx + 6} y={cy - CL * 62 + 4} anchor="start" color={LIFT}>LIFT</Label></>}
      {arrows && CD > 0 && (() => { const dl = Math.max(20, CD * 62); return <><Arrow x1={cx} y1={cy} x2={cx + dl} y2={cy} color={run ? PUSH : DRAG} w={4.5} /><Label x={run ? cx + dl / 2 : cx + dl + 4} y={cy + (run ? -10 : 4)} anchor={run ? 'middle' : 'start'} color={run ? PUSH : DRAG}>{run ? 'PUSH (drag)' : 'DRAG'}</Label></> })()}
      {regime === 'luff' && <Label x={0} y={128} color={S.slate500}>Sail flapping: no smooth flow, no lift</Label>}
      {regime === 'stall' && <Label x={0} y={128} color={S.red}>Stalled: air breaks away on the leeward side</Label>}
      {regime === 'flow' && !run && <Label x={0} y={128} color={S.navy}>Dots spread out = faster air = lower pressure</Label>}
      {run && <Label x={0} y={128} color={S.navy}>Downwind: the sail blocks the wind and is pushed</Label>}
      {caption && <Label x={0} y={-130} color={S.navy} size={12}>{caption}</Label>}
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------
// 2. Apparent wind: true wind + the headwind made by the boat's own speed.
export function apparent(twa, tws, speed) {
  const sx = Math.sin(rad(twa)), sy = Math.cos(rad(twa)) // true-wind source, maths axes, bow = +y
  const ax = -tws * sx, ay = -tws * sy - speed // air velocity felt on board
  const aws = Math.hypot(ax, ay)
  const awa = aws < 1e-6 ? twa : norm((Math.atan2(-ax, -ay) * 180) / Math.PI)
  return { aws, awa, tw: [-tws * sx, -tws * sy], hw: [0, -speed], aw: [ax, ay] }
}
// Boom angle for TopBoat, so the sail is trimmed to the apparent wind (TopBoat expects a true-wind angle)
export const trimFor = (awa) => { const th = clamp(awa - 18, 6, 85); return 40 + ((th - 6) * 140) / 82 }

export function ApparentWind({ twa = 90, tws = 12, speed = 0 }) {
  const { aws, awa, tw, hw, aw } = apparent(twa, tws, speed)
  const k = 10, moving = speed > 0.2
  const P2 = [180, 196] // the mast: all the wind arrives here
  const sv = (v) => [v[0] * k, -v[1] * k] // maths → screen
  const P1 = [P2[0] - sv(hw)[0], P2[1] - sv(hw)[1]], P0 = [P1[0] - sv(tw)[0], P1[1] - sv(tw)[1]]
  const src = [-aw[0] / (aws || 1), -aw[1] / (aws || 1)]
  const ind = [P2[0] + src[0] * 30, P2[1] - src[1] * 30]
  const key = [[S.navy, `True wind ${tws} kn`], ...(moving ? [[S.L2, `From boat speed ${Math.round(speed)} kn`], [S.L1, `Apparent ${Math.round(aws)} kn`]] : [])]
  return (
    <svg viewBox="0 0 360 330" role="img" aria-label={`Apparent wind ${Math.round(aws)} knots at ${Math.round(awa)} degrees off the bow`}>
      <rect className="panel-bg" width="360" height="330" rx="10" fill={S.sea} />
      <TopBoat x={180} y={212} heading={0} windFrom={trimFor(awa)} L={118} />
      <Arrow x1={P0[0]} y1={P0[1]} x2={P1[0]} y2={P1[1]} color={S.navy} w={3.5} head={11} />
      {moving && <Arrow x1={P1[0]} y1={P1[1]} x2={P2[0]} y2={P2[1]} color={S.L2} w={3.5} head={11} />}
      {moving && <Arrow x1={P0[0]} y1={P0[1]} x2={P2[0]} y2={P2[1]} color={S.L1} w={5.5} head={13} />}
      {/* masthead wind indicator: points into the apparent wind */}
      <line x1={P2[0]} y1={P2[1]} x2={ind[0]} y2={ind[1]} stroke={S.red} strokeWidth="3.5" />
      <path d={`M${ind[0] + src[0] * 9},${ind[1] - src[1] * 9} L${ind[0] - src[1] * 6},${ind[1] - src[0] * 6} L${ind[0] + src[1] * 6},${ind[1] + src[0] * 6} Z`} fill={S.red} />
      <circle cx={P2[0]} cy={P2[1]} r="4" fill={S.charcoal} />
      {key.map(([c, t], i) => <g key={t}><rect x="12" y={12 + i * 18} width="16" height="5" rx="2" fill={c} /><Label x={34} y={19 + i * 18} anchor="start" color={c} size={11}>{t}</Label></g>)}
      <g><rect x="12" y={12 + key.length * 18} width="16" height="5" rx="2" fill={S.red} /><Label x={34} y={19 + key.length * 18} anchor="start" color={S.red} size={11}>{`Masthead indicator ${Math.round(awa)}°`}</Label></g>
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------
// 3. Speed polar: how fast a typical keelboat goes at each angle to a 12-knot wind (rough shape).
const POLAR = [[0, 0], [39.9, 0], [40, 4.8], [45, 5.9], [52, 6.6], [60, 7.1], [75, 7.6], [90, 7.9], [110, 8.1], [125, 7.9], [140, 7.4], [155, 6.7], [170, 6.1], [180, 5.9]]
export function polarSpeed(rel) {
  rel = clamp(rel, 0, 180)
  for (let i = 1; i < POLAR.length; i++) if (rel <= POLAR[i][0]) {
    const [a0, v0] = POLAR[i - 1], [a1, v1] = POLAR[i]
    return v0 + ((v1 - v0) * (rel - a0)) / (a1 - a0 || 1)
  }
  return POLAR[POLAR.length - 1][1]
}
export function PolarRose({ heading = 90 }) {
  const c = [160, 170], k = 15
  const pt = (h, v) => [c[0] + Math.sin(rad(h)) * v * k, c[1] - Math.cos(rad(h)) * v * k]
  const curve = []
  for (let h = 40; h <= 320; h += 2) curve.push(pt(h, polarSpeed(Math.min(h, 360 - h))))
  const rel = Math.min(norm(heading), 360 - norm(heading))
  const v = polarSpeed(rel)
  const dot = pt(heading, v)
  const wedge = (r) => `M${c[0]},${c[1]} L${pt(-40, r / k)} A${r},${r} 0 0 1 ${pt(40, r / k)} Z`
  return (
    <svg viewBox="0 0 320 330" role="img" aria-label={`Boat ${Math.round(rel)} degrees off the wind, speed ${v.toFixed(1)} knots`}>
      <circle cx={c[0]} cy={c[1]} r="150" fill={S.sea} />
      <path d={wedge(150)} fill={S.red} opacity=".13" />
      {[4, 8].map((s) => <g key={s}><circle cx={c[0]} cy={c[1]} r={s * k} fill="none" stroke={S.slate300} strokeDasharray="3 4" /><Label x={c[0] + 4} y={c[1] + s * k - 4} anchor="start" color={S.slate500} size={9} weight={700}>{s} kn</Label></g>)}
      <polyline points={curve.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')} fill="none" stroke={S.L2} strokeWidth="2.5" />
      <WindArrow x={c[0]} y={34} len={34} />
      <Label x={c[0]} y={64} color={S.red} size={10}>NO-GO ZONE</Label>
      <TopBoat x={c[0]} y={c[1]} heading={heading} windFrom={0} L={64} color={rel < 40 ? S.red : S.navy} />
      {v > 0 && <><line x1={c[0]} y1={c[1]} x2={dot[0]} y2={dot[1]} stroke={S.L1} strokeWidth="2" strokeDasharray="4 3" /><circle cx={dot[0]} cy={dot[1]} r="7" fill={S.L1} stroke="#fff" strokeWidth="2" /></>}
      <Label x={c[0]} y={322} color={S.L2} size={10}>Blue curve: boat speed at each angle to the wind</Label>
    </svg>
  )
}
export function ZigZag() {
  return (
    <svg viewBox="0 0 220 190" role="img" aria-label="Tacking: zig-zag course to reach a point upwind">
      <rect className="panel-bg" width="220" height="190" rx="10" fill={S.sea} />
      <WindArrow x={30} y={40} len={30} label="WIND" />
      <circle cx="110" cy="22" r="7" fill={S.L1} stroke={S.navy} strokeWidth="2" />
      <path d="M110,172 L60,122 L150,62 L110,28" fill="none" stroke={S.navy} strokeWidth="2.5" strokeDasharray="6 4" />
      <line x1="110" y1="172" x2="110" y2="30" stroke={S.red} strokeWidth="1.5" strokeDasharray="2 4" opacity=".6" />
      {[[60, 122], [150, 62]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4" fill={S.navy} />)}
      <Label x={60} y={140} size={10} color={S.navy}>tack</Label>
      <Label x={168} y={80} size={10} color={S.navy}>tack</Label>
      <Label x={110} y={186} size={10} color={S.slate500}>start</Label>
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------
// 4. The keel: the sail's force is mostly sideways; the keel, an underwater wing, cancels it once
// water flows past. Leeway shrinks roughly with the square of speed.
export const leewayAt = (speed, keel = true) => !keel ? 70 : speed < 0.5 ? 90 : Math.min(45, 3.5 * (6 / speed) ** 2)

export function KeelView({ keel = true, speed = 6 }) {
  const lw = leewayAt(speed, keel)
  const c = [178, 196], L = 160
  const mast = [c[0], c[1] - L * 0.08]
  const F = 112, ang = rad(78)
  const side = F * Math.sin(ang), drive = F * Math.cos(ang)
  const tr = [-Math.sin(rad(lw)), -Math.cos(rad(lw))] // direction of travel on screen
  const keelTop = [c[0], c[1] + 18]
  return (
    <svg viewBox="0 0 340 340" role="img" aria-label={keel ? `With keel: leeway ${Math.round(lw)} degrees` : 'Without keel: the boat slides sideways'}>
      <rect className="panel-bg" width="340" height="340" rx="10" fill={S.sea} />
      <WindArrow x={292} y={58} dir={225} len={44} label="" />
      <Label x={300} y={22} color={S.navy}>WIND</Label>
      {[3, 2, 1].map((n) => <g key={n} opacity={0.07 * (4 - n)}><TopBoat x={c[0] - tr[0] * 26 * n} y={c[1] - tr[1] * 26 * n} heading={0} windFrom={48} L={L} sails={false} /></g>)}
      <TopBoat x={c[0]} y={c[1]} heading={0} windFrom={48} L={L} />
      {/* keel, seen through the hull */}
      {keel && <path d={`M${keelTop[0]},${keelTop[1] - 20} q6,14 0,40 q-6,-26 0,-40`} fill={S.charcoal} opacity=".55" />}
      {/* heading and track */}
      <line x1={c[0]} y1={c[1] - L / 2 - 6} x2={c[0]} y2={c[1] - L / 2 - 52} stroke={S.slate500} strokeWidth="1.5" strokeDasharray="3 3" />
      <Arrow x1={c[0] + tr[0] * (L / 2 + 6)} y1={c[1] + tr[1] * (L / 2 + 6)} x2={c[0] + tr[0] * (L / 2 + 70)} y2={c[1] + tr[1] * (L / 2 + 70)} color={S.navy} w={2.5} dash="6 4" />
      <Label x={clamp(c[0] + tr[0] * (L / 2 + 70), 70, 270)} y={Math.max(14, c[1] + tr[1] * (L / 2 + 70) - 10)} color={S.navy} size={10}>where you go</Label>
      {/* sail force and its parts */}
      <Arrow x1={mast[0]} y1={mast[1]} x2={mast[0] - side} y2={mast[1] - drive} color={PUSH} w={4.5} />
      <Arrow x1={mast[0]} y1={mast[1]} x2={mast[0]} y2={mast[1] - drive} color={S.ok} w={3} />
      <Arrow x1={mast[0]} y1={mast[1]} x2={mast[0] - side} y2={mast[1]} color={DRAG} w={2.5} dash="5 3" />
      <Label x={mast[0] - side + 2} y={mast[1] - drive - 8} anchor="start" color={PUSH} size={10}>SAIL FORCE</Label>
      <Label x={mast[0] + 6} y={mast[1] - drive - 4} anchor="start" color={S.ok} size={10}>drive</Label>
      <Label x={mast[0] - side / 2} y={mast[1] + 16} color={DRAG} size={10}>sideways push</Label>
      {keel && <><Arrow x1={keelTop[0] + 4} y1={keelTop[1] + 4} x2={keelTop[0] + 4 + side * 0.9} y2={keelTop[1] + 4} color={LIFT} w={4.5} />
        <Label x={keelTop[0] + 10 + side * 0.9} y={keelTop[1] + 22} anchor="end" color={LIFT} size={10}>KEEL LIFT</Label></>}
      <Label x={170} y={330} color={keel ? S.navy : S.red} size={11}>{keel ? (speed < 0.5 ? 'Not moving: the keel makes no lift yet' : `Leeway (sideways slip): ${Math.round(lw)}°`) : 'No keel: the push wins, the boat skids sideways'}</Label>
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------
// 5. Heel: heeling force high up in the sails against the keel weight low down.
const REEF = [{ area: 1, h: 1, label: 'Full sail' }, { area: 0.7, h: 0.85, label: '1 reef' }, { area: 0.5, h: 0.75, label: '2 reefs' }]
export const REEFS = REEF
export function heelModel({ wind, ease = false, reefs = 0 }) {
  const r = REEF[reefs], e = ease ? 0.6 : 1
  const C = 0.002372 * wind * wind * r.area * r.h * e
  let lo = 0, hi = rad(80)
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (C * Math.cos(m) ** 2 > Math.sin(m)) lo = m; else hi = m }
  const heel = (lo * 180) / Math.PI
  const force = (wind * wind * r.area * e * Math.cos(lo) ** 2) / 900
  const rudder = Math.max(1, Math.round(0.3 * heel - 2))
  return { heel, force, rudder }
}
export function HeelBalance({ wind = 14, ease = false, reefs = 0 }) {
  const { heel, force } = heelModel({ wind, ease, reefs })
  const pv = [180, 150]
  const rot = ([x, y]) => { const a = rad(heel), dx = x - pv[0], dy = y - pv[1]; return [pv[0] + dx * Math.cos(a) - dy * Math.sin(a), pv[1] + dx * Math.sin(a) + dy * Math.cos(a)] }
  const head = 22 + reefs * 26
  const ceL = [186, head + (140 - head) * 0.58]
  const ce = rot(ceL), bulb = rot([180, 268])
  const fl = 24 + 80 * Math.min(1, force)
  const ok = heel >= 15 && heel <= 25
  return (
    <svg viewBox="0 0 360 312" role="img" aria-label={`Seen from astern: heeling ${Math.round(heel)} degrees`}>
      <rect width="360" height="312" rx="10" fill="#f6f9fb" />
      <rect x="0" y={pv[1]} width="360" height={312 - pv[1]} fill={S.sea} />
      <WindArrow x={42} y={74} dir={90} len={52} label="" />
      <Label x={40} y={52} color={S.navy}>WIND</Label>
      <g transform={`rotate(${heel} ${pv[0]} ${pv[1]})`}>
        <path d="M112,136 L248,136 Q244,170 180,182 Q116,170 112,136 Z" fill="#fff" stroke={S.navy} strokeWidth="3" />
        <path d="M176,180 L184,180 L182,258 L178,258 Z" fill={S.navy} />
        <ellipse cx="180" cy="266" rx="18" ry="9" fill={S.charcoal} />
        <line x1="180" y1="136" x2="180" y2="16" stroke={S.charcoal} strokeWidth="4" />
        <path d={`M182,${head} L230,${136 - 4} L182,${136 - 4} Z`} fill="#E9EEF5" stroke={S.navy} strokeWidth="2" />
        {reefs > 0 && <path d={`M182,${head} L182,22`} stroke={S.slate300} strokeWidth="1" strokeDasharray="2 3" />}
      </g>
      {/* lever of the keel weight: horizontal distance from the pivot */}
      <line x1={pv[0]} y1={bulb[1]} x2={bulb[0]} y2={bulb[1]} stroke={LIFT} strokeWidth="1.5" strokeDasharray="3 3" />
      <line x1={pv[0]} y1={pv[1]} x2={pv[0]} y2={bulb[1] + 6} stroke={S.slate300} strokeWidth="1" strokeDasharray="2 4" />
      <Arrow x1={ce[0]} y1={ce[1]} x2={ce[0] + fl} y2={ce[1]} color={PUSH} w={4.5} />
      <circle cx={ce[0]} cy={ce[1]} r="4.5" fill={PUSH} />
      <Label x={Math.min(ce[0] + fl + 4, 300)} y={ce[1] - 8} anchor="middle" color={PUSH} size={10}>HEELING FORCE</Label>
      <Arrow x1={bulb[0]} y1={bulb[1]} x2={bulb[0]} y2={bulb[1] + 34} color={LIFT} w={4.5} />
      <Label x={bulb[0] - 12} y={Math.min(bulb[1] + 30, 304)} anchor="end" color={LIFT} size={10}>KEEL WEIGHT</Label>
      <Label x={330} y={36} anchor="end" color={ok ? S.ok : heel > 25 ? S.red : S.slate500} size={20}>{Math.round(heel)}°</Label>
      <Label x={330} y={52} anchor="end" color={S.slate500} size={10} weight={700}>heel</Label>
    </svg>
  )
}

// Intuition picture for lesson 1: push downwind, lift across the wind.
export function PushVsLift() {
  return (
    <div className="grid grid-cols-2 gap-2 w-full max-w-[560px] mx-auto">
      <SailFlow run caption="Downwind: PUSH" />
      <SailFlow alpha={16} caption="Across the wind: LIFT" />
    </div>
  )
}
