import { useEffect, useRef, useState } from 'react'
import { useWorld } from '../../../world/Stage3D.jsx'

// Helpers for the under-sail scenes (wind, points, keel, trim): scene lifetime, live read-outs, a wheel to steer with.

/** Scene lifetime. `setup(world, ctx)` runs once; ctx.tick / ctx.later / ctx.off are undone when the step is left;
 *  ctx.ready(fn) runs fn once the boat model is in the scene (if the step is still showing). */
export function useScene(setup) {
  const world = useWorld()
  useEffect(() => {
    if (!world) return // a hot reload in development can leave the stage without its world for a moment
    const offs = []
    let live = true
    const ctx = {
      world,
      get live() { return live },
      tick: (fn, order) => offs.push(world.onTick(fn, order)),
      later: (ms, fn) => { const id = setTimeout(() => live && fn(), ms); offs.push(() => clearTimeout(id)); return id },
      off: (f) => offs.push(f),
      ready: (fn) => world.boat.ready.then(() => live && fn()),
    }
    const undo = setup(world, ctx)
    return () => { live = false; offs.forEach((f) => f()); undo?.() }
  }, [world])
  return world
}

/** A value read from the world a few times a second (read-outs must not re-render every frame). */
export function useLive(read, hz = 6, worldArg) {
  const ctxWorld = useWorld(), world = worldArg || ctxWorld // tags pinned with spots.pin render outside the stage's context: pass the world in
  const safe = (w) => { try { return fn.current(w) } catch { return {} } } // a hot reload can leave the world half-made for a frame
  const fn = useRef(read); fn.current = read
  const [v, setV] = useState(() => safe(world))
  useEffect(() => {
    if (!world) return
    let acc = 0, last = JSON.stringify(v)
    return world.onTick(() => {
      acc += world.realDt || 0.016
      if (acc < 1 / hz) return
      acc = 0
      const n = safe(world), s = JSON.stringify(n)
      if (s !== last) { last = s; setV(n) }
    }, 70)
  }, [world])
  return v
}

export const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
export const wrap360 = (a) => ((a % 360) + 360) % 360
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const kn = (v) => (Math.round(Math.max(0, v) * 10) / 10).toFixed(1)

/** The helm. Drag it sideways (or hold ← →, or A / D anywhere) and the rudder goes over; let go and it centres.
 *  It is a real range input underneath, so it works with touch, mouse and keyboard. */
