// Bell in the fog (autumn, reef): sixty metres of visibility, a bell on the fairway buoy, and one long blast from the lane.
// Without directional sound (the script's fallback) the bell rises in volume with nearness and Finn calls where it is.
import { voyage, T, at, wrap180, held, mark, onKey, FALLBACKS, bell } from './kit.js'

const FAIR = at('fairway', { x: -100, z: 640 }), MOUTH = at('mouth', { x: -102, z: 862 }), HARBOUR = at('harbour', { x: -100, z: 1010 })
const where = (r) => (Math.abs(r) < 12 ? 'dead ahead' : Math.abs(r) > 135 ? 'astern of us' : Math.abs(r) < 50 ? 'fine on the ' + (r < 0 ? 'port' : 'starboard') + ' bow' : 'broad to ' + (r < 0 ? 'port' : 'starboard'))

export default voyage('fog', {
  start: { x: FAIR.x, z: FAIR.z - 500, heading: 150 }, wind: { from: 250, kn: 6 }, hold: 0.5,
  setup(game, f) {
    f.buoy = mark(game, { shape: 'sphere', lit: true, flash: 4 }, FAIR)
    mark(game, { shape: 'can', lit: true, flash: 2 }, { x: -62, z: 850 }); mark(game, { shape: 'cone', lit: true, flash: 2 }, { x: -142, z: 850 })
    const L = game.map.lanes[0]
    f.ship = game.spawn(T.ship({ path: [{ x: L.a.x - 45, z: -1650 }, { x: L.a.x - 45, z: 1650 }] }), { x: L.a.x - 45, z: -1400, heading: 180, speed: 6 })
    // fog: the engine's if it has it, else the scene's own fog pulled in to sixty metres
    const fog = game.world.scene.fog, was = fog ? { near: fog.near, far: fog.far, density: fog.density } : null
    f.sound3d = !!game.fog?.bell // the engine's bell comes from where the buoy is, and the bow calls it
    f.src = game.fog?.bell?.(FAIR, { sound: 'bell', every: 3.5, range: 800, name: 'Bell', call: true }) || null
    if (game.setFog) game.setFog(1); else if (fog) { if (fog.isFogExp2) fog.density = 0.035; else { fog.near = 8; fog.far = 70 } }
    game.marker(null)
    f.tollT = 2; f.callT = 7
    const offB = game.signal ? null : onKey('b', () => { f.rang = true; bell(game) })
    return () => { offB?.(); f.src?.remove?.(); if (game.setFog) game.setFog(0); else if (fog && was) { if (fog.isFogExp2) fog.density = was.density; else { fog.near = was.near; fog.far = was.far } } }
  },
  tick(game, dt, f) {
    const b = game.boat, d = game.dist(FAIR), r = wrap180(game.bearingTo(FAIR) - b.heading)
    if (game.signalled) f.rang = true
    if (!f.found) {
      f.tollT -= dt; f.callT -= dt
      if (!f.src && f.tollT <= 0) { f.tollT = 3.2; game.world.audio?.play('bell', { gain: Math.max(0.06, Math.min(1, 70 / d)), pan: Math.max(-1, Math.min(1, r / 90)) }); if (d < 420) game.burst(FAIR.x, FAIR.z, { r: 24, color: 0xc9342c }) }
      if (!f.src && f.callT <= 0) { f.callT = 6; game.say('Bow', 'Bell ' + where(r) + '.', 3) }
      game.beat(1, held(f, 'sideT', Math.abs(r) > 30 && Math.abs(r) < 130, dt) > 5)
      if (d < 60) { f.found = true; f.src?.remove?.(); bell(game); game.beat(4); game.marker(HARBOUR, 'Holm Harbour') }
    }
    game.beat(0, Math.abs(b.speed) > 4)
    if (game.t > 35 && (!f.hornT || game.t - f.hornT > 120)) { f.hornT = game.t; if (game.soundAt) game.soundAt('horn', { x: 915, z: game.boat.z - 200 }, { long: true, range: 2500 }); else game.world.audio?.horn?.('long'); game.beat(2, true, f.sound3d ? undefined : FALLBACKS.fog.lines[1]) }
    game.beat(3, f.rang)
    game.beat(5, f.found && game.near(MOUTH, 110))
    if (f.found && !f.home && game.near(HARBOUR, 110) && game.stopped(2)) { f.home = true; bell(game) }
  },
  checks: (game, f, ck) => [
    ck(0, f.found, game.boat.x > 500 ? 1 : 0),
    ck(1, f.home),
  ],
})
