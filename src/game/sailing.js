// Free sailing: the primer's own sailing model (world.sim) with a helm, one sheet lever, gusts, shoals and things to hit.
//
//   const s = new Sailing(world, game)
//   s.start({ x, z, heading, wind, speed })      put her there, sails up and drawing
//   s.update(dt, t, input)                        every frame, before the boat's own tick
//   s.lever     0 (sheets flying) … 1 (hard in)   with assist, 0.45–0.75 is "trimmed": the crew match the sails to the wind
//   s.assist    true | false                      off: the lever IS the mainsheet (the jib follows it)
//   s.reef()    0 → 1 → 2 → 0
//   s.heaveTo(on)   [physics] jib left aback, main eased, helm lashed to leeward: she sits fore-reaching at about a knot (tacks first if she must)
//   s.flyKite('hoist' | 'drop' | 'gybe')   [physics] the spinnaker: hoists only with the wind between 90° and 170°; 'gybe' = the pole is being
//                    passed, so the next gybe is a brief collapse and not a long one. (s.kite() is the key: it asks levels first.)
//   s.goosewing(on) [physics] the jib poled out to windward on a run
//   s.air           { from, kn, shadow, gust } where she is (aero.windAt)
//   s.trim      −1 (luffing) … 0 (right) … +1 (stalled): for the trim meter
import { D2R } from '../world/const.js'
import { Aero } from './aero.js'
import { resolve } from './levels.js' // ASSISTS (levels fork)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const wrap360 = (a) => ((a % 360) + 360) % 360
const KN = 0.5144
export const PACE = 1.6

export class Sailing {
  constructor(world, game) {
    this.world = world; this.game = game
    this.lever = 0.6
    // ---- ASSISTS (levels fork): who holds which rope (src/game/levels.js); the runtime sets it with setControls()
    this.ctl = resolve(null, {}); this.jibLever = 0.6; this.hove = false; this.used = {}; this.onUse = null
    this._eye = null; this._spill = 0; this._reefT = 0; this._kiteT = 0; this._said = {}
    // ---- end ASSISTS
    this.trim = 0; this.depth = 99; this.aground = false
    this.base = { from: 0, kn: 12 }; this.want = { from: 0, kn: 12 }
    this.gusts = [] // { kn, t0, secs, x, z, r }
    this.miles = 0
    this._safe = []; this._safeT = 0; this._hitT = 0; this._n = 0
    this._off = world.sim.onEvent((type) => this._event(type))
    // ---- PHYSICS (physics fork): the wind field, and the state of heave-to / goosewing / kite
    this.aero = game.aero = new Aero(game, this)
    this.air = { from: 0, kn: 12, shadow: 0, gust: 0 }
    this._hv = null // { phase: 'tack' | 'sit', dir }
  }
  dispose() { this._off?.(); this.aero.dispose() }
  /** How honest the sea is: sport and acro get the round-ups, the broach and the reversed helm astern. */
  get hard() { return this.ctl.mode === 'sport' || this.ctl.mode === 'acro' }
  get st() { return this.world.boat.state }
  get draught() { return (this.world.boat.dims?.draft || this.world.boat.dims?.draught || 2) + (this.game.cargo?.draught || 0) } // a heavy cargo sets her deeper

  start({ x = 0, z = 0, heading = 0, wind, speed }) {
    const w = this.world
    if (wind) { this.base = { ...wind }; this.want = { ...wind }; w.wind.from = wind.from; w.wind.kn = wind.kn }
    this.gusts.length = 0
    w.sim.on({ autoTrim: false, autoHelm: false, drift: true, real: true, hard: this.hard })
    const twa = w.sim.twaOf(heading)
    w.boat.set({ x, z, heading, main: 1, jib: 1, reef: 0, rudder: 0, engine: false, jibSide: 'auto', kite: 0, mainsheet: w.sim.bestSheet(twa), jibsheet: w.sim.bestSheet(twa, 'jib'), speed: speed ?? w.sim.targetSpeed(Math.abs(twa)) * 0.8 })
    w.boat.moving = true
    this.lever = 0.6; this.aground = false; this._safe.length = 0; this._hitT = 0
    w.boat.state.kite = 0; this._hv = null; this._wing = false; this._kiteWant = null; this._shadowT = 0; this._shadowSaid = false // PHYSICS
    this.hove = false; this._eye = null; this._spill = 0; this._reefT = 0; this._said = {}; this.jibLever = w.boat.state.jibsheet; this.backed = false // ASSISTS (levels fork)
  }

