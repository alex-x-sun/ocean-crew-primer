// What she carries changes how she has to be sailed. Nothing here ever fails a passage: a rough ride is a worse line in the log.
//
//   game.cargo.load({ trait, name?, count?, unit?, heelLimit?, life?, deadline?, onReturn? })
//     'fragile'     eggs, glass. Heel held beyond heelLimit (default 25°) breaks some; so does hitting things.   state.left, state.broken
//     'perishable'  bread, fish, soup. Freshness drains over `life` seconds (default 420), faster heeled hard or wet.   state.freshness 1…0, state.spoiled 0…1
//     'heavy'       oil, an anchor. She gathers way slowly, carries it through a tack, and draws 0.6 m more.   state.draught
//     'passenger'   comfort 1…0: slams and big heel upset them; `deadline` in seconds (or a label: the voyage keeps the clock).   state.comfort, state.upsets, state.timeLeft, state.late
//     'tow'         a dinghy on a painter astern: 5.5 knots is all she will tow at, and hard turns snatch the painter.   state.towing, state.snatches
//                   with onReturn: true nothing is towed until game.cargo.hitch()
//   game.cargo.state      live, for goal checks (null when the hold is empty)
//   game.cargo.line()     the delivery, as the logbook would put it
//   game.cargo.deliver()  writes that line in the log, empties the hold, returns the final state
//   game.cargo.hitch(on = true) / game.cargo.towed → the dinghy's handle
import * as THREE from 'three'
import { D2R } from '../world/const.js'
import { clamp } from './sailing.js'

function dinghyThing() {
  const group = new THREE.Group()
  const s = new THREE.Shape(); s.moveTo(0, -1.9); s.quadraticCurveTo(0.85, -0.9, 0.8, 0.3); s.lineTo(0.68, 1.7); s.lineTo(-0.68, 1.7); s.lineTo(-0.8, 0.3); s.quadraticCurveTo(-0.85, -0.9, 0, -1.9)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: false, curveSegments: 5 }); g.rotateX(Math.PI / 2); g.translate(0, 0.45, 0)
  const hull = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xc9342c, roughness: 0.8 })); hull.castShadow = true
  const inside = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 2.9), new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.9 })); inside.position.set(0, 0.3, 0.1)
  const thwart = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9 })); thwart.position.set(0, 0.42, 0.2)
  const painter = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, -1.9, 0, 0.9, -14], 3)), new THREE.LineBasicMaterial({ color: 0xe9e2d0 }))
  painter.frustumCulled = false
  group.add(hull, inside, thwart, painter)
  const thing = { kind: 'dinghy', name: 'the dinghy', group, radius: 1.6, solid: false, painter }
  thing.update = (dt, t, game) => { group.position.y = (game?.world?.env?.seaHeight?.(group.position.x, group.position.z, t) ?? 0) * 0.9; group.rotation.z = Math.sin(t * 1.7) * 0.06 }
  thing.dispose = () => { group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() }); group.removeFromParent() }
  return thing
}

