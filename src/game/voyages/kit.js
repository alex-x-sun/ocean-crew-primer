// Shared by the thirteen voyages in this folder. Each voyage module turns one entry of the voyages thread's script
// (../script/voyages-script.js: title, blurb, lines, checks, reward, all verbatim) into a playable passage:
// where she starts, what the wind does, when each line fires, what counts as done.
import * as T from '../things.js'
import { PLACES as MAP } from '../map.js'
import { NEW_VOYAGES, FALLBACKS, CARDS } from '../script/voyages-script.js'
import { roam, roamTick } from '../quests.js'

export { T, FALLBACKS }
export const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
export const wrap360 = (a) => ((a % 360) + 360) % 360
export const D2R = Math.PI / 180
/** A place by id: the map's own if it has one (the world thread adds spots), else the coordinate given here. */
export const at = (id, fb) => (MAP[id] ? { name: fb?.name, ...MAP[id] } : fb)
export const off = (p, bearing, d) => ({ x: p.x + Math.sin(bearing * D2R) * d, z: p.z - Math.cos(bearing * D2R) * d })
export const bell = (game) => game.world.audio?.play('bell')
export const mark = (game, opts, p, name) => { const h = game.spawn(T.mark(opts), p); if (name) h.name = name; return h }
/** The engine that is running (set by runtime.js on the passages list): lets a voyage's card text follow what the engine can do. */
let host = null
export const setHost = (QUESTS) => { host = QUESTS }
export const engine = () => host?.game || null
export const canTow = () => typeof engine()?.cargo?.load === 'function'
/** Wind side: +1 wind over the starboard side (starboard tack), -1 port. */
export const tackOf = (heading, windFrom) => (wrap180(windFrom - heading) >= 0 ? 1 : -1)

/** Cargo: the engine's (game.cargo.load) when it is there, else a small local one with the same fields { left, broken, spoiled }. */
export function loadCargo(game, spec) {
  let c = null
  try { c = game.cargo?.load?.({ ...spec }) || null } catch (e) { console.error(e) }
  if (c) return c
  c = { ...spec, local: true, left: spec.count ?? 1, broken: 0, spoiled: false, cool: 0, v: null }
  c.update = (dt) => {
    const b = game.boat
    if (spec.trait === 'fragile') { // past the limit a dozen go, then a few seconds' grace
      c.cool -= dt
      if (Math.abs(b.heel) > (spec.heelLimit || 25) && c.cool <= 0 && c.left > 0) { c.left = Math.max(0, c.left - 12); c.broken += 12; c.cool = 4 }
    }
    if (spec.trait === 'heavy' || spec.trait === 'tow') { // she carries her way: way comes off at well under half the usual rate
      const s = game.world.sim?._s
      if (s && c.v != null && s.speed < c.v && s.speed > 0) s.speed = c.v - (c.v - s.speed) * (spec.trait === 'heavy' ? 0.4 : 0.7)
      c.v = s ? s.speed : null
    }
  }
  c.unload = () => { c.update = () => {} }
  return c
}

/** Build the passage for script voyage `id`. impl: { start, wind, setup(game,f), tick(game,dt,f), checks(game,f,ck), hold?, alt?() , n?(game) } */
export function voyage(id, impl) {
  const v = NEW_VOYAGES.find((x) => x.id === id), fb = FALLBACKS[id]
  const alt = () => !!(impl.alt && fb && impl.alt())
  const ck = (i, ok, o = 0, label) => ({ label: label ?? v.goal.checks[i].label, ok: !!ok, off: typeof o === 'string' ? o : v.goal.checks[i].off[o] ?? v.goal.checks[i].off[0] ?? '' })
  return {
    id, title: v.title, kind: v.kind, chartIcon: v.chartIcon, requires: v.requires, chapter: v.chapter, level: v.level, order: v.order,
    introduces: v.introduces, finale: !!v.finale, cargo: v.cargo, opening: v.opening, beats: v.beats, legs: v.legs, script: v,
    card: CARDS.find((c) => c.id === id) || null, assists: impl.assists,
    get blurb() { return alt() && fb.blurb ? fb.blurb : v.blurb },
    start: impl.start, wind: impl.wind, time: impl.time || 'day',
    setup(game) {
      roam(game)
      const f = game.flag
      const intro = game.intro; game.intro = null
      const clean = impl.setup?.(game, f)
      // the chapter's handover: at the line of the opening that speaks it (Your sheet), else before the opening (the pilot)
      const mine = (l) => !!intro && intro.lines.some((h) => h.text === l.text)
      let handed = !intro
      if (intro && !v.opening.some(mine)) { game.hand(intro); handed = true }
      for (const l of v.opening) {
        if (!mine(l)) { game.speak(l.who, l.text); continue }
        if (handed) continue
        handed = true
        const wait = Math.max(0, (game._sayFree || 0) - game.t)
        if (wait > 0) { game.after(wait, () => game.hand(intro)); game._sayFree = game.t + wait + Math.max(0, intro.lines.length - 1) * 1.6 + 5.3 } else game.hand(intro)
      }
      return clean
    },
    tick(game, dt) { roamTick(game); const f = game.flag; f.cargo?.update?.(dt); impl.tick?.(game, dt, f) },
    goal: { get title() { return alt() && fb.goalTitle ? fb.goalTitle : v.goal.title }, doneText: v.goal.doneText, hold: impl.hold ?? 0.4, checks: (game) => impl.checks(game, game.flag, ck) },
    reward: v.reward,
    logText: (game) => v.log.replace('{n}', impl.n ? impl.n(game) : ''),
  }
}
/** Seconds a condition has held (kept in the passage's flags under `key`). */
export const held = (f, key, cond, dt) => (f[key] = cond ? (f[key] || 0) + dt : 0)
/** Nearest water at least `min` deep to p (the chart may have changed under a provisional spot). */
export function wet(game, p, min = 9) {
  if (game.map.depthAt(p.x, p.z) >= min) return p
  for (let r = 60; r < 700; r += 60) for (let a = 0; a < 360; a += 30) { const q = off(p, a, r); if (game.map.depthAt(q.x, q.z) >= min) return { ...p, ...q } }
  return p
}
/** Local stand-in for a key the engine does not handle yet: returns a cleanup. */
export function onKey(k, fn) {
  const h = (e) => { if (!e.repeat && e.key?.toLowerCase() === k && !e.metaKey && !e.ctrlKey) fn() }
  window.addEventListener('keydown', h)
  return () => window.removeEventListener('keydown', h)
}

/** A later beat of the script, found by how its line begins (the pacing pass appends beats, so indexes are not stable). Fires once. */
export const tell = (game, starts, cond = true) => { if (!cond) return false; const l = game.quest?.beats?.find((b) => b.text.startsWith(starts)); return l ? game.beat('t:' + starts, true, l) : false }
