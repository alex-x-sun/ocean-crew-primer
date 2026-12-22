// Regatta day (autumn, reef): soup to the committee boat through a racing fleet. Port gives way to starboard, windward to leeward,
// overtaker to overtaken; and when it is her right of way she holds her course.
import { voyage, T, at, off, wrap180, tackOf, loadCargo, bell } from './kit.js'

const FAIR = at('fairway', { x: -100, z: 640 }), WIND = { from: 0, kn: 14 }
const COMM = at('committee', off(FAIR, 45, 150)) // provisional spot: 150 m north-east of the fairway buoy
const BOX = { x0: -330, x1: 250, z0: 575, z1: 815 }

export default voyage('regatta', {
  start: { x: -102, z: 850, heading: 40 }, wind: WIND, hold: 0.5,
  setup(game, f) {
    f.cargo = loadCargo(game, { trait: 'perishable' })
    f.comm = game.spawn(T.fishingBoat({ net: 0, hull: 0xf4efe2, speed: 0 }), { x: COMM.x, z: COMM.z, heading: WIND.from, speed: 0 })
    f.comm.thing.name = 'Committee boat'
    // the fleet: the engine's, sailing by the rules, if there is one; else a dozen and a half dinghies beating and running across her track
    const cols = [0xc9342c, 0x2f6f8f, 0xe3b23c, 0x3f7f5a, 0x7a4a8a, 0xd9722c]
    f.fleet = []
    for (let i = 0; i < 16; i++) {
      const x = BOX.x0 + ((i * 97) % (BOX.x1 - BOX.x0)), z = BOX.z0 + 20 + ((i * 61) % (BOX.z1 - BOX.z0 - 40)), mode = i % 4 === 3 ? 'run' : i % 2 ? 'port' : 'stbd'
      const eng = game.fleet?.add?.({ kind: 'dinghy', behaviour: 'rules', name: 'Dinghy', x, z, route: [{ x, z: BOX.z0 }, { x, z: BOX.z1 }] })
      if (eng) { const h = eng.h || eng; h.v = eng; f.fleet.push(h); continue }
      const h = game.spawn(T.rival({ name: 'Dinghy', hull: cols[i % cols.length], stripe: cols[(i + 2) % cols.length] }), { x, z, heading: mode === 'run' ? 180 : mode === 'port' ? 45 : 315, speed: 4.6 })
      h.thing.group.scale.setScalar(0.45); h.thing.radius = 2.5; h.mode = mode; h.local = true
      f.fleet.push(h)
    }
    game.marker(f.comm, 'Committee boat')
  },
  tick(game, dt, f) {
    const b = game.boat, wf = game.world.wind.from, pt = b.twa >= 0 ? 1 : -1
    let near = null, nd = 1e9
    for (const h of f.fleet) {
      if (h.local) { // beat up the box on one tack or the other, run back down it
        if (h.mode !== 'run') { if (h.x < BOX.x0) h.mode = 'port'; if (h.x > BOX.x1) h.mode = 'stbd'; if (h.z < BOX.z0) h.mode = 'run' } else if (h.z > BOX.z1) h.mode = h.x > (BOX.x0 + BOX.x1) / 2 ? 'stbd' : 'port'
        const want = h.mode === 'run' ? 180 : h.mode === 'port' ? 45 : 315
        h.heading += Math.max(-40 * dt, Math.min(40 * dt, wrap180(want - h.heading)))
        h.speed = (h.mode === 'run' ? 5.4 : 4.6) * (h.yield ? 0.3 : 1)
        h.thing.tack = tackOf(h.heading, wf) > 0 ? 'starboard' : 'port'
      }
      const d = game.dist(h); if (d < nd) { nd = d; near = h }
    }
    // one meeting at a time: who has to keep clear?
    let e = f.enc
    if (!e && near && nd < 70 && nd < (f.lastNd ?? 1e9) && near !== f.lastH && !f.in) {
      const dtk = tackOf(near.heading, wf), rel = Math.abs(wrap180(game.bearingTo(near) - b.heading)), fromHer = Math.abs(wrap180(Math.atan2(b.x - near.x, -(b.z - near.z)) * 57.2958 - near.heading))
      let kind
      if (pt !== dtk) kind = pt < 0 ? 'giveway' : 'standon'
      else if (fromHer > 120 && rel < 50 && Math.abs(b.speed) * 1.6 > near.speed) kind = 'overtake'
      else kind = b.z < near.z ? 'windward' : 'free'
      e = f.enc = { h: near, kind, t0: game.t, hd0: b.heading, foul: false }
      if (kind === 'giveway') game.beat(0)
      if (kind === 'standon') { game.beat(2); near.yield = true }
      if (kind === 'free') near.yield = true
      if (kind === 'windward') game.beat(4)
      if (kind === 'overtake') game.beat(5)
    }
    f.lastNd = nd
    if (e) {
      if (e.h.v?.enc?.forced && !e.foul) { e.foul = true; f.foulT = game.t; f.fouls = (f.fouls || 0) + 1; game.beat(6) }
      const d = game.dist(e.h), mine = e.kind === 'giveway' || e.kind === 'windward' || e.kind === 'overtake'
      if (mine && d < 15 && !e.foul) { e.foul = true; f.foulT = game.t; f.fouls = (f.fouls || 0) + 1; game.world.audio?.play('whistle'); game.beat(6); game.toast('A boat had to dodge you') }
      if (e.kind === 'standon' && Math.abs(wrap180(b.heading - e.hd0)) > 32) game.beat(3)
      if (d > 78 || game.t - e.t0 > 22) { if (e.kind === 'giveway' && !e.foul) game.beat(1); e.h.yield = false; f.lastH = e.h; f.enc = null }
    }
    f.port = pt < 0
    if (!f.in && game.near(f.comm, 42) && game.stopped(1.6)) { f.in = true; bell(game); if (!f.fouls) game.beat(7) }
  },
  checks: (game, f, ck) => [
    ck(0, !f.foulT || game.t - f.foulT > 25, f.port ? 0 : 1),
    ck(1, f.in),
  ],
})
