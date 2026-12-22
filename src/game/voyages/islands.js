// Round the Islands (early winter, foredeck; the finale): once round everything on the chart, and nobody tells her what to do any more.
// Legs as the script lists them: beat to the North mark with two shifts, reach along the north of Gull Island, square across the lane,
// a spinnaker run past Farland to Stepping Stone, home through the Gate into a squall, finish between the pier lights at dusk.
import { voyage, T, at, off, mark, onKey, bell, tell } from './kit.js'
import * as store from '../save.js'

const NORTH = at('north', { x: -200, z: -700 }), GULL = at('gull', { x: -1260, z: -520 }), STONE = at('islet', { x: -520, z: -1060 }), GATE = at('gate', { x: -147, z: -250 })
// The chart leaves no shorter safe way round with both Gull and the lane in it (the Rock Garden and the Sound's banks lie between),
// so the course stays the long one and every mark rounded is logged instead: stop at any mark, pick the race up there next time.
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
    // A long race, so every mark rounded is logged: stop when you like, and next time she is picked up there with the fleet around her.
    // Picking up uses the entry up; leave again before the next mark and the race starts from the line.
    const rs = (store.load().resume || {}).islands, from = rs && rs.leg > 0 && rs.leg < MARKS.length ? rs.leg : 0
    f.from = from; f.saved = from
    if (from) {
      store.save((s) => ({ resume: { ...(s.resume || {}), islands: null } }))
      const m = MARKS[from - 1], n = MARKS[from], hd = (Math.atan2(n.x - m.x, -(n.z - m.z)) * 180) / Math.PI
      const wind = from >= 5 ? { from: 195, kn: 15 } : from >= 3 ? { from: 85, kn: 13 } : { from: 350, kn: 12 }
      const p = off(m, hd, 70)
      game.sailing.start({ x: p.x, z: p.z, heading: (hd + 360) % 360, wind })
      if (from === 3 || from === 4) f.east = true
      game.toast('Picked up at ' + m.name + ', mark ' + from + ' of ' + MARKS.length + '.')
    }
    f.race = game.race?.({ marks: MARKS.map((h) => ({ h, side: 'p' })), laps: 1, countdown: 60, startLeg: from, time0: from ? rs.time || 0 : 0, rivals: [{ name: 'Kittiwake', skill: 0.6, hull: 0xb23a3a }, { name: 'Old Harry', skill: 0.5, hull: 0x3f5f3a }, { name: 'Sea Pink', skill: 0.8, hull: 0xd9829a }] }) || null
    if (!f.race) { f.leg = from; game.marker(MARKS[from], MARKS[from].name) }
    if (!from) { game.after(95, () => game.shiftWind(25, 10)); game.after(170, () => game.shiftWind(-40, 10)) } // leg 1: two shifts, no call
    const offK = game.kite ? null : onKey('k', () => { f.up = !f.up && Math.abs(game.boat.twa) > 100; game.toast(f.up ? 'Spinnaker up' : 'Spinnaker down') })
    return () => offK?.()
  },
  tick(game, dt, f) {
    const b = game.boat, r = f.race
    if (!r && f.leg < MARKS.length && game.near(MARKS[f.leg], 45)) { f.leg++; bell(game); if (MARKS[f.leg]) game.marker(MARKS[f.leg], MARKS[f.leg].name) }
    const leg = r ? r.leg : f.leg, fin = r ? !!r.finished : f.leg >= MARKS.length
    if (leg !== f.was) { f.was = leg; f.legT = game.t }
    if (leg > f.saved && !fin) { f.saved = leg; store.save((s) => ({ resume: { ...(s.resume || {}), islands: { leg, time: r ? r.time : game.t } } })); game.log?.('Round the Islands: ' + MARKS[leg - 1].name + ' logged. You can stop here and pick the race up again.') ; game.toast(MARKS[leg - 1].name + ' logged: stop here if you like, the race will wait') }
    if (fin && f.saved !== -1) { f.saved = -1; store.save((s) => ({ resume: { ...(s.resume || {}), islands: null } })) }
    const up = game.kite ? b.kite === 'up' : !!f.up
    if (!game.kite && up) { const s = game.world.sim?._s, twa = Math.abs(b.twa), top = (game.world.sim.targetSpeed?.(twa) || 6) * 1.28; if (twa < 95) f.up = false; else if (s && s.speed < top) s.speed = Math.min(top, s.speed * (1 + 0.22 * dt)) }
    if (leg === 1) game.beat(1, game.t - f.legT > 25)
    if (leg === 2) {
      if (!f.ship && b.x > 450) { const L = game.map.lanes[0]; f.ship = game.spawn(T.ship({ path: [{ x: L.a.x - 45, z: -1650 }, { x: L.a.x - 45, z: 1650 }] }), { x: L.a.x - 45, z: -1150, heading: 180, speed: 12 }) }
      if (game.beat(2, b.x > 720)) { game.after(6, () => { game.world.audio?.horn?.('short'); game.after(1.2, () => game.world.audio?.horn?.('short')) }) }
    }
    if (leg === 3 && !f.east) { f.east = true; game.wind = { from: 85, kn: 13 } } // the breeze goes round for the run down to Stepping Stone
    if (leg === 4) { game.beat(3, up); tell(game, 'A figure on Farland pier', game.t - f.legT > 8); tell(game, 'She is surfing!', up && (b.gust || 0) > 0.4); tell(game, 'From Sea Pink, kite already coming down', game.dist(MARKS[4]) < 400) }
    tell(game, 'All clear. See you at dusk', !f.from && r && r.state === 'racing')
    tell(game, 'Well sailed up that beat', leg === 1 && !f.from)
    tell(game, 'Tell-tales streaming, boat flat', leg === 2 && f.from < 2)
    tell(game, 'Tern, pilot cutter. Tidy crossing', leg === 2 && b.x > 1000)
    tell(game, 'Halfway, and the glass is falling', leg === 5 && f.from < 5)
    tell(game, 'Skerry Light, flashing early', leg === 6 && f.from < 6)
    tell(game, 'Lantern is out on the pier head', leg === 6 && b.z > 560)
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
