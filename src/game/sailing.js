// Free sailing: the primer's own sailing model (world.sim) with a helm, one sheet lever, gusts, shoals and things to hit.
//
//   const s = new Sailing(world, game)
//   s.start({ x, z, heading, wind, speed })      put her there, sails up and drawing
//   s.update(dt, t, input)                        every frame, before the boat's own tick
//   s.lever     0 (sheets flying) … 1 (hard in)   with assist, 0.45–0.75 is "trimmed": the crew match the sails to the wind
//   s.assist    true | false                      off: the lever IS the mainsheet (the jib follows it)
//   s.reef()    0 → 1 → 2 → 0
//   s.trim      −1 (luffing) … 0 (right) … +1 (stalled): for the trim meter
import { D2R } from '../world/const.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const wrap360 = (a) => ((a % 360) + 360) % 360
const KN = 0.5144
export const PACE = 1.6

export class Sailing {
  constructor(world, game) {
    this.world = world; this.game = game
    this.lever = 0.6; this.assist = true
    this.trim = 0; this.depth = 99; this.aground = false
    this.base = { from: 0, kn: 12 }; this.want = { from: 0, kn: 12 }
    this.gusts = [] // { kn, t0, secs, x, z, r }
    this.miles = 0
    this._safe = []; this._safeT = 0; this._hitT = 0; this._n = 0
    this._off = world.sim.onEvent((type) => this._event(type))
  }
  dispose() { this._off?.() }
  get st() { return this.world.boat.state }
  get draught() { return this.world.boat.dims?.draft || this.world.boat.dims?.draught || 2 }

  start({ x = 0, z = 0, heading = 0, wind, speed }) {
    const w = this.world
    if (wind) { this.base = { ...wind }; this.want = { ...wind }; w.wind.from = wind.from; w.wind.kn = wind.kn }
    this.gusts.length = 0
    w.sim.on({ autoTrim: false, autoHelm: false, drift: true })
    const twa = w.sim.twaOf(heading)
    w.boat.set({ x, z, heading, main: 1, jib: 1, reef: 0, rudder: 0, engine: false, jibSide: 'auto', mainsheet: w.sim.bestSheet(twa), jibsheet: w.sim.bestSheet(twa, 'jib'), speed: speed ?? w.sim.targetSpeed(Math.abs(twa)) * 0.8 })
    w.boat.moving = true
    this.lever = 0.6; this.aground = false; this._safe.length = 0; this._hitT = 0
  }

  reef() { const st = this.st; st.reef = (Math.round(st.reef) + 1) % 3; return st.reef }

  /** The wind where the boat is, this frame: the base wind easing to where a shift is taking it, plus gusts and squalls. */
  _wind(dt, t) {
    const w = this.world.wind, b = this.base, want = this.want
    const gap = wrap180(want.from - b.from), rate = (want.rate || 4) * dt // degrees a second: a shift comes round over the seconds asked for
    b.from = wrap360(b.from + clamp(gap, -rate, rate))
    b.kn = damp(b.kn, want.kn, 0.3, dt)
    // the wind is never steady: a slow swing of a few degrees and a breath of a knot or two
    let from = b.from + 4 * Math.sin(t * 0.05) + 2.5 * Math.sin(t * 0.13 + 1.7)
    let kn = b.kn * (1 + 0.07 * Math.sin(t * 0.21) + 0.05 * Math.sin(t * 0.47 + 2))
    const st = this.st
    for (let i = this.gusts.length - 1; i >= 0; i--) {
      const g = this.gusts[i], u = (t - g.t0) / g.secs
      if (u >= 1) { this.gusts.splice(i, 1); g.patch?.remove?.(); continue }
      if (u < 0) continue
      const inside = g.r ? clamp(1.3 - Math.hypot(st.x - g.x, st.z - g.z) / g.r, 0, 1) : 1
      kn += g.kn * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.6 * inside
    }
    for (const h of this.game.handles) { // squalls carry their own wind
      const z = h.thing.wind
      if (!z || !h.alive) continue
      const k = clamp(1.25 - Math.hypot(st.x - h.x, st.z - h.z) / z.r, 0, 1)
      if (k > 0) { kn = kn + (z.kn - kn) * k; if (z.from != null) from += wrap180(z.from - from) * k }
    }
    w.from = wrap360(from); w.kn = Math.max(0, kn)
  }

