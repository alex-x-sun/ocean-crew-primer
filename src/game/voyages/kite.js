// The kite (early winter, foredeck): hoist it with the wind well aft, bear AWAY in the puffs, get it down before the mark.
// The spinnaker is the engine's (game.kite, boat.kite, boat.broach) when it is there; until then K hoists and drops a plain stand-in here.
import { voyage, at, off, held, onKey, bell } from './kit.js'

const STONE = at('islet', { x: -520, z: -1060 })
const WIND = { from: 297, kn: 14 }
// Stepping Stone needs a clear run dead downwind: on this chart that starts in the open water to the north-west, not at the jetty
const START = { ...off(STONE, WIND.from, 1080), heading: WIND.from - 180 }

export default voyage('kite', {
  start: START, wind: WIND, assists: { jib: 'manual', kite: 'manual' }, hold: 0.4,
  setup(game, f) {
    f.gustAt = 45
    game.marker(STONE, 'Stepping Stone')
    const offK = game.kite ? null : onKey('k', () => {
      if (f.up) { f.up = false; game.toast('Spinnaker down'); return }
      if (Math.abs(game.boat.twa) < 100) { game.beat(0); return }
      f.up = true; game.world.audio?.play('whoosh'); game.toast('Spinnaker up')
    })
    return () => offK?.()
  },
  tick(game, dt, f) {
    const b = game.boat, twa = Math.abs(b.twa), d = game.dist(STONE), eng = !!game.kite
    const up = eng ? b.kite === 'up' || b.kite === 'collapsed' : !!f.up
    if (eng && game.input?.take?.peek?.('kite') && twa < 90) game.beat(0)
    if (!eng && up) { // the stand-in: a knot or two more with the wind aft, nothing forward of the beam
      const s = game.world.sim?._s, top = (game.world.sim.targetSpeed?.(twa) || 6) * 1.28
      if (s && twa > 100 && s.speed < top) s.speed = Math.min(top, s.speed * (1 + 0.22 * dt))
    }
    if (up) f.flown = (f.flown || 0) + dt
    game.beat(1, (f.flown || 0) > 2)
    // two gusts to twenty (and another every so often until she has ridden one)
    if (game.t > f.gustAt && !f.round) { f.n = (f.n || 0) + 1; f.gustAt = game.t + (f.n < 2 ? 50 : 40); if (f.n <= 2 || !f.rode) { f.gust = game.t + 2.5; game.gust({ kn: 6, secs: 12 }) } }
    if (f.gust && game.t > f.gust && game.t < f.gust + 12 && up) {
      const broach = eng ? !!b.broach : twa < 122
      if (broach) f.broached = true
      if (broach && (!f.broachT || game.t - f.broachT > 10)) { f.broachT = game.t; f.up = false; if (!eng) game.bump('Broached under the spinnaker.', { hard: true }); game.beat(2) }
      if (held(f, 'awayT', twa > 150 && !broach, dt) > 5 && !f.rode) { f.rode = true; game.beat(3) }
    }
    if (f.gust && game.t > f.gust + 12) f.gust = null
    game.beat(4, up && d < 400 && d > 150)
    if ((f.flown || 0) > 8 && !up && d >= 150 && !f.round) { if (!f.dropped) game.beat(5); f.dropped = true }
    if (up && d < 150 && !f.tangle) { f.tangle = true; game.beat(6); if (!eng) f.up = false; else game.kite('drop') }
    f.isUp = up
    if (!f.round && !up && (f.flown || 0) > 8 && d < 190) { f.round = true; bell(game) }
  },
  checks: (game, f, ck) => [
    ck(0, (f.flown || 0) > 8),
    ck(1, f.rode),
    ck(2, f.round || (f.dropped && !f.isUp) || (f.tangle && !f.isUp)),
    ck(3, f.round),
  ],
})