  /** R: one reef in, two, shaken out. null when the reefs are the crew's at this level. */
  reef() { if (this.ctl.assists.reef !== 'manual') { this._notYours('reef'); return null } const st = this.st; st.reef = (Math.round(st.reef) + 1) % 3; this._use('reef'); return st.reef }

  // ================= PHYSICS (physics fork): heave to, the kite, the goosewing, the lee of the land =================
  heaveTo(on = !this._hv) {
    const st = this.st, sim = this.world.sim
    if (!on) { if (this._hv) { this._hv = null; sim.opts.lash = false; if (this.ctl.assists.jib !== 'manual') st.jibSide = 'auto'; this.lever = Math.max(this.lever, 0.6); this.game.say('Skipper', 'Let draw! Sheet in and away.', 3) } return false }
    if (this._hv) return true
    if (st.kite > 0.5) { this.game.say('Skipper', 'Not under the kite. Drop it first.', 3); return false }
    const twa = sim.twaOf(st.heading), a = Math.abs(twa)
    if (a > 100) { this.game.say('Skipper', 'Come up to the wind first, then heave to.', 3.5); return false }
    this._wing = false
    const lee = -(sim._s?.lastSign ?? (twa >= 0 ? 1 : -1)), set = sim._s?.jibSide ?? lee
    if (set !== lee) this._hv = { phase: 'sit' } // the jib is already aback (she was tacked with the sheet made fast)
    else { st.jibSide = lee < 0 ? 'p' : 's'; this._hv = { phase: 'tack', dir: Math.sign(twa) || 1 } } // make the jib sheet fast and tack: it stays where it was, aback
    this.game.say('Skipper', this._hv.phase === 'tack' ? 'Heaving to: tack her, leave the jib.' : 'Hove to: main eased, helm down.', 3.5)
    return true
  }
  flyKite(what) {
    const st = this.st, sim = this.world.sim, a = Math.abs(sim.twaOf(st.heading)), g = this.game
    if (what === 'hoist') {
      if (st.kite > 0.5 && this._kiteWant !== 0) return true
      if (a < 90 || a > 170) { g.say('Skipper', a < 90 ? 'Too close to the wind for a kite. Bear away till it is over your quarter.' : 'Not dead downwind: the main would blanket it. Come up a little.', 4); return false }
      if (this._hv) this.heaveTo(false)
      if (this._wing) this.goosewing(false)
      this._kiteWant = 1; g.say('Foredeck', 'Hoist! Kite going up.', 2.5); this.world.audio?.play('whoosh', { gain: 0.5 })
      return true
    }
    if (what === 'drop') { if (!(st.kite > 0.02)) return false; this._kiteWant = 0; g.say('Foredeck', 'Kite coming down.', 2.5); return true }
    if (what === 'gybe') { if (!(st.kite > 0.5)) return false; if (sim._s) sim._s.poleT = 9; g.say('Foredeck', 'Pole across. Gybe when you like.', 3); return true }
    return false
  }
  goosewing(on = !this._wing) {
    const st = this.st, sim = this.world.sim, twa = sim.twaOf(st.heading)
    if (!on) { if (this._wing) { this._wing = false; if (this.ctl.assists.jib !== 'manual') st.jibSide = 'auto' } return false }
    if (Math.abs(twa) < 150 || st.kite > 0.5) { this.game.say('Skipper', st.kite > 0.5 ? 'The kite is doing that job.' : 'Square away first: wind right aft, then pole the jib out.', 3.5); return false }
    this._wing = true; st.jibSide = (sim._s?.lastSign ?? (twa >= 0 ? 1 : -1)) >= 0 ? 's' : 'p' // out on the windward side, opposite the boom
    this.game.say('Foredeck', 'Jib poled out. Goosewinged: steer her steady.', 3.5)
    return true
  }
  _real(dt, t, twa) {
    const st = this.st, sim = this.world.sim, o = sim.out, g = this.game, a = Math.abs(twa), aids = this.ctl.aids, lee = -(sim._s?.lastSign ?? (twa >= 0 ? 1 : -1))
    sim.opts.hard = this.hard
    sim.opts.maxHeel = aids.noKnockdown ? 30 : null
    // the kite goes up and comes down in a few seconds, and the jib is rolled away behind it
    if (this._kiteWant != null) { st.kite = clamp((st.kite || 0) + (this._kiteWant ? 1 : -1) * dt / 2.5, 0, 1); st.jib = damp(st.jib, this._kiteWant ? 0 : 1, 2.5, dt); if (st.kite === this._kiteWant) { st.jib = this._kiteWant ? 0 : 1; this._kiteWant = null } }
    if (st.kite > 0.5) {
      const now = o.kite
      if (now === 'collapsed' && this._kiteWas === 'up' && !o.broach) g.say('Foredeck', a < 95 ? 'Kite collapsing! Too high: bear away.' : a > 168 ? 'By the lee! The kite has no wind: come up.' : 'Kite collapsed. Steady her and it will fill.', 4)
      this._kiteWas = now
    } else this._kiteWas = 'down'
    // hove to
    const h = this._hv
    if (h) {
      sim.opts.lash = h.phase === 'sit'
      if (h.phase === 'tack') { // helm down, through the wind, the jib left where it was
        st.heading = wrap360(st.heading + h.dir * Math.max(9, 16 - a * 0.1) * dt)
        if (Math.sign(twa) === -h.dir && a > 32) h.phase = 'sit'
      } else {
        this.lever = damp(this.lever, 0.1, 2, dt)
        if (Math.abs(st.rudder) > 12 || a > 112 || (sim._s && sim._s.jibSide === lee && a > 12)) this.heaveTo(false) // the helm put over, or the jib no longer aback: she sails again
      }
    } else sim.opts.lash = false
    // goosewinged: wander more than ten degrees and the jib collapses; gybe and it is behind the main again
    if (this._wing) {
      if (st.jibSide === 'auto' || a < 140) { this.goosewing(false); if (a < 140) g.say('Foredeck', 'Jib is aback: pole in.', 3) }
      else if (sim._s && sim._s.jibSide === lee) { this.goosewing(false); g.say('Skipper', 'She gybed: the jib is behind the main again.', 3.5) }
      else if (!o.goosewing && this._wingWas) g.say('Foredeck', 'Jib collapsing: dead downwind, steady!', 3)
      this._wingWas = o.goosewing
    }
    if (o.broach && !this._broached) { g.bump?.('broach', { hard: true }); g.say('Skipper', 'Broach! Ease the main, let the kite fly, bear away!', 5); this.world.audio?.play('crack', { gain: 0.8 }) }
    this._broached = o.broach
    // the lee of the land: said once, the first time she sails into it
    if (this.air.shadow > 0.55) { this._shadowT += dt; if (this._shadowT > 2.5 && !this._shadowSaid && (g.t || 0) > 15) { this._shadowSaid = true; g.say('Skipper', 'Wind shadow: the island has taken our wind. Keep clear of its lee.', 5.5); g.flag && typeof g.flag === 'object' && (g.flag.shadow = true) } }
    else { this._shadowT = 0; /* said once a session: a lesson, not a nag */ }
  }
  // ================= end PHYSICS =================

