# Go sailing: the open-water game (`#/sail`)

The lessons are the school; this is where you use them. One route, `#/sail`, its own lazy chunk (`src/game/`).
Conventions are those of `docs/3d.md`: metres, Y up, north = −Z, east = +X, heading 0 = north, `wind.from` in
compass degrees, speeds in knots.

```
src/game/Game.jsx     route component: Stage3D host, loop, quest runner, HUD, input, camera
src/game/sailing.js   free sailing on world.sim: helm, sheet lever, trim assist, reef, brake, gusts, depth, collisions
src/game/race.js      game.race(): start line, countdown, rivals, positions, best time (no ghost yet)
src/game/hud.jsx      wind rose, speed, trim meter, depth, objective pointer, chart, logbook, toasts, crew calls
src/game/input.js     keyboard + touch + gamepad → { helm, sheet, brake, jibP, jibS } and one-shot actions
src/game/levels.js    the control ladder (helm → trim → reef → foredeck) and the modes (cruise / sport / acro / free roam)
src/game/save.js      localStorage 'ocean-crew-primer:game:v1'
src/game/dev-stubs.js a flat sea, two marks, one passage: used only while map.js / things.js / quests.js are missing
src/game/map.js       CONTENT  the archipelago
src/game/things.js    CONTENT  things on the water
src/game/quests.js    CONTENT  the passages
```

## What content modules export (exact)

### `map.js`
```js
export function buildMap(world) → {
  group,                    // THREE.Group, already positioned in world space; the game adds/removes it from world.scene
  size,                     // metres across (the chart shows −size/2 … +size/2 on both axes, centred on 0,0)
  depthAt(x, z),            // metres of water under the surface. ≤ 0 = land or drying rock. Must be cheap (called ~40×/frame).
  heightAt(x, z),           // optional: land height above the sea (for the chart's shading)
  places: { [id]: { x, z, name, kind } },   // kind: 'harbour' | 'light' | 'village' | 'cove' | 'reef' | 'mark' | 'rock' | 'lane' …
  spawn: { x, z, heading }, // where a free sail starts (in deep water, already clear of the harbour mouth)
  lanes: [{ a: {x,z}, b: {x,z}, width }],   // shipping lanes, for the chart
  update(dt, t),            // optional, every frame
  dispose(),
}
```
The game samples `depthAt` on a grid once to draw the chart; land is where depth ≤ 0, shallows are < 3 m.
The boat grounds where `depthAt` < her draught (about 2 m) and gets a depth alarm below 4 m.

### `things.js`
Named factories. Each returns `{ group, radius, update?(dt, t, game), dispose?() }`. `radius` (m) is the collision
circle; 0 or undefined = nothing to hit (a bottle, gulls). Pass options as one object.
```js
export function crate(o), bottle(o), mark({ colour, shape }), rock(o), ferry(o), ship(o), fishingBoat(o),
                lighthouse(o), pier(o), village(o), squall({ r, kn }), gulls(o), dolphin(o), wreck(o) …
```
A thing may carry `thing.solid = false` (default true when radius > 0), `thing.wind = { r, kn, from? }` (a squall:
inside r the boat feels that wind) and `thing.speed` / `thing.heading` (the game moves it along its heading if set).
The primer's own props (`world.props.add('ship' | 'fishing' | 'motor' | 'yacht' | 'buoy', …)`) can be wrapped too:
`game.spawn({ prop: 'ship', opts: { loa: 180 }, radius: 60 }, { x, z, heading, speed })`.