export function Wheel({ max = 30, tiller: asTiller, label: lbl, onSteer }) {
  const world = useWorld()
  // a boat with no wheel is steered with a tiller: show that instead (the model may land after the first paint)
  const [, setLanded] = useState(0)
  useEffect(() => world?.boat?.onLoad?.(() => setLanded((n) => n + 1)), [world])
  const tiller = asTiller ?? (!!world?.boat?.has?.('tiller') && !world.boat.has('wheel'))
  const label = lbl ?? (tiller ? 'Tiller' : 'Wheel')
  const [v, setV] = useState(0)
  const held = useRef(false), key = useRef(0), cur = useRef(0)
  useEffect(() => {
    const down = (e) => { if (e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase(); if (k === 'a') key.current = -1; if (k === 'd') key.current = 1 }
    const up = (e) => { const k = e.key.toLowerCase(); if (k === 'a' || k === 'd') key.current = 0 }
    addEventListener('keydown', down); addEventListener('keyup', up)
    const off = world.onTick((dt) => {
      let t = cur.current
      if (key.current) t = clamp(t + key.current * 70 * dt, -max, max)
      else if (!held.current && t) t = Math.abs(t) < 0.5 ? 0 : t * Math.exp(-5 * dt)
      if (t !== cur.current) { cur.current = t; setV(t) }
      if (!world.sim?.opts?.autoHelm || held.current || key.current) world.boat.state.rudder = cur.current
      if ((held.current || key.current) && Math.abs(cur.current) > 2) onSteer?.(cur.current)
    }, -1)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); off(); world.boat.state.rudder = 0 }
  }, [world])
  const set = (n) => { cur.current = n; setV(n) }
  const release = () => { held.current = false }
  return (
    <label className="w3d-wheel">
      <span className="w3d-lbl">{label} <small>drag · A D</small></span>
      <span className="w3d-wheel-box">
        {tiller ? (
          // from above: the tiller goes one way, the rudder blade (and the bow) the other
          <svg viewBox="-50 -50 100 100" aria-hidden="true">
            <path d="M-13 50 C-15 30 -15 22 -12 12 H12 C15 22 15 30 13 50" fill="none" stroke="currentColor" strokeWidth="3" opacity=".35" />
            <g style={{ transform: `rotate(${-v * 1.3}deg)`, transformOrigin: '0px 12px', transition: 'transform .06s linear' }}>
              <line x1="0" y1="12" x2="0" y2="-44" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
              <line x1="0" y1="12" x2="0" y2="40" stroke="currentColor" strokeWidth="8" strokeLinecap="round" opacity=".55" />
              <circle cy="-44" r="5.5" fill="#d0683a" />
            </g>
            <circle cy="12" r="4.5" fill="currentColor" />
          </svg>
        ) : (
        <svg viewBox="-50 -50 100 100" aria-hidden="true" style={{ transform: `rotate(${v * 3}deg)` }}>
          <circle r="42" fill="none" stroke="currentColor" strokeWidth="5" />
          <circle r="7" fill="currentColor" />
          {[0, 60, 120, 180, 240, 300].map((a) => <line key={a} x1="0" y1="0" x2="0" y2="-48" stroke="currentColor" strokeWidth="3" strokeLinecap="round" transform={`rotate(${a})`} />)}
          <circle cy="-42" r="4.5" fill="#d0683a" />
        </svg>
        )}
        <input type="range" aria-label={label} min={-max} max={max} step="1" value={Math.round(v)}
          onChange={(e) => { held.current = true; set(parseFloat(e.target.value)) }}
          onPointerDown={() => { held.current = true }} onPointerUp={release} onPointerCancel={release} onKeyUp={release} onBlur={release} />
      </span>
      <span className="w3d-wheel-ends"><span>◀ port</span><span>starboard ▶</span></span>
    </label>
  )
}

/** A world-frame point beside the boat: `side` +1 = starboard, -1 = port; `out` metres from the centreline. */
export const beside = (world, side, out = 3.2, y = 1.6, fwd = 0) => (v) => world.boat.group.localToWorld(v.set(side * out, y, -fwd))

const LOA = { cruiser: 12.4, ocean: 21.3, keelboat: 6.7 }

/** Camera distances in these scenes were set for the 12 m cruiser: come closer for a smaller boat so she is not a speck. */
export function near(world, view) {
  // on a cold start the scene is set up before the model lands: go by the boat that was asked for
  const b = world?.boat, L = (b?._want && (b._want !== b.id || !b._loaded) && LOA[b._want]) || b?.dims?.loa
  if (!L || L >= 11 || !view || view.r == null) return view
  const k = clamp(0.45 + 0.55 * (L / 12.4), 0.72, 1), t = view.target
  return { ...view, r: view.r * k, target: t ? [t[0] * k, t[1] * k, t[2] * k] : t }
}

/** On a phone the panel takes the bottom of the stage: step back a little and lift the subject into the top half. */
export function pv(view, lift = 0.2, back = 1.22) {
  if (typeof window === 'undefined' || window.innerWidth > 640 || !view?.target || view.r == null) return view
  const r = view.r * back, e = ((view.el ?? 14) * Math.PI) / 180, a = ((view.az ?? 180) * Math.PI) / 180, s = r * lift
  const [x, y, z] = view.target
  // slide the look-at point down the screen: down in the world, and towards the camera when looking from above
  return { ...view, r, target: [x + Math.sin(a) * Math.sin(e) * s * -1, y - Math.cos(e) * s, z - Math.cos(a) * Math.sin(e) * s] }
}