  // ================= ASSISTS (levels fork) =================
  get assist() { return this.ctl.assists.mainsheet === 'auto' } // the old name: "the crew have the mainsheet"
  set assist(v) { /* decided by level and mode now: game.setLevel() */ }
  setControls(ctl) {
    const was = this.ctl; this.ctl = ctl
    if (was.assists.jib === 'manual' && ctl.assists.jib !== 'manual') this.st.jibSide = 'auto'
    if (ctl.assists.reef !== 'manual') this.hove = false
    this.jibLever = this.st.jibsheet; this._reefT = 0
  }
  _use(k) { if (!this.used[k]) this.used[k] = true; this.onUse?.(k) }
  _notYours(k) { // a key for a rope the crew still hold: say whose job it is, not too often
    const now = this.game.t || 0
    if (now - (this._said[k] ?? -99) < 25 && now >= (this._said[k] ?? 0)) return
    this._said[k] = now
    const who = { mainsheet: 'The Skipper has the mainsheet', reef: 'The crew call the reefs', jib: 'Finn has the jib sheets', kite: 'The foredeck is Finn\'s' }[k]
    this.game.toast(who + ' at this level. The menu (P, Settings) hands it to you.')
  }
  /** H: heave to and lie quiet (level `reef` and up). Uses the physics model's own if it is there. */
  heave() {
    const g = this.game
    if (this.ctl.assists.reef !== 'manual') return this._notYours('reef')
    this._use('heave')
    if (typeof g.heaveTo === 'function') return g.heaveTo() // the physics model's own: no argument = the other way
    this.hove = !this.hove
    g.toast(this.hove ? 'Hove to: jib aback, main eased, she lies quiet. H again to sail on.' : 'Let draw: sailing again.')
    return this.hove
  }
  /** K / G: hoist or drop the spinnaker, gybe the pole (level `foredeck`). The spinnaker itself is the physics model's. */
  kite(cmd = 'toggle') {
    const g = this.game
    if (this.ctl.assists.kite !== 'manual') return this._notYours('kite')
    if (typeof g.kite !== 'function') return g.toast('No spinnaker in the locker on this passage.')
    this._use('kite')
    return g.kite(cmd === 'gybe' ? 'gybe' : g.boat.kite && g.boat.kite !== 'down' ? 'drop' : 'hoist')
  }
  /** The sheets this frame: by the player's hand where the level gives them, else by a crew who are good, a touch soft and a beat late. */
  _hands(dt, input, pad, twa, brake) {
    const sim = this.world.sim, st = this.st, o = sim.out, A = this.ctl.assists, aids = this.ctl.aids, g = this.game
    const pull = (input?.sheet || 0) + (pad?.sheet || 0)
    // the crew trim to the wind they saw a moment ago
    this._eye = this._eye == null ? twa : this._eye + wrap180(twa - this._eye) * (1 - Math.exp(-dt / 0.8))
    const seen = this._eye, heel = Math.abs(o.heel || 0)
    let main, jib
    if (A.mainsheet === 'manual') {
      if (pull) { this.lever = clamp(this.lever + pull * 0.55 * dt, 0, 1); this._use('mainsheet') }
      main = this.lever
    } else {
      if (pull) this._notYours('mainsheet')
      main = sim.bestSheet(seen) * 0.94
      this.lever = st.mainsheet // so that taking it over starts from where the crew had it
    }
    // gusts: in Cruise the crew ease whoever holds the sheet, and she is never knocked flat; in Sport a crew holding the
    // main ease a little and late (the rest is the helm's: feather her), and a hand-held main is all yours
    const cap = aids.gustEase ? 1 : A.mainsheet === 'auto' && this.ctl.mode !== 'acro' ? 0.35 : 0
    const want = cap ? clamp((heel - (aids.gustEase ? 20 : 23)) / 8, 0, 1) * cap : 0
    this._spill = aids.noKnockdown && heel > 29 ? 1 : damp(this._spill, want, want > this._spill ? (aids.gustEase ? 3 : 1.2) : 0.7, dt)
    if (this._spill > 0.01) main *= 1 - 0.65 * this._spill
    if (this._spill > 0.5 && aids.gustEase && A.mainsheet === 'manual' && !this._said.ease) { this._said.ease = 1; g.toast('Cruise: the crew eased the main for you in that gust.') }
    // the jib
    const jp = input?.jibP || pad?.jibP, js = input?.jibS || pad?.jibS
    if (A.jib === 'manual') {
      // two sheets, as on the boat: Q hauls the port one, E the starboard one, both together ease.
      // The leeward sheet trims her; the windward one holds the jib aback, which pushes the bow off the wind.
      const lee = -(sim._s?.lastSign ?? (twa >= 0 ? 1 : -1)) // −1 = port: the sim's own convention (wind on the starboard side, jib to port)
      if (st.jibSide === 'auto') { st.jibSide = lee < 0 ? 'p' : 's'; this.jibLever = st.jibsheet }
      if (jp && js) this.jibLever = clamp(this.jibLever - 0.8 * dt, 0, 1)
      else if (jp || js) {
        const side = jp ? 'p' : 's'
        if (st.jibSide !== side) { st.jibSide = side; this.jibLever = Math.min(this.jibLever, 0.35) } // let fly, and across
        this.jibLever = clamp(this.jibLever + 0.7 * dt, 0, 1)
      }
      if (jp || js) this._use('jib')
      jib = this.jibLever
      const sideN = st.jibSide === 'p' ? -1 : 1
      this.backed = sideN !== lee && Math.abs(twa) < 75
      if (this.backed && this.world.wind.kn > 2 && !this._hv) { // (PHYSICS: hove to, the sim holds her) // aback: the bow is pushed away from the side the jib is on, and she slows
        st.heading = wrap360(st.heading - sideN * (4 + 9 * jib) * clamp(1.4 - Math.abs(st.speed) / 5, 0.25, 1) * dt)
        if (sim._s && Math.abs(st.speed) > 1.2) sim._s.speed *= Math.exp(-0.25 * dt)
      }
    } else {
      if (jp || js) this._notYours('jib')
      if (st.jibSide !== 'auto' && !this._hv && !this._wing) st.jibSide = 'auto' // (PHYSICS: hove to or goosewinged the crew hold it to windward)
      this.backed = false
      jib = sim.bestSheet(seen, 'jib') * 0.94 * (1 - 0.4 * this._spill * (aids.noKnockdown ? 1 : 0))
      this.jibLever = st.jibsheet
    }
    if (brake) { main = 0; if (A.jib !== 'manual' || !this.backed) jib = 0 }
    return [main, jib]
  }
  /** Reefs and the kite while the crew hold them: called early enough, never at once. */
  _crew(dt) {
    const st = this.st, A = this.ctl.assists, g = this.game, kn = this.world.wind.kn
    if (A.reef === 'auto') {
      const cur = Math.round(st.reef), want = kn > 24.5 ? 2 : kn > 18.5 ? Math.max(1, kn > 21.5 ? cur : 1) : kn < 15.5 ? 0 : Math.min(cur, 1)
      if (want !== cur) {
        this._reefT += dt
        if (this._reefT > (want > cur ? 3 : 9)) {
          this._reefT = 0; st.reef = cur + Math.sign(want - cur)
          this.world.audio?.play('flog'); g.say('Skipper', st.reef > cur ? (st.reef > 1 ? 'Second reef going in.' : 'Breezing up: we are putting a reef in.') : 'Easing off: shaking a reef out.', 3)
        }
      } else this._reefT = 0
    }
    if (A.kite === 'auto' && typeof g.kite === 'function' && (g.quest?.kite || g.quest?.assists?.kite === 'auto')) {
      const a = Math.abs(g.boat.twa), up = g.boat.kite && g.boat.kite !== 'down', want = up ? a > 108 && kn < 19 : a > 128 && kn < 16.5
      if (want !== !!up) { this._kiteT += dt; if (this._kiteT > 4) { this._kiteT = 0; g.kite(want ? 'hoist' : 'drop') } } else this._kiteT = 0
    }
  }
  /** Shoal water ahead: a warning, and in Cruise a gentle hand on the wheel toward the deeper side. */
  _shoal(dt, L) {
    const aids = this.ctl.aids, st = this.st, g = this.game, map = g.map
    if (!aids.shoalWarn || this.aground || Math.abs(st.speed) < 2) return
    const look = (deg, d) => { const a = (st.heading + deg) * D2R; return map.depthAt(st.x + Math.sin(a) * d, st.z - Math.cos(a) * d) }
    const lim = this.draught + 1.2, far = L * 5.5
    const ahead = Math.min(look(0, far), look(0, far * 0.55))
    this.shoalAhead = ahead < lim && this.depth > this.draught
    if (!this.shoalAhead) return
    const now = g.t || 0
    if (!(now - this._shoalSaid < 14 && now >= this._shoalSaid)) { this._shoalSaid = now; g.say('Lookout', 'Shoal ahead! Pale water on the bow: turn away.', 3.5) }
    const m = g._marker?.target // coming alongside where she is bound is not a mistake
    if (!aids.shoalAvoid || Math.abs(st.rudder) > 9 || (m && Math.hypot(m.x - st.x, m.z - st.z) < 150)) return
    const l = Math.min(look(-40, far), look(-40, far * 0.55)), r = Math.min(look(40, far), look(40, far * 0.55))
    if (Math.max(l, r) > ahead) st.heading = wrap360(st.heading + (r >= l ? 1 : -1) * 7 * dt)
  }
  // ================= end ASSISTS =================