### `quests.js`
```js
export const QUESTS = [{
  id, title, blurb,             // blurb: one or two lines on the passage card
  kind,                         // 'passage' | 'pickup' | 'avoid' | 'wind' | 'race' : shown as a small label
  chartIcon,                    // one character or short word for the chart pin
  requires: [ids],              // passages that must be done first ([] = open from the start)
  start: { place } | { x, z, heading },
  wind: { from, kn },  time: 'day' | 'dusk',
  setup(game) → cleanup fn | void,           // spawn things, set game.marker, game.say; return a function that undoes timers
  tick?(game, dt),                            // optional, every frame while the passage runs
  goal: { title, checks(game) → [{ label, ok, off }], hold?, doneText },   // same shape as <Goal>; checks run ~8×/s
  reward: { stamp, item?, text },             // stamp: id drawn in the logbook (a word and an emoji-free glyph are enough: { stamp: 'light' })
}]
```
A passage is done when all checks are true for `hold` seconds. Nothing fails: a passage can only be not done yet.

## The `game` object (what `setup`, `tick`, `checks` receive)
```js
game.world                    // the 3D world (world.boat, world.sim, world.env, world.audio, world.fx, world.props …)
game.map                      // what buildMap returned
game.boat                     // live read-only snapshot: { x, z, heading, speed, heel, twa, awa, pointOfSail, tack, reef, luffing, stalled, depth, aground }
game.t                        // seconds since the passage started (stops while the chart or logbook is open)
game.wind                     // { from, kn } : assign to change it (game.wind = { from: 250, kn: 16 }); shifts ease in over ~6 s
game.shiftWind(byDeg, secs?)  // back (−) or veer (+) from where it is now
game.gust({ kn, secs, x?, z?, r? })   // a gust (or lull, kn negative) you can see coming as a dark patch; no x/z = on the boat
game.setTime('day' | 'dusk')

game.spawn(thing, { x, z, heading?, speed? }) → h   // h = { thing, x, z, heading, speed, remove(), alive }; h.x / h.z / h.heading / h.speed are yours to change
game.place(id) → { x, z, name, kind }
game.near(hOrPlaceOrId, r) → bool      game.dist(hOrPlaceOrId) → metres      game.bearingTo(hOrPlaceOrId) → compass degrees
game.marker(hOrPlaceOrIdOrNull, label?) // THE tracked objective: ring + beam in the world, arrow at the screen edge with distance, pin on the chart
game.say(who, text, secs = 4)          // crew call bubble ("Skipper", "Bow", "Lookout" …)
game.toast(text)                        // small passing note
game.log(text)                          // a line in the logbook
game.give(item) ; game.has(item) → bool ; game.take(item) ; game.count(item) → n   // cargo, for this passage and kept in the save
game.stamp(id)                          // logbook stamp (rewards call this for you)
game.bump(reason, { hard = false })     // soft consequence: jolt, sound, a logbook line; the game itself calls it on grounding/collision
game.onHit(fn(h))                       // called when the boat touches a solid thing (after the game's own bump)
game.flag                               // plain object for the passage's own state, emptied between passages
game.after(secs, fn) → cancel           // a timer on game time (cancelled when the passage ends)
game.race({ marks: [hOrPlace…], laps = 1, rivals: [{ name, hull, skill /*0..1*/ }], line?: [a, b], countdown = 20 }) → race
    // race.state: 'pre' | 'racing' | 'done' ; race.position (1-based) ; race.leg ; race.time ; race.finished ; race.best ; race.rounded(i)
    // marks are left to port unless { h, side: 's' } is given. The game draws the course on the chart and tracks the next mark with game.marker.
```
Helpers on `game` for checks: `game.stopped(kn = 1)`, `game.headToWind(deg = 35)`, `game.heading`, `game.speed`.

## Controls (always the same)
| | keyboard | touch |
|---|---|---|
| helm | A / D or ← / → (self-centres) | the Helm, bottom left; or drag the wheel on the boat |
| sheet | W = sheet in, S = ease (↑ / ↓) | the sheet lever, bottom right |
| reef in / shake out | R | Reef button |
| luff up and stop (brake) | hold Space | Brake button |
| chart | M | Chart button |
| camera | C (wide / close; always from outside the boat), drag to look round, wheel or pinch to zoom | drag / pinch |
| logbook | L | Log button |
| trim assist | T | in the menu |

