// The passages: what there is to play. Each one is a trip from A to B with something to get, something to keep
// clear of, and something to show for it afterwards. Nothing here is a test and nothing fails: a passage is only
// ever "not done yet". The shape of a passage is set out in docs/game.md.
import * as T from './things.js'
import { CHAPTERS, EXISTING, CARDS } from './script/voyages-script.js'
import { setHost } from './voyages/kit.js'
import bread from './voyages/bread.js'
import sheet from './voyages/sheet.js'
import eggs from './voyages/eggs.js'
import lee from './voyages/lee.js'
import lampoil from './voyages/lampoil.js'
import regatta from './voyages/regatta.js'
import leeshore from './voyages/leeshore.js'
import doctor from './voyages/doctor.js'
import fog from './voyages/fog.js'
import pilot from './voyages/pilot.js'
import wing from './voyages/wing.js'
import kite from './voyages/kite.js'
import islands from './voyages/islands.js'

const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const bell = (game) => game.world.audio?.play('bell')
const mk = (game, opts, at, label) => { const p = typeof at === 'string' ? game.place(at) : at; const h = game.spawn(T.mark(opts), { x: p.x, z: p.z }); h.name = label || p.name; return h }

// ---- things worth finding on any passage: bottles with a line of sea lore, and landmarks for the logbook ----
const BOTTLES = [
  { x: -40, z: 420, text: 'Red sky at night, sailor\'s delight. Red sky in the morning, sailor\'s warning.' },
  { x: 300, z: 60, text: 'If in doubt, let it out. A flappy sail is an unhappy sail; a strangled one is no better.' },
  { x: -430, z: -330, text: 'Where the gulls are standing, you cannot float.' },
  { x: 640, z: -640, text: 'One hand for yourself, one for the ship.' },
  { x: -820, z: 80, text: 'The time to reef is when you first think of it.' },
  { x: 560, z: 760, text: 'A steady bearing and a closing range: you are going to meet. Do something early.' },
  { x: 60, z: -820, text: 'Dark water coming means wind coming. Look upwind as often as ahead.' },
  { x: -1320, z: -180, text: 'Pale green water is thin water. Blue is deep.' },
]
const LANDMARKS = [
  { place: 'wreck', r: 110, stamp: 'the wreck', line: 'She found the Teeth in the dark. Now she marks them for everyone else.' },
  { place: 'lighthouse', r: 170, stamp: 'skerry light', line: 'Skerry Light: two red bands, and a beam you can see from the harbour mouth.' },
  { place: 'gull', r: 330, stamp: 'gull island', line: 'Gull Island. Quiet Cove on its sheltered side is the place to sit out a blow.' },
  { place: 'islet', r: 130, stamp: 'stepping stone', line: 'Stepping Stone: the smallest island on the chart.' },
]
function roam(game) {
  const f = game.flag
  f.bottles = BOTTLES.map((b, i) => (game.has('Bottle ' + (i + 1)) ? null : Object.assign(game.spawn(T.bottle({ seed: i, text: b.text }), b), { i }))).filter(Boolean)
}
function roamTick(game) {
  const f = game.flag
  if (!f.bottles) return
  for (const h of f.bottles) if (h.alive && game.near(h, 11)) {
    h.remove(); game.give('Bottle ' + (h.i + 1)); game.world.audio?.play('pop')
    game.say('Bow', 'A bottle! Message inside.', 3); game.toast('“' + BOTTLES[h.i].text + '”'); game.log('A bottle: "' + BOTTLES[h.i].text + '"')
  }
  f.lmT = (f.lmT || 0) - 1
  if (f.lmT > 0) return
  f.lmT = 20 // look round every 20 frames or so
  for (const l of LANDMARKS) if (!f['lm' + l.stamp] && game.near(l.place, l.r)) { f['lm' + l.stamp] = true; game.stamp(l.stamp); game.toast(l.line) }
}
// Things to pick up by sailing over them: `hs` are handles; calls onPick(h) once each.
function pick(game, hs, r, onPick) { for (const h of hs) if (h.alive && !h.got && game.near(h, r)) { h.got = true; onPick(h) } }
const pos = (game) => (game.boat.pointOfSail === 'in irons' ? 'In irons: steer away from the wind until the sails fill.' : null)
const upwindHelp = (game, target) => {
  const off = Math.abs(wrap180(game.bearingTo(target) - game.world.wind.from))
  return pos(game) || (off < 40 ? 'It is dead upwind: she cannot point at it. Sail as close as she will go, then tack.' : 'Steer for the marker.')
}