  update(dt, t, input) {
    if (!dt) return
    const w = this.world, sim = w.sim, st = this.st, o = sim.out
    this._wind(dt, t)
    // the sheet lever
    const pad = input?.pad?.()
    const pull = (input?.sheet || 0) + (pad?.sheet || 0)
    if (pull) this.lever = clamp(this.lever + pull * 0.55 * dt, 0, 1)
    const brake = input?.brake || pad?.brake
    const twa = sim.twaOf(st.heading)
    let main, jib
    if (this.assist) {
      // the crew trim near enough, a touch soft: sailing her by hand (assist off) finds the last half knot
      const bm = sim.bestSheet(twa) * 0.93, bj = sim.bestSheet(twa, 'jib') * 0.93, p = brake ? 0 : this.lever
      const k = p < 0.45 ? p / 0.45 : 1, over = p > 0.75 ? (p - 0.75) / 0.25 : 0
      main = bm * (0.25 + 0.75 * k) * (k < 1 ? k : 1) + (1 - bm) * over
      jib = bj * (k < 1 ? k * k : 1) + (1 - bj) * over
    } else {
      main = brake ? 0 : this.lever; jib = brake ? 0 : clamp(this.lever * 1.05, 0, 1)
    }
    st.mainsheet = damp(st.mainsheet, main, brake ? 6 : 3.5, dt); st.jibsheet = damp(st.jibsheet, jib, brake ? 6 : 3.5, dt)
    if (brake && sim._s) sim._s.speed *= Math.exp(-0.7 * dt) // sheets flying and the helm sawing: she loses her way in a few lengths
    // over-pressed she rounds up by herself unless the helm fights it (weather helm), and that spills the gust
    const heel = Math.abs(o.heel || 0)
    if (heel > 27 && Math.abs(twa) < 120) st.heading = wrap360(st.heading + Math.sign(twa) * (heel - 27) * 0.5 * dt)
    // in irons: stopped head to wind. The helm alone will not get her out, so the crew back the jib:
    // hold the helm either way and she falls off that way; do nothing and she falls off slowly by herself.
    if (!brake && Math.abs(twa) < 34 && Math.abs(st.speed) < 1) {
      this._irons = (this._irons || 0) + dt
      const side = Math.abs(st.rudder) > 4 ? Math.sign(st.rudder) : this._irons > 3 ? -Math.sign(twa || 1) : 0
      if (side) st.heading = wrap360(st.heading + side * (Math.abs(st.rudder) > 4 ? 11 : 5) * dt)
      if (this._irons > 1.2 && !this._ironsSaid) { this._ironsSaid = true; this.game.say('Skipper', 'In irons! Hold A or D: back the jib.', 5) }
    } else { this._irons = 0; if (Math.abs(st.speed) > 2.5) this._ironsSaid = false }
    // read-outs for the HUD
    this.trim = Math.abs(o.mainTrim) > Math.abs(o.jibTrim) ? o.mainTrim : o.jibTrim
    this.miles += Math.abs(st.speed) * dt / 3600
    // the game's sea miles are short ones: she covers the ground PACE times faster than her log reads, so a passage is minutes, not an afternoon
    st.x += Math.sin(st.heading * D2R) * st.speed * KN * dt * (PACE - 1); st.z -= Math.cos(st.heading * D2R) * st.speed * KN * dt * (PACE - 1)

    // the bottom
    const map = this.game.map
    const h = st.heading * D2R, L = w.boat.dims?.loa || 12
    const bx = st.x + Math.sin(h) * L * 0.35, bz = st.z - Math.cos(h) * L * 0.35 // the keel is forward of the middle
    const d = Math.min(map.depthAt(st.x, st.z), map.depthAt(bx, bz))
    this.depth = d
    this._safeT -= dt
    if (d > this.draught + 4 && this._safeT <= 0) { this._safeT = 1; this._safe.push({ x: st.x, z: st.z, heading: st.heading }); if (this._safe.length > 12) this._safe.shift() }
    if (d < this.draught && !this.aground) this._ground()
    this._hitT -= dt
    // things in the way
    for (const hd of this.game.handles) {
      const r = hd.thing.radius
      if (!r || hd.thing.solid === false || !hd.alive) continue
      const dx = st.x - hd.x, dz = st.z - hd.z, dist = Math.hypot(dx, dz), min = r + L * 0.3
      if (dist < min) {
        const n = dist > 0.01 ? 1 / dist : 0
        st.x = hd.x + dx * n * min; st.z = hd.z + dz * n * min // pushed off, never through
        if (this._hitT <= 0) { this._hitT = 2.5; st.speed *= 0.35; sim._s && (sim._s.speed = st.speed); this.game.bump('hit', { hard: st.speed > 1.5, handle: hd }) }
      }
    }
  }

  _ground() {
    const w = this.world, st = this.st
    this.aground = true
    st.speed = 0; if (w.sim._s) w.sim._s.speed = 0
    this.game.bump('aground', { hard: true })
    // after the crunch she is hauled off the way she came and pointed at deep water
    const back = this._safe[Math.max(0, this._safe.length - 3)] || this.game.map.spawn
    setTimeout(() => {
      if (!this.aground) return
      w.boat.set({ x: back.x, z: back.z, heading: wrap360(back.heading + 180), speed: 0.5 })
      if (w.sim._s) { w.sim._s = null }
      this._safe.length = 0
      this.aground = false
    }, 1400)
  }

  _event(type) {
    const g = this.game, st = this.st
    if (!g.running) return
    if (type === 'tack') { const now = g.t || 0; const dT = now - this._lastTack; if (!(dT >= 0 && dT < 8)) g.say('Helm', 'Lee-ho!', 2.2); this._lastTack = now; g.stats.tacks++ }
    if (type === 'gybe') {
      g.stats.gybes++
// with the crew trimming, a gybe is only a crash when it blows hard and she is unreefed, or the sheets were let fly; by hand, when the main was left out
      const kn = this.world.wind.kn, crash = this.assist ? (kn > 21 && st.reef < 1) || (this.lever < 0.3 && kn > 9) : st.mainsheet < 0.6 && kn > 9
      if (crash) {
        st.speed *= 0.5; if (this.world.sim._s) this.world.sim._s.speed = st.speed // the boom slams across and she staggers
        g.bump('crash gybe', { hard: true }); g.say('Skipper', this.assist ? 'Crash gybe! Reef first: R.' : 'Crash gybe! Main in before you gybe.', 4)
      } else g.say('Helm', 'Gybe-ho!', 2.2)
    }
    if (type === 'irons') { const now = g.t || 0; const dI = now - this._lastIronsToast; if (!(dI >= 0 && dI < 45)) { this._lastIronsToast = now; g.toast('In irons: head to wind. Steer off until the sails fill.') } }
  }
}

export { clamp, damp, wrap180, wrap360, KN }
