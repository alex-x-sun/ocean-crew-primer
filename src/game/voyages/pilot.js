// Hove-to for the pilot (early winter, foredeck; hands the jib over): nothing to tie to, too deep to anchor. Tack, leave the jib aback, helm to leeward.
// Heaving-to is the engine's (game.heaveTo, boat.hoveTo) when it is there; until then H stands her still here.
import { voyage, T, at, wet, held, onKey, bell } from './kit.js'

const FAIR = at('fairway', { x: -100, z: 640 }), LANE_X = 960
// provisional spot, level with the wreck: on this chart the Farland shore is only 150 m beyond the lane, so she lies 85 m east of it until the world thread charts her station
const CUTTER = at('cutter', { x: LANE_X + 115 + 85, z: -410 })

export default voyage('pilot', {
  start: { x: FAIR.x, z: FAIR.z, heading: 60 }, wind: { from: 200, kn: 15 }, assists: { jib: 'manual' }, hold: 0.5,
  setup(game, f) {
    const p = wet(game, { x: CUTTER.x, z: CUTTER.z }, 9), L = (f.L = game.map.lanes[0])
    f.c = game.spawn(T.fishingBoat({ net: 0, hull: 0x23262b, speed: 0 }), { x: p.x, z: p.z, heading: 200, speed: 0 })
    f.c.thing.name = 'Pilot cutter'
    f.traffic = [game.spawn(T.ship({ path: [{ x: L.a.x + 45, z: 1650 }, { x: L.a.x + 45, z: -1650 }] }), { x: L.a.x + 45, z: 1500, heading: 0, speed: 10 })]
    game.give('Parcel for the pilot')
    game.marker(f.c, 'Pilot cutter')
    f.tacks0 = 0
    const offH = game.heaveTo ? null : onKey('h', () => { f.hove = !f.hove; game.toast(f.hove ? 'Hove-to: jib aback, helm to leeward' : 'Sailing again') })
    return () => offH?.()
  },
  tick(game, dt, f) {
    const b = game.boat, d = game.dist(f.c), tacks = game.stats?.tacks || 0
    const hove = game.heaveTo ? !!b.hoveTo : !!f.hove
    if (!game.heaveTo && f.hove) { const s = game.world.sim?._s; if (s) s.speed *= Math.exp(-1.4 * dt); if (game.input && (game.input.sheet > 0)) f.hove = false } // local stand-in: she lies quiet until the sheet comes in
    game.beat(0, tacks > 0 && !!b.jibAback && !hove)
    game.beat(1, held(f, 'luffT', d < 140 && !hove && (!!game.input?.luff || !!b.luffing) && Math.abs(b.speed) < 2.5, dt) > 4)
    if (game.beat(2, hove && d < 220)) f.hoveAt = game.t
    const steady = held(f, 'steadyT', hove && Math.abs(b.speed) < 1.6, dt)
    game.beat(3, steady > 5)
    f.beside = d < 150; f.isHove = hove; f.steady = steady
    if (!f.passed && f.beside && steady > 10) { f.passed = true; bell(game); game.take?.('Parcel for the pilot'); game.beat(4) }
  },
  checks: (game, f, ck) => [
    ck(0, f.beside || f.passed),
    ck(1, f.isHove || f.passed, (game.stats?.tacks || 0) > 0 ? 1 : 0),
    ck(2, f.passed),
  ],
})
