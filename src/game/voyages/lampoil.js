// Lamp oil (summer, trim): four drums for Skerry Light. Heavy, she carries her way; the sheet is the throttle and the jetty is not a fender.
import { voyage, at, wrap180, held, loadCargo, bell } from './kit.js'

const JETTY = at('light', { x: 150, z: -1010 }), GATE = at('gate', { x: -147, z: -250 })
const WIND = { from: 90, kn: 12 } // along the jetty: come at it from the west, head to wind

export default voyage('lampoil', {
  start: { x: GATE.x, z: GATE.z - 130, heading: 20 }, wind: WIND, assists: { mainsheet: 'manual' }, hold: 0.6,
  setup(game, f) {
    f.cargo = loadCargo(game, { trait: 'heavy', count: 4 })
    game.marker(JETTY, 'Skerry Light jetty')
  },
  tick(game, dt, f) {
    const b = game.boat, d = game.dist(JETTY), kn = Math.abs(b.speed)
    f.upwind = Math.abs(wrap180(game.world.wind.from - b.heading)) < 55 // heading into the wind: easing empties the sail
    if (game.beat(0, d < 150 && d > 60 && kn > 4)) f.hot = game.t
    game.beat(1, f.hot && game.t - f.hot > 2 && kn < 3 && (game.sailing.lever ?? 1) < 0.5)
    game.beat(2, held(f, 'fullT', d < 170 && d > 50 && Math.abs(b.twa) > 110 && kn > 2.5, dt) > 4)
    if (d < 92 && kn > 1.5 && (!f.hitT || game.t - f.hitT > 10)) { f.hitT = game.t; f.hits = (f.hits || 0) + 1; game.bump('Hit the jetty.', {}); game.beat(3); f.away = false }
    if (f.hitT && d > 160) f.away = true
    if (!f.in && d < 120 && kn < 1 && (!f.hitT || f.away)) { f.in = true; bell(game); game.beat(4); f.cargo.unload?.() }
  },
  checks: (game, f, ck) => [
    ck(0, f.in || (f.upwind && game.dist(JETTY) < 260)),
    ck(1, f.in),
  ],
})
