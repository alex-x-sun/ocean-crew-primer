// Other vessels that keep the rules a new sailor has to learn, and the ghost of the player's best run.
//
//   const v = game.fleet.add({ kind: 'yacht' | 'dinghy' | 'ferry' | 'ship' | 'fishing', name, x, z, heading,
//                              route: [place id | {x,z}, …], loop, course: degrees, behaviour: 'rules' | 'race' | 'passive',
//                              speed: knots (power), skill: 0.7…1.05 (sail), hull, sail, stripe })
//   v.h is the game handle (v.h.x, v.h.z, v.h.heading, v.h.speed); v.remove()
//   game.fleet.encounters   → [{ other, name, kind, rule, youAre: 'give-way' | 'stand-on', cpa, dist, minDist, tcpa,
//                                hailed, forced, contact, resolved, clean }]   newest last; live ones have resolved === false
//   game.fleet.active       → the live encounter nearest in time, or null
//   game.fleet.quiet = true   no teaching toasts (hails are still called)
//
// The rules, as the handbook gives them:
//   overtaking          the overtaking vessel keeps clear, whatever she is
//   lane / fishing      a ship in the lane cannot leave it and a boat with gear out cannot manoeuvre: everyone else keeps clear
//   power-sail          power gives way to sail
//   port-starboard      two sailing boats on opposite tacks: the one with the wind on her port side keeps clear
//   windward-leeward    two sailing boats on the same tack: the windward one keeps clear
// A give-way vessel alters early and by a lot, so the other can see what she means; a stand-on vessel holds her course and speed,
// hails if she is being stood into, and at the last moment does whatever avoids the collision.
import { D2R } from '../world/const.js'
import { PACE, wrap180, wrap360, clamp } from './sailing.js'

const KN = 0.5144
const brg = (ax, az, bx, bz) => wrap360(Math.atan2(bx - ax, -(bz - az)) / D2R)
export const RULE_TEXT = {
  overtaking: 'The overtaking boat keeps clear.',
  lane: 'A ship in the lane cannot get out of your way: keep clear of her.',
  fishing: 'A boat with her gear out cannot manoeuvre: keep clear of her.',
  'power-sail': 'Power gives way to sail.',
  'port-starboard': 'Port tack gives way to starboard tack.',
  'windward-leeward': 'On the same tack, the windward boat keeps clear.',
  crossing: 'Under power, the one who has the other on her starboard side gives way.',
}
const HAIL = { 'port-starboard': 'Starboard!', 'windward-leeward': 'Windward boat, keep clear!', overtaking: 'Overtaking boat, keep clear!', fishing: 'Mind my gear! Pass well clear!' }

/** Closest point of approach of two movers { x, z, heading, v (m/s) }: { tcpa (s, may be < 0), cpa (m), dist (m) }. */
export function approach(a, b) {
  const rx = b.x - a.x, rz = b.z - a.z
  const vx = Math.sin(b.heading * D2R) * b.v - Math.sin(a.heading * D2R) * a.v, vz = -Math.cos(b.heading * D2R) * b.v + Math.cos(a.heading * D2R) * a.v
  const v2 = vx * vx + vz * vz, dist = Math.hypot(rx, rz)
  const tcpa = v2 < 1e-4 ? 0 : -(rx * vx + rz * vz) / v2
  const t = Math.max(0, tcpa)
  return { tcpa, cpa: Math.hypot(rx + vx * t, rz + vz * t), dist }
}
/** Which of two vessels keeps clear. Each: { x, z, heading, v, sail, tack, constrained, fishing }. → { give: a | b, rule } */
export function whoGivesWay(a, b, windFrom) {
  const over = (p, q) => Math.abs(wrap180(brg(q.x, q.z, p.x, p.z) - q.heading)) > 112.5 && p.v > q.v + 0.15 && Math.abs(wrap180(p.heading - q.heading)) < 80
  if (over(a, b)) return { give: a, rule: 'overtaking' }
  if (over(b, a)) return { give: b, rule: 'overtaking' }
  if (!!a.constrained !== !!b.constrained) return { give: a.constrained ? b : a, rule: 'lane' }
  if (!!a.fishing !== !!b.fishing) return { give: a.fishing ? b : a, rule: 'fishing' }
  if (!!a.sail !== !!b.sail) return { give: a.sail ? b : a, rule: 'power-sail' }
  if (a.sail) {
    if (a.tack !== b.tack) return { give: a.tack === 'port' ? a : b, rule: 'port-starboard' }
    const ux = Math.sin(windFrom * D2R), uz = -Math.cos(windFrom * D2R) // towards where the wind comes from
    return { give: a.x * ux + a.z * uz > b.x * ux + b.z * uz ? a : b, rule: 'windward-leeward' }
  }
  const rel = wrap180(brg(a.x, a.z, b.x, b.z) - a.heading) // b seen from a
  return { give: rel > 0 && rel < 112.5 ? a : b, rule: 'crossing' }
}

