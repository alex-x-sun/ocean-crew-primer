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
const H = 620 // mast height above deck (stylised: a bit shorter than real so the hull stays big)
const FB = 44
const SH_TOP = 30 // freeboard: deck edge to waterline
const SOLE = -14 // cockpit floor, below deck level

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
// Modern racer: near-plumb stem, near-vertical topsides and transom.
const WATERLINE = OUTLINE.map(([x, y]) => [180 + (x - 180) * 0.9, 80 + (y - 70) * 0.98])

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

// Rig geometry (plan x, plan y, height z). Sails are set to starboard, so the boat is on port tack.
const MASTHEAD = [180, 330, H]
const FORESTAY_LOW = [180, 82, 6]
const INNER_LOW = [180, 200, 4]
const INNER_TOP = [180, 330, H * 0.72]
const onStay = (lo, hi, t) => lerp(lo, hi, t)
const BOOM0 = [182, 340, 64], BOOM1 = [226, 640, 64]
// Three sets of swept spreaders; tips swept aft ~20°.
const SPR = [[0.25, 64], [0.5, 50], [0.73, 34]].map(([f, s]) => [[180 - s, 330 + s * 0.36, H * f], [180 + s, 330 + s * 0.36, H * f]])
const SPREAD = SPR[1]
const CHAIN = [[92, 352, 0], [268, 352, 0]]
const RUNNER_DECK = [[100, 730, 0], [260, 730, 0]]
// Yankee: high clew; its sheet runs clew → car → turning block → primary.
const Y_CLEW = [248, 392, 84], CAR = [272, 425, 6], TURN = [270, 560, 3], PRIM = [264, 585, 22]
const S_CLEW = [214, 380, 22], S_CAR = [216, 402, 3]

function sailPoly(tack, head, clew, bulge, n = 10) {
  const mid = lerp(head, clew, 0.5)
  const ctrl = [mid[0] + bulge, mid[1], mid[2]]
  return [tack, head, ...seg((t) => quad(head, ctrl, clew, t), n)]
}
// Mainsail: square top, big roach, luff up the mast.
const M_HEAD = [181, 331, H * 0.965], M_HEAD2 = [204, 345, H * 0.95]
const M_LEECH = seg((t) => quad(M_HEAD2, [246, 560, H * 0.48], BOOM1, t), 12, false)
const MAIN = [[181, 334, BOOM0[2] + 4], M_HEAD, ...M_LEECH]
const leechAt = (z) => { for (let i = 1; i < M_LEECH.length; i++) { const a = M_LEECH[i - 1], b = M_LEECH[i]; if ((a[2] - z) * (b[2] - z) <= 0) return lerp(a, b, (z - a[2]) / (b[2] - a[2] || 1)) } return BOOM1 }
const BATTENS = [0.2, 0.36, 0.52, 0.68, 0.84].map((f) => BOOM0[2] + (M_HEAD[2] - BOOM0[2]) * f)
const REEFS = [70, 135].map((d) => BOOM0[2] + d)
const YANKEE = sailPoly(FORESTAY_LOW, onStay(FORESTAY_LOW, MASTHEAD, 0.9), Y_CLEW, 40)
const STAYSAIL = sailPoly(INNER_LOW, onStay(INNER_LOW, INNER_TOP, 0.86), S_CLEW, 18)
const centroid = (pts) => pts.reduce((a, p) => a.map((v, i) => v + p[i] / pts.length), [0, 0, 0])

