// Round the Islands (early winter, foredeck; the finale): once round everything on the chart, and nobody tells her what to do any more.
// Legs as the script lists them: beat to the North mark with two shifts, reach along the north of Gull Island, square across the lane,
// a spinnaker run past Farland to Stepping Stone, home through the Gate into a squall, finish between the pier lights at dusk.
import { voyage, T, at, off, mark, onKey, bell, tell } from './kit.js'
import * as store from '../save.js'

const NORTH = at('north', { x: -200, z: -700 }), GULL = at('gull', { x: -1260, z: -520 }), STONE = at('islet', { x: -520, z: -1060 }), GATE = at('gate', { x: -147, z: -250 })
// Five legs (the lane is sailed in 'lane' and 'doctor'): beat to the North mark, the north of Gull Island and its shadow, a spinnaker run
// to Stepping Stone, home through the Gate into the squall, the finish at dusk. Every mark rounded is logged: stop there, pick it up later.
const MARKS = [
  { ...NORTH, name: 'North mark' }, { x: GULL.x + 40, z: GULL.z - 360, name: 'Gull Island' },
  { ...off(STONE, 0, 130), name: 'Stepping Stone' }, { ...GATE, name: 'The Gate' }, { x: -102, z: 850, name: 'Finish' },
]

export default voyage('islands', {
  start: { x: -160, z: 600, heading: 60 }, wind: { from: 350, kn: 12 }, assists: { jib: 'manual', kite: 'manual' }, hold: 0.4,
  setup(game, f) {
    f.pin = mark(game, { shape: 'post', colour: 'orange' }, { x: -230, z: 520 }); f.cb = mark(game, { shape: 'post', colour: 'orange' }, { x: -90, z: 520 })
    for (const m of MARKS.slice(0, 3)) mark(game, { shape: 'inflatable', colour: 'yellow' }, m)
    mark(game, { shape: 'can', lit: true, flash: 2 }, { x: -62, z: 850 }); mark(game, { shape: 'cone', lit: true, flash: 2 }, { x: -142, z: 850 })
    // A long race, so every mark rounded is logged: stop when you like, and next time she is picked up there with the fleet around her.
    // Picking up uses the entry up; leave again before the next mark and the race starts from the line.
    const rs = (store.load().resume || {}).islands, from = rs && rs.leg > 0 && rs.leg < MARKS.length ? rs.leg : 0
    f.from = from; f.saved = from
    if (from) {
      store.save((s) => ({ resume: { ...(s.resume || {}), islands: null } }))
      const m = MARKS[from - 1], n = MARKS[from], hd = (Math.atan2(n.x - m.x, -(n.z - m.z)) * 180) / Math.PI
      const wind = from >= 3 ? { from: 195, kn: 15 } : from === 2 ? { from: 280, kn: 13 } : { from: 350, kn: 12 }
      const p = off(m, hd, 70)
      game.sailing.start({ x: p.x, z: p.z, heading: (hd + 360) % 360, wind })
      if (from === 2) f.west = true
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
    tell(game, 'All clear. See you at dusk', !f.from && r && r.state === 'racing')
    if (leg === 0 && r && r.state === 'racing' && !f.crossed) { // the first meeting with Sea Pink on the beat: Finn is the story of this race
      const sp = game.handles.find((h) => h.alive && h.thing.name === 'Sea Pink')
      if (sp && game.dist(sp) < 70 && sp.thing.tack && sp.thing.tack !== b.tack) { f.crossed = true; tell(game, b.tack === 'starboard' ? 'From Sea Pink, ducking your stern' : 'From Sea Pink: "Starboard!') }
    }
    tell(game, 'Well sailed up that beat', leg === 1 && !f.from)
    if (leg === 1) {
      tell(game, 'Thirty years and I still go in there', game.t - f.legT > 25)
      f.shMax = Math.max(f.shMax || 0, b.shadow || 0)
      tell(game, 'Why are you all the way out there', game.dist(MARKS[1]) < 260 && f.shMax < 0.25 && game.t - f.legT > 40)
    }
    tell(game, 'Tell-tales streaming, boat flat', leg === 2 && f.from < 2)
    if (leg === 2 && !f.west) { f.west = true; game.wind = { from: 280, kn: 13 } } // the breeze backs into the west for the run down to Stepping Stone
    if (leg === 2) { tell(game, 'From Sea Pink, alongside: "Nice hoist', up); tell(game, 'She is surfing!', up && (b.gust || 0) > 0.4); tell(game, 'From Sea Pink, kite already coming down', game.dist(MARKS[2]) < 400) }
    tell(game, 'Halfway, and the glass is falling', leg === 3 && f.from < 3)
    if (leg >= 3 && !f.sq) { // weather due by evening: nobody warns her
      f.sq = game.spawn(T.squall({ r: 250, kn: 30, from: 215 }), { x: -1100, z: -300, heading: 62, speed: 9 }); game.wind = { from: 195, kn: 15 }
    }
    if (leg === 3 && f.sq?.alive) tell(game, 'The Marigold, hauling pots', b.reef > 0 && game.dist(f.sq) > 320)
    if (f.sq?.alive) { tell(game, 'From Sea Pink, on her ear', f.sq.thing.at(b.x, b.z) > 0.15 || game.dist(f.sq) < 300); if (f.sq.x > 1900) f.sq.remove() }
    tell(game, 'Skerry Light, flashing early', leg === 4 && f.from < 4)
    tell(game, 'Lantern is out on the pier head', leg === 4 && b.z > 560)
    if (leg >= 4 && !f.dusk) { f.dusk = true; game.setTime('dusk') }
    if (fin && !f.said) {
      f.said = true; const B = game.quest.beats, pos = r ? r.position : 1
      tell(game, pos === 1 ? 'Tern takes the gun' : 'Tern finishes')
      game._sayFree = game.t + 6
      for (const st of ['Who taught you to drop a kite', 'Thirty years I have had her', 'Papers are in there']) { const l = B.find((x) => x.text.startsWith(st)); if (l) game.speak(l.who, l.text) }
    }
    f.leg_ = leg; f.fin = fin
  },
  checks: (game, f, ck) => { const l = f.leg_ || 0; return [ck(0, l > 0 || f.fin), ck(1, l > 1 || f.fin), ck(2, l > 2 || f.fin), ck(3, l > 3 || f.fin), ck(4, f.fin)] },
})
