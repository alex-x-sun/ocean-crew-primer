import * as THREE from 'three'
import { useEffect, useRef } from 'react'

// Helpers for the look-out, rules and man-overboard scenes.
export const D2R = Math.PI / 180
export const KN = 0.5144
export const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
export const wrap360 = (a) => ((a % 360) + 360) % 360
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
/** Unit step along a compass bearing: [east, south] in world x, z. */
export const dirOf = (deg) => [Math.sin(deg * D2R), -Math.cos(deg * D2R)]
/** Compass bearing from (x0, z0) to (x1, z1). */
export const bearing = (x0, z0, x1, z1) => wrap360(Math.atan2(x1 - x0, -(z1 - z0)) / D2R)
export const pad3 = (n) => String(Math.round(wrap360(n)) % 360).padStart(3, '0')

/** The learner's boat: position and where it is going. */
export const own = (world) => { const s = world.boat.state; return { x: s.x, z: s.z, heading: s.heading, speed: s.speed } }
export const rangeTo = (world, p) => Math.hypot(p.x - world.boat.state.x, p.z - world.boat.state.z)

/** A point in the boat's level frame (x to starboard, y up, z aft) as a world Vector3 writer, for spots and pins. */
export const onBoat = (world, x, y, z) => (v) => {
  const s = world.boat.state, h = s.heading * D2R
  return v.set(s.x + x * Math.cos(h) - z * Math.sin(h), y, s.z + x * Math.sin(h) + z * Math.cos(h))
}

/** Keep both vessels in the picture from the south, wind (north) up: a tilted bird's-eye view that widens as they part. */
export function watchBoth(world, getOther, { el = 44, az = 180, min = 62, k = 2.0, max = 300, bias = [-0.04, 0.1] } = {}) {
  const v = world.cam.v
  let r = v.r
  return (dt) => {
    const s = world.boat.state, o = getOther()
    const ox = o ? o.x : s.x, oz = o ? o.z : s.z
    const d = Math.hypot(ox - s.x, oz - s.z)
    const narrow = (world.camera.aspect || 1.5) < 1 ? 1.5 : 1
    const want = clamp((d * k + 26) * narrow, min * narrow, max)
    r = damp(r, want, 1.6, dt || 0.016)
    v.frame = 'world'; v.look = false
    // on a wide page the notes cover the left of the picture and the step bar the bottom: keep the action right of and above them
    const bx = narrow > 1 ? 0 : bias[0] * r, bz = narrow > 1 ? 0.13 * r : bias[1] * r
    v.tx = damp(v.tx, (s.x + ox) / 2 + bx, 3, dt || 1); v.tz = damp(v.tz, (s.z + oz) / 2 + bz, 3, dt || 1); v.ty = 1
    v.az = az; v.el = el; v.r = r; v.fov = 35
  }
}

/** A trail on the water behind something that moves: call the returned function each tick with its position. */
export function trail(world, color = 0x1d1b18, { gap = 5, max = 90, dashed = false, width = 0.5 } = {}) {
  const pts = []
  let h = null, n = 0
  const api = (x, z) => {
    const l = pts[pts.length - 1]
    if (l && Math.hypot(x - l[0], z - l[1]) < gap) return
    pts.push([x, z]); if (pts.length > max) pts.shift()
    if (pts.length > 1 && ++n % 2 === 0) { h?.remove(); h = world.fx.path(pts, { color, dashed, width, rel: 'world' }) }
  }
  api.clear = () => { pts.length = 0; h?.remove(); h = null }
  return api
}

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** A far-off vessel stays a clear dark shape instead of melting into the page with distance. */
export function noFog(h) { h?.object?.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.fog) { m.fog = false; m.needsUpdate = true } }); return h }

/** The camera for a meeting at sea. It starts over the learner's shoulder: astern of their boat, swung so the other
 *  vessel is in the picture beyond it. `f.top()` eases it up to a bird's-eye view of both boats and their tracks. */
