// The lee of Gull Island (summer, trim): the short way to the dinghy is through the island's wind shadow. Glass water, no wind.
// With a towing engine (game.cargo) the dinghy is towed home; without one, the script's own fallback: oars out, child home.
import { voyage, T, at, off, wet, held, loadCargo, canTow, FALLBACKS, bell, D2R } from './kit.js'

const GULL = at('gull', { x: -1260, z: -520 }), HOME = at('mouth', { x: -102, z: 862 }), WIND = { from: 250, kn: 13 }
const DOWN = WIND.from + 180
// provisional spot (the world thread may chart it): off the lee side of Gull Island, away from Quiet Cove
const DINGHY = at('dinghy', off(off(GULL, DOWN, 470), DOWN - 90, 170))
/** How much of the wind the island takes away at (x,z): 0 clear air … 1 the glassy core, several islands long. */
function shadow(x, z) {
  const dx = x - GULL.x, dz = z - GULL.z, a = DOWN * D2R, along = dx * Math.sin(a) - dz * Math.cos(a), cross = Math.abs(dx * Math.cos(a) + dz * Math.sin(a))
  if (along < 100 || along > 1000) return 0
  const w = 240 * (1 - along / 1500)
  return Math.max(0, Math.min(1, (w - cross) / 90)) * (along < 700 ? 1 : (1000 - along) / 300)
}

export default voyage('lee', {
  start: { x: -1000, z: 100, heading: 10 }, wind: WIND, assists: { mainsheet: 'manual' }, alt: () => !canTow(),
  setup(game, f) {
    f.tow = canTow(); f.fb = FALLBACKS.lee
    const p = wet(game, DINGHY, 8)
    f.d = game.spawn(T.rival({ name: 'dinghy', hull: 0xe3b23c, stripe: 0xe3b23c }), { x: p.x, z: p.z, heading: WIND.from, speed: 0 })
    f.d.thing.group.scale.setScalar(0.4); f.d.thing.radius = 2.5
    if (!f.tow) f.cargo = loadCargo(game, { trait: 'passenger', count: 0 })
    game.marker(f.d, 'The dinghy')
  },
  tick(game, dt, f) {
    const b = game.boat
    // the island's shadow: the engine's wind field if it has one, else this passage takes the wind away itself
    const eng = game.windAt?.(b.x, b.z, game.t)
    const s = (f.s = eng ? eng.shadow || 0 : shadow(b.x, b.z))
    if (!eng) game.wind = { kn: WIND.kn * (1 - 0.94 * s) }
    // parked: the wind at the boat has gone (under about 3 kn for 4 s), whatever way she still carries
    const parked = held(f, 'calmT', (eng ? eng.kn : game.world.wind.kn) < 3, dt) > 4
    if (!f.got) {
      if (game.beat(0, parked)) f.parkT = game.t
      game.beat(1, f.parkT != null && game.t - f.parkT > 5)
      game.beat(2, f.parkT != null && s < 0.12 && game.t - f.parkT > 6)
      if (game.near(f.d, 40) && game.stopped(2)) {
        f.got = true; bell(game)
        if (f.tow) { game.beat(3); f.cargo = loadCargo(game, { trait: 'tow', name: 'the dinghy' }); if (game.cargo?.towed) f.d.remove() } else game.beat('oars', true, f.fb.lines[0])
        game.marker(HOME, 'Holm Harbour'); f.out0 = game.t
      }
    } else {
      if (f.tow && f.d.alive && !game.cargo?.towed) { const p = off(b, b.heading + 180, 13); f.d.x += (p.x - f.d.x) * Math.min(1, dt * 2); f.d.z += (p.z - f.d.z) * Math.min(1, dt * 2); f.d.heading = b.heading }
      if (s > 0.3) f.inAgain = true
      game.beat(5, parked)
      game.beat(4, !f.inAgain && game.dist(DINGHY) > 320)
      if (!f.home && game.near(HOME, 90)) { f.home = true; bell(game) }
    }
  },
  checks: (game, f, ck) => [
    ck(0, f.got, (f.s || 0) > 0.4 ? 0 : 1, f.tow === false ? f.fb.checks[0] : undefined),
    ck(1, f.home, 0, f.tow === false ? f.fb.checks[1] : undefined),
  ],
})
