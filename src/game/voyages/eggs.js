// Eggs for Farland (summer, trim): a beam reach on a gusty day with twelve dozen eggs that do not like leaning.
import { voyage, T, at, held, loadCargo, bell } from './kit.js'

const PIER = at('village', { x: 1262, z: 40 }), OFF = at('villageOff', { x: 1120, z: 40 }), LIMIT = 25
const dozens = (f) => Math.floor((f.cargo?.left ?? 144) / 12)

export default voyage('eggs', {
  start: { x: -102, z: 800, heading: 20 }, wind: { from: 180, kn: 11 }, assists: { mainsheet: 'manual' },
  n: (game) => String(dozens(game.flag)),
  setup(game, f) {
    f.cargo = loadCargo(game, { trait: 'fragile', count: 144, heelLimit: LIMIT, unit: 'dozen' })
    f.left = f.cargo.left; f.nextGust = 16
    const L = game.map.lanes[0]
    f.traffic = [game.spawn(T.ship({ path: [{ x: L.a.x - 45, z: -1650 }, { x: L.a.x - 45, z: 1650 }] }), { x: L.a.x - 45, z: -1500, heading: 180, speed: 11 })]
    game.marker(OFF, 'Farland village')
  },
  tick(game, dt, f) {
    const b = game.boat
    // gusts to 20 every 20 to 40 s: dark patches that come down from windward and pass over her
    if (game.t > f.nextGust && !f.in) {
      f.n = (f.n || 0) + 1; f.nextGust = game.t + 20 + ((f.n * 7919) % 21); f.gustT = game.t + 2.5; f.gustHeel = 0; f.gustEased = false
      game.gust({ kn: 9, secs: 9 })
      game.beat(0)
    }
    const inGust = f.gustT != null && game.t > f.gustT && game.t < f.gustT + 9
    if (inGust) { f.gustHeel = Math.max(f.gustHeel, Math.abs(b.heel)); if ((game.sailing.lever ?? 1) < 0.5 || game.world.boat.state.mainsheet < (game.world.sim.bestSheet?.(b.twa) ?? 1) - 0.08) f.gustEased = true }
    if (f.gustT != null && game.t > f.gustT + 9) { if (f.gustEased && f.gustHeel < LIMIT && f.cargo.left === f.leftAtGust) game.beat(2); f.gustT = null }
    if (f.gustT != null && f.leftAtGust == null) f.leftAtGust = f.cargo.left
    if (f.gustT == null) f.leftAtGust = null
    if (f.cargo.left < f.left) { // a dozen gone
      f.left = f.cargo.left; f.breaks = (f.breaks || 0) + 1
      game.world.audio?.play('crack', { gain: 0.5 }); game.toast(dozens(f) + ' of 12 dozen whole')
      if (!game.beat(1)) game.beat(3, f.breaks >= 2)
    }
    f.heelT = held(f, 'heelT', Math.abs(b.heel) > LIMIT - 4, dt)
    if (!f.off && game.near(OFF, 80)) { f.off = true; game.marker(PIER, 'Farland pier') }
    if (!f.in && game.near(PIER, 70) && game.stopped(2)) { f.in = true; bell(game); const n = dozens(f); game.beat(n >= 12 ? 4 : n >= 8 ? 5 : 6); f.cargo.unload?.() }
  },
  checks: (game, f, ck) => [
    ck(0, dozens(f) > 0, Math.abs(game.boat.heel) > LIMIT - 4 ? 1 : 0, dozens(f) + ' of 12 dozen whole'),
    ck(1, f.in),
  ],
})