export function createFleet(game) {
  const { world, map } = game
  const list = []
  const fleet = { list, encounters: [], quiet: false, get active() { let best = null; for (const e of fleet.encounters) if (!e.resolved && (!best || e.tcpa < best.tcpa)) best = e; return best } }
  const windAt = (x, z) => game.aero?.windAt?.(x, z, game.t) || game.windAt?.(x, z, game.t) || world.wind
  const inLane = (x, z) => (map.lanes || []).some((l) => Math.abs(x - l.a.x) < l.width / 2 && z > Math.min(l.a.z, l.b.z) && z < Math.max(l.a.z, l.b.z))
  const pt = (p) => (typeof p === 'string' ? map.places[p] : p)
  const half = map.size / 2 - 60
  const clear = (x, z, hd, min, far = 110) => {
    const s = Math.sin(hd * D2R), c = Math.cos(hd * D2R)
    for (const d of [25, 55, far]) { const px = x + s * d, pz = z - c * d; if (Math.abs(px) > half || Math.abs(pz) > half || map.depthAt(px, pz) < min) return false }
    return true
  }

  fleet.add = (o = {}) => {
    const T = game.things, kind = o.kind || 'yacht'
    const thing = kind === 'ferry' ? T.ferry({ name: o.name }) : kind === 'ship' ? T.ship({ name: o.name, hull: o.hull }) : kind === 'fishing' ? T.fishingBoat({ net: o.net ?? 90, hull: o.hull })
      : T.rival({ name: o.name, hull: o.hull, sail: o.sail, stripe: o.stripe })
    if (kind === 'dinghy') { thing.group.scale.setScalar(0.5); thing.radius = 2.6 }
    if (o.name) thing.name = o.name
    const route = (o.route || []).map(pt).filter(Boolean)
    const at = o.x != null ? o : route[0] || { x: 0, z: 0 }
    const first = route.length > 1 && o.x == null ? 1 : 0
    const heading = o.heading ?? o.course ?? (route[first] ? brg(at.x, at.z, route[first].x, route[first].z) : 0)
    const h = game.spawn(thing, { x: at.x, z: at.z, heading, speed: 0 })
    const sail = kind === 'yacht' || kind === 'dinghy'
    const v = { h, thing, kind, name: thing.name || kind, sail, behaviour: o.behaviour || 'rules', route, wp: first, loop: o.loop ?? route.length > 2, course: o.course ?? (route.length ? null : heading),
      cruise: o.speed ?? (kind === 'ship' ? 14 : kind === 'ferry' ? 11 : kind === 'fishing' ? 3.5 : 0), skill: o.skill ?? (kind === 'dinghy' ? 0.62 : 0.9), rate: kind === 'ship' ? 1.5 : kind === 'ferry' ? 5 : kind === 'fishing' ? 4 : 16,
      minDepth: kind === 'ship' ? 9 : kind === 'ferry' ? 5 : 3.2, radius: thing.radius || 5, tack: 1, tackT: 8, avoid: null, enc: null, cool: 0, arrived: false, fishing: kind === 'fishing' && (o.net ?? 90) > 0, constrained: false,
      remove() { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); if (v.enc) close(v, v.enc); h.remove() } }
    thing.heading = heading
    if (sail) { const twa = wrap180(windAt(h.x, h.z).from - heading); v.tack = twa >= 0 ? 1 : -1; thing.tack = v.tack > 0 ? 'starboard' : 'port'; h.speed = world.sim.targetSpeed(Math.abs(twa)) * v.skill * PACE } else h.speed = v.cruise
    list.push(v)
    return v
  }
  /** Watch a vessel some other code sails (a race rival, a ferry on a path): encounters and hails, no steering. */
  fleet.adopt = (h, o = {}) => {
    const th = h.thing, sail = th.kind === 'rival'
    const v = { h, thing: th, kind: th.kind === 'rival' ? 'yacht' : th.kind, name: th.name || th.kind, sail, behaviour: 'passive', route: [], wp: 0, radius: th.radius || 5, tack: 1, enc: null, cool: 0, fishing: th.kind === 'fishing' && th.net > 0, constrained: false, ...o,
      remove() { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1) } }
    list.push(v)
    return v
  }
  fleet.reset = () => { list.length = 0; fleet.encounters.length = 0; fleet.quiet = false }

  const mover = (v) => ({ x: v.h.x, z: v.h.z, heading: v.h.heading, v: v.h.speed * KN, sail: v.sail, tack: v.sail ? v.thing.tack : null, constrained: v.constrained, fishing: v.fishing, r: v.radius })
  const P = { x: 0, z: 0, heading: 0, v: 0, sail: true, tack: 'starboard', r: 5, player: true }

  // the heading a give-way vessel takes: the one that opens the distance most, by choice passing astern of the other
  function dodge(v, me, other, wind) {
    let best = null, score = -1e9
    const cands = [-75, -55, -35, 35, 55, 75]
    for (const dh of cands) {
      const hd = wrap360(me.heading + dh)
      if (v.sail && Math.abs(wrap180(wind.from - hd)) < 42) continue
      if (!clear(me.x, me.z, hd, v.minDepth, 80)) continue
      const m2 = { ...me, heading: hd }, ap = approach(m2, other), t = clamp(ap.tcpa, 0, 60)
      // where I am at the closest moment, seen from the other: behind her is the seamanlike side
      const mx = me.x + Math.sin(hd * D2R) * me.v * t - (other.x + Math.sin(other.heading * D2R) * other.v * t), mz = me.z - Math.cos(hd * D2R) * me.v * t - (other.z - Math.cos(other.heading * D2R) * other.v * t)
      const astern = mx * Math.sin(other.heading * D2R) - mz * Math.cos(other.heading * D2R) < 0
      const s = Math.min(ap.cpa, 140) + (astern ? 50 : 0) - Math.abs(dh) * 0.25
      if (s > score) { score = s; best = hd }
    }
    return best
  }

  function open(v, me, ap, r, wind) {
    const mine = r.give === me // the AI keeps clear
    const e = { other: v, name: v.name, kind: v.kind, rule: r.rule, text: RULE_TEXT[r.rule], youAre: mine ? 'stand-on' : 'give-way', cpa: ap.cpa, tcpa: ap.tcpa, dist: ap.dist, minDist: ap.dist, t0: game.t,
      heading0: P.heading, hailed: false, forced: false, contact: false, resolved: false, clean: null, held: true }
    v.enc = e
    fleet.encounters.push(e); if (fleet.encounters.length > 24) fleet.encounters.shift()
    if (mine && v.behaviour !== 'passive') {
      const hd = dodge(v, me, P, wind)
      if (hd != null) { v.avoid = { heading: hd, t: 0 }; e.shown = wrap180(hd - me.heading) }
      if (!fleet.quiet) game.toast(`${cap(v.name)} gives way: ${r.rule === 'power-sail' ? 'power to sail' : r.rule === 'port-starboard' ? 'she is on port tack' : r.rule === 'windward-leeward' ? 'she is the windward boat' : 'she is overtaking'}. Hold your course.`)
    } else if (!fleet.quiet) game.toast(`${cap(v.name)}: you keep clear. ${RULE_TEXT[r.rule]}`)
    game.ui?.set({ encounter: { name: e.name, rule: e.rule, youAre: e.youAre } })
  }
  function close(v, e) {
    e.resolved = true; v.enc = null; v.avoid = null; v.cool = 14
    e.clean = !e.contact && (e.youAre === 'give-way' ? !e.hailed && !e.forced : true)
    if (!fleet.quiet && game.running) {
      if (e.contact) game.toast('Contact. ' + e.text)
      else if (e.youAre === 'give-way') game.toast(e.clean ? `Kept clear of ${e.name}. ${e.text}` : `${cap(e.name)} had to avoid you. ${e.text}`)
      else game.toast(e.held ? `You stood on and ${e.name} kept clear.` : `${cap(e.name)} kept clear. Next time hold your course: she is counting on it.`)
    }
    game.ui?.set({ encounter: null })
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

  function meet(v, dt, wind) { // this vessel and the player
    const me = mover(v), ap = approach(me, P), reach = v.radius + P.r
    let e = v.enc
    v.cool -= dt
    if (!e) {
      if (v.cool > 0 || ap.dist > 340 + reach || ap.tcpa <= 0 || ap.tcpa > 55 || ap.cpa > 50 + reach || P.v < 0.4 && me.v < 0.4) return
      open(v, me, ap, whoGivesWay(me, P, wind.from), wind); e = v.enc
    }
    e.dist = ap.dist; e.tcpa = ap.tcpa; if (ap.tcpa > 0) e.cpa = ap.cpa
    e.minDist = Math.min(e.minDist, ap.dist)
    if (Math.abs(wrap180(P.heading - e.heading0)) > 30) e.held = false
    const gap = ap.cpa - reach
    if (e.youAre === 'give-way') { // the AI stands on; she hails if stood into, and dodges only at the last
      if (!e.hailed && ap.tcpa > 0 && ap.tcpa < 15 && gap < 16) {
        e.hailed = true
        if (e.rule === 'lane' || v.kind === 'ship' || v.kind === 'ferry') { for (let i = 0; i < 5; i++) game.after(i * 0.55, () => world.audio?.horn?.('short', 0.9)); game.say('Bow', 'Five short blasts: she is in doubt about what we mean to do. Keep clear!', 5) }
        else game.say(cap(v.name), HAIL[e.rule] || 'Keep clear!', 3.5)
      }
      if (!e.forced && v.behaviour !== 'passive' && !v.constrained && ap.tcpa > 0 && ap.tcpa < 5.5 && gap < 7) {
        const hd = dodge(v, me, P, wind)
        if (hd != null) { e.forced = true; v.avoid = { heading: hd, t: 0 } }
      }
    } else if (v.avoid && v.behaviour !== 'passive') { // the AI keeps clear: if what she did is not enough any more, she does more
      v.avoid.t += dt
      if (e.rule === 'overtaking') { // once she is well out to one side she runs parallel, and stays there until she is past and clear
        const dx = me.x - P.x, dz = me.z - P.z, ph = P.heading * D2R
        if (Math.abs(dx * Math.cos(ph) + dz * Math.sin(ph)) > 38 + reach) { v.avoid.heading = P.heading; v.avoid.t = -1e9 }
      }
      if (v.avoid.t > 3 && ap.tcpa > 0 && gap < 25) { const hd = dodge(v, { ...me, heading: v.avoid.heading }, P, wind); if (hd != null) v.avoid = { heading: hd, t: 0 } }
    }
    if (e.rule === 'overtaking' && e.youAre === 'stand-on') { // not over until she is ahead and clear
      const ph = P.heading * D2R, along = (me.x - P.x) * Math.sin(ph) - (me.z - P.z) * Math.cos(ph)
      if (along > 40 + reach || ap.dist > 420 + reach || me.v < P.v - 0.2 && ap.dist > 150) close(v, e)
    } else if ((ap.tcpa <= 0 && ap.dist > 45 + reach) || ap.dist > 420 + reach || (game.t - e.t0 > 25 && ap.cpa > 90 + reach)) close(v, e)
  }

  function sailIt(v, dt, t, others) {
    const h = v.h, wind = windAt(h.x, h.z)
    if (v.behaviour === 'passive') { if (v.sail) v.thing.tack = v.thing.tack || 'starboard'; return wind }
    v.constrained = v.kind === 'ship' || (v.kind === 'ferry' && inLane(h.x, h.z))
    // where she wants to go
    let want = v.course ?? h.heading
    const w = v.route[v.wp]
    if (w) {
      if (Math.hypot(w.x - h.x, w.z - h.z) < v.radius + 28) {
        if (v.wp + 1 < v.route.length) v.wp++
        else if (v.loop) v.wp = 0
        else v.arrived = true
      }
      const g = v.route[v.wp]; want = brg(h.x, h.z, g.x, g.z)
    }
    let speed = v.cruise
    if (v.sail) {
      v.tackT += dt
      const off = wrap180(want - wind.from)
      if (Math.abs(off) < 44) { // to windward: close-hauled, a tack at the layline
        if (off * v.tack > 36 && v.tackT > 12) { v.tack = -v.tack; v.tackT = 0 }
        want = wrap360(wind.from - v.tack * 46)
        if (!clear(h.x, h.z, want, v.minDepth) && v.tackT > 4) { v.tack = -v.tack; v.tackT = 0; want = wrap360(wind.from - v.tack * 46) }
      }
    }
    if (v.avoid) want = v.avoid.heading
    // other fleet vessels, close: the one the rules name alters for a few seconds
    if (!v.avoid && !v.constrained) for (const o of others) {
      if (o === v) continue
      const d = Math.hypot(o.h.x - h.x, o.h.z - h.z); if (d > 150 + o.radius) continue
      const me = mover(v), ot = mover(o), ap = approach(me, ot)
      if (ap.tcpa <= 0 || ap.tcpa > 22 || ap.cpa > 22 + v.radius + o.radius) continue
      if (whoGivesWay(me, ot, wind.from).give !== me) continue
      const hd = dodge(v, me, ot, wind); if (hd != null) { v.side = { heading: hd, until: game.t + 5 }; break }
    }
    if (v.side) { if (game.t > v.side.until) v.side = null; else if (!v.avoid) want = v.side.heading }
    // the land
    if (!clear(h.x, h.z, want, v.minDepth)) {
      let found = null
      for (const dh of [25, -25, 50, -50, 80, -80, 120, -120, 160]) { const hd = wrap360(want + dh); if (v.sail && Math.abs(wrap180(wind.from - hd)) < 42) continue; if (clear(h.x, h.z, hd, v.minDepth)) { found = hd; break } }
      if (found != null) want = found
    }
    h.heading = wrap360(h.heading + clamp(wrap180(want - h.heading), -v.rate * dt, v.rate * dt))
    v.thing.heading = h.heading
    if (v.sail) {
      const twa = wrap180(wind.from - h.heading), a = Math.abs(twa)
      if (a > 8) v.thing.tack = twa > 0 ? 'starboard' : 'port'
      speed = world.sim.targetSpeed(Math.max(a, 30)) * v.skill * PACE * (a < 32 ? 0.35 : 1) * clamp(wind.kn / Math.max(1, world.wind.kn), 0.3, 1.4)
      v.thing.heel = clamp((wind.kn - 4) * (a < 100 ? 1.5 : 0.5), 2, 26)
    }
    if (v.arrived) speed = 0
    h.speed += (speed - h.speed) * Math.min(1, dt * (v.sail ? 0.6 : 0.3))
    return wind
  }

  fleet.update = (dt, t) => {
    const b = game.boat
    P.x = b.x; P.z = b.z; P.heading = b.heading; P.v = Math.abs(b.speed) * PACE * KN; P.tack = b.tack === 'port' ? 'port' : 'starboard'; P.r = (world.boat.dims?.loa || 12) * 0.4
    for (let i = list.length - 1; i >= 0; i--) if (!list[i].h.alive) list.splice(i, 1)
    for (const v of list) { const wind = sailIt(v, dt, t, list); meet(v, dt, wind) }
  }
  const offHit = game.onHit
  fleet.hit = (h) => { for (const v of list) if (v.h === h) { if (v.enc) v.enc.contact = true; else fleet.encounters.push({ other: v, name: v.name, kind: v.kind, rule: 'contact', youAre: 'give-way', cpa: 0, dist: 0, minDist: 0, tcpa: 0, contact: true, resolved: true, clean: false }) } }
  void offHit
  return fleet
}

