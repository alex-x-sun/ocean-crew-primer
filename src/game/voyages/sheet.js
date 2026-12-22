// Your sheet (summer, trim; hands the mainsheet over): the shakedown triangle again, trimming by hand, beside a pale boat sailing it as the skipper did.
import { voyage, T, at, held, mark, bell } from './kit.js'

const FAIR = at('fairway', { x: -100, z: 640 }), ORANGE = { x: 40, z: 560, name: 'Orange mark' }
const START = { x: -102, z: 760, heading: 0 }

export default voyage('sheet', {
  start: START, wind: { from: 300, kn: 12 }, assists: { mainsheet: 'manual' },
  setup(game, f) {
    f.fair = mark(game, { shape: 'sphere' }, FAIR); f.outer = mark(game, { shape: 'inflatable' }, ORANGE)
    mark(game, { shape: 'can' }, { x: -62, z: 850 }); mark(game, { shape: 'cone' }, { x: -142, z: 850 })
    // the mainsheet is hers: the engine's level plumbing if it is there, else the crew simply stop trimming for this passage
    const s = game.sailing, was = s.assist
    if (!game.setLevel) s.assist = false
    // the pale boat: not the engine's ghost (that one is her own best run) but the skipper's, on the same three legs
    const route = [FAIR, ORANGE, FAIR]
    {
      const g = (f.pale = game.spawn(T.rival({ name: 'the skipper', hull: 0xd9d3c2, stripe: 0xd9d3c2 }), { x: START.x + 14, z: START.z, heading: 0, speed: 0 }))
      g.thing.solid = false; g.thing.radius = 0; g.leg = 0; g.route = route
      g.thing.group.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.38; o.material.depthWrite = false } })
    }
    game.marker(f.fair, 'Fairway buoy')
    return () => { if (!game.setLevel) s.assist = was }
  },
  tick(game, dt, f) {
    const b = game.boat, st = game.world.boat.state, best = game.world.sim.bestSheet?.(b.twa) ?? st.mainsheet, g = f.pale
    if (g && g.alive && g.leg < 3 && game.t > 2) { // the skipper's pace: steady, a touch under her best
      const p = g.route[g.leg], d = Math.hypot(p.x - g.x, p.z - g.z)
      g.heading = Math.atan2(p.x - g.x, -(p.z - g.z)) * 57.2958; g.speed = g.leg === 2 ? 6.6 : 9.4
      if (d < 30) { g.leg++; if (g.leg === 3) { g.speed = 0; f.ghostIn = game.t } }
    }
    const over = st.mainsheet > best + 0.18, under = !!b.luffing && !game.input?.luff
    if (game.beat(0, held(f, 'overT', over && Math.abs(b.heel) > 18, dt) > 3)) f.err = true
    if (game.beat(1, held(f, 'luffT', under && st.mainsheet < best - 0.1, dt) > 4)) f.err = true
    game.beat(2, f.err && held(f, 'goodT', Math.abs(st.mainsheet - best) < 0.08 && b.speed > 3, dt) > 3)
    if (!f.a && game.near(f.fair, 45)) { f.a = true; bell(game); game.marker(f.outer, 'Orange mark') }
    if (f.a && !f.b && game.near(f.outer, 40)) { f.b = true; bell(game); game.marker(f.fair, 'Fairway buoy'); game.beat(3) }
    if (f.b && !f.c && game.near(f.fair, 40)) { f.c = true; bell(game); game.beat(f.ghostIn ? 5 : 4) }
    f.over = over
  },
  checks: (game, f, ck) => [ck(0, f.a, f.over ? 1 : 0), ck(1, f.b), ck(2, f.c)],
})
