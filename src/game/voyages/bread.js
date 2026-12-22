// The bread run (spring, helm): Farland dead downwind, Kittiwake sailing the straight line. Broad-reaching and gybing gets there first.
import { voyage, T, at, wrap180, held, loadCargo, bell } from './kit.js'

const START = { x: -300, z: 300, heading: 80 }, PIER = at('village', { x: 1262, z: 40 }), OFF = at('villageOff', { x: 1120, z: 40 })
const WIND = { from: 260, kn: 12 } // dead astern of the straight line from the start to Farland

export default voyage('bread', {
  start: START, wind: WIND,
  setup(game, f) {
    f.cargo = loadCargo(game, { trait: 'perishable' })
    const L = game.map.lanes[0]
    // the lane is crossed on the way: two ships, timed so there is a wide gap when she gets there
    f.traffic = [
      game.spawn(T.ship({ path: [{ x: L.a.x - 45, z: -700 }, { x: L.a.x - 45, z: 1650 }] }), { x: L.a.x - 45, z: -700, heading: 180, speed: 12 }),
      game.spawn(T.ferry({ path: [{ x: L.a.x + 45, z: 1650 }, { x: L.a.x + 45, z: -1650 }] }), { x: L.a.x + 45, z: 1650, heading: 0, speed: 8 }),
    ]
    // Kittiwake takes the straight road: dead downwind, rolling, and slower for it
    f.kit = game.spawn(T.rival({ name: 'Kittiwake', hull: 0xb23a3a }), { x: START.x + 30, z: START.z + 45, heading: 80, speed: 7.6 })
    f.kit.thing.tack = 'port'
    game.marker(OFF, 'Farland village')
  },
  tick(game, dt, f) {
    const b = game.boat, k = f.kit, twa = Math.abs(b.twa)
    // Kittiwake: straight for the pier, stops there
    if (k.alive && !f.kitIn) { const d = Math.hypot(PIER.x - 40 - k.x, PIER.z + 22 - k.z); k.heading = Math.atan2(PIER.x - 40 - k.x, -(PIER.z + 22 - k.z)) * 57.2958; if (d < 14) { k.speed = 0; f.kitIn = game.t } }
    const run = held(f, 'runT', twa > 170 && b.speed > 1, dt)
    if (twa >= 128 && twa <= 168 && b.speed > 2) f.quarter = (f.quarter || 0) + dt
    game.beat(0, run > 10)
    if ((game.stats?.gybes || 0) > (f.gybes || 0)) { if (f.wasRun > 2) game.beat(1); if ((f.quarter || 0) > 8) f.gybed = true; f.gybes = game.stats.gybes }
    f.wasRun = run
    game.beat(2, (f.quarter || 0) > 5)
    const slide = Math.abs(wrap180(game.bearingTo(OFF) - (game.world.wind.from + 180)))
    if (game.beat(3, (f.quarter || 0) > 10 && slide > 26 && !f.gybed)) f.needGybe = true
    game.beat(4, game.t > 40 && !f.kitIn && b.x > k.x + 18)
    if (!f.off && game.near(OFF, 70)) { f.off = true; game.marker(PIER, 'Farland pier') }
    if (!f.in && game.near(PIER, 70) && game.stopped(2)) { f.in = true; f.ahead = !f.kitIn; bell(game); game.beat(f.ahead ? 6 : 5) }
  },
  checks: (game, f, ck) => [
    ck(0, (f.quarter || 0) > 20 || f.in),
    ck(1, f.gybed || f.in),
    ck(2, f.in),
  ],
})