export function chase(world, getOther, { r = 40, el = 15, mix = 0.6, topEl = 58, topMin = 70, start = 'chase' } = {}) {
  const v = world.cam.v
  let az = null, mode = start
  const f = (dt) => {
    const s = world.boat.state, o = getOther(), d = dt || 0.016, first = az == null
    const narrow = (world.camera.aspect || 1.5) < 1
    const k = first ? 1 : 1 - Math.exp(-2.2 * d)
    let wantAz, wantEl, wantR, tx, tz, ty, fov
    if (mode === 'chase') {
      const astern = s.heading + 180
      // swing round so she is in the picture beyond our boat: a little for a vessel ahead, right round for one on the quarter
      const off = o ? wrap180(bearing(o.x, o.z, s.x, s.z) - astern) : 0, ao = Math.abs(off)
      wantAz = astern + Math.sign(off) * (ao <= 75 ? ao * mix : 75 * mix + (ao - 75) * ((165 - 75 * mix) / 105))
      // a bigger boat wants a longer look, a small one a closer one
      const size = clamp(0.4 + 0.6 * ((world.boat.dims?.loa || 12.4) / 12.4), 0.68, 1.45)
      wantEl = el; wantR = r * size * (narrow ? 1.25 : 1); fov = 44
      // on a wide page the controls sit bottom right: aim low so our own boat rides above them
      ty = narrow ? 3 : 3 - 0.13 * wantR
      tx = s.x; tz = s.z
      if (o) { const dd = Math.hypot(o.x - s.x, o.z - s.z) || 1; tx += ((o.x - s.x) / dd) * 3; tz += ((o.z - s.z) / dd) * 3 }
    } else {
      const ox = o ? o.x : s.x, oz = o ? o.z : s.z, dd = Math.hypot(ox - s.x, oz - s.z)
      wantAz = 180; wantEl = topEl; fov = 35; ty = 1
      wantR = clamp((dd * 2.2 + 36) * (narrow ? 1.5 : 1), topMin * (narrow ? 1.5 : 1), 320)
      tx = (s.x + ox) / 2; tz = (s.z + oz) / 2 + (narrow ? 0.1 : 0.14) * wantR
    }
    az = first ? wantAz : az + wrap180(wantAz - az) * k
    v.frame = 'world'; v.look = false
    v.el = first ? wantEl : damp(v.el, wantEl, 2.2, d); v.r = first ? wantR : damp(v.r, wantR, 2.2, d); v.fov = first ? fov : damp(v.fov, fov, 2.2, d)
    // on a wide page the lesson title covers the left of the picture: keep the action to the right of it
    if (!narrow) { const [lx, lz] = dirOf(az + 90), k2 = mode === 'chase' ? 0.03 : -0.14; tx += lx * k2 * v.r; tz += lz * k2 * v.r }
    v.tx = first ? tx : damp(v.tx, tx, 4, d); v.tz = first ? tz : damp(v.tz, tz, 4, d); v.ty = first ? ty : damp(v.ty, ty, 3, d)
    v.az = az
  }
  f.top = () => { mode = 'top' }
  f.chase = () => { mode = 'chase' }
  f.mode = () => mode
  return f
}

/** A small chart of the meeting, north (and here the wind) up: both vessels, where each is heading, and their tracks.
 *  `api.current.map(me, her)` redraws it; me / her = { x, z, heading, speed } (her may be null). */