export const QUESTS = [
  // 1 ---------------------------------------------------------------------------------------------------------
  {
    id: 'shakedown', title: 'Shakedown', kind: 'passage', chartIcon: '1', requires: [],
    blurb: 'Out past the fairway buoy, round the orange mark, and back to the buoy. The chandler has left a box of stores out there for you.',
    start: { x: -102, z: 760, heading: 0 }, wind: { from: 300, kn: 12 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      f.fair = mk(game, { shape: 'sphere' }, 'fairway'); f.outer = mk(game, { shape: 'inflatable' }, { x: 40, z: 560 }, 'Orange mark')
      mk(game, { shape: 'can' }, { x: -62, z: 850 }); mk(game, { shape: 'cone' }, { x: -142, z: 850 })
      f.box = game.spawn(T.crate({ seed: 3 }), { x: 22, z: 572 })
      game.marker(f.fair, 'Fairway buoy')
      game.say('Skipper', 'Steer for the red and white buoy.', 5)
      game.after(14, () => game.gust({ kn: 5, secs: 12 }))
    },
    tick(game) {
      const f = game.flag
      roamTick(game)
      if (!f.a && game.near(f.fair, 45)) { f.a = true; bell(game); game.marker(f.outer, 'Orange mark'); game.say('Skipper', 'Fairway buoy. Bear away for the orange mark.', 5) }
      if (f.a && !f.gotBox && game.near(f.box, 12)) { f.gotBox = true; f.box.remove(); game.give('Box of stores'); game.say('Bow', 'Got it! Stores aboard.', 3) }
      if (f.a && !f.b && game.near(f.outer, 40)) { f.b = true; bell(game); game.marker(f.fair, 'Fairway buoy'); game.say('Skipper', 'Round she goes. Harden up, sheet in!', 5) }
      if (f.b && !f.c && game.near(f.fair, 40)) { f.c = true; bell(game) }
    },
    goal: { title: 'Out to the fairway buoy, round the orange mark, and back', doneText: 'There and back. She is yours to sail.', hold: 0.5,
      checks: (game) => { const f = game.flag; return [
        { label: 'Fairway buoy', ok: !!f.a, off: pos(game) || 'Steer for the red and white buoy ahead.' },
        { label: 'Orange mark', ok: !!f.b, off: f.a ? 'Bear away to the east: the orange mark, with the box of stores bobbing beside it.' : 'After the fairway buoy.' },
        { label: 'Back to the fairway buoy', ok: !!f.c, off: f.b ? upwindHelp(game, 'fairway') : 'After the orange mark.' },
      ] } },
    reward: { stamp: 'shakedown', item: 'House burgee', text: 'A box of stores aboard and a burgee for the masthead.' },
  },
  // 2 ---------------------------------------------------------------------------------------------------------
  {
    id: 'hat', title: 'Hat overboard', kind: 'pickup', chartIcon: 'H', requires: ['shakedown'],
    blurb: 'A gust takes the skipper\'s best hat. Go back for it, and arrive slowly enough to pick it up: the same turn that one day gets a person back.',
    start: { x: -60, z: 420, heading: 70 }, wind: { from: 330, kn: 13 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      game.say('Skipper', 'My hat!', 3)
      game.after(3, () => {
        const b = game.boat
        f.hat = game.spawn(T.barrel({ seed: 2 }), { x: b.x - 120, z: b.z + 45, heading: 150, speed: 0.8 })
        game.marker(f.hat, 'The hat'); game.say('Skipper', 'Astern! Turn back, come up from downwind.', 6)
      })
    },
    tick(game) {
      const f = game.flag
      roamTick(game)
      if (!f.hat || f.got) return
      if (game.near(f.hat, 12)) {
        if (Math.abs(game.speed) < 2.2) { f.got = true; f.hat.remove(); game.give('The skipper\'s hat'); game.say('Skipper', 'Dripping, but mine. Nicely stopped.', 4) }
        else if (!f.fastT || game.t - f.fastT > 6) { f.fastT = game.t; f.passes = (f.passes || 0) + 1; game.say('Bow', 'Too fast! ' + Math.round(game.speed * 10) / 10 + ' knots. Come round again.', 3) }
      }
    },
    goal: { title: 'Pick up the hat: get beside it, going slowly', doneText: 'Hat recovered. That approach, slow and from downwind, is the one that matters.', hold: 0.3,
      checks: (game) => { const f = game.flag, d = f.hat ? game.dist(f.hat) : 999; return [
        { label: 'Beside the hat', ok: !!f.got || d < 12, off: !f.hat ? 'Watch where it lands.' : d > 80 ? 'Turn back for it. Keep your eye on it: a hat is small in a big sea.' : 'Closer: within a boathook\'s reach.' },
        { label: 'Under 2 knots when you get there', ok: !!f.got, off: d < 60 ? 'Slow down: point up into the wind and let the sails flap (hold Space), or ease the sheet right out.' : 'Plan to arrive heading up into the wind, so you can stop.' },
      ] } },
    reward: { stamp: 'hat', item: 'Boathook', text: 'One wet hat, and a boathook for next time.' },
  },
  // 3 ---------------------------------------------------------------------------------------------------------
  {
    id: 'mail', title: 'Mail for the light', kind: 'passage', chartIcon: 'M', requires: ['shakedown'],
    blurb: 'The keeper on Skerry Light is waiting for the post. It is dead upwind, and the Teeth lie across the way: there is one gap. Beat up to it and through.',
    start: { x: -90, z: 10, heading: 30 }, wind: { from: 338, kn: 13 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      game.give('Mail bag')
      f.n = mk(game, { shape: 'east' }, { x: -190, z: -245 }, 'the Gate'); f.s = mk(game, { shape: 'west' }, { x: -104, z: -255 }, 'the Gate') // one on each end of the gap, clear of the centreline
      f.gulls = game.spawn(T.gulls({ n: 9, r: 34 }), { x: -330, z: -225 })
      game.marker('gate', 'The Gate')
      game.say('Skipper', 'Dead upwind. We zig-zag: close-hauled, then tack.', 6)
      return () => { if (!game.flag.delivered) game.take('Mail bag') }
    },
    tick(game) {
      const f = game.flag, b = game.boat
      roamTick(game)
      if (!f.warned && b.depth < 6 && b.z < 0) { f.warned = true; game.say('Lookout', 'Reef ahead! The gap is between the buoys.', 6) }
      if (!f.gate && (game.near('gate', 30) || (b.z < -280 && Math.abs(b.x + 147) < 90))) { f.gate = true; bell(game); game.marker('light', 'Skerry Light jetty'); game.say('Skipper', 'Through the Gate. Now the lighthouse jetty.', 5) }
      if (f.gate && !f.delivered && game.near('light', 55) && game.stopped(1.6)) { f.delivered = true; game.take('Mail bag'); game.say('Keeper', 'The post! Here, take this chart.', 6) }
    },
    goal: { title: 'Beat up through the Gate and stop at the lighthouse jetty', doneText: 'Mail delivered. You sailed where the wind would not let you point: that is beating.', hold: 0.5,
      checks: (game) => { const f = game.flag; return [
        { label: 'Through the Gate in the reef', ok: !!f.gate, off: game.boat.depth < 5 ? 'Shoaling! Turn away from the pale water.' : upwindHelp(game, 'gate') },
        { label: 'At the jetty', ok: !!f.delivered || (f.gate && game.near('light', 55)), off: f.gate ? upwindHelp(game, 'light') : 'After the Gate.' },
        { label: 'Stopped to hand the bag over', ok: !!f.delivered, off: f.gate && game.near('light', 120) ? 'Slow right down: luff up (hold Space) and let her stop beside the jetty.' : 'Arrive slowly.' },
      ] } },
    reward: { stamp: 'mail', item: 'Chart: northern sheet', text: 'The keeper\'s thanks, and the northern sheet of the chart.' },
  },
  // 4 ---------------------------------------------------------------------------------------------------------
  {
    id: 'flotsam', title: 'Flotsam', kind: 'pickup', chartIcon: 'F', requires: ['mail'],
    blurb: 'A coaster has lost her deck cargo and it is drifting down on the Teeth. Six crates: get to them before the reef does. Mind where the gulls are.',
    start: { x: -260, z: 330, heading: 330 }, wind: { from: 215, kn: 12 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      f.n = 0; f.lost = 0
      const drop = (i, x, z) => Object.assign(game.spawn(i % 3 === 2 ? T.barrel({ seed: i }) : T.crate({ seed: i }), { x, z, heading: 35, speed: 0.9 }), { i })
      f.drop = drop
      f.crates = [[-380, 150], [-250, 60], [-140, 120], [-30, 20], [70, 80], [-310, -20]].map(([x, z], i) => drop(i, x, z))
      f.gulls = game.spawn(T.gulls({ n: 10, r: 36 }), { x: -60, z: -235 })
      game.marker(f.crates[1], 'Crate')
      game.say('Skipper', 'Crates drifting onto the reef. Sail over them!', 6)
    },
    tick(game) {
      const f = game.flag
      roamTick(game)
      pick(game, f.crates, 10, (h) => { h.remove(); f.n++; game.world.audio?.play('splash'); game.toast('Crate ' + f.n + ' of 6 aboard') })
      for (const h of f.crates) if (h.alive && !h.got && game.map.depthAt(h.x, h.z) < 1.4) { // the reef got there first: another one turns up to windward
        h.got = true; h.remove(); f.lost++
        game.toast('One crate went on the reef. Another is drifting down: go for it sooner.')
        const b = game.boat; f.crates.push(f.drop(f.crates.length, Math.max(-600, Math.min(300, b.x - 120)), 160))
      }
      const next = f.crates.filter((h) => h.alive && !h.got).sort((a, b) => game.dist(a) - game.dist(b))[0]
      if (next && f.tracked !== next) { f.tracked = next; game.marker(next, 'Crate') }
      if (!f.warn && game.boat.depth < 5) { f.warn = true; game.say('Lookout', 'Breakers! Leave that one, bear away.', 5) }
    },
    goal: { title: 'Pick up six crates before they drift onto the reef', doneText: 'Six crates saved from the Teeth.', hold: 0.3,
      checks: (game) => { const f = game.flag; return [
        { label: (f.n || 0) + ' of 6 aboard', ok: f.n >= 6, off: pos(game) || (game.boat.depth < 4.5 ? 'Too shallow here: bear away from the reef and take a crate that is still in deep water.' : 'Sail right over the nearest crate. Take the ones closest to the reef first.') },
      ] } },
    reward: { stamp: 'salvage', item: 'Salvage pennant', text: 'The coaster\'s master sends his thanks and a pennant.' },
  },
  // 5 ---------------------------------------------------------------------------------------------------------
  {
    id: 'lane', title: 'The lane', kind: 'avoid', chartIcon: 'L', requires: ['mail'],
    blurb: 'Fish for the harbour is waiting in Farland village, on the far side of the shipping lane. Ships in the lane cannot stop or turn for you. Cross quickly, square across, and go behind them.',
    start: { x: 560, z: 60, heading: 90 }, wind: { from: 185, kn: 13 }, time: 'day',
    setup(game) {
      const f = game.flag, L = game.map.lanes[0]
      roam(game)
      f.L = L
      const up = [{ x: L.a.x + 45, z: 1650 }, { x: L.a.x + 45, z: -1650 }], down = [{ x: L.a.x - 45, z: -1650 }, { x: L.a.x - 45, z: 1650 }]
      f.traffic = [
        game.spawn(T.ship({ path: down }), { x: L.a.x - 45, z: -1250, heading: 180, speed: 13 }),
        game.spawn(T.ferry({ path: up }), { x: L.a.x + 45, z: 900, heading: 0, speed: 11 }),
        game.spawn(T.ship({ path: up, hull: 0x2a4d6e }), { x: L.a.x + 45, z: 1640, heading: 0, speed: 12 }),
        game.spawn(T.ferry({ path: down }), { x: L.a.x - 45, z: -300, heading: 180, speed: 10 }),
      ]
      mk(game, { shape: 'pillar', colour: 'yellow', flag: true }, 'laneWest', 'Lane edge'); mk(game, { shape: 'sphere' }, 'villageOff')
      game.marker('villageOff', 'Farland village')
      game.say('Skipper', 'Shipping lane ahead. Wait for a gap.', 7)
    },
    tick(game) {
      const f = game.flag, b = game.boat, L = f.L
      roamTick(game)
      const inLane = Math.abs(b.x - L.a.x) < L.width / 2
      if (inLane) { f.laneT = (f.laneT || 0) + 1; if (Math.abs(Math.abs(wrap180(b.heading)) - 90) < 28) f.squareT = (f.squareT || 0) + 1 }
      if (b.x < L.a.x - L.width / 2 - 30 && f.redo) { f.redo = false; f.laneT = 0; f.squareT = 0; game.say('Skipper', 'Clear. Wait for a gap, then straight across.', 4) }
      for (const h of f.traffic) {
        const d = game.dist(h), rel = wrap180(Math.atan2(b.x - h.x, -(b.z - h.z)) * 57.2958 - h.heading)
        if (d < h.thing.radius + 75 && !f.redo && inLane && !f.crossed) { f.redo = true; f.close = (f.close || 0) + 1; game.world.audio?.horn?.('short'); game.after(1.2, () => game.world.audio?.horn?.('short')); game.say(h.thing.name, 'Five short blasts: keep clear!', 5); game.log('Close quarters with the ' + h.thing.name + ' in the lane.') }
        else if (d < 420 && Math.abs(rel) < 22 && inLane && (!f.aheadT || game.t - f.aheadT > 12)) { f.aheadT = game.t; game.say('Lookout', 'Ship closing! Go astern of her.', 4) }
      }
      if (!f.crossed && b.x > L.a.x + L.width / 2 + 20 && !f.redo) { f.crossed = true; bell(game); game.marker('village', 'Farland village'); game.say('Skipper', 'Across! Into the cove, stop at the pier.', 4) }
      if (f.crossed && !f.fish && game.near('village', 70) && game.stopped(2)) { f.fish = true; game.give('Boxes of mackerel'); game.say('Fishwife', 'Six boxes, still flapping. Mind the ferry!', 5) }
    },
    goal: { title: 'Cross the shipping lane and fetch the fish from Farland village', doneText: 'Across the lane like a seaman: square, quick, and astern of the big ones.', hold: 0.5,
      checks: (game) => { const f = game.flag, sq = (f.squareT || 0) / Math.max(1, f.laneT || 0); return [
        { label: 'Across the lane, clear of traffic', ok: !!f.crossed, off: f.redo ? 'Too close to that one. Back out to the west of the lane and cross again, behind the ship, not ahead of her.' : 'Wait for a gap. Aim behind a ship\'s stern, never across her bows.' },
        { label: 'Crossed square (heading about east)', ok: !!f.crossed && sq > 0.6, off: f.crossed ? 'You went across at a slant, which keeps you in the lane longer. It still counts on the way back: sail out west and cross again at right angles.' : 'Keep your heading at right angles to the lane, even if the tide of ships tempts you to dodge along it.' },
        { label: 'Fish aboard at the village pier', ok: !!f.fish, off: f.crossed ? (game.near('village', 70) ? 'Slow down and stop at the pier (hold Space to luff).' : 'Into the cove: the village pier.') : 'After the lane.' },
      ] } },
    reward: { stamp: 'the lane', item: 'Farland pennant', items: ['Farland pennant', 'Chart: eastern sheet'], text: 'Mackerel for the harbour, the village pennant, and the eastern sheet of the chart: Farland drew it themselves.' },
  },
  // 6 ---------------------------------------------------------------------------------------------------------
  {
    id: 'header', title: 'Header', kind: 'wind', chartIcon: 'W', requires: ['mail'],
    blurb: 'A beat to the North mark, and the wind will not stay put. When it heads you, your bows are pushed away from the mark: tack, and the same shift lifts you towards it.',
    start: { x: -520, z: -330, heading: 35 }, wind: { from: 350, kn: 12 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      f.m = mk(game, { shape: 'inflatable', colour: 'yellow' }, 'north', 'North mark')
      game.marker(f.m, 'North mark')
      game.say('Skipper', 'Close-hauled on starboard. Watch for a shift.', 6)
      f.base = 350; f.phase = 0
      const shift = (by, text) => { game.shiftWind(by, 8); f.shiftT = game.t; f.tacksAt = game.stats?.tacks || 0; f.phase++; game.say('Skipper', text, 6); game.toast(by > 0 ? 'Wind veering ' + by + '°' : 'Wind backing ' + -by + '°') }
      game.after(25, () => shift(32, 'Headed! Tack!'))
      game.after(75, () => shift(-45, 'Wind backing. Headed on port: tack!'))
      game.after(125, () => { shift(20, 'Shifting again. Headed? Tack.'); game.gust({ kn: 6, secs: 16 }) })
    },
    tick(game) {
      const f = game.flag
      roamTick(game)
      if (f.shiftT != null && !f['used' + f.phase] && game.t - f.shiftT < 35 && (game.stats?.tacks || 0) > f.tacksAt) { f['used' + f.phase] = true; f.used = (f.used || 0) + 1; game.say('Skipper', 'Lifted! Pointing at the mark now.', 4) }
      if (!f.done && game.near(f.m, 38)) { f.done = true; bell(game) }
    },
    goal: { title: 'Beat to the North mark; tack when the wind heads you', doneText: 'Made the mark. The wind shifted three times and you used it.', hold: 0.3,
      checks: (game) => { const f = game.flag, b = game.boat, vmgOff = Math.abs(wrap180(game.bearingTo('north') - b.heading)); return [
        { label: 'Tacked on a shift' + (f.used ? ' (' + f.used + ')' : ''), ok: !!f.used || !!f.done, off: f.shiftT == null ? 'Sail close-hauled and wait for it: the wind will move.' : vmgOff > 60 && b.pointOfSail === 'close-hauled' ? 'You are close-hauled but pointing ' + Math.round(vmgOff) + '° off the mark: headed. Tack and the other board points nearly at it.' : 'When the bows fall away from the mark with the sails still full, that is a header: tack.' },
        { label: 'North mark', ok: !!f.done, off: upwindHelp(game, 'north') },
      ] } },
    reward: { stamp: 'windshift', item: 'Tactical compass', text: 'A compass with a memory. It shows whether this wind is lifting you towards the mark or heading you away.' },
  },
  // 7 ---------------------------------------------------------------------------------------------------------
  {
    id: 'squall', title: 'Squall line', kind: 'wind', chartIcon: 'S', requires: ['header'],
    blurb: 'A black cloud with a grey skirt is marching in from the south-west. Reef before it reaches you, ride it out, and tuck into Quiet Cove behind Gull Island.',
    start: { x: -380, z: 180, heading: 290 }, wind: { from: 235, kn: 13 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      f.sq = game.spawn(T.squall({ r: 260, kn: 31, from: 255 }), { x: -1150, z: 310, heading: 55, speed: 12 })
      f.sq2 = game.spawn(T.squall({ r: 190, kn: 27, from: 250 }), { x: -1650, z: 220, heading: 55, speed: 11 })
      mk(game, { shape: 'cone' }, { x: -1010, z: -330 }, 'Cove entrance')
      game.marker('cove', 'Quiet Cove')
      game.say('Skipper', 'Squall to the south-west. Reef now: R!', 7)
    },
    tick(game) {
      const f = game.flag, b = game.boat
      roamTick(game)
      const inside = Math.max(f.sq.thing.at(b.x, b.z), f.sq2.alive ? f.sq2.thing.at(b.x, b.z) : 0)
      if (b.reef > 0 && !f.reefed) { f.reefed = true; f.early = !f.hit; game.say('Skipper', f.early ? 'Reefed in good time. Well done.' : 'Reefed at last. She stands up.', 4) }
      if (inside > 0.2 && !f.hit) { f.hit = true; game.say('Lookout', 'Here it comes!', 3); game.world.audio?.play('whoosh') }
      if (inside > 0.5 && b.reef === 0 && (!f.flatT || game.t - f.flatT > 9)) { f.flatT = game.t; f.flat = (f.flat || 0) + 1; game.bump('Knocked flat in the squall: too much sail up.', { hard: true }); game.say('Skipper', ['On her ear! Ease sheet, reef: R!', 'Flogging! Too much sail: R!', 'Knocked flat again. Reef her: R!'][(f.flat - 1) % 3], 4) }
      if (f.hit && inside === 0 && !f.through && game.t > 40) { f.through = true; game.say('Skipper', 'Through it. Keep the reef in.', 5) }
      for (const s of [f.sq, f.sq2]) if (s.alive && (s.x > 1900 || s.z < -1900)) s.remove()
      if (!f.in && game.near('cove', 80) && game.stopped(1.8)) { f.in = true; bell(game) }
    },
    goal: { title: 'Reef before the squall hits, then shelter in Quiet Cove', doneText: 'Snug in the cove while it blows itself out.', hold: 0.5,
      checks: (game) => { const f = game.flag, b = game.boat; return [
        { label: 'Reef in', ok: !!f.reefed, off: f.hit ? 'Too much sail for this: press R to reef, and ease the sheet while you do.' : 'Reef now, before the dark water reaches you: press R.' },
        { label: 'In Quiet Cove', ok: !!f.in || game.near('cove', 80), off: b.depth < 4.5 ? 'Shoaling: keep to the blue water. The cove opens to the south-east.' : upwindHelp(game, 'cove') + ' The cove is on the south-east side of Gull Island.' },
        { label: 'Stopped, out of the wind', ok: !!f.in, off: game.near('cove', 160) ? 'Luff up and let her stop (hold Space).' : 'Get there first.' },
      ] } },
    reward: { stamp: 'squall', item: 'Storm jib', items: ['Storm jib', 'Barometer'], text: 'A storm jib for the sail locker, and a barometer for the bulkhead. When the needle drops, the weather is already on its way.' },
  },
  // 8 ---------------------------------------------------------------------------------------------------------
  {
    id: 'race', title: 'Wednesday night race', kind: 'race', chartIcon: 'R', requires: ['header'],
    blurb: 'Three boats from the club, a short course off the harbour, one lap: up to the windward mark, a reach across, a run home. Be on the line when the gun goes, not before it.',
    start: { x: -160, z: 600, heading: 60 }, wind: { from: 355, kn: 12 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      const W = { x: -130, z: 180, name: 'Windward mark' }, R = { x: 240, z: 330, name: 'Reach mark' }, Fn = { x: -160, z: 520, name: 'Finish' }
      f.pin = mk(game, { shape: 'post', colour: 'orange' }, { x: -230, z: 520 }, 'Pin end'); f.boat = mk(game, { shape: 'post', colour: 'orange' }, { x: -90, z: 520 }, 'Committee end')
      mk(game, { shape: 'inflatable', colour: 'yellow' }, W); mk(game, { shape: 'inflatable' }, R)
      f.race = game.race?.({ marks: [{ h: W, side: 's' }, { h: R, side: 's' }, Fn], laps: 1, countdown: 25, rivals: [{ name: 'Kittiwake', skill: 0.55, hull: 0xb23a3a }, { name: 'Sea Pink', skill: 0.7, hull: 0x2f6f8f }, { name: 'Old Harry', skill: 0.4, hull: 0x3f8f5a }] })
      if (!f.race) { f.legs = [W, R, Fn]; f.leg = 0; game.marker(W, W.name) } // no race runtime: sail the course alone
      game.say('Committee', 'Twenty-five seconds. Line between the orange flags.', 6)
    },
    tick(game) {
      const f = game.flag
      roamTick(game)
      if (f.race) {
        if (f.race.state === 'pre' && game.boat.z < 515 && !f.early) { f.early = true; game.say('Committee', 'Over early! Dip back behind the line.', 4) }
        if (f.race.state === 'pre' && game.boat.z >= 520) f.early = false
        // over the line at the gun: nothing counts until she has dipped back behind it (no penalty beyond the time it costs)
        if (f.race.state === 'racing' && !f.gun) { f.gun = true; if (game.boat.z < 518) { f.race.hold = true; game.say('Committee', 'Over early! Go back round.', 5); game.toast('Over the line at the gun: dip back behind it') ; game.marker({ x: -160, z: 535 }, 'Back behind the line') } }
        if (f.race.hold && game.boat.z >= 522) { f.race.hold = false; game.say('Committee', 'Clear. Race on!', 3); game.marker({ x: -130, z: 180 }, 'Windward mark') }
        if (f.race.finished && !f.said) { f.said = true; game.say('Committee', ['', 'First across the line!', 'Second. Close racing.', 'Third.', 'Fourth. You sailed the course.'][f.race.position] || 'Finished.', 5) }
      } else if (f.leg < f.legs.length && game.near(f.legs[f.leg], 38)) { f.leg++; bell(game); if (f.legs[f.leg]) game.marker(f.legs[f.leg], f.legs[f.leg].name) }
    },
    goal: { title: 'Sail the course: windward mark, reach mark, finish', doneText: 'Finished. Your time is in the logbook: beat it next Wednesday.', hold: 0.3,
      checks: (game) => { const f = game.flag, r = f.race, leg = r ? r.leg : f.leg, fin = r ? r.finished : f.leg >= 3; return [
        { label: 'Windward mark', ok: leg > 0 || fin, off: r && r.state === 'pre' ? 'Stay close behind the line and be moving when the gun goes.' : upwindHelp(game, { x: -130, z: 180 }) + ' Leave it to starboard.' },
        { label: 'Reach mark', ok: leg > 1 || fin, off: 'Bear away and ease the sheet: a reach is her fastest point of sail. Leave the mark to starboard.' },
        { label: 'Finish' + (r && fin ? ': place ' + r.position : ''), ok: !!fin, off: 'Downwind to the line. Ease right out; watch for the gybe.' },
      ] } },
    reward: { stamp: 'wednesday race', item: 'Racing pennant', text: 'A racing pennant, and a time to beat.' },
  },
  // 9 ---------------------------------------------------------------------------------------------------------
  {
    id: 'rally', title: 'The Rock Garden', kind: 'race', chartIcon: 'G', requires: ['flotsam'],
    blurb: 'Six gates through the rocks north of the reef, against the clock. Every rock has white water round it; every gate is a pair of flags. Tight turns, quick sheets.',
    start: { x: -380, z: -460, heading: 245 }, wind: { from: 170, kn: 12 }, time: 'day',
    setup(game) {
      const f = game.flag
      roam(game)
      f.gates = game.map.courses.rally.map(([a, b], i) => ({ a, b, mid: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, name: 'Gate ' + (i + 1) }, w: Math.hypot(a.x - b.x, a.z - b.z), ha: mk(game, { shape: 'post', colour: i % 2 ? 'yellow' : 'orange' }, a), hb: mk(game, { shape: 'post', colour: i % 2 ? 'yellow' : 'orange' }, b) }))
      f.i = 0; f.gulls = game.spawn(T.gulls({ n: 8, r: 30 }), { x: -700, z: -760 })
      game.marker(f.gates[0].mid, 'Gate 1')
      game.say('Skipper', 'Between the flags. Clock starts at gate one.', 5)
    },
    tick(game) {
      const f = game.flag, g = f.gates[f.i]
      roamTick(game)
      if (g && game.near(g.mid, g.w / 2 + 3)) {
        if (f.i === 0) f.t0 = game.t
        f.i++; bell(game)
        const n = f.gates[f.i]
        if (n) { game.marker(n.mid, n.mid.name); game.toast('Gate ' + f.i + ' of ' + f.gates.length) } else { f.time = game.t - f.t0; game.say('Skipper', 'All six: ' + Math.round(f.time) + ' seconds!', 5) }
      }
    },
    goal: { title: 'Thread the six gates of the Rock Garden', doneText: 'Six gates, no paint left on the rocks.', hold: 0.3,
      checks: (game) => { const f = game.flag; return [
        { label: 'Gates: ' + (f.i || 0) + ' of 6', ok: f.i >= 6, off: pos(game) || (game.boat.depth < 4 ? 'Rocks! Steer for the blue water, then line the gate up again.' : 'Between the next pair of flags. Set up wide so you come through straight.') },
      ] } },
    reward: { stamp: 'rock garden', item: 'Pilot\'s whistle', text: 'A pilot\'s whistle: you know these rocks now.' },
  },
  // 10 --------------------------------------------------------------------------------------------------------
  {
    id: 'lastlight', title: 'Last light', kind: 'passage', chartIcon: 'N', requires: ['squall', 'lane'],
    blurb: 'Dusk, and home is on the far side of the Teeth. Find the Gate by its flashing buoys, leave the fishing boat\'s net alone, and follow the pier lights in: red to port, green to starboard.',
    start: { x: -20, z: -480, heading: 205 }, wind: { from: 300, kn: 11 }, time: 'dusk',
    setup(game) {
      const f = game.flag
      roam(game)
      f.n = mk(game, { shape: 'east', lit: true, flash: 1 }, { x: -190, z: -245 }); f.s = mk(game, { shape: 'west', lit: true, flash: 3 }, { x: -104, z: -255 })
      f.fair = mk(game, { shape: 'sphere', lit: true, flash: 4 }, 'fairway')
      mk(game, { shape: 'can', lit: true, flash: 2 }, { x: -62, z: 850 }); mk(game, { shape: 'cone', lit: true, flash: 2 }, { x: -142, z: 850 })
      f.fb = game.spawn(T.fishingBoat({ path: [{ x: -420, z: 330 }, { x: 180, z: 250 }], loop: false, net: 110 }), { x: -420, z: 330, heading: 80, speed: 3 })
      game.marker('gate', 'The Gate')
      game.say('Skipper', 'Light is going. Steer between the flashing buoys.', 7)
    },
    tick(game) {
      const f = game.flag, b = game.boat
      roamTick(game)
      if (!f.gate && (game.near('gate', 30) || (b.z > -220 && Math.abs(b.x + 147) < 90))) { f.gate = true; bell(game); game.marker(f.fair, 'Fairway buoy'); game.say('Skipper', 'Through. Fishing boat ahead: mind her nets.', 8) }
      if (f.fb.alive && f.fb.thing.overNet(b.x, b.z) && (!f.netT || game.t - f.netT > 8)) { f.netT = game.t; f.net = (f.net || 0) + 1; game.bump('Sailed over a fishing net.', {}); game.say('Fisherman', 'Oi! That is my net!', 4) }
      if (f.gate && !f.fw && game.near(f.fair, 55)) { f.fw = true; bell(game); game.marker('harbour', 'Holm Harbour'); game.say('Skipper', 'Fairway buoy. Red to port, green to starboard.', 5) }
      if (f.fw && !f.home && game.near('harbour', 110) && game.stopped(2)) { f.home = true; bell(game) }
    },
    goal: { title: 'Home in the dusk: the Gate, the fairway buoy, the harbour', doneText: 'Alongside in the last of the light. A proper day\'s sailing.', hold: 0.6,
      checks: (game) => { const f = game.flag; return [
        { label: 'South through the Gate', ok: !!f.gate, off: game.boat.depth < 5 ? 'Breakers close ahead: that is the reef, not the Gate. Find the two flashing buoys.' : 'Steer for the gap between the two flashing buoys.' },
        { label: 'Fairway buoy', ok: !!f.fw, off: f.gate ? 'The single long flash, to the south. Keep clear of the fishing boat\'s line of floats.' : 'After the Gate.' },
        { label: 'Inside the harbour, stopped', ok: !!f.home, off: f.fw ? (game.near('harbour', 110) ? 'Take the way off her: luff up (hold Space).' : 'Between the pier heads: red to port, green to starboard.') : 'After the fairway buoy.' },
      ] } },
    reward: { stamp: 'last light', item: 'Harbour master\'s lantern', text: 'The harbour master hangs a lantern out for you. Every stamp in the book is a thing you can now do.' },
  },
]

// ---- the campaign (the voyages thread's script, ./script/voyages-script.js) -----------------------------------------
// Twenty-three passages in four chapters; each chapter hands one more job to the player (helm, mainsheet, reefing, the whole boat).
// The ten above take their chapter, level, order and (where it changed) `requires` from the script's EXISTING table;
// the thirteen new ones each have a module in ./voyages. QUESTS is in playing order, and QUESTS.chapters carries the chapter list.
for (const e of EXISTING) {
  const q = QUESTS.find((x) => x.id === e.id)
  if (!q) continue
  q.chapter = e.chapter; q.level = e.level; q.order = e.order
  if (e.requires) q.requires = e.requires
}
QUESTS.push(bread, sheet, eggs, lee, lampoil, regatta, leeshore, doctor, fog, pilot, wing, kite, islands)
for (const q of QUESTS) q.card = q.card || CARDS.find((c) => c.id === q.id) || null
QUESTS.sort((a, b) => (a.order || 99) - (b.order || 99))
QUESTS.chapters = CHAPTERS
setHost(QUESTS)

// Free sailing puts the same bottles and landmarks out (runtime.js).
export { roam, roamTick }
