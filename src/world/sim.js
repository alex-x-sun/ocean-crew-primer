// A small sailing model: enough physics that trimming and steering feel true, nothing more.
//
//   install(world)                         → world.sim
//   sim.on({ autoTrim = true, autoHelm = false, heel = 1 })   start. heel: 0 keeps the boat upright (diagram views). autoTrim keeps both sheets at their best; autoHelm (true or a
//                                          compass course in degrees) steers to hold a course. Without them the learner's sheets and rudder rule.
//       more options (all off by default): drift: true lets leeway carry the boat sideways over the ground; keel: false takes the keel away
//       (she slides off downwind); maxSpeed: knots, a cap on boat speed (to show a keel losing its grip when slow)
//   sim.off()
//   sim.active
//   sim.course = 90                        change the course autoHelm holds
//   sim.out = { twa, awa, aws, pointOfSail, tack, speed, heel, luffing, stalled, inIrons, leeway, mainTrim, jibTrim, mainAoa, jibAoa, vmg }
//       twa / awa: signed degrees from the bow to where the true / apparent wind comes from (+ = over starboard = starboard tack)
//       pointOfSail: 'in irons' | 'close-hauled' | 'close reach' | 'beam reach' | 'broad reach' | 'run'
//       luffing / stalled: 0..1 (worst of the two sails); mainTrim / jibTrim: -1 (too far out, luffing) … 0 (just right) … +1 (too far in, stalled)
//   sim.bestSheet(twa, sail = 'main')      the sheet setting (0..1) that trims that sail for that true wind angle
//   sim.twaOf(heading)                     true wind angle the boat would have on that heading
//   real sailing (the game; all off unless sim.on({ real: true })): heel costs speed and height and loads the helm (out.weatherHelm 0..1,
//       she luffs by herself), reefs flatten her, a dead run rolls and blankets the jib, st.jibSide to windward with the wind aft
//       goosewings it (out.goosewing), st.kite = 1 flies a spinnaker between about 85° and 172° (out.kite 'down'|'up'|'collapsed',
//       out.broach), a backed jib pushes the bow off and with the main eased and the helm lashed (opts.lash) she heaves to (out.hoveTo),
//       head to wind she gathers sternway and (opts.hard) the rudder works backwards. opts.hard: no mercy (round-ups, broaches).
//       opts.maxHeel: degrees, a cap (the crew spill wind for you).
//   sim.polar(tws, { reef, kite, wing })   [[twa, kn]…] every 5°: the steady speed with everything trimmed (real sailing's numbers)
//   sim.onEvent(fn(type, out))             'tack' | 'gybe' | 'irons' | 'luff' | 'stall' → returns an unsubscribe function
//
// Reads world.wind and boat.state (heading, rudder, mainsheet, jibsheet, jibSide, car, vang, reef, main, jib, engine).
// Writes boat.state boom, heel, speed, luff, (heading when the rudder is over, sheets with autoTrim), boat.vis and boat.telltales.
const D2R = Math.PI / 180
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

const BOOM_MAX = 82 // boom against the shrouds
const MAIN_BEST = 26, MAIN_LUFF = 15, MAIN_STALL = 41 // angle between apparent wind and boom, degrees
const JIB_BEST = 20, JIB_LUFF = 12, JIB_STALL = 33
const JIB_IN = 9, JIB_RANGE = 50 // jib foot angle at sheet 1, and how far it eases

// speed as a fraction of the boat's best, by true wind angle
const POLAR = [[0, 0], [28, 0], [38, 0.42], [45, 0.78], [60, 0.92], [90, 1], [115, 1], [140, 0.93], [165, 0.82], [180, 0.76]]
function polar(twaAbs) {
  for (let i = 1; i < POLAR.length; i++) if (twaAbs <= POLAR[i][0]) { const [a, x] = POLAR[i - 1], [b, y] = POLAR[i]; return x + ((y - x) * (twaAbs - a)) / (b - a) }
  return 0.76
}
export function pointOfSail(twaAbs) {
  return twaAbs < 36 ? 'in irons' : twaAbs < 52 ? 'close-hauled' : twaAbs < 75 ? 'close reach' : twaAbs < 105 ? 'beam reach' : twaAbs < 155 ? 'broad reach' : 'run'
}

