// Knot drawings that can be tied step by step.
// Each knot is drawn loose (open enough to see every crossing) as one or two ropes. A rope is a smooth
// curve through control points [x, y, z]: z says how high that part lies (1 = on top, -1 = underneath,
// -2 = behind the rail / post, hidden by it). Where two parts cross, the higher one is drawn on top.
// The last rope is the one you tie with: a step reveals it up to a control point, so the drawing grows
// the way your hands would move the end.
import { colors as S } from '../tokens.js'

const PER = 14 // samples per control segment

function samplePts(p) {
  const out = []
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2
    for (let k = 0; k < PER; k++) {
      const t = k / PER, t2 = t * t, t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), (p1[2] || 0) + ((p2[2] || 0) - (p1[2] || 0)) * t])
    }
  }
  const l = p[p.length - 1]
  out.push([l[0], l[1], l[2] || 0])
  return out
}
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]]
  const den = r[0] * s[1] - r[1] * s[0]
  if (Math.abs(den) < 1e-9) return null
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null
}
const poly = (pts) => (pts.length < 2 ? '' : 'M' + pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' L'))

// Runs of consecutive samples that are (or are not) hidden behind the object.
function runs(pts, behind, thr, band) {
  const out = []
  let cur = null
  pts.forEach((q, i) => {
    const b = q[2] < thr && (!band || (q[1] > band[0] && q[1] < band[1]))
    if (b !== behind) { cur = null; return }
    if (!cur) { cur = []; out.push(cur); if (i > 0) cur.push(pts[i - 1]) }
    cur.push(q)
  })
  return out.filter((r) => r.length > 1)
}

const ROPE_INK = '#2a2622'

function RopeLayer({ ropes, pass, thr = -1.5, band }) {
  // pass 'back': parts behind the object; 'front': the rest plus crossing patches.
  const out = []
  ropes.forEach((r, ri) => {
    runs(r.pts, pass === 'back', thr, band).forEach((run, k) => {
      out.push(<path key={`o${ri}-${k}`} d={poly(run)} stroke={ROPE_INK} strokeWidth={r.w + 4} strokeLinecap="butt" />)
      out.push(<path key={`f${ri}-${k}`} d={poly(run)} stroke={r.fill} strokeWidth={r.w} strokeLinecap="butt" />)
    })
    // rounded rope ends
    if (pass === 'front') [r.pts[0], r.cut ? null : r.pts[r.pts.length - 1]].forEach((q, e) => {
      if (!q) return
      out.push(<circle key={`c${ri}-${e}`} cx={q[0]} cy={q[1]} r={r.w / 2 + 1} fill={r.fill} stroke={ROPE_INK} strokeWidth="2" />)
    })
  })
  if (pass === 'front') {
    // every crossing between visible parts: redraw a short piece of the higher one on top
    const flat = []
    ropes.forEach((r, ri) => r.pts.forEach((q, i) => flat.push({ ri, i })))
    let n = 0
    const seen = []
    for (let a = 0; a < ropes.length; a++) for (let b = a; b < ropes.length; b++) {
      const A = ropes[a].pts, B = ropes[b].pts
      for (let i = 0; i < A.length - 1; i++) {
        for (let j = a === b ? i + 3 : 0; j < B.length - 1; j++) {
          const x = segX(A[i], A[i + 1], B[j], B[j + 1])
          if (!x) continue
          const px = A[i][0] + (A[i + 1][0] - A[i][0]) * x.t, py = A[i][1] + (A[i + 1][1] - A[i][1]) * x.t
          if (seen.some((q) => Math.abs(q[0] - px) < 3 && Math.abs(q[1] - py) < 3)) continue
          seen.push([px, py])
          const za = A[i][2] + (A[i + 1][2] - A[i][2]) * x.t, zb = B[j][2] + (B[j + 1][2] - B[j][2]) * x.u
          const topA = za > zb || (za === zb && (a !== b ? a > b : i > j))
          const ty = topA ? A[i][1] : B[j][1]
          if ((topA ? za : zb) < thr && (!band || (ty > band[0] && ty < band[1]))) continue
          const [R, k, rr] = topA ? [A, i, ropes[a]] : [B, j, ropes[b]]
          const piece = R.slice(Math.max(0, k - 3), Math.min(R.length, k + 5))
          const longer = R.slice(Math.max(0, k - 4), Math.min(R.length, k + 6))
          out.push(<g key={`x${n++}`}>
            <path d={poly(piece)} stroke={ROPE_INK} strokeWidth={rr.w + 4} strokeLinecap="butt" />
            <path d={poly(longer)} stroke={rr.fill} strokeWidth={rr.w} strokeLinecap="butt" />
          </g>)
        }
      }
    }
  }
  return <g fill="none" strokeLinejoin="round">{out}</g>
}

