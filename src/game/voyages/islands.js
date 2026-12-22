// Round the Islands (early winter, foredeck; the finale): once round everything on the chart, and nobody tells her what to do any more.
// Legs as the script lists them: beat to the North mark with two shifts, reach along the north of Gull Island, square across the lane,
// a spinnaker run past Farland to Stepping Stone, home through the Gate into a squall, finish between the pier lights at dusk.
import { voyage, T, at, off, mark, onKey, bell } from './kit.js'

const NORTH = at('north', { x: -200, z: -700 }), GULL = at('gull', { x: -1260, z: -520 }), STONE = at('islet', { x: -520, z: -1060 }), GATE = at('gate', { x: -147, z: -250 })
const MARKS = [
  { ...NORTH, name: 'North mark' }, { x: GULL.x + 40, z: GULL.z - 360, name: 'Gull Island' }, { x: 1120, z: -300, name: 'Across the lane' },
  { ...at('villageOff', { x: 1120, z: 40 }), name: 'Farland' }, { ...off(STONE, 0, 130), name: 'Stepping Stone' }, { ...GATE, name: 'The Gate' }, { x: -102, z: 850, name: 'Finish' },
]

export default voyage('islands', {
  start: { x: -160, z: 600, heading: 60 }, wind: { from: 350, kn: 12 }, assists: { jib: 'manual', kite: 'manual' }, hold: 0.4,
  setup(game, f) {
    f.pin = mark(game, { shape: 'post', colour: 'orange' }, { x: -230, z: 520 }); f.cb = mark(game, { shape: 'post', colour: 'orange' }, { x: -90, z: 520 })
    for (const m of MARKS.slice(0, 5)) if (m.name !== 'Farland' && m.name !== 'Across the lane') mark(game, { shape: 'inflatable', colour: 'yellow' }, m)
    mark(game, { shape: 'can', lit: true, flash: 2 }, { x: -62, z: 850 }); mark(game, { shape: 'cone', lit: true, flash: 2 }, { x: -142, z: 850 })
    f.race = game.race?.({ marks: MARKS.map((h) => ({ h, side: 'p' })), laps: 1, countdown: 60, rivals: [{ name: 'Kittiwake', skill: 0.6, hull: 0xb23a3a }, { name: 'Old Harry', skill: 0.5, hull: 0x3f5f3a }, { name: 'Sea Pink', skill: 0.8, hull: 0xd9829a }] }) || null
    if (!f.race) { f.leg = 0; game.marker(MARKS[0], MARKS[0].name) }
    game.after(95, () => game.shiftWind(25, 10)); game.after(170, () => game.shiftWind(-40, 10)) // leg 1: two shifts, no call
    const offK = game.kite ? null : onKey('k', () => { f.up = !f.up && Math.abs(game.boat.twa) > 100; game.toast(f.up ? 'Spinnaker up' : 'Spinnaker down') })
    return () => offK?.()
  },
  tick(game, dt, f) {
    const b = game.boat, r = f.race
    if (!r && f.leg < MARKS.length && game.near(MARKS[f.leg], 45)) { f.leg++; bell(game); if (MARKS[f.leg]) game.marker(MARKS[f.leg], MARKS[f.leg].name) }
    const leg = r ? r.leg : f.leg, fin = r ? !!r.finished : f.leg >= MARKS.length
    if (leg !== f.was) { f.was = leg; f.legT = game.t }
    const up = game.kite ? b.kite === 'up' : !!f.up
    if (!game.kite && up) { const s = game.world.sim?._s, twa = Math.abs(b.twa), top = (game.world.sim.targetSpeed?.(twa) || 6) * 1.28; if (twa < 95) f.up = false; else if (s && s.speed < top) s.speed = Math.min(top, s.speed * (1 + 0.22 * dt)) }
    if (leg === 1) game.beat(1, game.t - f.legT > 25)
    if (leg === 2) {
      if (!f.ship && b.x > 450) { const L = game.map.lanes[0]; f.ship = game.spawn(T.ship({ path: [{ x: L.a.x - 45, z: -1650 }, { x: L.a.x - 45, z: 1650 }] }), { x: L.a.x - 45, z: -1150, heading: 180, speed: 12 }) }
      if (game.beat(2, b.x > 720)) { game.after(6, () => { game.world.audio?.horn?.('short'); game.after(1.2, () => game.world.audio?.horn?.('short')) }) }
    }
    if (leg === 3 && !f.east) { f.east = true; game.wind = { from: 85, kn: 13 } } // the breeze goes round for the run down to Stepping Stone
    if (leg === 4) game.beat(3, up)
    if (leg >= 5 && !f.sq) { // weather due by evening: nobody warns her
      f.sq = game.spawn(T.squall({ r: 250, kn: 30, from: 215 }), { x: -900, z: 420, heading: 62, speed: 10 }); game.wind = { from: 195, kn: 15 }
    }
    if (f.sq?.alive) { game.beat(5, f.sq.thing.at(b.x, b.z) > 0.15 || game.dist(f.sq) < 300); if (f.sq.x > 1900) f.sq.remove() }
    if (leg >= 6 && !f.dusk) { f.dusk = true; game.setTime('dusk') }
    if (fin && !f.said) {
      f.said = true; const B = game.quest.beats, pos = r ? r.position : 1
      game.beat(pos === 1 ? 6 : 7)
      game._sayFree = game.t + 6
      for (const i of [8, 9, 10]) game.speak(B[i].who, B[i].text)
    }
    f.leg_ = leg; f.fin = fin
  },
  checks: (game, f, ck) => { const l = f.leg_ || 0; return [ck(0, l > 0 || f.fin), ck(1, l > 1 || f.fin), ck(2, l > 2 || f.fin), ck(3, l > 4 || f.fin), ck(4, l > 5 || f.fin), ck(5, f.fin)] },
})