export function createCargo(game) {
  const { world } = game
  const cargo = { state: null, towed: null, draught: 0 }
  let o = null, over = 0, tick = 0, saidT = -99, warnT = -99, prevV = 0, prevHd = 0, bumps = 0, offHit = null, snatchT = 0
  const say = (who, text, gap = 9) => { if (game.t - saidT > gap) { saidT = game.t; game.say(who, text, 4) } }
  const clink = (n = 1) => { for (let i = 0; i < Math.min(3, n); i++) game.after(i * 0.07, () => { world.audio?.play('click', { gain: 0.9, rate: 2.4 + Math.random() }); world.audio?.play('pop', { gain: 0.35, rate: 2.6 + Math.random() * 0.6 }) }) }

  cargo.load = (opts = {}) => {
    cargo.clear()
    o = { trait: 'fragile', ...opts }
    const st = (cargo.state = { trait: o.trait, name: o.name || { fragile: 'eggs', perishable: 'bread', heavy: 'cargo', passenger: 'the passenger', tow: 'the dinghy' }[o.trait] || 'cargo', loaded: game.t })
    if (o.trait === 'fragile') { st.count = o.count ?? 144; st.left = st.count; st.broken = 0; st.heelLimit = o.heelLimit ?? 25; st.unit = o.unit || '' }
    if (o.trait === 'perishable') { st.freshness = 1; st.spoiled = 0; st.life = o.life ?? 420; st.wet = 0 }
    if (o.trait === 'heavy') { st.draught = o.draught ?? 0.6; cargo.draught = st.draught }
    if (o.trait === 'passenger') { st.comfort = 1; st.upsets = 0; st.heelLimit = o.heelLimit ?? 26; st.deadline = o.deadline ?? null; st.timeLeft = typeof o.deadline === 'number' ? o.deadline : o.secs ?? null; st.late = false }
    if (o.trait === 'tow') { st.towing = false; st.snatches = 0; st.limit = o.limit ?? 5.5; if (!o.onReturn) cargo.hitch(true) }
    over = 0; tick = 0; prevV = Math.abs(game.boat.speed); prevHd = game.boat.heading; bumps = game.stats.bumps || 0
    offHit = game.onHit(() => knock())
    game.ui?.set({ cargo: view() })
    return st
  }
  cargo.hitch = (on = true) => {
    const st = cargo.state
    if (cargo.towed) { cargo.towed.remove(); cargo.towed = null }
    if (st && st.trait === 'tow') st.towing = on
    if (!on) return null
    const b = game.boat, a = b.heading * D2R
    cargo.towed = game.spawn(dinghyThing(), { x: b.x - Math.sin(a) * 15, z: b.z + Math.cos(a) * 15, heading: b.heading })
    return cargo.towed
  }
  cargo.clear = () => { offHit?.(); offHit = null; if (cargo.towed?.alive) cargo.towed.remove(); cargo.towed = null; cargo.state = null; cargo.draught = 0; o = null; game.ui?.set({ cargo: null }) }
  function knock() { // she has hit something
    const st = cargo.state; if (!st) return
    if (st.trait === 'fragile' && st.left > 0) { const n = Math.min(st.left, Math.max(2, Math.round(st.count * 0.04))); st.left -= n; st.broken += n; clink(3); say('Bow', 'That bump cost us eggs.') }
    if (st.trait === 'passenger') { st.comfort = clamp(st.comfort - 0.2, 0, 1); st.upsets++; say(cap(st.name), 'Steady! I felt that in my teeth.') }
    if (st.trait === 'perishable') st.wet = 6
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
  const view = () => { const s = cargo.state; return s ? { trait: s.trait, name: s.name, left: s.left, count: s.count, freshness: s.freshness, comfort: s.comfort, timeLeft: s.timeLeft, towing: s.towing, unit: s.unit || '', per: s.unit === 'dozen' ? 12 : 1 } : null }

  cargo.update = (dt) => {
    const st = cargo.state; if (!st || !dt) return
    const b = game.boat, heel = Math.abs(b.heel), v = Math.abs(b.speed), sim = world.sim, bs = world.boat.state
    const slam = (game.stats.bumps || 0) > bumps; bumps = game.stats.bumps || 0
    if (st.trait === 'fragile') {
      const lim = st.heelLimit
      if (heel > lim) over += dt; else over = Math.max(0, over - dt * 2)
      if (heel > lim - 3 && heel <= lim && game.t - warnT > 14) { warnT = game.t; game.toast(`The ${st.name} are sliding: ${Math.round(heel)}° of heel. Ease the sheet.`) }
      tick -= dt
      if (over > 1.1 && tick <= 0 && st.left > 0) { // held over too far: some go, and more the further over she is
        tick = 0.9
        const n = Math.min(st.left, Math.max(1, Math.round((heel - lim) / 3 * st.count / 100)))
        st.left -= n; st.broken += n; clink(n)
        say('Bow', st.broken <= n ? `That was ${st.name}. Ease the sheet: keep her under ${lim}°.` : `More ${st.name} gone. Spill the wind before the gust, not after.`)
      }
    } else if (st.trait === 'perishable') {
      if (slam) st.wet = 6
      st.wet = Math.max(0, (st.wet || 0) - dt)
      const rate = (1 + (heel > 22 ? 0.8 : 0) + (st.wet > 0 ? 1 : 0)) / st.life
      st.freshness = clamp(st.freshness - rate * dt, 0, 1); st.spoiled = 1 - st.freshness
      if (heel > 22 && game.t - warnT > 20) { warnT = game.t; game.toast(`Spray over the ${st.name}: sailed flatter it keeps longer.`) }
    } else if (st.trait === 'heavy') {
      // weight: slow to gather way, and she carries her way through the wind
      const up = prevV + 0.4 * dt, twa = Math.abs(b.twa)
      let nv = v
      if (v > up) nv = up
      else if (twa < 40 && v < prevV - 0.12 * dt) nv = prevV - 0.12 * dt
      if (nv !== v) { const sg = Math.sign(bs.speed) || 1; bs.speed = sg * nv; if (sim._s) sim._s.speed = bs.speed }
      prevV = nv
    } else if (st.trait === 'passenger') {
      if (slam) { st.comfort = clamp(st.comfort - 0.15, 0, 1); st.upsets++; say(cap(st.name), 'Is it always like this?') }
      if (heel > st.heelLimit) { over += dt; st.comfort = clamp(st.comfort - 0.012 * dt * (1 + (heel - st.heelLimit) / 8), 0, 1); if (over > 3) { over = -(20 + 15 * Math.min(st.upsets, 3)); st.upsets++; say(cap(st.name), 'Could we be a little more upright?') } }
      else { over = Math.min(over, 0) + (over < 0 ? dt : 0); st.comfort = clamp(st.comfort + 0.004 * dt, 0, 1) }
      if (st.timeLeft != null) { st.timeLeft -= dt; if (st.timeLeft <= 0 && !st.late) { st.late = true; game.toast('Later than promised. Still worth arriving.') } }
    } else if (st.trait === 'tow' && st.towing && cargo.towed?.alive) {
      const h = cargo.towed, a = b.heading * D2R, L = 14
      const sx = b.x - Math.sin(a) * 6, sz = b.z + Math.cos(a) * 6 // the stern cleat
      let dx = h.x - sx, dz = h.z - sz, d = Math.hypot(dx, dz) || 1
      if (d > L) { // the painter comes taut: the dinghy is dragged, and it drags
        const k = Math.min(1, dt * 5); h.x -= dx / d * (d - L) * k; h.z -= dz / d * (d - L) * k
        dx = h.x - sx; dz = h.z - sz; d = Math.hypot(dx, dz) || 1
      }
      h.heading = (Math.atan2(-dx, dz) / D2R + 360) % 360
      const pos = h.thing.painter.geometry.attributes.position; pos.setZ(1, -Math.max(2, d)); pos.setY(1, 0.9 + (d < L - 0.5 ? -0.7 : 0)); pos.needsUpdate = true
      if (v > st.limit) { bs.speed *= Math.exp(-0.9 * dt * (v - st.limit)); if (sim._s) sim._s.speed = bs.speed; if (game.t - warnT > 16) { warnT = game.t; game.toast(`Towing: ${st.limit} knots is all the painter will stand.`) } }
      const turn = Math.abs(((b.heading - prevHd + 540) % 360) - 180) / dt
      snatchT -= dt
      if (turn > 13 && v > 2.5 && snatchT <= 0) { snatchT = 4; st.snatches++; bs.speed *= 0.75; if (sim._s) sim._s.speed = bs.speed; world.audio?.play('creak', { gain: 1.2, rate: 0.8 }); say('Bow', 'Easy on the helm: the painter snatched. Wide, slow turns with a tow.') }
      prevHd = b.heading
    }
    tick2 -= dt
    if (tick2 <= 0) { tick2 = 0.5; game.ui?.set({ cargo: view() }) }
  }
  let tick2 = 0

  cargo.line = () => {
    const st = cargo.state; if (!st) return ''
    if (st.trait === 'fragile') {
      const u = st.unit === 'dozen' ? (n) => { const d = Math.floor(n / 12), r = n % 12; return (d ? d + ' dozen' : '') + (d && r ? ' and ' : '') + (r || !d ? r : '') } : (n) => String(n)
      return st.broken ? `Delivered ${u(st.left)} ${st.name} of ${u(st.count)}; ${st.broken} broken on the way.` : `Delivered all ${u(st.count)} ${st.name}, not one cracked.`
    }
    if (st.trait === 'perishable') return st.freshness > 0.75 ? `The ${st.name} arrived fresh.` : st.freshness > 0.4 ? `The ${st.name} arrived a little tired.` : `The ${st.name} arrived, past its best.`
    if (st.trait === 'heavy') return `Landed the ${st.name}: a heavy boat, sailed like one.`
    if (st.trait === 'passenger') return (st.comfort > 0.75 ? `${cap(st.name)} stepped ashore smiling` : st.comfort > 0.4 ? `${cap(st.name)} stepped ashore a little green` : `${cap(st.name)} was glad to step ashore`) + (st.late ? ', later than promised.' : '.')
    if (st.trait === 'tow') return st.snatches ? `Towed ${st.name} home; the painter snatched ${st.snatches} time${st.snatches > 1 ? 's' : ''}.` : `Towed ${st.name} home without a jerk on the painter.`
    return ''
  }
  cargo.deliver = () => { const st = cargo.state; if (!st) return null; const line = cargo.line(); if (line) game.log(line); const out = { ...st, line }; cargo.clear(); return out }
  return cargo
}

/** Wire the hold into the game (called once from createGame). */
export function installCargo(game) {
  const cargo = (game.cargo = createCargo(game))
  const start0 = game.start
  game.start = (id) => { cargo.clear(); start0(id) }
  const off = game.world.onTick((dt) => { if (game.running && dt) cargo.update(dt) }, 1) // after the sailing model: weight and the tow act on the speed it found
  const d0 = game.dispose
  game.dispose = () => { off(); d0() }
}