function Obj({ o }) {
  if (!o) return null
  if (o.kind === 'rail') return <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={o.h / 2} fill="#c9d1db" stroke="#6b7583" strokeWidth="1.5" />
  if (o.kind === 'rope') return <g>
    <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={o.h / 2} fill="#bcd6ef" stroke={ROPE_INK} strokeWidth="2" />
    {Array.from({ length: Math.ceil(o.w / 14) }, (_, i) => <path key={i} d={`M${o.x + i * 14},${o.y + o.h - 2} l${o.h * 0.6},${-o.h + 4}`} stroke="#7a9cc0" strokeWidth="1.5" />)}
  </g>
  if (o.kind === 'post') return <rect x={o.x} y={o.y} width={o.w} height={o.h} rx="6" fill="#c9d1db" stroke="#6b7583" strokeWidth="1.5" />
  if (o.kind === 'ring') return <g fill="none"><circle cx={o.x} cy={o.y} r={o.r} stroke="#6b7583" strokeWidth={o.t + 3} /><circle cx={o.x} cy={o.y} r={o.r} stroke="#c9d1db" strokeWidth={o.t} /></g>
  return null
}

// progress: how far along the working rope to draw, in control points (Infinity = all of it).
// from: where the current step started (drawn in the highlight colour from there to progress).
export function KnotArt({ id, progress = Infinity, from, ghost, label, className }) {
  const k = ART[id]
  if (!k) return null
  const last = k.ropes.length - 1
  const band = k.object && [k.object.y - 14, k.object.y + k.object.h + 14]
  const ropes = k.ropes.map((r, i) => {
    const pts = samplePts(r.pts)
    if (i !== last || progress === Infinity) return { ...r, pts }
    const nS = Math.max(2, Math.round(progress * PER) + 1)
    return { ...r, pts: pts.slice(0, nS), cut: nS < pts.length }
  })
  const all = samplePts(k.ropes[last].pts)
  const work = ropes[last].pts
  const tip = work[work.length - 1], pre = work[Math.max(0, work.length - 3)]
  const ang = Math.atan2(tip[1] - pre[1], tip[0] - pre[0]) * 180 / Math.PI
  const hi = from != null && progress !== Infinity ? work.slice(Math.max(0, Math.round(from * PER))) : null
  const ghostPts = ghost != null ? all.slice(Math.max(0, work.length - 1), Math.round(ghost * PER) + 1) : null
  const w = k.ropes[last].w
  return (
    <svg viewBox={k.vb} className={className} role="img" aria-label={label || k.name}>
      <RopeLayer ropes={ropes} pass="back" thr={k.object ? 0 : -1.5} band={band} />
      <Obj o={k.object} />
      <RopeLayer ropes={ropes} pass="front" thr={k.object ? 0 : -1.5} band={band} />
      {ghostPts && ghostPts.length > 1 && <path d={poly(ghostPts)} fill="none" stroke={S.L1 || '#e8834d'} strokeOpacity=".55" strokeWidth={w - 2} strokeDasharray="2 7" strokeLinecap="round" />}
      {hi && hi.length > 1 && <path d={poly(hi)} fill="none" stroke="#e8834d" strokeWidth={w - 4} strokeLinecap="round" strokeLinejoin="round" opacity=".9" style={{ mixBlendMode: 'multiply' }} />}
      {progress !== Infinity && (
        <g transform={`translate(${tip[0]},${tip[1]}) rotate(${ang})`}>
          <circle r={w / 2 + 6} fill="#e8834d" opacity=".25" />
          <path d={`M${w / 2 + 2},0 L-3,-6 L-3,6 Z`} fill="#c2571f" />
        </g>
      )}
    </svg>
  )
}

// Point on the working rope at a given progress (used by the trace-it-yourself drill).
export function workSamples(id) {
  const k = ART[id]
  return samplePts(k.ropes[k.ropes.length - 1].pts)
}
export const SAMPLES_PER = PER
export const samplePtsX = samplePts

// ---------- Geometry ----------
// Fills: standing / working rope cream; a second rope blue.
const CREAM = '#f6efe2', BLUE = '#bcd6ef', TAN = '#f3c99b'

// Wrapping round a horizontal rail or rope (centre cy, radius R): a = 90 bottom, 0 front, -90 top, -180 back.
// Points behind the rail (depth < 0, inside its height h) are hidden by it.
// Seen a little from above (TILT), so the turns show as open loops.
const TILT = (24 * Math.PI) / 180
function wrap(cy, R, h, x0, x1, a0, a1, n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + (a1 - a0) * (i / n)) * Math.PI) / 180
    const x = x0 + (x1 - x0) * (i / n), d = Math.cos(a)
    const y = cy + R * Math.sin(a) * Math.cos(TILT) + R * d * Math.sin(TILT)
    out.push([+x.toFixed(1), +y.toFixed(1), +d.toFixed(2)])
  }
  return out
}

