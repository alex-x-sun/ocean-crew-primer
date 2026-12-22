// Fog, and the sounds a sailor steers by when the eyes are no use.
//
//   game.setFog(d, secs = 8)            0 clear … 1 thick (about 75 m of visibility); it closes in or lifts over `secs`
//   game.fog.density / .visibility      now (visibility in metres; Infinity when clear)
//   game.fog.seen(a)                    is the place / handle / {x,z} within sight?
//   const s = game.fog.bell(a, { sound: 'bell', every: 3.5, range: 800, name: 'Bell', call: true, onSight })   a sound that keeps coming from a place: s.remove()
//       louder as it nears, and in the left or right ear as it bears; while it is out of sight the bow calls its bearing every few seconds
//   game.soundAt(name, a, { gain, range, long })   one sound from a place ('horn' takes long: true for the five-second blast)
//   game.fog.every = 120                 seconds between the fog signals of the fleet (one long blast under power; one long and two short under sail)
import { clamp, wrap180 } from './sailing.js'

const relWords = (r) => { const a = Math.abs(r), side = r < 0 ? 'port' : 'starboard'; return a < 10 ? 'dead ahead' : a < 50 ? `fine on the ${side} bow` : a < 105 ? `broad to ${side}` : a < 155 ? `on the ${side} quarter` : 'astern of us' }
const compassWords = (b) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(b / 45) % 8]

export function installFog(game) {
  const { world } = game
  const fog = (game.fog = { density: 0, visibility: Infinity, sources: [], every: 120, calls: true })
  let cur = 0, target = 0, rate = 0.1, callT = 0
  const P = (a) => (typeof a === 'string' ? game.map.places[a] : a)
  game.setFog = (d, secs = 8) => { target = clamp(d, 0, 1); rate = Math.abs(target - cur) / Math.max(0.05, secs); if (secs <= 0) { cur = target; apply() } }
  function apply() { world.env.setFog?.(cur); fog.density = cur; fog.visibility = cur > 0.01 ? world.env.visibility ?? 5000 * (1 - cur) + 75 : Infinity }
  fog.seen = (a) => game.dist(P(a)) < fog.visibility * 0.85

  /** One sound from somewhere on the water: quieter with distance, and to the side it comes from. */
  game.soundAt = (name, a, { gain = 1, range = 800, rate: pitch = 1, long = false } = {}) => {
    const au = world.audio, p = P(a); if (!au?.on || !p) return 0
    const d = game.dist(p), g = gain * clamp(1 - d / range, 0, 1) ** 1.6
    if (g < 0.01) return 0
    const rel = wrap180(game.bearingTo(p) - game.boat.heading), pan = Math.sin(rel * Math.PI / 180) * 0.85, back = Math.abs(rel) > 110 ? 0.75 : 1
    const master = au.master
    let node = null
    try { if (au.ctx?.createStereoPanner && master) { node = au.ctx.createStereoPanner(); node.pan.value = pan; node.connect(master); au.master = node } } catch { node = null }
    try { if (name === 'horn') au.horn(long ? 'long' : 'short', g * back); else au.play(name, { gain: g * back * 1.6, rate: pitch }) } finally { au.master = master }
    if (node) setTimeout(() => { try { node.disconnect() } catch { /* gone */ } }, long ? 7000 : 4000)
    return g
  }
  fog.bell = (a, o = {}) => {
    const s = { at: a, sound: 'bell', every: 3.5, range: 800, name: 'Bell', call: true, t: 0.5, sighted: false, ...o, remove() { const i = fog.sources.indexOf(s); if (i >= 0) fog.sources.splice(i, 1) } }
    fog.sources.push(s)
    return s
  }

  const signalT = new WeakMap()
  function tick(dt) {
    if (cur !== target) { cur += clamp(target - cur, -rate * dt, rate * dt); apply() }
    const thick = cur > 0.3
    callT -= dt
    let called = false
    for (const s of fog.sources) {
      const p = P(s.at); if (!p || p.alive === false) continue
      s.t -= dt
      if (s.t <= 0) { s.t = s.every * (0.8 + Math.random() * 0.4); game.soundAt(s.sound, p, { range: s.range, rate: s.rate || 0.9, long: s.long }); s.tolled = game.t }
      const d = game.dist(p), seen = d < fog.visibility * 0.85
      if (seen && !s.sighted) { s.sighted = true; try { s.onSight?.(s) } catch (e) { console.error(e) } }
      if (thick && fog.calls && s.call && !seen && !called && callT <= 0 && d < s.range) { called = true; callT = 6; game.say('Bow', `${s.name} ${relWords(wrap180(game.bearingTo(p) - game.boat.heading))}.`, 3.2) }
    }
    // the fleet sounds its fog signals
    if (thick) for (const v of game.fleet?.list || []) {
      if (!v.h.alive || v.h.speed < 0.5) continue
      let t = signalT.get(v); if (t == null) t = 6 + Math.random() * 14
      t -= dt
      if (t <= 0) {
        t = fog.every
        const g = game.soundAt('horn', v.h, { long: true, range: 1500, gain: 1.1 })
        if (v.sail) for (const k of [5.4, 6.8]) game.after(k, () => game.soundAt('horn', v.h, { range: 1500, gain: 1.1 }))
        if (g > 0.02 && fog.calls && !fog.seen(v.h)) game.after(v.sail ? 8.5 : 5, () => game.say('Bow', v.sail ? `One long and two short, to the ${compassWords(game.bearingTo(v.h))}: a sailing vessel.` : `One long blast, to the ${compassWords(game.bearingTo(v.h))}: a vessel under power, making way.`, 4.5))
      }
      signalT.set(v, t)
    }
    // the beacon is a light like any other: it goes when the fog does
    const bk = game._beacon, m = game._marker
    if (bk && m && cur > 0.01) { const f = clamp((fog.visibility * 1.15 - game.dist(m.target)) / (fog.visibility * 0.35), 0, 1); bk.beam.material.opacity *= f; bk.ring.material.opacity = 0.9 * f } else if (bk) bk.ring.material.opacity = 0.9
  }
  const ms0 = game.markerScreen // the label over the objective goes with the beacon
  if (ms0) game.markerScreen = (out) => (cur > 0.3 && game._marker && game.dist(game._marker.target) > fog.visibility * 1.15 ? null : ms0(out))
  const start0 = game.start
  game.start = (id) => { fog.sources.length = 0; fog.calls = true; fog.every = 120; cur = target = 0; apply(); start0(id) }
  const off = world.onTick((dt) => { if (game.running && dt) tick(dt) }, 49.5) // after the marker has been drawn up (ORDER.cam − 1), before the camera
  const d0 = game.dispose
  game.dispose = () => { off(); cur = target = 0; apply(); d0() }
}