// 3D tap/label points for every part (default: on deck at its plan position)
const HIT3 = {
  port: [70, 300, 4], starboard: [290, 300, 4], topsides: [300, 600, -16], bow: [180, 92, 2], stern: [180, 800, -10],
  pulpit: [206, 116, 28], pushpit: [135, 792, 26], guardwire: [283, 380, 28], stanchions: [77, 610, 16],
  mast: [180, 330, H * 0.17], boom: lerp(BOOM0, BOOM1, 0.8), spreaders: SPREAD[1],
  shrouds: lerp(CHAIN[0], SPR[0][0], 0.45), forestay: onStay(FORESTAY_LOW, MASTHEAD, 0.22), innerforestay: onStay(INNER_LOW, INNER_TOP, 0.25),
  backstay: lerp(MASTHEAD, [180, 796, 2], 0.62), runner: lerp(INNER_TOP, RUNNER_DECK[0], 0.6), bowsprit: [180, 40, 8],
  mainsail: centroid([MAIN[0], M_HEAD, BOOM1]).map((v, i) => (i === 0 ? v + 16 : v)), yankee: centroid([YANKEE[0], YANKEE[1], Y_CLEW]).map((v, i) => (i === 0 ? v + 14 : v)),
  staysail: centroid([STAYSAIL[0], STAYSAIL[1], S_CLEW]).map((v, i) => (i === 0 ? v + 6 : v)),
  vang: lerp([180, 342, 6], lerp(BOOM0, BOOM1, 0.22), 0.5), mainsheet: [227, 650, 26], lifebuoy: [225, 794, 24], danbuoy: [262, 776, 46],
  primary: PRIM, grinder: [180, 560, 14], halyardwinch: [150, 388, 12], liferaft: [180, 766, 10], epirb: [98, 768, 12],
  helm: [128, 748, 26], sheet: lerp(CAR, TURN, 0.6), drings: [148, 470, 2], traveller: [140, 655, SOLE + 3], companionway: [180, 521, 9],
  cars: CAR,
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
  // Boot stripe and sheer line, only along hull faces that face the camera.
  const vis = new Set()
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (area([[...OUTLINE[i], 0], [...OUTLINE[j], 0], [...WATERLINE[j], -FB], [...WATERLINE[i], -FB]].map(P)) < 0) vis.add(i) }
  const runPath = (f) => { let s = ''; for (let i = 0; i < n; i++) if (vis.has(i)) { const j = (i + 1) % n, a = P(f(i)), b = P(f(j)); s += `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}` } return s }
  const stripe = runPath((i) => lerp([...WATERLINE[i], -FB], [...OUTLINE[i], 0], 7 / FB))
  const sheer = runPath((i) => lerp([...WATERLINE[i], -FB], [...OUTLINE[i], 0], 0.93))

  const deck = OUTLINE.map(([x, y]) => [x, y, 0])
  const poly3 = (list, { key, ...props } = {}) => <polygon key={key} points={pts(P, list)} {...props} />
  const line3 = (a, b, { key, ...props } = {}) => { const [x1, y1] = P(a), [x2, y2] = P(b); return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="round" {...props} /> }
  const path3 = (list, { key, ...props } = {}) => <polyline key={key} points={pts(P, list)} fill="none" strokeLinejoin="round" strokeLinecap="round" {...props} />

  const fmt = (l) => l.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')
  // Line width with a floor in real screen pixels, so thin wires don't vanish on a phone.
  const lw = (w, minPx = 0.9) => Math.max(w, minPx / pxPerUnit)

  // Vertical cylinder: bottom, side band, top.
  const cyl = (key, x, y, r, h, fill, z0 = 0, stroke = S.charcoal) => {
    const k = r < 6 ? 8 : r < 11 ? 10 : 14
    const b = circle3(x, y, z0, r, k).map(P), t = circle3(x, y, z0 + h, r, k).map(P)
    const bl = b.reduce((m, p) => (p[0] < m[0] ? p : m)), br = b.reduce((m, p) => (p[0] > m[0] ? p : m))
    const tl = t.reduce((m, p) => (p[0] < m[0] ? p : m)), tr = t.reduce((m, p) => (p[0] > m[0] ? p : m))
    return (
      <g key={key}>
        <polygon points={fmt(b)} fill={shade(fill, -0.35)} stroke={stroke} strokeWidth="1" />
        <polygon points={fmt([bl, br, tr, tl])} fill={shade(fill, -0.2)} />
        <polygon points={fmt(t)} fill={fill} stroke={stroke} strokeWidth="1" />
      </g>
    )
  }
  // Solid with a polygonal base and a top of the same vertex count (plan order as OUTLINE); back faces culled, top last.
  const prism = (key, bot, top, fill, stroke = S.charcoal) => {
    const out = []
    for (let i = 0; i < bot.length; i++) {
      const j = (i + 1) % bot.length
      const sp = [top[i], top[j], bot[j], bot[i]].map(P)
      if (area(sp) >= 0) continue
      const nx = bot[j][1] - bot[i][1], ny = -(bot[j][0] - bot[i][0]), l = Math.hypot(nx, ny) || 1
      out.push(<polygon key={i} points={fmt(sp)} fill={shade(fill, -0.16 + ((nx / l) * -0.5 + (ny / l) * -0.4) * 0.18)} stroke={stroke} strokeWidth="1" strokeLinejoin="round" />)
    }
    out.push(<polygon key="t" points={fmt(top.map(P))} fill={fill} stroke={stroke} strokeWidth="1" strokeLinejoin="round" />)
    return <g key={key}>{out}</g>
  }
  const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]
  const box = (key, x0, y0, x1, y1, z0, z1, fill, stroke = S.charcoal) => prism(key, rect(x0, y0, x1, y1, z0), rect(x0, y0, x1, y1, z1), fill, stroke)
  // Winch: base flange, drum, self-tailer cap, plus a handle on the big ones.
  const winch = (key, x, y, r, fill, z0 = 0, handle = false) => (
    <g key={key}>
      {cyl(key + 'b', x, y, r * 1.12, r * 0.3, shade(fill, -0.15), z0)}
      {cyl(key + 'd', x, y, r * 0.86, r * 0.75, fill, z0 + r * 0.3)}
      <polygon points={fmt(circle3(x, y, z0 + r * 1.05, r * 0.55, 10).map(P))} fill={shade(fill, 0.3)} stroke={S.charcoal} strokeWidth="0.8" />
      {handle && line3([x, y, z0 + r * 1.4], [x - r * 1.4, y - r * 0.4, z0 + r * 1.4], { stroke: S.charcoal, strokeWidth: 2.2 })}
    </g>
  )
  // Recess (cockpit, snake pit): far inner walls and the floor, clipped to the opening so the near deck edge hides them.
  const well = (key, x0, y0, x1, y1, zf, fill, inset = 4) => {
    const rim = rect(x0, y0, x1, y1, 0), fl = rect(x0 + inset, y0 + inset, x1 - inset, y1 - inset, zf)
    const walls = []
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, sp = [rim[i], rim[j], fl[j], fl[i]].map(P)
      if (area(sp) <= 0) continue
      walls.push(<polygon key={i} points={fmt(sp)} fill={shade('#e3dccd', -0.12 - i * 0.03)} stroke={S.slate300} strokeWidth="1" />)
    }
    return (
      <g key={key}>
        <defs><clipPath id={uid + key}><polygon points={fmt(rim.map(P))} /></clipPath></defs>
        <g clipPath={`url(#${uid + key})`}>{walls}<polygon points={fmt(fl.map(P))} fill={fill} stroke={S.slate300} strokeWidth="1" /></g>
        <polygon points={fmt(rim.map(P))} fill="none" stroke={S.slate500} strokeWidth="1.2" />
      </g>
    )
  }
  // Tapered spar (mast, boom) drawn in screen space: a lit half and a shaded half.
  const spar = (a, b, w0, w1, fill, extra = {}) => {
    const [ax, ay] = P(a), [bx, by] = P(b)
    const d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d
    const q = (s0, s1) => [[ax + nx * s0, ay + ny * s0], [bx + nx * s1, by + ny * s1]]
    const [a0, b0] = q(-w0 / 2, -w1 / 2), [a1, b1] = q(w0 / 2, w1 / 2), [am, bm] = q(0, 0)
    const f = (l) => l.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')
    return (
      <g {...extra}>
        <polygon points={f([a0, b0, b1, a1])} fill={shade(fill, -0.08)} stroke={shade(fill, -0.45)} strokeWidth="0.8" strokeLinejoin="round" />
        <polygon points={f([a0, b0, bm, am])} fill={shade(fill, 0.28)} />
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
  // PORT / STARBOARD: when the two words would sit on top of each other (side-on), show only the near one, below the hull.
  const LP = [30, 470, -8], LS = [330, 470, -8]
  const sideOn = Math.hypot(P(LP)[0] - P(LS)[0], P(LP)[1] - P(LS)[1]) < 230
  const nearPort = P(LP)[2] < P(LS)[2]
  const label = (p3, text, id) => { const [x, y] = P(p3); return <text x={x} y={y} textAnchor="middle"  fontWeight="800" fill={on(id) ? accent : S.slate500} style={{ fontSize: u, paintOrder: 'stroke' }} stroke="#faf3e9" strokeWidth={u * 0.28}>{text}</text> }
  const rail = S.slate500
  const sail = (id, poly, extra) => {
    const face = area(poly.map(P)) > 0
    return poly3(poly, { fill: on(id) ? accent : face ? '#fdfcf8' : '#e6e9ee', fillOpacity: on(id) ? 0.8 : 0.88, stroke: col(id, '#6b7a8c'), strokeWidth: sw(id, lw(1.5)), strokeLinejoin: 'round', ...extra })
  }
  // Rig groups, painted far to near so sails and wires overlap correctly from every side.
  const rig = [
    { at: centroid(STAYSAIL), el: <g key="stay">
      {pt('staysail', sail('staysail', STAYSAIL))}
      {pt('innerforestay', line3(INNER_LOW, INNER_TOP, { stroke: col('innerforestay', S.charcoal), strokeWidth: sw('innerforestay', lw(1.8, 1.1)) }))}
      {path3([S_CLEW, S_CAR, [250, 520, 4], [256, 652, 12]], { stroke: '#2563a8', strokeWidth: lw(1.2, 0.8), opacity: 0.8 })}
    </g> },
    { at: centroid(YANKEE), el: <g key="yank">
      {pt('yankee', sail('yankee', YANKEE))}
      {pt('forestay', line3(FORESTAY_LOW, MASTHEAD, { stroke: col('forestay', S.charcoal), strokeWidth: sw('forestay', lw(1.8, 1.1)) }))}
      {/* hanks along the luff */}
      {pt('forestay', <path d={seg((t) => onStay(FORESTAY_LOW, YANKEE[1], t), 9).slice(0, -1).map((p) => { const [x, y] = P(p); return `M${(x - 2.5).toFixed(1)},${y.toFixed(1)}h5` }).join('')} stroke={col('forestay', S.charcoal)} strokeWidth="2" />)}
      {pt('sheet', path3([Y_CLEW, CAR, TURN, PRIM], { stroke: col('sheet', '#c2410c'), strokeWidth: sw('sheet', lw(1.6, 1.1)) }))}
      {path3([Y_CLEW, [88, 425, 6], [90, 560, 3], [96, 585, 22]], { stroke: '#c2410c', strokeWidth: lw(1, 0.7), opacity: 0.45 })}
    </g> },
    { at: [180, 334, H * 0.45], el: <g key="mast">
      {pt('mast', spar([180, 330, 0], MASTHEAD, lw(9, 2.2), lw(5, 1.4), on('mast') ? accent : '#22304f'))}
      {pt('spreaders', SPR.map((pair, k) => <g key={'sp' + k}>{pair.map((tip, s) => line3([180, 332, tip[2]], tip, { key: s, stroke: col('spreaders', S.charcoal), strokeWidth: sw('spreaders', lw(3, 1.4)) }))}</g>))}
      {pt('shrouds', [0, 1].map((s) => (
        <g key={'sh' + s}>
          {path3([CHAIN[s], SPR[0][s], SPR[1][s], SPR[2][s], MASTHEAD], { stroke: col('shrouds', S.slate500), strokeWidth: sw('shrouds', lw(1.5, 1)) })}
          <path d={[[CHAIN[s], SPR[0][s]], [SPR[0][s], SPR[1][s]], [SPR[1][s], SPR[2][s]]].map(([a, t]) => { const [x1, y1] = P(a), [x2, y2] = P([180, 333, t[2]]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('shrouds', S.slate500)} strokeWidth={sw('shrouds', lw(1.1, 0.8))} fill="none" />
        </g>
      )))}
    </g> },
    { at: centroid([MAIN[0], M_HEAD, BOOM1]), el: <g key="main">
      {pt('mainsail', sail('mainsail', MAIN))}
      {pt('mainsail', BATTENS.map((z, i) => { const l = leechAt(z), a = [181, 333, z]; return path3([lerp(l, a, 0), [...lerp(l, a, 0.5).slice(0, 2).map((v, k) => v + (k === 0 ? 7 : 0)), z], a], { key: 'bt' + i, stroke: col('mainsail', '#8b97a6'), strokeWidth: lw(1, 0.7) }) }))}
      {pt('mainsail', REEFS.map((z, i) => line3([182, 334, z], leechAt(z), { key: 'rf' + i, stroke: col('mainsail', '#8b97a6'), strokeWidth: lw(1.4, 1), strokeDasharray: '1 7' })))}
    </g> },
    { at: lerp(BOOM0, BOOM1, 0.5), el: <g key="boom">
      {pt('vang', line3([180, 342, 6], lerp(BOOM0, BOOM1, 0.22), { stroke: col('vang', S.charcoal), strokeWidth: sw('vang', lw(3.5, 1.6)) }))}
      {pt('boom', spar(BOOM0, BOOM1, lw(9, 2), lw(6, 1.5), on('boom') ? accent : '#2a2f3a'))}
      {pt('mainsheet', [-4, 0, 4].map((d) => <g key={'ms' + d}>{line3([BOOM1[0] + d * 0.4, BOOM1[1] - 8 + d, BOOM1[2] - 2], [226 + d * 0.5, 655, SOLE + 8], { stroke: col('mainsheet', S.charcoal), strokeWidth: sw('mainsheet', lw(1.1, 0.8)) })}</g>))}
      {pt('mainsheet', box('msb', 222, 643, 230, 653, BOOM1[2] - 7, BOOM1[2] - 2, col('mainsheet', '#4b5563'), 'none'))}
    </g> },
    { at: lerp(MASTHEAD, [180, 796, 2], 0.5), el: <g key="bs">{pt('backstay', line3(MASTHEAD, [180, 796, 2], { stroke: col('backstay', S.slate500), strokeWidth: sw('backstay', lw(2, 1.2)) }))}</g> },
    // Windward (port) runner is on and tight; the leeward one is eased forward and slack.
    { at: lerp(INNER_TOP, RUNNER_DECK[0], 0.5), el: <g key="rp">{pt('runner', line3(INNER_TOP, RUNNER_DECK[0], { stroke: col('runner', '#475569'), strokeWidth: sw('runner', lw(1.6, 1.1)) }))}</g> },
    { at: [250, 500, H * 0.3], el: <g key="rs">{pt('runner', path3([...seg((t) => quad(INNER_TOP, [262, 470, H * 0.28], [264, 600, 26], t), 10, false), RUNNER_DECK[1]], { stroke: col('runner', '#475569'), strokeWidth: sw('runner', lw(1.3, 0.9)), opacity: on('runner') ? 1 : 0.75 }))}</g> },
  ].map((g) => ({ ...g, d: P(g.at)[2] })).sort((a, b) => b.d - a.d)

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
          const tri = (deg, r, w, s) => { const a = P([C[0], C[1], z]), b = P(at(deg + s * 90, w)), c = P(at(deg, r)); return `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}L${c[0].toFixed(1)},${c[1].toFixed(1)}Z` }
          const ticks = Array.from({ length: 72 }, (_, i) => { const a = P(at(i * 5, 312)), b = P(at(i * 5, i % 18 === 0 ? 330 : i % 2 === 0 ? 324 : 318)); return `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}` }).join('')
          return (
            <g opacity=".85" pointerEvents="none">
              {poly3(ring(330), { fill: 'none', stroke: ink, strokeWidth: 1.4, opacity: 0.55 })}
              {poly3(ring(312), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.45 })}
              {poly3(ring(215), { fill: 'none', stroke: ink, strokeWidth: 0.8, opacity: 0.35 })}
              <path d={ticks} stroke={ink} strokeWidth="0.9" opacity="0.5" />
              <path d={[0, 90, 180, 270].map((d) => tri(d, 300, 22, -1)).join('')} fill={ink} opacity="0.32" />
              <path d={[0, 90, 180, 270].map((d) => tri(d, 300, 22, 1)).join('')} fill="none" stroke={ink} strokeWidth="0.8" opacity="0.4" />
              <path d={[45, 135, 225, 315].map((d) => tri(d, 230, 16, -1)).join('')} fill={ink} opacity="0.22" />
              <path d={[45, 135, 225, 315].map((d) => tri(d, 230, 16, 1)).join('')} fill="none" stroke={ink} strokeWidth="0.7" opacity="0.35" />
              {(() => { const [x, y] = P(at(0, 352)); return <text style={{ fontSize: 'calc(20px * var(--tk, 1) * var(--fit, 1))' }} x={x} y={y + 6} textAnchor="middle"  fontWeight="700" fontFamily="'Source Serif 4', Georgia, serif" fill={ink} opacity=".6">N</text> })()}
            </g>
          )
        })()}
        {/* underwater: fin keel with bulb and twin rudders, seen through the water */}
        <g opacity=".55" pointerEvents="none">
          {[132, 228].map((x) => poly3([[x, 738, -FB], [x, 772, -FB], [x, 766, -124], [x, 746, -124]], { key: 'rd' + x, fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 }))}
          {poly3([[180, 392, -FB], [180, 470, -FB], [180, 456, -170], [180, 426, -170]], { fill: '#5d7396', stroke: '#41557a', strokeWidth: 1 })}
          {poly3(Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return [180, 440 + 66 * Math.cos(a), -178 + 11 * Math.sin(a)] }), { fill: '#4a6087', stroke: '#3a4d70', strokeWidth: 1 })}
          {poly3(Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * Math.PI; return [180 + 11 * Math.sin(a), 440 + 66 * Math.cos(a), -178] }), { fill: '#4a6087', opacity: 0.7 })}
        </g>
        {/* water */}
        {poly3(Array.from({ length: 48 }, (_, i) => [180 + 190 * Math.cos((i / 48) * 2 * Math.PI), 450 + 440 * Math.sin((i / 48) * 2 * Math.PI), -FB]), { fill: S.sea, opacity: NAUT ? 0.55 : 0.8, stroke: '#b9cfdc', strokeWidth: 1.5 })}
        {poly3(WATERLINE.map(([x, y]) => [x + 6, y + 10, -FB]), { fill: '#b9cfdc', opacity: 0.6 })}

        {/* hull sides */}
        {pt('topsides', sides.map((f, i) => <polygon key={i} points={f.sp.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}
          fill={on('topsides') ? shade(accent, f.k) : shade('#2b3a5c', f.k)} stroke={on('topsides') ? shade(accent, f.k) : shade('#2b3a5c', f.k)} strokeWidth="0.8" />))}
        {/* boot stripe just above the waterline, on the visible hull faces only */}
        <path d={stripe} stroke={S.red} strokeWidth={lw(3, 1.4)} opacity=".9" fill="none" strokeLinecap="round" />
        {/* sheer highlight */}
        <path d={sheer} stroke="#8ea0c0" strokeWidth={lw(1, 0.6)} fill="none" />

        {/* deck */}
        {poly3(deck, { fill: S.deck, stroke: S.charcoal, strokeWidth: 2 })}
        {Object.entries(ZONES).map(([id, z]) => { const el = poly3(z.map(([x, y]) => [x, y, 0.5]), { key: id, fill: accent, opacity: id === 'port' || id === 'starboard' ? 0.25 : 0.38 }); parts[id] = [el]; return on(id) && el })}
        {/* cockpit well (sole below deck) with coamings; snake pit; doghouse with the companionway in its aft face */}
        {pt('cockpit', well('ckw', 104, 520, 256, 730, SOLE, on('cockpit') ? shade(accent, 0.45) : '#ddd4c2'))}
        {pt('cockpit', [96, 256].map((x) => box('coam' + x, x, 520, x + 8, 722, 0, 6, on('cockpit') ? shade(accent, 0.3) : '#efe8dc')))}
        {pt('snakepit', well('spw', 138, 400, 222, 452, -8, on('snakepit') ? shade(accent, 0.4) : '#ddd4c2', 3))}
        {pt('snakepit', poly3(rect(138, 372, 222, 400, 0.4), { fill: on('snakepit') ? shade(accent, 0.4) : '#e3dccd', stroke: S.slate300 }))}
        {pt('mainhatch', box('hatch', 160, 252, 200, 284, 0, 5, col('mainhatch', '#cfd6de')))}
        {prism('dog', rect(152, 456, 208, 520, 0), rect(157, 472, 203, 518, 16), '#ece6da')}
        {pt('companionway', area([[168, 520.5, 1], [192, 520.5, 1], [192, 520.5, 14], [168, 520.5, 14]].map(P)) < 0 && poly3([[168, 520.5, 1], [192, 520.5, 1], [192, 520.5, 14], [168, 520.5, 14]], { fill: on('companionway') ? accent : '#2a2f3a', stroke: S.charcoal, strokeWidth: 1 }))}
        {pt('companionway', box('comp', 166, 488, 194, 519, 16, 18.5, col('companionway', '#cfd6de')))}
        {/* sprayhood over the companionway */}
        {poly3([[156, 470, 16], [204, 470, 16], [200, 492, 30], [160, 492, 30]], { fill: '#5b6b80', fillOpacity: 0.55, stroke: '#475569', strokeWidth: 1 })}

        {/* jackstays: flat webbing, bow to stern, with end fittings */}
        {pt('jackstays', [[[98, 724, 1], [92, 450, 1], [96, 330, 1], [126, 176, 1]], [[262, 724, 1], [268, 450, 1], [264, 330, 1], [234, 176, 1]]].map((l, k) => <g key={'js' + k}>
          {path3(l, { stroke: col('jackstays', '#d97706'), strokeWidth: sw('jackstays', lw(3, 1.6)), opacity: on('jackstays') ? 1 : 0.8 })}
          {[l[0], l[l.length - 1]].map((p, i) => poly3(circle3(p[0], p[1], 1.5, 4, 8), { key: i, fill: 'none', stroke: S.charcoal, strokeWidth: 1.5 }))}
        </g>))}
        {pt('drings', showDrings && DRINGS.map(([x, y], i) => <g key={i}>{poly3(circle3(x, y, 1, 7, 12), { fill: 'none', stroke: '#B45309', strokeWidth: 2.5 })}</g>))}
        {/* headsail tracks + cars; staysail tracks inboard */}
        {[[88, 92], [272, 268]].map(([a, b], k) => line3([a, 385, 1], [b, 500, 1], { key: 'tr' + k, stroke: S.slate500, strokeWidth: lw(3, 1.3) }))}
        {pt('cars', [[87, 425], [272, 425]].map(([x, y], k) => <g key={'car' + k}>{box('car' + k, x - 5, y - 8, x + 5, y + 8, 0, 6, col('cars', '#334155'), S.charcoal)}{cyl('cs' + k, x, y, 3, 3, col('cars', '#9aa5b1'), 6)}</g>))}
        {[[144, 216], [216, 144]].map(([x], k) => line3([x, 382, 1], [x, 420, 1], { key: 'st' + k, stroke: S.slate500, strokeWidth: lw(2, 1) }))}
        {box('scar', 212, 396, 220, 408, 0, 4, '#334155')}
        {/* chainplates, toe-rail blocks, turning blocks */}
        {CHAIN.map(([x, y], k) => box('cp' + k, x - 3, y - 5, x + 3, y + 5, 0, 4, '#64748b'))}
        {[[TURN[0], TURN[1]], [90, 560]].map(([x, y], k) => cyl('tb' + k, x, y, 3.5, 4, '#475569', 0))}
        {pt('traveller', box('trk', 110, 651, 250, 659, SOLE, SOLE + 2, col('traveller', '#475569'), 'none'))}
        {pt('traveller', box('tcar', 219, 648, 233, 662, SOLE + 2, SOLE + 7, col('traveller', S.charcoal), 'none'))}

        {/* mast foot: collar and organisers; halyards fan aft through the clutches to the halyard winches */}
        {cyl('mcol', 180, 332, 8, 3, '#475569', 0)}
        {[0, 1, 2].map((i) => [-1, 1].map((s) => path3([[180 + s * 5, 342, 3], [180 + s * (14 + i * 4), 352, 3], [180 + s * (22 + i * 8), 366, 4], [180 + s * 30, 388, 10]], { key: 'hy' + i + s, stroke: ['#dc2626', '#2563eb', '#ca8a04'][i], strokeWidth: lw(1.1, 0.7), opacity: 0.85 })))}
        {pt('halyardwinch', [[138, 162], [198, 222]].map(([a, b], k) => <g key={'cb' + k}>
          {box('cl' + k, a, 360, b, 372, 0, 5, col('halyardwinch', '#3f4654'), S.charcoal)}
          <path d={[0, 1, 2].map((i) => { const x = a + 4 + i * 8, [x1, y1] = P([x, 368, 5]), [x2, y2] = P([x, 377, 9]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('halyardwinch', '#dc2626')} strokeWidth="2.2" strokeLinecap="round" />
        </g>))}
        {pt('halyardwinch', [150, 210].map((x) => winch('hw' + x, x, 388, 9, col('halyardwinch', '#a3adb8'))))}

        {/* winches: primaries on the coamings, secondaries and runner winches aft of them */}
        {pt('primary', [96, 264].map((x) => winch('pw' + x, x, 585, 13, col('primary', '#a3adb8'), 6, true)))}
        {[[100, 650, 10], [260, 650, 10], [100, 706, 8], [260, 706, 8]].map(([x, y, r]) => winch('sw' + x + y, x, y, r, '#a3adb8', 6))}
        {/* runner tails to the runner winches */}
        {path3([RUNNER_DECK[0], [100, 706, 12]], { stroke: '#475569', strokeWidth: lw(1, 0.7) })}
        {pt('grinder', [560, 612].map((y) => <g key={'g' + y}>
          {cyl('gr' + y, 180, y, 6, 32, col('grinder', '#9aa5b1'), SOLE)}
          {line3([166, y, SOLE + 30], [194, y, SOLE + 30], { stroke: S.charcoal, strokeWidth: 3 })}
          {line3([166, y, SOLE + 30], [166, y - 7, SOLE + 22], { stroke: S.charcoal, strokeWidth: 3 })}
          {line3([194, y, SOLE + 30], [194, y + 7, SOLE + 38], { stroke: S.charcoal, strokeWidth: 3 })}
          {line3([166, y - 7, SOLE + 22], [160, y - 7, SOLE + 22], { stroke: col('grinder', '#111827'), strokeWidth: 4 })}
          {line3([194, y + 7, SOLE + 38], [200, y + 7, SOLE + 38], { stroke: col('grinder', '#111827'), strokeWidth: 4 })}
        </g>))}

        {/* helms: binnacle pedestal, axle, wheel with rim, hub and spokes */}
        {[128, 232].map((x) => {
          const c = [x, 748, 26], ring = vcircle3(x, 748, 26, 24, 28)
          const spokes = [0, 60, 120].map((a) => { const r = (a * Math.PI) / 180, d = [24 * Math.cos(r), 24 * Math.sin(r)]; const [x1, y1] = P([x + d[0], 748, 26 + d[1]]), [x2, y2] = P([x - d[0], 748, 26 - d[1]]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')
          return <g key={'h' + x}>
            {pt('helm', box('bin' + x, x - 5, 730, x + 5, 740, SOLE, 30, col('helm', '#4b5563')))}
            {pt('helm', cyl('cmp' + x, x, 735, 5, 3, '#1f2937', 30))}
            {pt('helm', line3([x, 740, 26], c, { stroke: S.charcoal, strokeWidth: 3 }))}
            {pt('helm', <path d={spokes} stroke={col('helm', '#4b5563')} strokeWidth="1.6" />)}
            {pt('helm', path3([...ring, ring[0]], { stroke: col('helm', S.charcoal), strokeWidth: sw('helm', lw(3.2, 1.6)) }))}
            {pt('helm', path3([...vcircle3(x, 748, 26, 22.5, 28), vcircle3(x, 748, 26, 22.5, 28)[0]], { stroke: '#94a3b8', strokeWidth: 1 }))}
          </g>
        })}
        {/* stern gear: liferafts, EPIRB, lifebuoy, danbuoy */}
        {pt('liferaft', [[150, 170], [172, 188], [190, 210]].map(([a, b], i) => <g key={'lr' + i}>{box('raft' + i, a, 758, b, 776, 0, 12, col('liferaft', '#f4f1ea'))}{line3([(a + b) / 2, 758, 12], [(a + b) / 2, 776, 12], { stroke: col('liferaft', '#334155'), strokeWidth: 1.6 })}</g>))}
        {pt('epirb', box('epirb', 92, 760, 104, 776, 0, 16, col('epirb', '#FACC15')))}
        {pt('lifebuoy', path3(Array.from({ length: 15 }, (_, i) => { const a = ((120 + (i / 14) * 300) * Math.PI) / 180; return [225 + 10 * Math.cos(a), 794, 26 + 10 * Math.sin(a)] }), { stroke: col('lifebuoy', '#EA580C'), strokeWidth: sw('lifebuoy', 5.5), strokeLinecap: 'butt' }))}
        {pt('danbuoy', cyl('dbt', 262, 776, 3.5, 22, col('danbuoy', '#EA580C'), 0))}
        {pt('danbuoy', line3([262, 776, 0], [262, 776, 66], { stroke: col('danbuoy', S.charcoal), strokeWidth: sw('danbuoy', 2.5) }))}
        {pt('danbuoy', poly3([[262, 776, 66], [262, 776, 52], [280, 776, 59]], { fill: col('danbuoy', '#EA580C') }))}

        {/* stanchions, upper + lower guard wires run pulpit to pushpit, pulpit, pushpit (tubular rails with legs) */}
        {pt('stanchions', <path d={[...stL, ...stR].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('stanchions', S.charcoal)} strokeWidth={sw('stanchions', lw(1.8, 1))} strokeLinecap="round" />)}
        {pt('guardwire', [[[150, 122], stL, [92, 772]], [[210, 122], stR, [268, 772]]].map(([a, side, b], k) => [SH, SH * 0.5].map((z) => path3([[...a, z], ...side.map(([x, y]) => [x, y, z]), [...b, z]], { key: 'gw' + k + z, stroke: col('guardwire', S.slate500), strokeWidth: sw('guardwire', lw(z === SH ? 1.5 : 1.1, 0.8)) }))))}
        {pt('pulpit', <g>
          {[SH, SH * 0.5].map((z) => path3(seg((t) => quad([150, 122, z], [180, 66, z + 6], [210, 122, z], t), 10, false), { key: z, stroke: col('pulpit', rail), strokeWidth: sw('pulpit', z === SH ? 3 : 2) }))}
          <path d={[[150, 122, SH], [210, 122, SH], [180, 92, SH + 4]].map(([x, y, z]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, z]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('pulpit', rail)} strokeWidth={sw('pulpit', 2.5)} strokeLinecap="round" />
        </g>)}
        {pt('pushpit', <g>
          {[SH, SH * 0.5].map((z) => path3([[92, 772, z], [100, 792, z], [260, 792, z], [268, 772, z]], { key: z, stroke: col('pushpit', rail), strokeWidth: sw('pushpit', z === SH ? 3 : 2) }))}
          <path d={[[92, 772], [100, 792], [180, 792], [260, 792], [268, 772]].map(([x, y]) => { const [x1, y1] = P([x, y, 0]), [x2, y2] = P([x, y, SH]); return `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}` }).join('')} stroke={col('pushpit', rail)} strokeWidth={sw('pushpit', 2.5)} strokeLinecap="round" />
        </g>)}
        {/* bowsprit with bobstay */}
        {pt('bowsprit', <g>{spar([180, 74, 6], [180, 18, 9], lw(6, 1.6), lw(4, 1.2), on('bowsprit') ? accent : '#3f4654')}{line3([180, 20, 8], [180, 80, -36], { stroke: col('bowsprit', S.slate500), strokeWidth: lw(1.4, 0.9) })}</g>)}

        {/* rig: stays, mast, spreaders, sails, boom, sorted far to near */}
        {rig.map((g) => g.el)}

        {/* orientation words (hidden while the same word is shown as the highlighted part's name tag) */}
        {!(highlight.length === 1 && highlight[0] === 'port') && (!sideOn || nearPort) && label(sideOn ? [30, 620, -FB - 34] : LP, 'PORT', 'port')}
        {!(highlight.length === 1 && highlight[0] === 'starboard') && (!sideOn || !nearPort) && label(sideOn ? [330, 620, -FB - 34] : LS, 'STARBOARD', 'starboard')}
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
                  {/* ignore occlusion: the rest of the boat faded, the part itself redrawn on top, unobstructed */}
                  <use href={`#${uid}scene`} opacity=".28" />
                  {parts[id] && <g>{parts[id].map((el, i) => <g key={i}>{el}</g>)}</g>}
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