export const ART = {
  reef: {
    name: 'Reef Knot', vb: '0 60 300 160',
    ropes: [
      { w: 11, fill: BLUE, pts: [[6, 160], [60, 162], [100, 168, -1], [160, 184], [200, 180, 1], [218, 140, 1], [200, 100, 1], [160, 96], [100, 112, -1], [60, 118], [6, 120]] },
      { w: 11, fill: CREAM, pts: [[294, 112], [240, 112], [200, 108, -1], [140, 96], [104, 100], [84, 108, 1], [70, 140, 1], [84, 174, 1], [110, 184], [150, 186], [200, 174, -1], [240, 170], [294, 168]] },
    ],
    steps: [3, 8, 11, 12],
  },

  sheetbend: {
    name: 'Sheet Bend', vb: '0 40 300 190',
    ropes: [
      { w: 15, fill: BLUE, pts: [[296, 96], [220, 96], [150, 96], [108, 100], [86, 130], [108, 160], [150, 164], [220, 164], [296, 164]] },
      { w: 9, fill: TAN, pts: [[6, 130], [50, 130], [86, 130, -1], [112, 130], [128, 114], [132, 96, 1], [142, 70], [168, 66], [180, 92, -1], [180, 164, -1], [168, 196], [146, 194], [140, 164, 1], [126, 146], [112, 130, -1], [100, 116]] },
    ],
    steps: [3, 7.5, 11.5, 15],
  },
  clove: {
    name: 'Clove Hitch', vb: '30 60 210 220', object: { kind: 'rail', x: 0, y: 95, w: 260, h: 34 },
    ropes: [{ w: 11, fill: CREAM, pts: [
      [70, 270], [104, 196], [120, 150], ...wrap(112, 27, 17, 122, 82, 90, -270, 16),
      ...wrap(112, 27, 17, 82, 172, -270, -630, 16).slice(1), [180, 168], [210, 270],
    ] }],
    steps: [18, 26, 34, 36],
  },


  rtthh: {
    name: 'Round Turn & Two Half Hitches', vb: '30 44 180 296', object: { kind: 'rail', x: 0, y: 75, w: 260, h: 34 },
    ropes: [{ w: 11, fill: CREAM, pts: [
      [92, 336], [92, 250], [92, 180], [94, 136], ...wrap(92, 27, 17, 94, 114, 90, -270, 16), ...wrap(92, 27, 17, 114, 134, -270, -630, 16).slice(1),
      // 36-45 first half hitch round the standing part
      [140, 146], [126, 172], [104, 180, 1], [74, 184], [64, 202], [80, 214], [96, 210, -1], [116, 200], [126, 190, -1], [140, 206],
      // 46-55 second half hitch, below it
      [128, 232], [104, 240, 1], [74, 244], [64, 262], [80, 274], [96, 270, -1], [116, 260], [126, 250, -1], [140, 268], [150, 310],
    ] }],
    steps: [20, 36, 45, 55],
  },


  rolling: {
    name: 'Rolling Hitch', vb: '10 40 290 220', object: { kind: 'rope', x: -10, y: 84, w: 330, h: 32 },
    ropes: [{ w: 9, fill: TAN, pts: [
      [30, 250], [110, 200], [168, 140], ...wrap(100, 25, 16, 172, 132, 90, -270, 16),
      ...wrap(100, 25, 16, 132, 92, -270, -630, 16).slice(1),
      ...wrap(100, 25, 16, 92, 222, -630, -990, 16).slice(1), [230, 160], [262, 240],
    ] }],
    steps: [19, 35, 51, 53],
  },


  fig8: {
    name: 'Figure of Eight', vb: '0 50 270 180',
    ropes: [{ w: 11, fill: CREAM, pts: [
      // 0-11 standing part, then round to make a loop and over itself
      [4, 150], [40, 150], [72, 150, 1], [100, 152], [128, 152, -1], [160, 148], [184, 126], [182, 94], [152, 72], [118, 80], [102, 106], [112, 132],
      // 12-17 down, round and UNDER the standing part
      [128, 152, 1], [134, 184], [114, 206], [80, 200], [66, 176], [72, 150, -1],
      // 18-22 up and through the loop from the front
      [80, 118], [104, 104, 1], [142, 114], [180, 120, -1], [216, 128], [262, 132],
    ] }],
    steps: [12, 17, 21, 23],
  },
  bowline: {
    name: 'Bowline', vb: '60 0 180 330',
    ropes: [{ w: 11, fill: CREAM, pts: [
      // 0-9 standing part, then round the small loop and back over itself
      [150, 4], [150, 60], [151, 108, -1], [175, 125], [187, 152], [173, 180], [150, 189], [126, 179], [113, 152], [126, 124],
      // 10-20 over the standing part, then down the right side and round the big loop
      [150, 111, 1], [174, 98], [202, 110], [214, 170], [212, 250], [190, 300], [150, 316], [110, 300], [92, 256], [100, 214], [122, 198],
      // 21-33 the end: up through the small loop, behind the standing part, back down through the loop
      [134, 186, -1], [134, 152], [133, 119, 1], [131, 82], [138, 62], [150, 55, -1], [163, 62], [168, 82], [168, 101, 1], [167, 121, 1], [166, 155], [164, 185, -1], [162, 216], [162, 240],
    ] }],
    // control-point index where each step ends
    steps: [10, 20, 23.6, 28, 33, 34],
  },
}