export function MiniMap({ api, you = 'YOU', her = '', windFrom = 0 }) {
  const el = useRef()
  useEffect(() => {
    const q = (c) => el.current?.querySelector(c)
    const tr = [[], []]
    let last = 0
    api.current.map = (a, b, now = performance.now()) => {
      if (!el.current || now - last < 60) return
      last = now
      const dx = b ? b.x - a.x : 0, dz = b ? b.z - a.z : 0
      const cx = a.x + dx / 2, cz = a.z + dz / 2
      const k = 46 / Math.max(55, Math.max(Math.abs(dx), Math.abs(dz)) * 0.62 + 30)
      const P = (x, z) => [((x - cx) * k).toFixed(1), ((z - cz) * k).toFixed(1)]
      ;[a, b].forEach((o, i) => {
        const g = q('.mm-b' + i), ln = q('.mm-c' + i), t = q('.mm-t' + i), lb = q('.mm-l' + i)
        if (!o) { g.style.display = ln.style.display = lb.style.display = 'none'; return }
        g.style.display = ln.style.display = lb.style.display = ''
        const [x, y] = P(o.x, o.z), [ux, uz] = dirOf(o.heading), len = Math.max(8, (o.speed || 0) * KN * 26)
        const [x2, y2] = P(o.x + ux * len, o.z + uz * len)
        g.setAttribute('transform', `translate(${x} ${y}) rotate(${o.heading})`)
        ln.setAttribute('x1', x); ln.setAttribute('y1', y); ln.setAttribute('x2', x2); ln.setAttribute('y2', y2)
        lb.setAttribute('x', x); lb.setAttribute('y', +y + (i ? -9 : 14))
        const l = tr[i][tr[i].length - 1]
        if (!l || Math.hypot(o.x - l[0], o.z - l[1]) > 4) { tr[i].push([o.x, o.z]); if (tr[i].length > 90) tr[i].shift() }
        t.setAttribute('points', tr[i].map(([px, pz]) => P(px, pz).join(',')).join(' '))
      })
    }
    return () => { api.current.map = null }
  }, [api])
  return (
    <div className="w3d-panel w3d-at-tr trb-map" aria-hidden="true">
      <svg ref={el} viewBox="-62 -62 124 124">
        <g transform={`rotate(${windFrom}) translate(0 -52)`}><path d="M0 -8V5M-4 1L0 6L4 1" fill="none" stroke="#14213d" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></g>
        <text x="9" y="-49" className="mm-w">WIND</text>
        <polyline className="mm-t0" fill="none" stroke="#14213d" strokeWidth="1" strokeOpacity=".45" />
        <polyline className="mm-t1" fill="none" stroke="#d0683a" strokeWidth="1" strokeOpacity=".6" />
        <line className="mm-c0" stroke="#14213d" strokeWidth="1" strokeDasharray="2.5 2.5" />
        <line className="mm-c1" stroke="#d0683a" strokeWidth="1" strokeDasharray="2.5 2.5" />
        <g className="mm-b1"><path d="M0 -6.5L3.4 4.5H-3.4Z" fill="#d0683a" /></g>
        <g className="mm-b0"><path d="M0 -6.5L3.4 4.5H-3.4Z" fill="#14213d" /></g>
        <text className="mm-l0 mm-lab" textAnchor="middle">{you}</text>
        <text className="mm-l1 mm-lab" textAnchor="middle" fill="#b8602f">{her}</text>
      </svg>
    </div>
  )
}
export const MAP_CSS = `
.trb-map { padding: 4px; width: 11.5rem; line-height: 0; }
.trb-map svg { width: 100%; height: auto; display: block; }
.trb-map text { font: 600 6px var(--font-sans, monospace); letter-spacing: .06em; fill: #14213d; }
.trb-map .mm-lab { paint-order: stroke; stroke: #fbf6ee; stroke-width: 2.2px; }
@media (min-width: 700px) {
  .w3d-ui:has(> .trb-map) > .w3d-hint { left: auto; right: 13.1rem; transform: none; max-width: calc(100% - 14rem); white-space: normal; line-height: 1.35; }
  .trb-ctl .w3d-wheel-box { width: 4.4rem; height: 4.4rem; }
}
@media (max-width: 699.98px) and (orientation: portrait) {
  .s-stage-3d .w3d:has(> .w3d-ui > .trb-map) { display: grid; grid-template-columns: 7.2rem minmax(0, 1fr); column-gap: .4rem; align-items: stretch; }
  .s-stage-3d .w3d:has(> .w3d-ui > .trb-map) > *, .s-stage-3d .w3d-ui:has(> .trb-map) > * { grid-column: 1 / -1; }
  .s-stage-3d .w3d-ui:has(> .trb-map) > .w3d-panel.trb-map { grid-column: 1; margin-left: 10px !important; }
  .s-stage-3d .w3d-ui:has(> .trb-map) > .trb-ctl { grid-column: 2; margin-right: 10px !important; }
  .s-stage-3d .w3d-ui:has(> .trb-map) > .w3d-panel.trb-map { width: auto !important; max-width: none !important; margin: 0; align-self: start; }
  .s-stage-3d .w3d-ui:has(> .trb-map) > .trb-ctl { margin: 0; padding: .4rem .5rem; }
  .s-stage-3d .w3d-ui:has(> .trb-map) > .w3d-note { grid-column: 1 / -1; max-width: none !important; margin: 0; }
  .s-stage-3d .w3d-ui:has(> .trb-map) > .w3d-hint { grid-column: 1 / -1; }
  .s-stage-3d .trb-ctl .w3d-wheel-box { width: 3.6rem; height: 3.6rem; }
  .s-stage-3d .trb-ctl .w3d-seg button { padding-left: .4rem; padding-right: .4rem; }
}
`

/** A brief in-world answer to a tap: `at` may be a vector, [x, y, z], an anchor name or a (v) => v function. Safe before the fx plugin has it. */
export function flash(world, at, tone = 'good') {
  try {
    let p = at
    if (typeof at === 'function') p = at(new THREE.Vector3())
    else if (typeof at === 'string') p = world.spots.locate(at, new THREE.Vector3())
    if (p) world.fx.flash?.(p, tone)
  } catch { /* feedback only */ }
}
