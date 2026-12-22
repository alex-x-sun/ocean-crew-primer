// What the game remembers between visits. Nothing here is a score: it is a logbook.
const KEY = 'ocean-crew-primer:game:v1'
const blank = () => ({ done: {}, stamps: [], items: {}, scrapes: 0, miles: 0, best: {}, log: [], assist: true, hints: {}, burgee: null, chapters: {}, level: 'helm', mode: 'cruise', handed: {}, avoid: true, resume: {} }) // level/mode/handed/avoid: src/game/levels.js
let cache = null
const subs = new Set()
export function load() {
  if (cache) return cache
  try { cache = { ...blank(), ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) } } catch { cache = blank() }
  return cache
}
let timer = 0
export function save(patch) {
  cache = { ...load(), ...(typeof patch === 'function' ? patch(load()) : patch) }
  clearTimeout(timer)
  timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* private mode */ } }, 300)
  for (const f of subs) f()
  return cache
}
/** Write now (the tab is going away). */
export function flush() { clearTimeout(timer); try { if (cache) localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* private mode */ } }
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn) }
export function reset() { cache = blank(); save({}) }
