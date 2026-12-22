// A small race round marks: a countdown, a few rivals who sail by the same wind rules, your place, your best time.
//   const race = game.race({ marks: [hOrPlace | { h, side: 's' }], laps: 1, rivals: [{ name, hull, skill }], countdown: 20 })
//   race.state 'pre' | 'racing' | 'done' · race.position · race.leg · race.time · race.finished · race.best · race.rounded(i)
import { D2R } from '../world/const.js'
import * as store from './save.js'
import { rival } from './things.js'
import { PACE } from './sailing.js'

const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const wrap360 = (a) => ((a % 360) + 360) % 360
const HULLS = [0xb23a3a, 0x2f6f8f, 0x3f8f5a, 0xd9a13b]

export function createRace(game, { marks = [], laps = 1, rivals = [], countdown = 20, startLeg = 0, time0 = 0 } = {}) { // startLeg/time0: a long race picked up again at a mark already rounded
  const world = game.world, sim = world.sim
  const pts = marks.map((m) => { const p = m.h || m; return typeof p === 'string' ? game.place(p) : p })
  const sides = marks.map((m) => (m.side === 'starboard' || m.side === 's' ? 1 : m.side === 'port' || m.side === 'p' ? -1 : 0))
  const total = pts.length * laps
  const race = { state: countdown > 0 && !startLeg ? 'pre' : 'racing', leg: startLeg, time: time0, position: 1, finished: false, best: store.load().best[game.quest?.id] ?? null, clock: countdown, order: [] }
  const me = { name: 'You', leg: startLeg, done: null }
  const fleet = rivals.map((r, i) => {
    const b = game.boat, side = (i % 2 ? 1 : -1) * (14 + 9 * Math.floor(i / 2)), a = b.heading * D2R
    const x = b.x + Math.cos(a) * side - Math.sin(a) * 8 * (i + 1), z = b.z + Math.sin(a) * side + Math.cos(a) * 8 * (i + 1)
    const h = game.spawn(rival({ hull: r.hull ?? HULLS[i % HULLS.length], name: r.name || 'Rival ' + (i + 1) }), { x, z, heading: b.heading })
    return { name: r.name || 'Rival ' + (i + 1), skill: r.skill ?? 0.6, h, leg: startLeg, done: null, tackT: 0, tack: i % 2 ? -1 : 1, v: 0 }
  })
  const next = (b) => pts[b.leg % pts.length]
  const gone = (b) => b.leg + (b.done != null ? 1 : 0)
  { const m0 = pts[startLeg % pts.length]; if (m0) game.marker(m0, m0.name || 'Mark ' + (startLeg + 1)) }

  race.rounded = (i) => me.leg > i
  race.update = (dt) => {
    if (race.state === 'pre') {
      race.clock -= dt
      if (race.clock <= 0) { race.state = 'racing'; race.clock = 0; world.audio?.horn?.('short'); game.say('Committee', 'Go!', 2) }
    } else if (race.state === 'racing') race.time += dt
    const wind = world.wind
    for (const r of fleet) { // rivals: point at the mark; if it is upwind, sail close-hauled and tack on the layline
      const m = next(r); if (!m || r.done != null) { r.h.speed = Math.max(0, r.h.speed - dt); continue }
      const brg = wrap360(Math.atan2(m.x - r.h.x, -(m.z - r.h.z)) / D2R), off = wrap180(wind.from - brg)
      let want = brg
      r.tackT -= dt
      if (Math.abs(off) < 44) {
        if (r.tackT <= 0 && Math.sign(off || 1) !== r.tack && Math.abs(off) > 12 + 20 * (1 - r.skill)) { r.tack = Math.sign(off || 1); r.tackT = 14 }
        want = wrap360(wind.from - r.tack * (46 + 6 * (1 - r.skill)))
      } else r.tack = Math.sign(off) || 1
      const turn = wrap180(want - r.h.heading)
      r.h.heading = wrap360(r.h.heading + Math.max(-14, Math.min(14, turn * 1.4)) * dt)
      const twa = Math.abs(wrap180(wind.from - r.h.heading))
      const vt = race.state === 'pre' ? 1.2 : sim.targetSpeed(twa) * (0.88 + 0.13 * r.skill) * (Math.abs(turn) > 25 ? 0.6 : 1)
      r.v += (vt - r.v) * Math.min(1, dt * 0.5); r.h.speed = r.v * PACE
      r.h.thing.tack = wrap180(wind.from - r.h.heading) >= 0 ? 'starboard' : 'port'
      if (race.state === 'racing' && Math.hypot(m.x - r.h.x, m.z - r.h.z) < 26) { r.leg++; if (r.leg >= total) r.done = race.time }
    }
    if (race.state === 'racing' && me.done == null && !race.hold) { // race.hold: over the line at the gun, nothing counts until she has gone back
      const m = next(me), b = game.boat, sd = sides[me.leg % pts.length]
      // a mark with a side counts when it passes abeam on that side (wide), or when she all but touches it on the wrong side (with a word from the skipper)
      const rel = m ? wrap180(Math.atan2(m.x - b.x, -(m.z - b.z)) / D2R - b.heading) : 0
      const abeam = Math.abs(rel) > 55, right = !sd || Math.sign(rel) === sd
      const hit = m && (sd ? (abeam && right && game.near(m, 55)) || game.near(m, 22) : game.near(m, 40))
      if (hit && sd && !right) game.say('Skipper', 'Wrong side! ' + (sd > 0 ? 'Starboard' : 'Port') + ' next time.', 4) // it still counts: she is told, not sent back
      if (hit) {
        me.leg++; race.leg = me.leg; world.audio?.play('bell')
        if (me.leg >= total) { me.done = race.time; race.finished = true; race.state = 'done'; game.marker(null) } else { const n = next(me); game.marker(n, n.name || 'Mark ' + ((me.leg % pts.length) + 1)); game.toast('Mark rounded: ' + (total - me.leg) + ' to go') }
      }
    }
    const rank = (b, x, z) => { const m = next(b); return gone(b) * 1e6 - (b.done != null ? b.done : m ? Math.hypot(m.x - x, m.z - z) : 0) }
    const all = [{ b: me, s: rank(me, game.boat.x, game.boat.z) }, ...fleet.map((r) => ({ b: r, s: rank(r, r.h.x, r.h.z) }))].sort((a, b) => b.s - a.s)
    race.position = all.findIndex((e) => e.b === me) + 1
    race.order = all.map((e) => e.b.name)
  }
  race.view = () => ({ state: race.state, clock: Math.ceil(race.clock), time: race.time, position: race.position, of: fleet.length + 1, leg: me.leg, total, order: race.order, best: race.best })
  race.dispose = () => { for (const r of fleet) r.h.remove() }
  return race
}
