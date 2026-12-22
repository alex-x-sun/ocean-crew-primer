// Small helpers shared by the voyage scenes. Append only: other scene files rely on what is here.
import { useEffect, useRef } from 'react'
import { useWorld } from '../../../world/Stage3D.jsx'

/** Run a scene's set-up once the world is there. `setup(world, s)` must call world.reset() first.
 *  `s` looks after the things a scene has to undo when the learner leaves:
 *    s.live()            false once the scene has been replaced
 *    s.later(fn, ms)     a timeout that dies with the scene            → cancel()
 *    s.tick(fn)          world.onTick that dies with the scene         → off()
 *    s.ready(fn)         fn() once the boat model is loaded (and again if the boat is changed)
 *    s.off(fn)           run fn when the scene ends
 *  Returns the world. */
export function useScene(setup, deps = []) {
  const world = useWorld()
  useEffect(() => {
    if (!world) return
    let alive = true
    const undo = []
    const s = {
      live: () => alive,
      off: (fn) => { undo.push(fn) },
      later: (fn, ms) => { const t = setTimeout(() => { if (alive) fn() }, ms); undo.push(() => clearTimeout(t)); return () => clearTimeout(t) },
      tick: (fn, order) => { const off = world.onTick((dt, t) => { if (alive) fn(dt, t) }, order); undo.push(off); return off },
      ready: (fn) => { world.boat?.ready?.then(() => { if (alive) fn() }) },
    }
    const out = setup(world, s)
    if (typeof out === 'function') undo.push(out)
    return () => { alive = false; for (const f of undo.splice(0).reverse()) { try { f() } catch { /* the world may already be reset */ } } }
  }, [world, ...deps])
  return world
}

/** A value kept in a ref that always holds the latest render's value (for callbacks handed to the world). */
export function useLatest(v) { const r = useRef(v); r.current = v; return r }

/** A row of dots that fills in as things are found: a collection, never a score. */
export function Tray({ found, total, children }) {
  return (
    <div className="w3d-tray" role="status">
      <span className="w3d-tray-dots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i < found ? 'on' : ''} />)}</span>
      <span className="w3d-tray-t">{children || `${found} of ${total} found`}</span>
    </div>
  )
}
