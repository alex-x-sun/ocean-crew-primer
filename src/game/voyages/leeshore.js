// Lee shore (autumn, reef): the Marigold is dragging onto the Teeth in twenty-two knots. Reefed, she points higher and claws off.
// With a towing engine the Marigold comes out on a line; without one, the script's fallback: carry her the big anchor, bring her catch out.
import { voyage, T, at, off, wet, wrap180, held, loadCargo, canTow, FALLBACKS, bell, tell } from './kit.js'

const FAIR = at('fairway', { x: -100, z: 640 }), WIND = { from: 180, kn: 22 } // straight onto the reef
const MARIGOLD = at('marigold', { x: 150, z: -80 }) // provisional spot: 200 m upwind of the reef, east of the Gate
const ROOM = { x: 60, z: 520, name: 'Sea room' }    // 800 m upwind of the reef

export default voyage('leeshore', {
  start: { x: FAIR.x, z: FAIR.z, heading: 25 }, wind: WIND, alt: () => !canTow(), hold: 0.5,
  setup(game, f) {
    f.tow = canTow(); f.fb = FALLBACKS.leeshore
    const p = wet(game, MARIGOLD, 12)
    f.m = game.spawn(T.fishingBoat({ net: 0, speed: 0 }), { x: p.x, z: p.z, heading: 180, speed: 0 })
    f.m.thing.name = 'Marigold'; f.z0 = p.z
    if (!f.tow) f.cargo = loadCargo(game, { trait: 'heavy', count: 1 })
    game.marker(f.m, 'Marigold')
  },
  tick(game, dt, f) {
    const b = game.boat, m = f.m
    if (!f.got && m.alive && m.z > f.z0 - 70) m.z -= 0.18 * dt // her anchor is dragging: slowly, towards the reef
    tell(game, 'Look at the reef behind her', !f.got && game.dist(m) < 400)
    if (f.got && f.tow) { const tk = game.stats.tacks || 0; if (f.tk0 == null) f.tk0 = tk; tell(game, 'Tacked with a boat on a string', tk > f.tk0 && b.speed > 2) }
    game.beat(0, held(f, 'overT', b.reef < 1 && Math.abs(b.heel) > 30, dt) > 3)
    if (b.reef > 0 && !f.reefed) { f.reefed = true; game.beat(1) }
    if (!f.got && game.near(m, 30) && game.stopped(2.5)) {
      f.got = true; bell(game); f.cargo?.unload?.()
      if (f.tow) { game.beat(2); f.cargo = loadCargo(game, { trait: 'tow', name: 'the Marigold', limit: 4.5 }); const d = game.cargo?.towed; if (d?.thing?.group) d.thing.group.visible = false } else { game.beat('anchor', true, f.fb.lines[0]); game.give('Marigold\'s catch') }
      game.marker(ROOM, 'Sea room')
    }
    if (f.got) {
      if (f.tow && m.alive) { const p = off(b, b.heading + 180, 18); m.x += (p.x - m.x) * Math.min(1, dt * 2); m.z += (p.z - m.z) * Math.min(1, dt * 2); m.heading = b.heading }
      game.beat(3, held(f, 'awayT', Math.abs(wrap180(b.heading)) < 70 && b.speed > 2, dt) > 4)
      game.beat(4, b.depth < 6)
      if (!f.clear && b.z > ROOM.z - 20 && b.depth > 8) { f.clear = true; bell(game); game.beat(5) }
    }
  },
  checks: (game, f, ck) => [
    ck(0, game.boat.reef > 0 || f.clear, 0, f.tow === false ? f.fb.checks[0] : undefined),
    ck(1, f.got, 0, f.tow === false ? f.fb.checks[1] : undefined),
    ck(2, f.clear, 0, f.tow === false ? f.fb.checks[2] : undefined),
  ],
})
