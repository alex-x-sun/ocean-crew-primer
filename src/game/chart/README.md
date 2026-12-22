# The living chart (`src/game/chart/`)

The game page as one sheet of a paper chart: cream paper, one ink frame, a margin column with the title
block, and a chart panel in which the 3D sea is drawn as the chart itself. Nothing here changes physics,
controls, voyages or levels.

```
look.js       the 3D look: paper sea with ink waves, depth tints and contours, graticule, hatched shadows, gusts,
              land in buff with height contours, lettering and soundings printed on the water, compass rose,
              the inked track, wind strokes. Reads waves, depth, wind and gusts from world.env's own uniforms.
Sheet.jsx     the page: <SheetFrame>, <Slot name>, <SheetTitle>, useSheetClip()
Overview.jsx  choosing a passage on the chart itself: camera overhead, passages as chart symbols, Cast off
symbols.jsx   12 chart symbols: pier light buoy wreck race anchorage bottle net fog squall lane reef
cards.js      departure cards (copied from voyage-script/voyages-script.js, export CARDS)
sheet.css     layout and the restyle of every .game-* class; loaded after game.css
```

## How it plugs in (the two patched files)

`Game.jsx`
- imports the look, the sheet and `sheet.css`; `Game()` returns `<SheetFrame>` instead of `div.game-root`.
- after `installAlive(g)`: `installChartLook(world)`, `restyle(map.group)`, place names, compass rose,
  soundings, and a tick that feeds the inked track from the boat's position.
- `useSheetClip(world, look)` keeps the sea inside the chart panel's neat line.
- camera tick: `if (g.overview) return` (the chart has the camera), and `g.cut && g.swoop` flies to the
  chase view (`cam.go(chase, 3.2 s)`) instead of cutting: that is the descent from the chart onto the boat.
- passes `look` to `<Hud>`.

`hud.jsx`
- `<Slot name="title|goal|tools|mini|call">` wrappers move the goal card, crew call, mini chart and menu
  buttons into the sheet's margin and header on wide screens. On small screens goal and call stay on the chart.
- `panel === 'passages'` renders `<Overview>` instead of the Passages tab inside `<Panel>`. The old
  `Passages` component is now unused and can be deleted.

Everything else in the HUD keeps its class names; `sheet.css` restyles them. A new control only needs a
`.cs .your-class` rule there if it should not look like the old boxed HUD.

## The look's contract with the engine
- It hides `env.sea` and `env.sky` and draws its own sea on `env.sea.geometry` with `env._seaU`'s
  `uTime uWA uWB uAmp uWindV uWindK uGust uDepthTex uDepthBox uDepthOn`. If those are renamed, look.js
  needs the same rename (one block near `const E = env._seaU`).
- `look.alive` 0..1 scales wave height and all moving ink (0 = printed chart). `look.reach` scales how far
  the drawing runs before it fades into the page. `look.flat` cuts the whole picture at the neat line.
- `restyle()` finds map meshes by name: `terrain` (redrawn), `far` (hidden), `trees` (greyed).
- `look.dispose()` puts everything back.

## Asked of the engine thread (small, in your files)
1. runtime.js objective marker: ring `0xf2c230` → `0xa3327a`; beam: normal blending, colour `0xa3327a`,
   opacity about 0.22. Charts print what matters to the navigator in magenta, and yellow is weak on paper.
2. The squall thing draws a pale box on the paper sky. A dark hatched patch on the water (it already
   darkens through `env.setGusts`) reads better here: please drop or hide its sky volume when the look is on
   (`world.scene.getObjectByName('chart-look')` is present).
3. A quest's `level` (`helm|trim|reef|foredeck`) on `ui.quest`/QUESTS shows in the title block when present.

## Round two (after the 23 passages)

- `look.label` spaces the names itself for the overhead view (bigger name stays, smaller moves or is left off the small-scale sheet); nothing to call.
- Fog: the look reads `world.env.visibility` and lets the drawing run out into bare paper at that distance.
- `Overview` groups the pins by `QUESTS.chapters` (tabs at the foot of the sheet), one chapter's marks at a time.
- `SheetNotes` (Sheet.jsx) draws `ui.cargo` and `ui.encounter` as margin notes and sets `html.cs-fog` while fog density > 0.3 (the plan inset clouds over).
  hud.jsx: `import { Slot, SheetTitle, SheetNotes }` and `<SheetNotes game={game} s={s} />` just before the call Slot.
- sheet.css: the held-keys strip is the one place for keys (legend line at the head of the chart; the steer/sheet hint chips hide while it shows);
  `game-ladder` rows are ruled four-cell tables; the margin lets the orders shrink before the plan inset.
- `world.chartLook` is the look handle (for tests).
