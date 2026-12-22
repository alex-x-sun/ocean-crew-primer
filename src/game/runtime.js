// The game object handed to passages (docs/game.md), and the loop that runs one passage at a time.
import * as THREE from 'three'
import { D2R, ORDER } from '../world/const.js'
import { Sailing, clamp, damp, wrap180, wrap360 } from './sailing.js'
import { createRace } from './race.js'
import * as store from './save.js'
import { STORY, CHEERS } from './story.js'

const _v = new THREE.Vector3()

/** A tiny store the HUD subscribes to (slow things only; per-frame numbers go straight to the DOM). */
export function createUi() {
  let state = { quest: null, checks: [], met: false, reward: null, say: null, toasts: [], panel: null, race: null, assist: true, deck: false, ready: false, quests: [], next: null }
  const subs = new Set()
  return {
    get: () => state,
    set(p) { state = { ...state, ...(typeof p === 'function' ? p(state) : p) }; for (const f of subs) f() },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f) },
  }
}

export function createGame(world, ui, { map, QUESTS, things, roam, roamTick }) {
  const game = {
    world, map, things, QUESTS, ui, handles: [], flag: {}, t: 0, running: false, quest: null,
    stats: { tacks: 0, gybes: 0, bumps: 0 }, track: [], frame: null, _timers: [], _hit: new Set(), _marker: null, _cleanup: null, race_: null,
    _leaving: [], _bursts: [], kick: { fov: 0, roll: 0, look: 0 }, // kick: short camera impulses the picture decays by itself (Game.jsx)
  }
  const sailing = (game.sailing = new Sailing(world, game))
  const snap = (game.boat = { x: 0, z: 0, heading: 0, speed: 0, heel: 0, twa: 0, awa: 0, pointOfSail: '', tack: '', reef: 0, luffing: 0, stalled: 0, depth: 99, aground: false })
  world.scene.add(map.group)

  // ---- the objective marker: a ring on the water and a column of light
  const mk = new THREE.Group()
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 48), new THREE.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.9, depthWrite: false, fog: false }))
  ring.rotation.x = Math.PI / 2
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }))
  mk.add(ring, beam); mk.visible = false; mk.renderOrder = 5
  world.scene.add(mk)

  // rings that spread on the water when something is rounded, reached or picked up
  const burstGeo = new THREE.RingGeometry(0.92, 1, 48)
  burstGeo.rotateX(-Math.PI / 2)
  const burstPool = []
  game.burst = (x, z, { r = 26, color = 0xf2c230 } = {}) => {
    let b = burstPool.find((m) => !m.visible)
    if (!b) { if (burstPool.length > 5) return; b = new THREE.Mesh(burstGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); b.renderOrder = 6; burstPool.push(b); world.scene.add(b) }
    b.material.color.set(color); b.userData = { t: 0, r, x, z }; b.visible = true
  }
  // the water she has seen: a coarse grid the chart uncovers (kept in the logbook)
  const SN = 32
  const seen = (game.seen = new Uint8Array(SN * SN))
  game.seenN = SN
  { const str = store.load().seen || ''; for (let i = 0; i < seen.length && i < str.length; i++) seen[i] = str.charCodeAt(i) === 49 ? 1 : 0 }
  let seenDirty = false
  function look() {
    const half = map.size / 2, c = map.size / SN, R = 330
    const i0 = Math.floor((snap.x - R + half) / c), i1 = Math.floor((snap.x + R + half) / c), j0 = Math.floor((snap.z - R + half) / c), j1 = Math.floor((snap.z + R + half) / c)
    for (let j = Math.max(0, j0); j <= Math.min(SN - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(SN - 1, i1); i++) {
      if (seen[j * SN + i]) continue
      const cx = -half + (i + 0.5) * c, cz = -half + (j + 0.5) * c
      if (Math.hypot(cx - snap.x, cz - snap.z) < R) { seen[j * SN + i] = 1; seenDirty = true }
    }
    if (seenDirty) { seenDirty = false; store.save({ seen: Array.from(seen, (v) => (v ? '1' : '0')).join('') }) }
  }

  const pos = (a) => (typeof a === 'string' ? map.places[a] : a)
  Object.assign(game, {
    place: (id) => map.places[id],
    dist: (a) => { const p = pos(a); return p ? Math.hypot(p.x - snap.x, p.z - snap.z) : Infinity },
    near: (a, r) => game.dist(a) < r,
    bearingTo: (a) => { const p = pos(a); return p ? wrap360(Math.atan2(p.x - snap.x, -(p.z - snap.z)) / D2R) : 0 },
    stopped: (kn = 1) => Math.abs(snap.speed) < kn,
    headToWind: (deg = 35) => Math.abs(snap.twa) < deg,
    get heading() { return snap.heading }, get speed() { return snap.speed },
    get wind() { return sailing.want },
    set wind(w) { sailing.want = { ...sailing.want, ...w } },
    shiftWind(by, secs = 8) { sailing.want = { ...sailing.want, from: wrap360(sailing.want.from + by), rate: Math.max(0.5, Math.abs(by) / Math.max(1, secs)) } },
    gust({ kn = 6, secs = 14, x, z, r } = {}) {
      const g = { kn, secs, t0: game.t + (x == null ? 2.5 : 0), x, z, r }
      sailing.gusts.push(g)
      if (x == null) game.toast(kn > 0 ? 'Gust coming: dark water to windward' : 'A lull')
      return g
    },
    setTime(time) { world.env.set?.({ time }) },
    spawn(thing, at = {}) {
      if (thing.prop) { // one of the primer's own vessels
        const ph = world.props.add(thing.prop, { ...(thing.opts || {}), x: at.x || 0, z: at.z || 0, heading: at.heading || 0, speed: 0 })
        thing = { ...thing, group: null, ph, radius: thing.radius ?? 10 }
      } else world.scene.add(thing.group)
      const h = { thing, x: at.x || 0, z: at.z || 0, heading: at.heading ?? thing.heading ?? 0, speed: at.speed ?? thing.speed ?? 0, alive: true,
        remove() {
          if (!h.alive) return
          h.alive = false; thing.ph?.remove()
          const i = game.handles.indexOf(h); if (i >= 0) game.handles.splice(i, 1)
          if (game._marker?.target === h) game.marker(null)
          if (!thing.group) return
          // something small taken close alongside comes aboard in an arc instead of vanishing
          if (!game._ending && game.running && (thing.radius || 0) <= 4 && Math.hypot(h.x - snap.x, h.z - snap.z) < 45) { game._leaving.push({ thing, t: 0, x: h.x, z: h.z, y: thing.group.position.y }); world.audio?.play('splash', { gain: 0.5 }) }
          else { world.scene.remove(thing.group); thing.dispose?.() }
        } }
      game.handles.push(h); place(h, 0, 0)
      return h
    },
    marker(a, label) { const p = pos(a); game._marker = p ? { target: p, label: label || p.name || '' } : null; mk.visible = !!p; ui.set({ marker: game._marker ? game._marker.label : null }) },
    say(who, text, secs = 4) { const id = Math.random(); ui.set({ say: { who, text, id } }); setTimeout(() => { if (ui.get().say?.id === id) ui.set({ say: null }) }, secs * 1000) },
    toast(text) { const id = Math.random(); ui.set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text }] })); setTimeout(() => ui.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200) },
    log(text) { store.save((s) => ({ log: [...s.log.slice(-40), { text, at: Date.now() }] })) },
    give(item, n = 1) { store.save((s) => ({ items: { ...s.items, [item]: (s.items[item] || 0) + n } })); game.toast('Aboard: ' + item); world.audio?.play('pop', { gain: 0.5, rate: 1.3 }); game.burst(snap.x, snap.z, { r: 14, color: 0xb8dc8c }); ui.set({ got: Math.random() }) },
    take(item, n = 1) { store.save((s) => ({ items: { ...s.items, [item]: Math.max(0, (s.items[item] || 0) - n) } })) },
    has: (item) => (store.load().items[item] || 0) > 0,
    count: (item) => store.load().items[item] || 0,
    stamp(id) { if (!store.load().stamps.includes(id)) store.save((s) => ({ stamps: [...s.stamps, id] })) },
    onHit(fn) { game._hit.add(fn); return () => game._hit.delete(fn) },
    after(secs, fn) { const tm = { at: game.t + secs, fn }; game._timers.push(tm); return () => { const i = game._timers.indexOf(tm); if (i >= 0) game._timers.splice(i, 1) } },
    bump(reason, { hard = false, handle } = {}) {
      game.shake = hard ? 1 : 0.45
      game.stats.bumps = (game.stats.bumps || 0) + 1
      world.audio?.play(reason === 'aground' ? 'thunk' : reason === 'crash gybe' ? 'whoosh' : 'thunk', { gain: hard ? 1.4 : 0.8 })
      try { navigator.vibrate?.(hard ? [60, 40, 60] : 40) } catch { /* not allowed */ }
      if (reason === 'aground') { store.save((s) => ({ scrapes: s.scrapes + 1 })); game.log('Touched bottom.'); game.say('Skipper', 'Aground! Watch the depth and the colour of the water.', 4) }
      else if (reason === 'hit') { game.log('Bumped into something.'); for (const f of game._hit) f(handle) }
      else game.log(reason)
      ui.set({ bump: Math.random() })
    },
    race(spec) { game.race_ = createRace(game, spec); ui.set({ race: game.race_.view() }); return game.race_ },
  })

  function place(h, dt, t) {
    if (h.speed && dt) { const a = h.heading * D2R, d = h.speed * 0.5144 * dt; h.x += Math.sin(a) * d; h.z -= Math.cos(a) * d }
    const th = h.thing
    if (th.ph) { const s = th.ph.state; s.x = h.x; s.z = h.z; s.heading = h.heading; s.speed = 0; th.ph.object.position.x = h.x; th.ph.object.position.z = h.z; th.ph.object.rotation.y = -h.heading * D2R }
    else if (th.group) { th.group.position.x = h.x; th.group.position.z = h.z; if (!th.fixedRotation) th.group.rotation.y = -h.heading * D2R; if (th.floats !== false && dt) th.group.position.y = world.env.seaHeight(h.x, h.z, world.time) }
    if (dt) th.update?.(dt, t, game, h)
  }

  // ---- passages
  const available = (q) => (q.requires || []).every((id) => store.load().done[id])
  const listing = () => QUESTS.map((q) => ({ id: q.id, title: q.title, blurb: q.blurb, kind: q.kind, done: !!store.load().done[q.id], open: available(q), requires: (q.requires || []).map((id) => QUESTS.find((x) => x.id === id)?.title || id), best: store.load().best[q.id] }))
  const nextOpen = () => QUESTS.find((q) => available(q) && !store.load().done[q.id]) || null

  function end() {
    game._ending = true
    try { game._cleanup?.() } catch (e) { console.error(e) }
    game._cleanup = null
    for (const h of [...game.handles]) h.remove()
    for (const L of game._leaving.splice(0)) { world.scene.remove(L.thing.group); L.thing.dispose?.() }
    game._ending = false
    game._timers.length = 0; game._hit.clear(); game.flag = {}; game.race_?.dispose(); game.race_ = null
    game.marker(null); sailing.gusts.length = 0
    game.quest = null
  }
  game.start = (id) => {
    end()
    const q = QUESTS.find((x) => x.id === id) || null
    const s = q?.start ? (q.start.place ? { heading: 0, ...map.places[q.start.place], ...q.start } : q.start) : map.spawn
    const wind = q?.wind || { from: 250, kn: 12 }
    world.env.set?.({ time: q?.time || 'day' })
    sailing.start({ x: s.x, z: s.z, heading: s.heading ?? 0, wind })
    game.t = 0; game.stats = { tacks: 0, gybes: 0, bumps: 0 }; game._seenT = [0, 0]; game._close = {}; game.track.length = 0; game.running = true; game.quest = q; game._hold = 0; game._met = false
    snapshot()
    game.free = null
    ui.set({ quest: q ? { id: q.id, title: q.title, goal: q.goal.title, kind: q.kind } : null, checks: [], met: false, reward: null, say: null, race: null, panel: null, quests: listing(), next: null })
    if (q) { try { game._cleanup = q.setup(game) || null } catch (e) { console.error('[game] setup of ' + q.id, e) } }
    game.cut = true
  }
  // Free sailing: bottles and landmarks are out, the beacon stands on the nearest passage not yet made, and sailing up to it starts it.
  game.freeSail = () => {
    game.start(null); game.free = { away: {} }
    try { roam?.(game) } catch (e) { console.error(e) }
    game.toast('Free sailing. Sail to a beacon to take a passage, or just explore.')
  }
  const startOf = (q) => (q.start?.place ? { ...map.places[q.start.place], ...q.start } : q.start)
  function freeTick() {
    try { roamTick?.(game) } catch (e) { if (!game._err) { game._err = 1; console.error(e) } }
    let best = null, bd = Infinity
    for (const q of QUESTS) { if (!available(q) || !q.start) continue; const done = !!store.load().done[q.id], s = startOf(q), d = Math.hypot(s.x - snap.x, s.z - snap.z) + (done ? 1e5 : 0); if (d > 160) game.free.away[q.id] = true; if (d < bd) { bd = d; best = q } }
    if (!best) return
    const s = startOf(best)
    if (game._marker?.target !== game.free.pin || game.free.id !== best.id) { game.free.id = best.id; game.free.pin = { x: s.x, z: s.z, name: best.title }; game.marker(game.free.pin, 'Passage: ' + best.title); ui.set({ next: { id: best.id, title: best.title } }) }
    if (game.free.away[best.id] && game.t > 8 && Math.hypot(s.x - snap.x, s.z - snap.z) < 70) { world.audio?.play('bell'); game.start(best.id) }
  }
  game.next = () => { const n = nextOpen(); if (n) game.start(n.id); else game.freeSail() }
  game.listing = listing

  function finish() {
    const q = game.quest
    game._met = true
    const first = !store.load().done[q.id]
    const time = game.flag?.time ?? game.race_?.time ?? game.t
    const was = q.kind === 'race' ? store.load().best[q.id] : store.load().times?.[q.id]
    store.save((s) => ({ done: { ...s.done, [q.id]: true }, miles: s.miles + sailing.miles, best: q.kind === 'race' && (!s.best[q.id] || time < s.best[q.id]) ? { ...s.best, [q.id]: time } : s.best,
      times: !(s.times || {})[q.id] || time < s.times[q.id] ? { ...(s.times || {}), [q.id]: time } : s.times }))
    sailing.miles = 0
    if (q.reward?.stamp) game.stamp(q.reward.stamp)
    if (q.reward?.item && first) game.give(q.reward.item)
    game.log('Passage made: ' + q.title + '.')
    world.audio?.play('chime'); world.audio?.play('bell', { gain: 0.6, rate: 0.75 })
    game.burst(snap.x, snap.z, { r: 40, color: 0xb8dc8c }); game.kick.fov = 1
    const n = nextOpen()
    ui.set({ met: true, quests: listing(), reward: { title: q.title, text: q.reward?.text || q.goal.doneText || '', stamp: q.reward?.stamp, item: q.reward?.item, next: n ? { id: n.id, title: n.title } : null, tacks: game.stats.tacks, gybes: game.stats.gybes, bumps: game.stats.bumps || 0, mins: Math.round(game.t / 6) / 10, secs: time, was: was ?? null, first, story: STORY[q.id] || '', cheer: CHEERS[Math.floor(Math.random() * CHEERS.length)] } })
  }

  function snapshot() {
    const st = world.boat.state, o = world.sim.out
    snap.x = st.x; snap.z = st.z; snap.heading = st.heading; snap.speed = st.speed; snap.heel = st.heel; snap.twa = o.twa; snap.awa = o.awa
    snap.pointOfSail = o.pointOfSail; snap.tack = o.tack; snap.reef = st.reef; snap.luffing = o.luffing; snap.stalled = o.stalled; snap.depth = sailing.depth; snap.aground = sailing.aground
  }

  // ---- the loop
  let acc = 0, trackT = 0
  const offA = world.onTick((dt, t) => {
    if (!game.running || !dt) return
    game.t += dt
    sailing.update(dt, t, game.input)
    snapshot()
    for (const h of game.handles) if (h.alive) place(h, dt, t)
    map.update?.(dt, t)
    for (let i = game._timers.length - 1; i >= 0; i--) if (game._timers[i].at <= game.t) { const tm = game._timers.splice(i, 1)[0]; try { tm.fn() } catch (e) { console.error(e) } }
    game.race_?.update(dt)
    const q = game.quest
    if (q) { try { q.tick?.(game, dt) } catch (e) { if (!game._err) { game._err = 1; console.error('[game] tick of ' + q.id, e) } } }
    else if (game.free) freeTick()
    trackT -= dt
    if (trackT <= 0) { trackT = 1.5; game.track.push(snap.x, snap.z); if (game.track.length > 1600) game.track.splice(0, 2); look() }
    feel(dt)
    acc += dt
    if (acc > 0.125) {
      acc = 0
      if (game.race_) ui.set({ race: game.race_.view() })
      if (q && !game._met) {
        let checks = []
        try { checks = q.goal.checks(game) || [] } catch (e) { if (!game._err) { game._err = 1; console.error('[game] checks of ' + q.id, e) } }
        const all = checks.length > 0 && checks.every((c) => c.ok)
        game._hold = all ? game._hold + 0.125 : 0
        const prev = ui.get().checks
        if (prev.length === checks.length && checks.some((c, i) => c.ok && !prev[i].ok) && game.t > 1) ticked()
        if (prev.length !== checks.length || checks.some((c, i) => c.ok !== prev[i].ok || c.label !== prev[i].label || c.off !== prev[i].off)) ui.set({ checks })
        if (all && game._hold >= (q.goal.hold ?? 0.8)) finish()
      }
    }
  }, ORDER.sim - 2)

  // ---- weight: every event answers with a sound, a ring on the water and a nudge of the picture
  function ticked() { // one of the goal's checks has just come true
    const m = game._marker?.target, at = m && Math.hypot(m.x - snap.x, m.z - snap.z) < 160 ? m : snap
    world.audio?.play('thunk', { gain: 0.5, rate: 1.5 }); world.audio?.play('click'); game.burst(at.x, at.z, { r: 34 }); game.kick.fov = Math.max(game.kick.fov, 0.6)
    try { navigator.vibrate?.(25) } catch { /* not allowed */ }
    ui.set({ tick: Math.random() })
  }
  let nTack = 0, nGybe = 0
  function feel(dt) {
    const st = game.stats
    if (st.tacks + st.gybes < nTack + nGybe) { nTack = st.tacks; nGybe = st.gybes }
    if (st.tacks > nTack || st.gybes > nGybe) { // through the wind: the cloth shakes, then fills with a crack
      const gybe = st.gybes > nGybe
      nTack = st.tacks; nGybe = st.gybes
      world.audio?.play('whoosh', { gain: 0.7 }); world.audio?.play('flog', { gain: 0.8 })
      game.kick.roll = gybe ? 0.8 : 0.5
      game.after(gybe ? 0.35 : 1.1, () => { world.audio?.play('crack', { gain: gybe ? 1 : 0.7 }) })
    }
    for (const g of sailing.gusts) if (!g._felt && g.kn > 0 && game.t >= g.t0 && (g.x == null || Math.hypot(g.x - snap.x, g.z - snap.z) < (g.r || 120))) { g._felt = true; game.kick.fov = Math.max(game.kick.fov, 0.8); game.kick.roll = Math.max(game.kick.roll, 0.6); world.audio?.play('creak', { gain: 1.2, rate: 1.4 }); world.audio?.play('whoosh', { gain: 0.5, rate: 0.7 }) }
    // a vessel passing close: her horn, and a look her way
    for (const h of game.handles) {
      if (!h.alive || !(h.speed > 1.5) || (h.thing.radius || 0) < 6) continue
      const d = Math.hypot(h.x - snap.x, h.z - snap.z) - (h.thing.radius || 0)
      const id = game.handles.indexOf(h)
      if (d < 38 && d > 2 && !(game._close[id] > game.t)) { game._close[id] = game.t + 25; world.audio?.horn?.('short'); game.kick.roll = Math.max(game.kick.roll, 0.4); game.toast('Close! Astern of her is the safe side.') }
    }
    for (let i = game._leaving.length - 1; i >= 0; i--) { // coming aboard
      const L = game._leaving[i]; L.t += dt / 0.5
      const u = Math.min(1, L.t), e = u * u * (3 - 2 * u), gp = L.thing.group
      gp.position.set(L.x + (snap.x - L.x) * e, L.y + (1.6 - L.y) * e + Math.sin(u * Math.PI) * 3.2, L.z + (snap.z - L.z) * e)
      gp.scale.setScalar(1 - 0.75 * e); gp.rotation.x += dt * 7
      if (u >= 1) { world.scene.remove(gp); L.thing.dispose?.(); game._leaving.splice(i, 1) }
    }
  }

  // marker, after the boat has moved
  const offB = world.onTick((dt, t) => {
    for (const b of burstPool) if (b.visible) {
      const u = (b.userData.t += dt / 1.1)
      if (u >= 1) { b.visible = false; continue }
      const e = 1 - (1 - u) * (1 - u)
      b.position.set(b.userData.x, world.env.seaHeight(b.userData.x, b.userData.z, t) + 0.6, b.userData.z); b.scale.setScalar(2 + b.userData.r * e); b.material.opacity = 0.85 * (1 - u)
    }
    const m = game._marker
    if (m && mk.visible) {
      const p = m.target, d = Math.hypot(p.x - snap.x, p.z - snap.z)
      const r = clamp((p.thing?.radius || 0) + 9, 9, 60), hgt = clamp(d * 0.32, 40, 380)
      mk.position.set(p.x, world.env.seaHeight(p.x, p.z, t) + 0.15, p.z)
      ring.scale.setScalar(r * (1 + 0.05 * Math.sin(t * 3)))
      const wdt = clamp(d / 55, 1.4, 22)
      beam.scale.set(wdt, hgt, wdt); beam.position.y = hgt / 2
      beam.material.opacity = 0.26 + 0.3 * clamp(d / 300, 0, 1)
    }
  }, ORDER.cam - 1)

  game.dispose = () => {
    end(); game.running = false
    offA(); offB(); sailing.dispose()
    for (const b of burstPool) { world.scene.remove(b); b.material.dispose() } burstGeo.dispose()
    world.scene.remove(map.group, mk); ring.geometry.dispose(); ring.material.dispose(); beam.geometry.dispose(); beam.material.dispose()
    try { map.dispose?.() } catch (e) { console.error(e) }
  }
  game.markerScreen = (out) => { // where the objective is on the picture: { x, y, behind, dist } in 0..1
    const m = game._marker
    if (!m) return null
    _v.set(m.target.x, 4, m.target.z).project(world.camera)
    out.behind = _v.z > 1; out.x = _v.x * 0.5 + 0.5; out.y = -_v.y * 0.5 + 0.5; out.dist = game.dist(m.target); out.label = m.label
    return out
  }
  ui.set({ quests: listing(), assist: sailing.assist })
  return game
}

export { damp, wrap180, wrap360, clamp }
