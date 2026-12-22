// The lee of Gull Island (summer, trim): the short way to the dinghy is through the island's wind shadow. Glass water, no wind.
// With a towing engine (game.cargo) the dinghy is towed home; without one, the script's own fallback: oars out, child home.
import { voyage, T, at, off, wet, held, loadCargo, canTow, FALLBACKS, bell, D2R, tell, wrap180 } from './kit.js'

const GULL = at('gull', { x: -1260, z: -520 }), BAR = at('bar', { x: -1050, z: 355 }), HOME0 = off(BAR, 20, 170) // the slipway on the Bar: the tow ends here (pacing pass), in water deep enough to stop in
const WIND = { from: 250, kn: 13 }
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
        f.home_ = wet(game, HOME0, 5); game.marker(f.home_, 'The Bar slipway'); f.out0 = game.t
        if (f.tow) { tell(game, 'One oar in her'); const op = wet(game, off(DINGHY, DOWN, 300), 6); f.oar = game.spawn(T.barrel ? T.barrel() : T.crate(), op); f.oar.thing.group.scale.set(0.25, 0.25, 2.2) }
      }
    } else {
      if (f.tow && f.d.alive && !game.cargo?.towed) { const p = off(b, b.heading + 180, 13); f.d.x += (p.x - f.d.x) * Math.min(1, dt * 2); f.d.z += (p.z - f.d.z) * Math.min(1, dt * 2); f.d.heading = b.heading }
      if (s > 0.3) f.inAgain = true
      game.beat(5, parked)
      game.beat(4, !f.inAgain && game.dist(DINGHY) > 320)
      if (f.oar?.alive) { tell(game, 'Oar! Fine on the bow', game.dist(f.oar) < 150); if (game.near(f.oar, 16)) { f.oar.remove(); f.oarGot = true; bell(game); game.take?.('The other oar'); tell(game, 'Got it. A matched pair') } }
      f.hh = f.hh || []; f.hh.push(b.heading); if (f.hh.length > 90) f.hh.shift()
      tell(game, 'Easy! She swings wide', f.tow && f.hh.length > 60 && Math.abs(wrap180(b.heading - f.hh[0])) > 40 && game.t - f.out0 > 8)
      tell(game, 'See her surge on the tow line', f.tow && (b.gust || 0) > 0.4 && game.t - f.out0 > 20)
      if (!f.home && game.near(f.home_, 60) && game.stopped(2.5)) { f.home = true; bell(game); if (f.oarGot) tell(game, 'You found my oar too') }
    }
  },
  checks: (game, f, ck) => [
    ck(0, f.got, (f.s || 0) > 0.4 ? 0 : 1, f.tow === false ? f.fb.checks[0] : undefined),
    ck(1, f.home, f.oar?.alive && f.got ? 1 : 0, f.tow === false ? f.fb.checks[1] : undefined),
  ],
})