  /** The wind where the boat is, this frame: the base wind easing to where a shift is taking it, plus gusts and squalls. */
  _wind(dt, t) {
    const w = this.world.wind, b = this.base, want = this.want
    const gap = wrap180(want.from - b.from), rate = (want.rate || 4) * dt // degrees a second: a shift comes round over the seconds asked for
    b.from = wrap360(b.from + clamp(gap, -rate, rate))
    b.kn = damp(b.kn, want.kn, 0.3, dt)
    // PHYSICS: the wind is a field (aero.js): swing and breath, gusts and lulls, squalls, and the lee of the land
    const st = this.st
    for (let i = this.gusts.length - 1; i >= 0; i--) { const g = this.gusts[i]; if ((t - g.t0) / g.secs >= 1) { this.gusts.splice(i, 1); g.patch?.remove?.() } }
    const air = (this.air = this.aero.windAt(st.x, st.z, t)), from = air.from, kn = air.kn
    w.from = wrap360(from); w.kn = Math.max(0, kn)
  }

  update(dt, t, input) {
    if (!dt) return
    const w = this.world, sim = w.sim, st = this.st, o = sim.out
    this._wind(dt, t)
    // the sheet lever
    const pad = input?.pad?.()
    // ASSISTS (levels fork): hove to (H) is the brake held for you; the helm put over lets her draw again
    if (this.hove && (Math.abs(st.rudder) > 12 || this.ctl.assists.reef !== 'manual')) { this.hove = false; this.game.toast('Let draw: sailing again.') }
    const brake = input?.brake || pad?.brake || this.hove
    const twa = sim.twaOf(st.heading)
    const [main, jib] = this._hands(dt, input, pad, twa, brake) // ASSISTS (levels fork)
    this._crew(dt)
    this._real(dt, t, twa) // PHYSICS: kite, heave-to, goosewing, wind shadow
    st.mainsheet = damp(st.mainsheet, this._hv?.phase === 'sit' ? Math.min(main, 0.12) : main, brake ? 6 : 3.5, dt); st.jibsheet = damp(st.jibsheet, jib, brake ? 6 : 3.5, dt)
    if (brake && sim._s) sim._s.speed *= Math.exp(-0.7 * dt) // sheets flying and the helm sawing: she loses her way in a few lengths
    // PHYSICS: over-pressed she rounds up by herself unless the helm fights it: weather helm, now in the sim (out.weatherHelm)
    // in irons: stopped head to wind. The helm alone will not get her out, so the crew back the jib:
    // hold the helm either way and she falls off that way; do nothing and she falls off slowly by herself.
    if (!brake && Math.abs(twa) < 34 && Math.abs(st.speed) < 1) {
      this._irons = (this._irons || 0) + dt
      const help = this.ctl.aids.ironsHelp // ASSISTS (levels fork): with the jib in your own hands (or in Acro) nobody backs it for you: Q or E does
      const astern = this.hard && st.speed < -0.1 ? -1 : 1 // PHYSICS: going astern on an honest sea the helm is reversed: the bow goes the other way
      const side = help && Math.abs(st.rudder) > 4 ? astern * Math.sign(st.rudder) : this._irons > (help ? 3 : 9) ? -Math.sign(twa || 1) : 0
      if (side) st.heading = wrap360(st.heading + side * (help && Math.abs(st.rudder) > 4 ? 11 : help ? 5 : 2.5) * dt)
      if (this._irons > 1.2 && !this._ironsSaid) { this._ironsSaid = true; this.game.say('Skipper', help ? 'In irons! Hold A or D: we will back the jib.' : 'In irons! Back the jib: hold Q or E, the sheet on the side the wind is.', 6) }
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
    this._shoal(dt, L) // ASSISTS (levels fork)
    this._hitT -= dt
    // things in the way
    for (const hd of this.game.handles) {
      const r = hd.thing.radius
      if (!r || hd.thing.solid === false || !hd.alive) continue
      // a long hull is a long shape (thing.hull), not a circle as wide as she is long: you can pass close along a ship's side
      let cx = hd.x, cz = hd.z, rr = r
      const hl = hd.thing.hull
      if (hl) {
        const a = (hd.heading || 0) * D2R, fx = Math.sin(a), fz = -Math.cos(a), half = Math.max(0, hl.len / 2 - hl.beam / 2)
        const al = clamp((st.x - hd.x) * fx + (st.z - hd.z) * fz, -half, half)
        cx = hd.x + fx * al; cz = hd.z + fz * al; rr = hl.beam / 2
      }
      const dx = st.x - cx, dz = st.z - cz, dist = Math.hypot(dx, dz), min = rr + L * 0.3
      if (dist < min) {
        const n = dist > 0.01 ? 1 / dist : 0
        st.x = cx + dx * n * min; st.z = cz + dz * n * min // pushed off, never through
        // one knock per meeting: a buoy is a nudge, a ship is one crunch and then she slides along and off the hull
        const small = hd.thing.kind === 'mark', big = r > 8, last = (this._hitBy ||= new WeakMap()).get(hd) ?? -99, now = this.game.t || 0
        if (this._hitT <= 0 && (now < last || now - last > (small ? 8 : big ? 14 : 4))) {
          this._hitBy.set(hd, now); this._hitT = 1.2
          st.speed *= small ? 0.8 : 0.35; sim._s && (sim._s.speed = st.speed)
          this.game.bump('hit', { hard: !small && st.speed > 1.5, handle: hd })
        }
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
      // ASSISTS (levels fork): a hand-held main left out slams across; a crew-held one only when it blows hard and she is unreefed; in Cruise a preventer holds the boom
      const kn = this.world.wind.kn, byHand = this.ctl.assists.mainsheet === 'manual'
      const crash = !this.ctl.aids.preventer && (byHand ? st.mainsheet < 0.6 && kn > 9 : kn > 21 && st.reef < 1)
      if (crash) {
        st.speed *= 0.5; if (this.world.sim._s) this.world.sim._s.speed = st.speed // the boom slams across and she staggers
        g.bump('crash gybe', { hard: true }); g.say('Skipper', byHand ? 'Crash gybe! Main in before you gybe.' : this.ctl.assists.reef === 'manual' ? 'Crash gybe! Reef first: R.' : 'Crash gybe! Too much wind to gybe: tack round instead.', 4)
      } else g.say('Helm', 'Gybe-ho!', 2.2)
    }
    if (type === 'irons') { const now = g.t || 0; const dI = now - this._lastIronsToast; if (!(dI >= 0 && dI < 45)) { this._lastIronsToast = now; g.toast('In irons: head to wind. Steer off until the sails fill.') } }
  }
}

export { clamp, damp, wrap180, wrap360, KN }
