import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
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

/** The helm: now the shared <Helm> of world/ui.jsx (same control, same place, in every scene). `Wheel` is its old name. */
export { Helm, Helm as Wheel } from '../../../world/ui.jsx'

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

// ---------- hands on the boat: grips on her own ropes and cars (world.grab), the same in every sailing scene ----------
const _q = () => new THREE.Vector3()
/** A direction given in the boat's frame (x starboard, y up, z aft), as a world direction. */
export const boatDir = (world, x, y, z) => _q().set(x, y, z).applyQuaternion(world.boat.group.quaternion).normalize()

/** Add a grip that dies with the scene. Returns it (or null where the engine has no grips yet). */
export function grip(world, ctx, spec) {
  const g = world.grab?.add?.(spec) || null
  if (g) ctx.off(() => { try { g.remove() } catch { /* the world was reset first */ } })
  return g
}

/** The sheet itself: drag it to pull in or ease. `which` = 'jib' | 'main'. The gauge shows where the sail is happy. */
export function sheetGrip(world, ctx, which, o = {}) {
  const b = world.boat, st = b.state, sim = world.sim, key = which === 'main' ? 'mainsheet' : 'jibsheet'
  const lee = () => (which === 'main' ? (st.boom < 0 ? -1 : 1) : (b.vis?.jibFill < 0 ? -1 : 1))
  const at = o.at || (() => {
    if (which === 'main') {
      const d = b.anchor('a_mainsheet_deck', _q()), m = b.anchor('a_mainsheet_boom', _q())
      return d && m ? d.lerp(m, 0.5) : _q().copy(b.group.position).setY(2)
    }
    const n = lee() < 0 ? 'p' : 's', car = b.anchor('a_car_' + n, _q())
    const clew = b.sails?.clew ? b.inner.localToWorld(_q().copy(b.sails.clew('jib'))) : null
    return car && clew ? car.lerp(clew, 0.55) : car || _q().copy(b.group.position).setY(2)
  })
  return grip(world, ctx, {
    id: key, kind: 'pull', at,
    // pulling in drags the sail's corner towards the middle of the boat and down: the way the rope really moves
    axis: () => (which === 'main' ? boatDir(world, -lee(), -0.35, 0) : boatDir(world, -lee() * 0.55, -0.45, 0.7)),
    travel: o.travel ?? (which === 'main' ? 2.6 : 3.6) * Math.max(0.7, (b.dims?.loa || 12.4) / 12.4),
    value: () => st[key], set: (v) => { b.set({ [key]: clamp(v, 0, 1) }); o.onSet?.(clamp(v, 0, 1)) }, min: 0, max: 1,
    label: o.label ?? (which === 'main' ? 'Mainsheet' : 'Sheet'), verbs: ['ease', 'pull in'],
    zone: o.zone === null ? undefined : () => { const best = sim.bestSheet(sim.out.twa, which === 'main' ? 'main' : 'jib'); return [Math.max(0, best - 0.15), Math.min(1, best + 0.15)] },
    load: () => clamp((sim.out.aws || 10) / 30, 0.1, 1) * (0.4 + 0.6 * st[key]),
    ...o.spec,
  })
}

/** The mainsheet traveller car on its track (-1 port … +1 starboard). */
export function travellerGrip(world, ctx, o = {}) {
  const b = world.boat, half = 0.55
  const pt = (x) => () => { const p = b.local('a_mainsheet_deck', _q()); if (!p) return _q(); p.x += x; b.inner.updateWorldMatrix(true, false); return p.applyMatrix4(b.inner.matrixWorld) }
  return grip(world, ctx, { id: 'traveller', kind: 'slide', a: pt(-half * 3), b: pt(half * 3), at: () => pt(b.state.traveller * half)(), value: () => b.state.traveller, set: (v) => { b.set({ traveller: v }); o.onSet?.(v) }, min: -1, max: 1, label: 'Traveller', verbs: ['to port', 'to starboard'], ...o.spec })
}

/** The headsail sheet car on its track (-1 aft … +1 forward), on the side the sail is set. */
export function carGrip(world, ctx, o = {}) {
  const b = world.boat
  const pt = (c, k) => () => { const n = b.vis?.jibFill < 0 ? 'p' : 's', p = b.local('a_car_' + n, _q()); if (!p) return _q(); p.z -= c * 0.5 * (k || 1); p.y += 0.08; b.inner.updateWorldMatrix(true, false); return p.applyMatrix4(b.inner.matrixWorld) }
  return grip(world, ctx, { id: 'car', kind: 'slide', a: pt(-1, 3.5), b: pt(1, 3.5), at: () => pt(b.state.car)(), value: () => b.state.car, set: (v) => { b.set({ car: v }); o.onSet?.(v) }, min: -1, max: 1, label: 'Sheet car', verbs: ['aft', 'forward'], ...o.spec })
}

/** The wind arrow's own length: drag it longer for more wind (kn between min and max). `from`/`to` give its tail and head in world space. */
export function windStrengthGrip(world, ctx, { min = 8, max = 30, head, dir, onSet }) {
  return grip(world, ctx, { id: 'wind-kn', kind: 'pull', at: head, axis: dir, travel: 0.8, value: () => world.wind.kn, set: (v) => { world.wind.kn = Math.round(clamp(v, min, max)); onSet?.(world.wind.kn) }, min, max, label: 'Wind', verbs: ['less', 'more'] })
}
