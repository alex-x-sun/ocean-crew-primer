# Go sailing: the open-water game (`#/sail`)

The lessons are the school; this is where you use them. One route, `#/sail`, its own lazy chunk (`src/game/`).
Conventions are those of `docs/3d.md`: metres, Y up, north = −Z, east = +X, heading 0 = north, `wind.from` in
compass degrees, speeds in knots.

```
src/game/Game.jsx     route component: Stage3D host, loop, quest runner, HUD, input, camera
src/game/sailing.js   free sailing on world.sim: helm, sheet lever, trim assist, reef, brake, gusts, depth, collisions
src/game/race.js      game.race(): start line, countdown, rivals, positions, best time (no ghost yet)
src/game/hud.jsx      wind rose, speed, trim meter, depth, objective pointer, chart, logbook, toasts, crew calls
src/game/input.js     keyboard + touch + gamepad → { helm, sheet, brake } and one-shot actions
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
| camera | C (chase / deck), drag to look round, wheel or pinch to zoom | drag / pinch |
| logbook | L | Log button |
| trim assist | T | in the menu |

Trim assist (on by default): the lever is "power": the game keeps both sails matched to the wind and the lever's
position scales them from flapping (eased right off) to hard in; leave it in the middle band and she is trimmed.
Off: the lever is the mainsheet and the jib follows the main one-to-one.

## For the sea / world side
The game asks for `place: 'open'` (defined in src/world/env.js) (full sky to the horizon, no paper fade,
distance fog), otherwise `'sea'`. It adds `game.map.group` to `world.scene` itself.
