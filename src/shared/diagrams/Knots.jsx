// The 9 essential crew knots as clean line diagrams (finished form), optimised for B&W print.
// Each rope is a smooth Catmull-Rom curve through control points; crossings are detected
// automatically and drawn alternating over/under (with per-knot overrides) using a white halo gap.
import { colors as S } from '../tokens.js'
import { BRAND as B } from '../../brand.js'

function crPath(p) {
  if (p.length < 2) return ''
  let d = `M${p[0][0]},${p[0][1]}`
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`
  }
  return d
}
function sample(p, per = 14) {
  const out = []
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(p[p.length - 1])
  return out
}
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]]
  const den = r[0] * s[1] - r[1] * s[0]
  if (Math.abs(den) < 1e-9) return null
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null
}

// ropes: array of point lists. flip: crossing indices (in traversal order) whose over/under is inverted.
export function Rope({ ropes, flip = [], color = S.charcoal, width = 7, fill = '#fff', noCross }) {
  const samples = ropes.map((p) => sample(p))
  // global traversal index for each sample
  const crossings = []
  samples.forEach((A, ra) => samples.forEach((B, rb) => {
    if (rb < ra) return
    for (let i = 0; i < A.length - 1; i++) {
      for (let j = ra === rb ? i + 2 : 0; j < B.length - 1; j++) {
        const x = segX(A[i], A[i + 1], B[j], B[j + 1])
        if (x) crossings.push({ x, a: [ra, i], b: [rb, j] })
      }
    }
  }))
  const order = (e) => e[0] * 100000 + e[1]
  crossings.forEach((c) => { c.first = order(c.a) < order(c.b) ? c.a : c.b; c.second = c.first === c.a ? c.b : c.a })
  crossings.sort((p, q) => order(p.first) - order(q.first))
  // alternate along traversal
  const events = []
  crossings.forEach((c, k) => { events.push({ k, e: c.first }); events.push({ k, e: c.second }) })
  events.sort((p, q) => order(p.e) - order(q.e))
  const overOf = {}
  let over = true
  events.forEach(({ k, e }) => {
    if (!(k in overOf)) overOf[k] = over ? e : (e === crossings[k].first ? crossings[k].second : crossings[k].first)
    over = !over
  })
  const pieces = crossings.map((c, k) => {
    let e = overOf[k]
    if (flip.includes(k)) e = e === c.first ? c.second : c.first
    const [r, i] = e
    const A = samples[r]
    return A.slice(Math.max(0, i - 4), Math.min(A.length, i + 6))
  })
  const poly = (pts) => 'M' + pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' L')
  const fills = Array.isArray(fill) ? fill : ropes.map(() => fill)
  const widths = Array.isArray(width) ? width : ropes.map(() => width)
  const ropeOf = pieces.map((_, k) => (overOf[k] ? (flip.includes(k) ? (overOf[k] === crossings[k].first ? crossings[k].second : crossings[k].first) : overOf[k])[0] : 0))
  return (
    <g fill="none" strokeLinejoin="round">
      {ropes.map((p, i) => <path key={'o' + i} d={crPath(p)} stroke={color} strokeWidth={widths[i] + 4} strokeLinecap="round" />)}
      {ropes.map((p, i) => <path key={'f' + i} d={crPath(p)} stroke={fills[i]} strokeWidth={widths[i]} strokeLinecap="round" />)}
      {!noCross && pieces.map((pts, k) => (
        <g key={k}>
          <path d={poly(pts)} stroke={color} strokeWidth={widths[ropeOf[k]] + 4} strokeLinecap="butt" />
          <path d={poly(pts)} stroke={fills[ropeOf[k]]} strokeWidth={widths[ropeOf[k]]} strokeLinecap="butt" />
        </g>
      ))}
    </g>
  )
}

function Tube({ pts, width = 7, color = S.charcoal, fill = '#fff', cap = 'butt' }) {
  const d = crPath(pts)
  return <g fill="none"><path d={d} stroke={color} strokeWidth={width + 4} strokeLinecap={cap} /><path d={d} stroke={fill} strokeWidth={width} strokeLinecap={cap} /></g>
}

const Post = ({ x, y, h = 120, w = 18 }) => <rect x={x - w / 2} y={y} width={w} height={h} rx="3" fill="#D9DEE5" stroke={S.slate500} strokeWidth="1.5" />

// Knot catalogue — use on board, assessment flag, and numbered steps
export const KNOTS = [
  {
    id: 'bowline', name: 'Bowline', use: B.text.bowlineUse, crca: true,
    steps: ['Form a bight (size = loop size)', 'Make a small loop in the standing part', 'Pass the end UP through the small loop', 'Pass it round BEHIND the standing part', 'Back DOWN through the small loop', 'Pull tight'],
  },
  {
    id: 'admiralty', name: 'Admiralty Stopper Knot', use: B.text.admiraltyUse, crca: true,
    steps: ['Loop the tail over the standing part', 'Wrap the tail 3× anti-clockwise round the standing part', 'Pass the tail back through the wraps (from the standing-part end)', 'Pull tail and standing part apart'],
  },
  {
    id: 'fig8', name: 'Figure of Eight', use: B.text.fig8Use, crca: false,
    steps: ['Make a bight', 'Pass the tail over the standing part to make a loop', 'Pass the end under the standing part', 'Pass the end through the loop', 'Pull tight'],
  },
  {
    id: 'reef', name: 'Reef Knot', use: 'Equal tension on both ends — tying a sail bundle when reefing.', crca: true,
    steps: ['Right over left, and under', 'Keep working the SAME end', 'Left over right, and under', 'Pull tight — both parts lie side by side'],
  },
  {
    id: 'rolling', name: 'Rolling Hitch', use: 'Grip another line to take the strain off a fouled/riding rope.', crca: true,
    steps: ['Pass the end over the loaded rope', 'Round the rope and over itself', 'Round again, on the same side (towards the load)', 'Once more round, then tuck UNDER itself'],
  },
  {
    id: 'sheetbend', name: 'Sheet Bend & Double Sheet Bend', use: 'Join two ropes of similar thickness (double: very different thicknesses).', crca: true,
    steps: ['Make a bight in the thicker rope', 'Thin rope up through the bight', 'Round behind both parts of the bight', 'Tuck under its own standing part (ends same side)', 'Double: go round a second time before tucking'],
  },
  {
    id: 'rtthh', name: 'Round Turn & Two Half Hitches', use: 'Rope to a ring or post that will take heavy strain (also fenders) — still undoes easily.', crca: true,
    steps: ['Pass the end round the object', 'Take another complete turn (round turn)', 'End over the standing part, round and through = half hitch', 'Repeat for a second half hitch', 'Pull tight'],
  },
  {
    id: 'clove', name: 'Clove Hitch', use: 'Quick hitch on a rail — the usual way to hang fenders from a guardrail/stanchion.', crca: true,
    steps: ['Pass the working end round the object', 'Back over the standing part', 'Round the object again', 'Tuck the end under the last turn and pull tight'],
  },
  {
    id: 'tugman', name: 'Tugman’s Hitch', use: B.text.tugmanUse, crca: true,
    steps: ['Fully dress the winch — NOT into the self-tailer', 'Pass a bight of the tail UNDER the standing part', 'Bring the bight over the top of the winch', 'Pull tight against the drum', 'Full turn the opposite way (anti-clockwise) over the standing part', 'Repeat steps 2–4 for the second hitch'],
  },
]
export const KNOT = Object.fromEntries(KNOTS.map((k) => [k.id, k]))

// Geometry for each knot diagram (viewBox 0 0 220 150)
const RAIL = { y: 62, h: 22 }
const G = {
  fig8: { ropes: [[[6, 104], [40, 104], [100, 104], [128, 92], [134, 64], [118, 40], [88, 36], [66, 52], [68, 80], [80, 106], [84, 126], [64, 138], [40, 124], [46, 102], [52, 84], [70, 72], [100, 72], [132, 76], [160, 86], [214, 96]]], vb: '0 20 220 130' },
  bowline: { ropes: [[[110, 2], [110, 40], [110, 70], [124, 92], [108, 104], [90, 92], [92, 72], [112, 64], [134, 74], [148, 108], [146, 148], [124, 176], [96, 176], [74, 148], [76, 110], [90, 88], [102, 70], [98, 46], [110, 34], [124, 46], [120, 72], [112, 96], [112, 130]]], vb: '30 0 160 190' },
  admiralty: { ropes: [[[6, 80], [214, 80]], [[150, 80], [170, 66], [160, 50], [146, 56], [140, 104], [128, 106], [126, 56], [114, 54], [108, 104], [96, 106], [94, 56], [82, 54], [78, 96], [96, 84], [130, 74], [176, 64], [198, 46]]], vb: '0 30 220 100' },
  reef: { ropes: [[[6, 64], [60, 64], [98, 62], [130, 60], [146, 78], [128, 96], [96, 94], [82, 112], [66, 132]], [[214, 92], [160, 92], [124, 92], [90, 94], [76, 76], [94, 58], [126, 62], [140, 42], [156, 24]]] },
  rolling: { ropes: [[[6, 76], [214, 76]], [[30, 10], [54, 50], [62, 100], [74, 104], [80, 56], [88, 50], [96, 100], [108, 104], [114, 56], [124, 50], [132, 66], [122, 92], [146, 104], [206, 132]]], width: [12, 7], fill: ['#E5E9EF', '#fff'] },
  sheetbend: { ropes: [[[214, 52], [120, 52], [80, 56], [66, 76], [80, 98], [120, 102], [214, 102]], [[6, 78], [50, 78], [88, 76], [118, 64], [112, 36], [92, 34], [84, 60], [92, 118], [112, 124], [120, 100], [100, 82], [140, 80], [162, 84]]], width: [10, 7], fill: ['#fff', '#F9C49A'] },
  clove: { rail: true, ropes: [[[56, 150], [72, 120], [82, 98], [104, 50], [110, 42], [116, 70], [118, 98], [128, 108], [122, 96], [96, 50], [90, 42], [96, 70], [102, 98], [118, 122], [146, 150]]], layers: [[2, 4], [7, 10]], noCross: true, vb: '30 20 140 135' },
  rtthh: { rail: true, ropes: [[[70, 148], [72, 110], [76, 90], [86, 48], [94, 44], [98, 96], [102, 104], [108, 50], [116, 44], [120, 92], [118, 108], [100, 116], [74, 118], [66, 126], [86, 132], [96, 122], [76, 132], [64, 140], [84, 144], [92, 134]]], layers: [[2, 4], [6, 8], [10, 13], [15, 17]], noCross: true, vb: '30 20 140 135' },
  tugman: { winch: true, ropes: [[[10, 136], [60, 128], [100, 122], [146, 110], [168, 82], [154, 52], [110, 42], [66, 54], [52, 82], [70, 104], [104, 96], [124, 74], [108, 62], [84, 72], [92, 92], [126, 98], [150, 92], [176, 62], [206, 40]]] },
}

export function KnotDiagram({ id, color = S.charcoal, compact }) {
  const g = G[id]
  if (!g) return null
  return (
    <svg viewBox={g.vb || '0 0 220 150'} role="img" aria-label={KNOT[id]?.name}>

      {g.winch && <g><ellipse cx="110" cy="80" rx="62" ry="40" fill="#E5E9EF" stroke={S.slate500} strokeWidth="1.5" /><ellipse cx="110" cy="80" rx="28" ry="18" fill="#D2D8E0" stroke={S.slate500} /></g>}
      {g.base && <line x1="0" y1="76" x2="220" y2="76" stroke={S.slate300} strokeWidth="12" strokeLinecap="round" />}
      <Rope ropes={g.ropes} flip={g.flip} color={color} width={g.width} fill={g.fill} noCross={g.noCross} />
      {g.rail && <rect x="10" y={RAIL.y} width="200" height={RAIL.h} rx="4" fill="#C9D1DB" stroke={S.slate500} strokeWidth="1.5" />}
      {g.layers && g.layers.map(([a, b], i) => <Tube key={i} pts={g.ropes[0].slice(a, b + 1)} color={color} />)}
    </svg>
  )
}

// Step-by-step: the finished knot stays faint underneath (so every over/under is right) and the
// working end is traced in colour, a little further at each step, with a dot where it has got to.
export function KnotStep({ id, i, n }) {
  const g = G[id]
  if (!g) return null
  const work = g.ropes[g.ropes.length - 1]
  const f = Math.min(1, (i + 1) / n)
  const pts = sample(work)
  const end = pts[Math.max(0, Math.round(f * (pts.length - 1)))]
  return (
    <svg viewBox={g.vb || '0 0 220 150'} role="img" aria-label={`${KNOT[id]?.name}, step ${i + 1} of ${n}`}>
      {g.winch && <g><ellipse cx="110" cy="80" rx="62" ry="40" fill="#E5E9EF" stroke={S.slate500} strokeWidth="1.5" /><ellipse cx="110" cy="80" rx="28" ry="18" fill="#D2D8E0" stroke={S.slate500} /></g>}
      {g.base && <line x1="0" y1="76" x2="220" y2="76" stroke={S.slate300} strokeWidth="12" strokeLinecap="round" />}
      <g opacity=".3"><Rope ropes={g.ropes} flip={g.flip} width={g.width} fill={g.fill} noCross={g.noCross} /></g>
      {g.rail && <rect x="10" y={RAIL.y} width="200" height={RAIL.h} rx="4" fill="#C9D1DB" stroke={S.slate500} strokeWidth="1.5" opacity=".6" />}
      <path d={crPath(work)} pathLength="1" strokeDasharray={`${f} 1`} fill="none" stroke={S.L1} strokeWidth="4" strokeLinecap="round" />
      <circle cx={end[0]} cy={end[1]} r="6" fill={S.L1} stroke="#fff" strokeWidth="2" />
    </svg>
  )
}
