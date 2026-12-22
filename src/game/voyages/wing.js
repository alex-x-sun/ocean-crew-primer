// Wing and wing (early winter, foredeck): a dead run down a channel too narrow to zig-zag. Main one side, jib the other.
// The Sound is the world thread's to chart (places.sound = { a, b }: its two ends); until it is there she runs the Gate, as the script allows.
import { voyage, at, off, held, loadCargo, bell } from './kit.js'

const JETTY = at('light', { x: 150, z: -1010 }), GATE = at('gate', { x: -147, z: -250 }), SOUND = at('sound', null)
const S = SOUND?.a || off(GATE, 180, 190), N = SOUND?.b || off(GATE, 0, 190) // in at S, out at N
const HDG = Math.atan2(N.x - S.x, -(N.z - S.z)) * 57.2958, LEN = Math.hypot(N.x - S.x, N.z - S.z)
const along = (b) => ((b.x - S.x) * (N.x - S.x) + (b.z - S.z) * (N.z - S.z)) / LEN

export default voyage('wing', {
  start: { ...off(S, HDG + 180, 120), heading: (HDG + 360) % 360 }, wind: { from: (HDG + 180) % 360, kn: 12 }, assists: { jib: 'manual' }, hold: 0.5,
  setup(game, f) {
    f.cargo = loadCargo(game, { trait: 'heavy', count: 0 })
    f.clean = true
    game.onHit?.(() => { const a = along(game.boat); if (a > 0 && a < LEN) f.clean = false })
    game.marker(N, SOUND ? 'The Sound' : 'The Gate')
  },
  tick(game, dt, f) {
    const b = game.boat, a = along(b), inside = a > 0 && a < LEN, twa = Math.abs(b.twa)
    // goosewinged: the engine's word for it when the jib is hers to set; else the crew hold it out whenever she is square before the wind
    const wing = typeof game.goosewing === 'function' ? !!b.goosewing : twa > 164
    if (b.aground && inside) f.clean = false
    if (a < -60) f.clean = true // back at the south end: run it again
    game.beat(0, held(f, 'sleepT', twa > 140 && !wing && b.speed > 1.5, dt) > 4)
    const w = held(f, 'wingT', wing && b.speed > 2, dt)
    if (inside && wing) f.winged = (f.winged || 0) + dt
    game.beat(1, w > 4)
    if ((game.stats?.gybes || 0) > (f.gybes || 0)) { f.gybes = game.stats.gybes; if (inside) game.beat(2) }
    game.beat(3, b.depth < 4 && a > -80 && a < LEN + 80)
    if (!f.through && a > LEN && f.clean && (f.winged || 0) > 6) { f.through = true; bell(game); game.marker(JETTY, 'Skerry Light jetty') }
    if (f.through && !f.in && game.near(JETTY, 70) && game.stopped(1.6)) { f.in = true; bell(game) }
    f.wing = wing
  },
  checks: (game, f, ck) => [
    ck(0, f.wing || f.through),
    ck(1, f.through),
    ck(2, f.in),
  ],
})