export class Sim {
  constructor(world) {
    this.world = world
    this.active = false
    this.opts = {}
    this.course = 0
    this.out = { twa: 0, awa: 0, aws: 0, pointOfSail: 'in irons', tack: 'starboard', speed: 0, heel: 0, luffing: 0, stalled: 0, inIrons: false, leeway: 0, mainTrim: 0, jibTrim: 0, mainAoa: 0, jibAoa: 0, vmg: 0, weatherHelm: 0, goosewing: false, kite: 'down', broach: false, hoveTo: false }
    this._subs = new Set()
    this._s = null
  }
  get boat() { return this.world.boat }
  onEvent(fn) { this._subs.add(fn); return () => this._subs.delete(fn) }
  _emit(type) { for (const f of this._subs) f(type, this.out) }

  on(opts = {}) {
    this.opts = { autoTrim: true, autoHelm: false, heel: 1, ...opts }
    this.active = true
    this._s = null // set up from the boat's state on the next step
    this._autoCourse = typeof this.opts.autoHelm === 'number' ? this.opts.autoHelm : null
  }
  off() { this.active = false; this._s = null }
  /** world.reset({ sim }) : true or options start the model, anything else stops it. */
  reset(spec) { if (spec) this.on(spec === true ? {} : spec); else this.off() }
  _init() {
    const st = this.boat.state
    this.course = this._autoCourse ?? st.heading
    const twa = this.twaOf(st.heading)
    const lee = twa >= 0 ? -1 : 1 // the boom goes to the side away from the wind
    this._s = { lee, boom: lee * 10, jibA: lee * 15, jibSide: lee, speed: st.speed, heel: 0, mainLuff: 0, jibLuff: 0, lastSign: twa >= 0 ? 1 : -1, flags: {}, snap: 0 }
  }

  twaOf(heading) { return wrap180(this.world.wind.from - heading) }
  hullSpeed() { return 1.34 * Math.sqrt((this.boat.dims.lwl || this.boat.dims.loa * 0.93) * 3.281) }
  /** Boat speed (knots) on a true wind angle with everything trimmed. */
  targetSpeed(twaAbs, kn = this.world.wind.kn) { return Math.min(this.hullSpeed() * 1.02, (0.56 * kn + 0.4) * ((this.boat.dims.lwl || 11.8) / 11.8) ** 0.35) * polar(twaAbs) * (kn < 0.5 ? 0 : 1) }
  _apparent(twa, speed) {
    const kn = this.world.wind.kn, r = twa * D2R
    const x = kn * Math.sin(r), y = kn * Math.cos(r) + speed // wind-from vector in the boat frame, plus our own headwind
    return { awa: Math.atan2(x, y) / D2R, aws: Math.hypot(x, y) }
  }
  bestSheet(twa, sail = 'main') {
    const a = Math.abs(twa), { awa } = this._apparent(a, this.targetSpeed(a))
    if (sail === 'jib') return clamp(1 - (clamp(awa - JIB_BEST, JIB_IN, JIB_IN + JIB_RANGE) - JIB_IN) / JIB_RANGE, 0, 1)
    return clamp(1 - clamp(awa - MAIN_BEST, 3, BOOM_MAX) / BOOM_MAX, 0, 1)
  }