// ---- the ghost: the player's best run of this passage, sailing it again as a pale boat -----------------------------
const GKEY = 'ocean-crew-primer:ghost:v1:'
const HZ = 5, MAX = HZ * 60 * 12
function pack(a) { const u = new Uint8Array(new Int16Array(a).buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s) }
function unpack(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer) }

export function createGhost(game) {
  const ghost = { pref: null, has: false, time: null, lead: 0, x: 0, z: 0, visible: false }
  let rec = [], recT = 0, id = null, best = null, h = null, saved = false
  const load = (qid) => { try { const j = JSON.parse(localStorage.getItem(GKEY + qid) || 'null'); return j && j.d ? { t: j.t, d: unpack(j.d) } : null } catch { return null } }
  function body() {
    const thing = game.things.rival({ name: 'your best run', hull: 0xdfe6ee, sail: 0xffffff, stripe: 0xdfe6ee })
    thing.group.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.34; o.material.depthWrite = false; o.castShadow = false } })
    const d0 = thing.dispose; thing.dispose = () => { thing.group.traverse((o) => o.material?.dispose?.()); d0?.() }
    thing.solid = false; thing.radius = 0; thing.ghost = true
    return thing
  }
  const want = () => !!best && (ghost.pref ?? (game.quest?.kind === 'race' || !!game.quest?.ghost))
  function sync() {
    const on = want() && game.running && !game._met
    if (on && !h) h = game.spawn(body(), { x: best.d[0] / 10, z: best.d[1] / 10, heading: best.d[2] / 10 })
    if (!on && h) { h.remove(); h = null }
    ghost.visible = !!h
  }
  /** Show or hide the ghost of the best run (null: back to the default, which shows it in races). */
  ghost.show = (on) => { ghost.pref = on; sync() }
  /** A run to sail against that is not the player's own: [{ x, z, heading, heel? }, …] at 5 Hz. */
  ghost.set = (samples, time) => { const d = []; for (const s of samples) d.push(Math.round(s.x * 10), Math.round(s.z * 10), Math.round(s.heading * 10), Math.round((s.heel || 0) * 10)); best = { t: time ?? samples.length / HZ, d: Int16Array.from(d) }; ghost.has = true; ghost.time = best.t; sync() }
  ghost.begin = () => {
    rec = []; recT = 0; saved = false; h = null
    id = game.quest?.id || null
    best = id ? load(id) : null
    ghost.has = !!best; ghost.time = best?.t ?? null; ghost.lead = 0
    sync()
  }
  ghost.clear = (qid) => { try { localStorage.removeItem(GKEY + (qid || id)) } catch { /* private mode */ } if (!qid || qid === id) { best = null; ghost.has = false; sync() } }
  ghost.update = (dt) => {
    if (!id) return
    const b = game.boat
    if (!game._met) {
      recT -= dt
      if (recT <= 0 && rec.length < MAX * 4) { recT += 1 / HZ; rec.push(Math.round(b.x * 10), Math.round(b.z * 10), Math.round(b.heading * 10), Math.round(Math.abs(b.heel) * 10) * (b.tack === 'port' ? -1 : 1)) } // heel carries the tack in its sign
    } else if (!saved) { // the passage is made: keep the run if it is the quickest yet
      saved = true
      const time = game.flag?.time ?? game.race_?.time ?? game.t
      if (!best || !(best.t <= time) || best.own === false) { try { localStorage.setItem(GKEY + id, JSON.stringify({ t: Math.round(time * 10) / 10, d: pack(rec) })) } catch { /* full: the ghost is a nicety */ } }
      if (h) { h.remove(); h = null; ghost.visible = false }
    }
    if (h && h.alive && best) {
      const n = best.d.length / 4, f = Math.min(n - 1, game.t * HZ), i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), u = f - i, d = best.d
      h.x = (d[i * 4] + (d[j * 4] - d[i * 4]) * u) / 10; h.z = (d[i * 4 + 1] + (d[j * 4 + 1] - d[i * 4 + 1]) * u) / 10
      h.heading = wrap360(d[i * 4 + 2] / 10 + wrap180((d[j * 4 + 2] - d[i * 4 + 2]) / 10) * u)
      const heel = d[i * 4 + 3] / 10
      h.thing.tack = heel >= 0 ? 'starboard' : 'port'; h.thing.heel = Math.max(0.01, Math.abs(heel)); h.speed = 0; h.thing.speed = f < n - 1 ? 5 : 0
      ghost.x = h.x; ghost.z = h.z
      const m = game._marker?.target
      ghost.lead = m ? Math.hypot(m.x - b.x, m.z - b.z) - Math.hypot(m.x - h.x, m.z - h.z) : 0 // metres the ghost is nearer the mark than you
    } else if (h && !h.alive) { h = null; ghost.visible = false }
  }
  return ghost
}

/** Wire the fleet and the ghost into the game (called once from createGame). */
export function installFleet(game) {
  const fleet = (game.fleet = createFleet(game)), ghost = (game.ghost = createGhost(game))
  const start0 = game.start
  game.start = (id) => { fleet.reset(); start0(id); game.onHit(fleet.hit); ghost.begin() }
  const off = game.world.onTick((dt, t) => { if (!game.running || !dt) return; fleet.update(dt, t); ghost.update(dt) }, -1)
  const d0 = game.dispose
  game.dispose = () => { off(); d0() }
}