Trim assist (on by default): the lever is "power": the game keeps both sails matched to the wind and the lever's
position scales them from flapping (eased right off) to hard in; leave it in the middle band and she is trimmed.
Off: the lever is the mainsheet and the jib follows the main one-to-one.

## Levels and modes (`src/game/levels.js`)
Who holds which rope is decided in one place. `LEVELS`: `helm` (the wheel; the crew trim, reef and work the foredeck) →
`trim` (+ mainsheet) → `reef` (+ reefs, heave-to) → `foredeck` (+ jib sheets, kite). `MODES`: `cruise` (aids: sheets eased
in gusts, no knock-down, gybe preventer, shoal call and a gentle hand on the wheel), `sport` (no aids; honest round-ups
and crash gybes), `acro` (everything by hand whatever the level, no aids, nobody backs the jib for you), and `free`
(free roam: `game.setMode('free')` = `game.freeSail()`, in the mode already chosen).

```js
resolve(quest, save, pick?) → { level, mode, questLevel, assists: { mainsheet, reef, jib, kite: 'auto'|'manual' }, aids: {…}, keys: [ids held] }
game.level  game.mode  game.assists  game.aids         // live; also on game.boat.level / .mode and in ui state `ctl`
game.setLevel(id)   // any time, up or down, in mid-passage too; kept in the save (save.level)
game.setMode(id)    // 'cruise' | 'sport' | 'acro' | 'free'
game.handover(level) // the moment a rope is handed over: 2.4 s of slowed time (world.timeScale), its keys lit, the CHAPTERS line spoken,
                     // and a "use it once" prompt that stays until the control is used. Marks save.handed[level].
game.boat.vmgMark   // knots made good toward the marked objective (null when nothing is marked); game.boat.vmg is along the wind (+ upwind)
```
A voyage may carry `level` (default: the script's EXISTING table, else `helm`), `introduces: <level>` and
`assists: { … }`. The level sailed is the higher of the voyage's and the player's own (`save.level`); a voyage's `assists`
apply only when the player has not asked for more than the voyage does. A voyage with `introduces` starts one level
below until the handover: the runtime calls `game.handover(introduces)` 6 s in, unless the voyage sets
`handover: 'manual'` and calls it at its own beat. A voyage that wants the crew to fly the kite for lower levels sets
`kite: true` (needs the physics side's `game.kite`). Stamps never depend on level or mode.

Crew-held ropes are trimmed to the wind of 0.8 s ago and to 94% of the best sheet, reefs go in 3 s after the wind
passes 18.5 kn (second at 24.5) and come out 9 s after it drops under 15.5: taking a rope yourself is worth a little.
Keys: mainsheet W/S (the lever), reef R, heave-to H, jib Q (port sheet) / E (starboard sheet) / both = ease (the
windward sheet backs the jib and pushes the bow off: the way out of irons at `foredeck`), kite K, pole G, luff Space,
T = next level. A key for a rope the crew still hold says whose job it is.

## For the sea / world side
The game asks for `place: 'open'` (defined in src/world/env.js) (full sky to the horizon, no paper fade,
distance fog), otherwise `'sea'`. It adds `game.map.group` to `world.scene` itself.

## Other vessels, the ghost, cargo, fog (wave G4: `fleet.js`, `cargo.js`, `fog.js`)

All three wrap `game.start` and clear themselves between passages. Nothing here can fail a passage.

### `game.fleet`: vessels that keep the rules

```js
const v = game.fleet.add({ kind: 'yacht' | 'dinghy' | 'ferry' | 'ship' | 'fishing', name,
  x, z, heading,                    // or start at route[0]
  route: ['fairway', { x, z }, …], loop, // or course: degrees (holds it for ever)
  behaviour: 'rules' | 'race',      // both sail the route by the wind and keep the rules
  speed /* knots, power */, skill /* 0.6…1.1, sail */, hull, sail, stripe, net })
v.h          // the game handle: x, z, heading, speed, remove()
v.arrived    // true at the end of a route that does not loop
game.fleet.adopt(handle)            // watch a vessel someone else sails (a race rival): encounters and hails, no steering
game.fleet.encounters               // newest last; game.fleet.active is the live one nearest in time
// { other, name, kind, rule, text, youAre: 'give-way' | 'stand-on', cpa, tcpa, dist, minDist,
//   hailed, forced, contact, held, resolved, clean }
game.fleet.quiet = true             // no teaching toasts (a crowded regatta); hails are still called
```

`rule` is one of `overtaking`, `lane` (a ship, or the ferry while she is in the lane: constrained), `fishing` (gear out), `power-sail`, `port-starboard`, `windward-leeward`.
A give-way AI alters early and by 35° or more, by choice to pass astern, and holds that until she is past. A stand-on AI holds her course; if the player stands into her she hails
("Starboard!", or five short blasts from a ship or ferry: `hailed`), and at the last moment she avoids (`forced`), except a constrained ship, which cannot.
`clean` is true when there was no contact and, with the player as give-way vessel, no hail and no forced avoidance. `held` is true while the player has not altered more than 30° since the encounter began.
Sailing AIs use `game.aero.windAt(x, z, t)` when it exists, else the wind at the player; they beat in tacks, keep 3 m under the keel (ships 9 m) and stay on the chart.
`ui.encounter` is `{ name, rule, youAre }` while one is live. `whoGivesWay(a, b, windFrom)` and `approach(a, b)` are exported for goals of your own.

### `game.ghost`: the best run again

The track is recorded at 5 Hz for every passage and kept (localStorage, one per passage, at most 12 minutes) when the passage is made faster than before.
`game.ghost.show(true | false | null)`: null is the default, which shows the ghost in races and in passages with `ghost: true`. `game.ghost.has`, `.time`, `.visible`, `.x`, `.z`,
`.lead` (metres the ghost is nearer the objective than the player). `game.ghost.set(samples, time)` sails against a scripted run (`[{ x, z, heading, heel }]` at 5 Hz). The ghost cannot be hit.

### `game.cargo`

```js
game.cargo.load({ trait: 'fragile', name: 'eggs', count: 144, unit: 'dozen', heelLimit: 25 })   // state.left, state.broken
game.cargo.load({ trait: 'perishable', name: 'bread', life: 420 })       // state.freshness 1…0, state.spoiled 0…1 (faster heeled past 22° or after a bump)
game.cargo.load({ trait: 'heavy', name: 'lamp oil' })                    // slow to gather way, carries it through a tack, +0.6 m draught
game.cargo.load({ trait: 'passenger', name: 'the doctor', deadline: 540 }) // state.comfort 1…0, state.upsets, state.timeLeft, state.late
game.cargo.load({ trait: 'tow', onReturn: true }); game.cargo.hitch()    // a dinghy on a painter: 5.5 kn limit, hard turns snatch (state.snatches)
game.cargo.state      // live, for checks; null when empty
game.cargo.line()     // 'Delivered 11 dozen and 4 eggs of 12 dozen; 8 broken on the way.'
game.cargo.deliver()  // logs that line, empties the hold, returns the last state (+ line)
```

One cargo at a time. `ui.cargo` carries a small view for the HUD.

### Fog

```js
game.setFog(1, 10)                         // 0 clear … 1 about 75 m of visibility, over 10 s; game.fog.visibility in metres
const s = game.fog.bell('fairway', { name: 'Bell', every: 3.5, range: 800, onSight })   // tolls from there: louder nearer, panned left/right; s.remove()
game.soundAt('horn', handleOrPlace, { long: true, range: 1500 })   // any one sound from a place
game.fog.seen(a)                           // within sight?
game.fog.calls = false                     // stop the bow calling bearings ("Bell fine on the port bow.")
game.fog.every = 120                       // seconds between the fleet's fog signals (power: one long; sail: one long, two short)
```

The objective beacon fades with the visibility, so in fog the ear and the compass find the mark. `world.env.setFog(k)` is the picture side.

### New places and the Sound (`map.js`)

`gullLee` (250 m off the north-east side of Gull Island: its lee in a south-westerly), `committee` (150 m north-east of the fairway buoy), `marigold` (200 m south of the Teeth, east of the Gate),
`pilot` (east of the lane, level with the wreck), `soundS`, `soundN`. `map.sound` = `{ a, b, width: 60, heading: 350, buoys }`: a channel 60 m wide and 500 m long between two sandbanks,
east of the straight line from the Gate to Skerry Light (which stays clear, 12 m least depth). Buoyed for a boat bound north: red cans to port, green cones to starboard.
For voyage `wing`, a wind from about 170° blows straight down it.

## Real sailing (physics)

- `src/game/aero.js`: `windAt(x, z, t) → { from, kn, shadow, gust }` (also `game.windAt`, `game.aero.shadowAt(x, z)`, `game.aero.calms(x, z)`). Islands cast a wind shadow some 9 to 24 heights downwind, puffy at its edges, bent round headlands. `env.setGusts` takes `s < 0` as a glassy calm patch; `alive.js` feeds them.
- `world.sim.on({ real: true, hard })` (the game only; lessons run the sim exactly as before): heel past ~22° costs speed and leeway and loads the helm (`out.weatherHelm`), reefs flatten her without costing speed when it blows, a dead run is slow and rolls, pinching feathers her upright.
- `game.boat.{ heel, weatherHelm, vmgWind, leeway, hoveTo, goosewing, kite: 'down'|'up'|'collapsed', broach, shadow, gust }`.
- `game.heaveTo(on)`, `game.kite('hoist'|'drop'|'gybe')` (hoists only between 90° and 170° true; collapses above ~82° or by the lee; `'gybe'` before gybing makes the collapse brief), `game.goosewing(on)` (wind aft of 150°; holds from about 160° to dead aft, a gybe ends it).
- Sport and Acro (`sim.opts.hard`): strong weather helm, broach under the kite past ~31° of heel, rudder reversed when going astern in irons. Cruise caps heel at 30°.
- `world.sim.polar(tws, { reef, kite, wing }) → [[twa, kn, heel]…]` every 5°, for a speed petal.

## Chapters, beats and the scripted voyages (voyages fork)

The campaign is the voyages thread's script (`src/game/script/voyages-script.js`, vendored, not edited here): 23 passages in four chapters.

- `QUESTS` is in playing order (`quest.order`); every quest carries `chapter`, `level`, `card` (the script's departure card data) and, for the scripted ones, `opening`, `beats`, `cargo`, `introduces`, `finale`. `QUESTS.chapters` is the chapter list; `game.chapters()` returns `[{ id, title, level, quests, open, done, handed }]` for a passages list grouped by chapter. `game.listing()` rows also carry `chapter, level, order, icon, card, finale`.
- The ten original passages take chapter/level/order/requires from the script's `EXISTING` table at the bottom of `quests.js`; the thirteen new ones are one module each in `src/game/voyages/` built with `voyage(id, impl)` from `voyages/kit.js`, which takes every word (title, blurb, lines, check labels, what-is-off lines, reward, log line) from the script.
- `game.beat(id, cond, line?)`: the first time `cond` is true in a passage, says `quest.beats[id]` (or `line`) and returns true. `game.beaten(id)`. `game.speak(who, text)` queues lines so they follow each other.
- Handover: the first passage of a chapter (or one with `introduces`) gets `game.intro = { level, lines }` once per save (`save.chapters[id].handover`); scripted voyages call `game.hand(intro)` at the scripted line (it calls `game.handover(level)`), other passages get it 8 s after the start. `save.chapters[id].done` is set when every passage of a chapter is made.
- `reward.items` (array) gives more than one item; `quest.logText(game)` writes the script's logbook line.
- Tools: `tools/g-voyages/starts.mjs` (start all 23, collect errors), `play.mjs` + `hooks.js` (the keyboard bot with per-voyage help).