  /** The steady speed on every true wind angle (every 5°) in `tws` knots, trimmed right: the numbers real sailing (opts.real) settles on. */
  polar(tws = this.world.wind.kn, { reef = 0, kite = false, wing = false } = {}) {
    const out = [], L = ((this.boat.dims.lwl || 11.8) / 11.8) ** 0.35, rf = 1 - 0.17 * clamp(reef, 0, 2), loaK = (12.4 / Math.max(6, this.boat.dims.loa)) ** 0.3
    for (let a = 0; a <= 180; a += 5) {
      const noGo = 1 - smooth(27, 40, a), blanket = a > 150 ? smooth(150, 172, a) : 0
      const k = kite && a >= 90 && a <= 170 ? 1 : 0, w = wing && !k && a > 140 ? smooth(150, 160, a) : null
      const qm = (1 - noGo * 0.9) * rf, qj = k ? 1 : w != null ? w : (1 - Math.max(noGo, blanket * 0.55) * 0.9)
      const drive = clamp(0.55 * qm + 0.45 * qj, 0, 1), kk = k * smooth(85, 115, a)
      let v = 0, heel = 0
      for (let i = 0; i < 12; i++) {
        const r = a * D2R, x = tws * Math.sin(r), y = tws * Math.cos(r) + v, aws = Math.hypot(x, y), awa = Math.abs(Math.atan2(x, y) / D2R)
        const fe = Math.max(noGo, 0.7 * (1 - smooth(32, 52, a)))
        const area = 0.55 * rf ** 2.2 * (1 - 0.8 * fe) + (k ? 1 : 0.45 * (1 - 0.8 * (w != null ? 1 - w : Math.max(fe, blanket * 0.55))))
        const across = Math.sin(awa * D2R) ** 0.8 * (awa > 100 ? 1 - smooth(100, 180, awa) * 0.75 : 1)
        heel = 46 * (1 - Math.exp(-(0.085 * aws * aws * across * area * loaK) / 32))
        const tgt = drive < 0.03 ? 0 : Math.min(this.hullSpeed() * 1.02 * (1 + 0.18 * kk), (0.56 * tws * Math.sqrt(drive) + 0.4) * L * (1 + 0.32 * kk)) * polar(a) * (1 - 0.42 * smooth(22, 44, heel))
        v += (tgt - v) * 0.5
      }
      out.push([a, Math.round(v * 100) / 100, Math.round(heel * 10) / 10])
    }
    return out
  }

  _step(dt, t, force) {
    if (!this.active) return
    if (!this._s) { this._init(); force = true }
    const boat = this.boat, st = boat.state, s = this._s, o = this.out
    // steering
    if (this.opts.autoHelm !== false && this.opts.autoHelm != null) {
      const err = wrap180(this.course - st.heading)
      st.rudder = damp(st.rudder, clamp(err * 1.2, -28, 28), 5, dt || 0.016)
    }
    const R = !!this.opts.real, hard = R && !!this.opts.hard
    // the rudder only bites with water flowing over it: going astern it works backwards, and broached it has let go
    let bite = 0.22 + 0.07 * Math.max(st.speed, 0)
    if (R && st.speed < -0.05) bite = hard ? -(0.08 + 0.32 * -st.speed) : 0.1
    if (s.broach) bite *= 0.2
    if (st.rudder && dt) st.heading = (((st.heading + st.rudder * bite * dt) % 360) + 360) % 360

    const twa = this.twaOf(st.heading), a = Math.abs(twa)
    const { awa, aws } = this._apparent(twa, s.speed)
    const awaAbs = Math.abs(awa)
    // events: through the wind. In the game (real) the boom does not flick across the moment the wind is a degree by the lee:
    // she runs by the lee for a dozen degrees first, as a real boom does, so a dead run is not a gybe a second
    const rawSign = twa >= 0 ? 1 : -1
    const sign = this.opts.real && s.lastSign && rawSign !== s.lastSign && a > 168 ? s.lastSign : rawSign
    const lee = -sign
    let crossed = null
    if (sign !== s.lastSign && a > 1 && a < 179) { crossed = a < 90 ? 'tack' : 'gybe'; s.lastSign = sign }

    if (this.opts.autoTrim) { const k = force ? 1e3 : 2.5; st.mainsheet = damp(st.mainsheet, this.bestSheet(twa), k, dt || 1); st.jibsheet = damp(st.jibsheet, this.bestSheet(twa, 'jib'), k, dt || 1) }

    // mainsail: the sheet sets how far the boom may go; the wind takes it there (or leaves it streaming if the wind is finer than that)
    const mainUp = st.main > 0.5, jibUp = st.jib > 0.3
    const maxOut = 2 + (1 - st.mainsheet) * (BOOM_MAX - 2)
    const boomAbs = Math.min(maxOut, Math.max(awaAbs - 3, 1))
    const mainAoa = awaAbs - boomAbs
    const boomTarget = lee * boomAbs
    if (crossed === 'gybe') s.snap = st.mainsheet < 0.75 ? 1 : 0.2
    const rate = s.snap > 0.5 ? 9 : 3.2
    s.boom = damp(s.boom, boomTarget, rate, dt) + (s.snap > 0.5 ? Math.sin(t * 22) * s.snap * 2.2 * (dt ? 1 : 0) : 0)
    s.snap = Math.max(0, s.snap - (dt || 0) * 1.1)
    if (force) s.boom = boomTarget
    const noGo = 1 - smooth(27, 40, a) // inside the no-go zone nothing fills, whatever the sheets do
    let mainLuff = mainUp ? Math.max(noGo, 1 - smooth(MAIN_LUFF - 9, MAIN_LUFF + 2, mainAoa)) : 0
    let mainStall = mainUp && a < 135 ? smooth(MAIN_STALL, MAIN_STALL + 14, mainAoa) : 0
    // headsail
    const want = st.jibSide === 'p' ? -1 : st.jibSide === 's' ? 1 : lee
    if (st.jibSide === 'auto') { if (s.jibSide !== lee && a > 12) s.jibSide = lee } else s.jibSide = want
    const sheeted = JIB_IN + (1 - st.jibsheet) * JIB_RANGE
    const wing = R && jibUp && s.jibSide !== lee && a > 140 // goosewinged: the jib poled out to windward with the wind aft
    const backed = !wing && s.jibSide !== lee && a > 4 // sheeted on the windward side: the wind holds it there, pressed aback
    const jibAbs = wing ? 72 : backed ? sheeted : Math.min(sheeted, Math.max(awaAbs - 2, 4))
    s.jibA = force ? s.jibSide * jibAbs : damp(s.jibA, s.jibSide * jibAbs, 4.5, dt)
    const jibAoa = wing ? JIB_BEST : backed ? 60 : awaAbs - jibAbs
    const wingFill = wing ? smooth(150, 160, a) : 0 // she must be kept nearly dead before the wind or it collapses
    let jibLuff = wing ? 1 - wingFill : jibUp && !backed ? Math.max(noGo, 1 - smooth(JIB_LUFF - 9, JIB_LUFF + 2, jibAoa)) : 0
    const blanket = jibUp && a > 150 && !wing ? smooth(150, 172, a) : 0 // dead downwind the main steals the jib's wind
    let jibStall = jibUp && a < 125 && !wing ? smooth(JIB_STALL, JIB_STALL + 14, jibAoa) : 0
    if (backed) jibStall = 1
    jibLuff = Math.max(jibLuff, blanket * 0.55)

    // drive: each sail's share, by how well it is trimmed
    const q = (aoa, best, luff, stall, down) => (1 - luff * 0.9) * (1 - stall * (down ? 0.1 : 0.45)) * (1 - 0.25 * clamp(Math.abs(aoa - best) / 25, 0, 1) ** 2)
    const reef = 1 - 0.17 * clamp(st.reef, 0, 2)
    const qm = mainUp ? q(mainAoa, MAIN_BEST, mainLuff, mainStall, a > 135) * reef * st.main : 0
    let qj = jibUp ? (backed ? -0.25 : wing ? wingFill : q(jibAoa, JIB_BEST, jibLuff, jibStall, a > 125)) * st.jib : 0
    // spinnaker: flies with the wind abaft the beam; luffed too high, by the lee or gybed it collapses, and takes a moment to fill again
    let kite = 0
    const kiteUp = R && st.kite > 0.5
    if (kiteUp) {
      if (crossed === 'gybe') s.kiteT = (s.poleT || 0) > 0 ? 1.2 : 4
      s.kiteT = Math.max(0, (s.kiteT || 0) - dt); s.poleT = Math.max(0, (s.poleT || 0) - dt)
      const flies = a > (s.kiteFull ? 82 : 92) && a < (s.kiteFull ? 175 : 170) && !s.broach && s.kiteT <= 0
      s.kiteFill = force ? (flies ? 1 : 0) : damp(s.kiteFill || 0, flies ? 1 : 0, flies ? 1.1 : 5, dt); s.kiteFull = s.kiteFill > 0.6
      kite = s.kiteFill; qj = Math.min(qj, 0) // the jib does nothing behind a kite
    } else { s.kiteFill = 0; s.kiteFull = false; s.broach = false }
    const drive = clamp(0.55 * qm + 0.45 * (kiteUp ? kite : qj), 0, 1)
    const kn = this.world.wind.kn
    let target
    if (R) {
      // sail area is power: a reefed or eased boat has less of it, which only costs speed when there is not wind to spare
      const L = ((boat.dims.lwl || 11.8) / 11.8) ** 0.35, kiteK = kite * smooth(85, 115, a)
      target = drive < 0.03 || kn < 0.5 ? 0 : Math.min(this.hullSpeed() * 1.02 * (1 + 0.18 * kiteK), (0.56 * kn * Math.sqrt(drive) + 0.4) * L * (1 + 0.32 * kiteK)) * polar(a)
      if (st.engine) target = Math.max(target, 5.5)
      const h = Math.abs(s.heel)
      target *= 1 - 0.42 * smooth(22, 44, h) // flat is fast: past twenty degrees she drags her rail and her rudder
      if (s.broach) target *= 0.45
      if (!st.engine && a < 30 && drive < 0.05) target = -Math.min(1.2, 0.06 * kn) // head to wind she stops, then gathers sternway
    } else {
      target = this.targetSpeed(a) * drive
      if (st.engine) target = Math.max(target, 5.5)
      target *= 1 - 0.3 * smooth(24, 40, Math.abs(s.heel)) // over on her ear she drags her rail and her rudder
    }
    // hove to: jib aback, main eased, helm lashed to leeward: the jib pushes her bow off, the rudder brings it back, and she sits
    const hove = R && backed && a > 22 && a < 105 && st.mainsheet < 0.42 && (this.opts.lash || sign * st.rudder > 8) && !st.engine
    if (hove && dt) {
      const aim = 55 + 5 * Math.sin(t * 0.33)
      st.heading = (((st.heading + sign * clamp((a - aim) * 0.6, -9, 9) * dt) % 360) + 360) % 360
      target = 1 + 0.2 * Math.sin(t * 0.21)
      s.hoveT = (s.hoveT || 0) + dt
    } else {
      s.hoveT = 0 // (a jib held aback pushes the bow off: the game does that where the jib sheets are worked, sailing.js)
    }
    if (this.opts.keel === false) target *= 0.3
    if (this.opts.maxSpeed != null) target = Math.min(target, this.opts.maxSpeed)
    if (force && st.speed > target) target = st.speed
    s.speed = force ? target : damp(s.speed, target, target > s.speed ? 0.4 : hove || s.broach ? 0.45 : 0.13, dt) // she carries her way through a tack
    // heel: side force grows with apparent wind squared, is worst over-sheeted, spills when eased
    const reefH = R ? reef ** 2.2 : reef // a reef takes the cloth off the top, where it heels her most
    const feather = R ? 0.7 * (1 - smooth(32, 52, a)) : 0 // pinched up, the front of each sail lifts and she stands up: feathering
    const area = (mainUp ? 0.55 * reefH * st.main * (1 - 0.8 * Math.max(mainLuff, feather)) * (1 + 0.5 * mainStall) : 0) + (jibUp && !kiteUp ? 0.45 * st.jib * (1 - 0.8 * Math.max(jibLuff, feather)) * (1 + 0.4 * jibStall) : 0) + (kiteUp ? 0.25 + 0.75 * kite : 0)
    const across = Math.sin(clamp(awaAbs, 0, 180) * D2R) ** 0.8 * (awaAbs > 100 ? 1 - smooth(100, 180, awaAbs) * 0.75 : 1)
    const press = (0.085 * aws * aws * across * area * (12.4 / Math.max(6, boat.dims.loa)) ** 0.3) / 32
    let heelAbs = (R ? 46 * (1 - Math.exp(-press)) : 40 * (1 - Math.exp(-press))) * (this.opts.heel ?? 1)
    if (boat.dims.flat) heelAbs *= 0.12
    if (this.opts.maxHeel != null) heelAbs = Math.min(heelAbs, this.opts.maxHeel)
    // dead before the wind nothing steadies her: she rolls
    const roll = R && a > 155 && dt ? Math.sin(t * 1.25) * (2.5 + 0.35 * kn) * smooth(155, 172, a) * (wing || kite > 0.5 ? 0.55 : 1) * (this.opts.heel ?? 1) : 0
    s.heel = force ? -sign * heelAbs : damp(s.heel, -sign * heelAbs + roll, R ? 2.2 : 1.6, dt) // wind over starboard → port side down
    // weather helm: heeled, the drive is out to leeward of the drag and she wants to luff. The wheel must be held against it.
    let wh = 0
    if (R) {
      const h = Math.abs(s.heel)
      wh = smooth(13, 34, h) * (a < 135 ? 1 : 0.35) * (s.speed > 0.5 ? 1 : 0)
      if (hard && kiteUp && !s.broach && h > 31 && a < 150 && kite > 0.5) { s.broach = true; this._emit('broach') } // pressed flat under the kite: the rudder lets go
      if (s.broach && (h < 19 || a < 45)) s.broach = false
      if (dt && !hove) st.heading = (((st.heading + sign * (s.broach ? 16 : wh ** 1.6 * (hard ? 10 : 3.5)) * dt) % 360) + 360) % 360
    }
    s.mainLuff = force ? mainLuff : damp(s.mainLuff, mainLuff, 5, dt); s.jibLuff = force ? jibLuff : damp(s.jibLuff, jibLuff, 5, dt)

    // write the boat
    st.boom = s.boom; st.heel = s.heel; st.speed = s.speed; st.luff = Math.max(s.mainLuff, s.jibLuff)
    const fillM = clamp(s.boom / 2.5, -1, 1), fillJ = clamp(s.jibA / 3, -1, 1)
    const twistJ = 11 - st.car * 9 + (1 - st.jibsheet) * 9
    Object.assign(boat.vis, {
      mainFill: fillM, jibFill: fillJ, jibAngle: s.jibA,
      mainTwist: 7 + (1 - st.mainsheet) * 15 * (1 - st.vang * 0.6), jibTwist: twistJ,
      mainDepth: 0.1 + 0.03 * smooth(60, 140, a), jibDepth: 0.105 + 0.035 * smooth(50, 130, a),
      mainLuff: s.mainLuff, jibLuff: s.jibLuff, leech: mainStall > 0.4 ? 'stall' : mainUp && a < 135 && mainAoa > MAIN_BEST + 4 && Math.sin(t * 1.9) + Math.sin(t * 3.1 + 1) > 0.1 ? 'top' : 'stream', // 'top': only the top ribbon curls away, on and off
    })
    if (backed) boat.vis.jibFill = -s.jibSide // pressed against the wrong side
    boat.vis.kite = R && st.kite > 0.02 ? { up: clamp(st.kite, 0, 1), fill: kite, side: lee, twa: a, flog: s.broach ? 1 : 1 - kite } : null
    // tell tales: local angle of attack at three heights; more twist (car aft) opens the top first
    const tales = []
    const useful = jibUp && awaAbs < 105
    for (let level = 0; level < 3; level++) {
      const h = level / 2 - 0.5
      const d = jibAoa - JIB_BEST - (-st.car) * h * 13
      const w = !useful ? 'stall' : d < -5.5 ? 'lift' : 'stream', l = !useful ? 'stall' : d > 8 ? 'stall' : 'stream'
      tales.push({ side: 'w', level, flow: backed ? 'stall' : w }, { side: 'l', level, flow: backed ? 'stall' : l })
    }
    boat.telltales = tales

    // read-outs
    const luffing = Math.max(mainLuff, jibLuff), stalled = Math.max(mainStall, jibStall), irons = a < 36
    o.twa = twa; o.awa = awa; o.aws = aws; o.pointOfSail = pointOfSail(a); o.tack = (R ? s.lastSign >= 0 : twa >= 0) ? 'starboard' : 'port' // by the boom's side, as the rules have it
    o.speed = s.speed; o.heel = s.heel; o.luffing = luffing; o.stalled = stalled; o.inIrons = irons
    o.leeway = this.opts.keel === false ? (a < 150 ? 42 : 8) : clamp((a < 100 ? 3 + heelAbs * 0.12 : 1) * (1 + 2.2 * (1 - smooth(0.8, 3.6, s.speed))), 0, 16)
    if (R && this.opts.keel !== false) { // over on her ear the keel lets go; with the main eased she no longer points
      const h = Math.abs(s.heel)
      o.leeway = hove ? 14 : clamp(o.leeway + (a < 120 ? Math.max(0, h - 18) * 0.45 : 0) + (a < 75 ? 5 * mainLuff * (1 - noGo) : 0), 0, 22)
    }
    o.weatherHelm = wh; o.goosewing = wing && wingFill > 0.5; o.kite = kiteUp ? (kite > 0.5 ? 'up' : 'collapsed') : 'down'; o.broach = !!s.broach; o.hoveTo = hove && s.hoveT > 2 && Math.abs(s.speed) < 2.2
    if (this.opts.drift && dt) { // leeway on the track: she slips to leeward of where she points
      const side = Math.max(this.opts.keel === false ? 1.5 : 0, s.speed * Math.tan(o.leeway * D2R)) * 0.5144 * dt * -sign, h = st.heading * D2R
      st.x += Math.cos(h) * side; st.z += Math.sin(h) * side
    }
    o.mainAoa = mainAoa; o.jibAoa = jibAoa
    o.leech = mainStall > 0.4 ? 'stall' : mainUp && a < 135 && mainAoa > MAIN_BEST + 4 ? 'half' : 'stream' // the mainsail's top leech ribbon: flying, flying half the time, curled away
    o.mainTrim = mainLuff > 0.05 ? -mainLuff : mainStall; o.jibTrim = jibLuff > 0.05 ? -jibLuff : jibStall
    o.vmg = s.speed * Math.cos(a * D2R)
    if (crossed) this._emit(crossed)
    for (const [name, v] of [['irons', irons], ['luff', luffing > 0.5 && !irons], ['stall', stalled > 0.5]]) {
      if (v && !s.flags[name]) this._emit(name)
      s.flags[name] = v
    }
  }
}

export function install(world) {
  if (!world.sim) world.sim = new Sim(world)
  return world.sim
}
