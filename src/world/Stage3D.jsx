import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getBoat } from '../boats.js'

// three.js and the world arrive as their own chunk, after the page has painted. The chosen boat's model is
// asked for at once, in parallel, so it is usually there when the code is.
const loadWorld = () => import('./World.js')
let preloaded = ''
function preloadModel(id) {
  if (preloaded === id || typeof document === 'undefined') return
  preloaded = id
  for (const ext of ['json', 'glb']) {
    const l = document.createElement('link')
    l.rel = 'preload'; l.as = 'fetch'; l.crossOrigin = 'anonymous'; l.href = (import.meta.env.BASE_URL || '/') + 'models/' + id + '.' + ext
    document.head.appendChild(l)
  }
}

// React side of the 3D world. <Stage3D> hosts the session's one canvas and lays the step's own
// controls over it; a step's scene component reads the world with useWorld().
const Ctx = createContext(null)
export const useWorld = () => useContext(Ctx)

/** The canvas plus an overlay. Children are the step's scene component(s); they draw nothing in 3D
 *  themselves: in an effect they tell the world what to show, and they return HTML controls. */
export default function Stage3D({ children, className = '' }) {
  const view = useRef()
  const [world, setWorld] = useState(null)
  const [, bump] = useState(0)
  useEffect(() => {
    let live = true, w = null, off = null
    const id = getBoat()
    preloadModel(id)
    loadWorld().then(async ({ getWorld }) => {
      if (!live) return
      w = getWorld(id)
      w.attach(view.current)
      off = w.onChange(() => bump((n) => n + 1))
      // The scene starts once its boat is in the water: it never sees a half-loaded model (or the last boat's
      // measurements after the boat was changed). A model that will not come is given up on after a while.
      if (w.ok && w.boat) await Promise.race([w.boat.load(id), new Promise((r) => setTimeout(r, 12000))])
      if (live) setWorld(w)
    })
    return () => { live = false; off?.(); w?.detach() }
  }, [])
  const night = world?.env?.time === 'night'
  return (
    <div className={'w3d ' + (night ? 'w3d-night ' : '') + (world ? 'w3d-ready ' : 'w3d-wait ') + className}>
      {!world && <div className="w3d-loading" role="status"><span className="w3d-loading-dot" aria-hidden="true" />Bringing the boat alongside…</div>}
      {/* the picture (canvas and the tags pinned to it) may run past the stage, under the page's margins; the controls stay inside */}
      <div ref={view} className="w3d-view">{world && world.ok && !world.lost && <SpotsLayer world={world} />}</div>
      {world && world.ok && !world.lost && <div className="w3d-ui"><Ctx.Provider value={world}>{children}</Ctx.Provider></div>}
      {world && (!world.ok || world.lost) && (
        <div className="w3d-nogl">
          <div className="w3d-panel">
            <b>{world.lost ? 'The 3D view stopped.' : 'This browser can’t show the 3D view.'}</b>
            <p>{world.lost ? 'The graphics context was lost. Reload the page to bring the boat back.' : 'The lessons need WebGL. Try a current Chrome, Safari, Firefox or Edge, or switch hardware acceleration on.'}</p>
            {world.lost && <button type="button" className="w3d-btn on" onClick={() => location.reload()}>Reload</button>}
          </div>
        </div>
      )}
    </div>
  )
}

// Hotspots and pinned tags. React renders them; world.spots moves them every frame (no React state per frame).
function SpotsLayer({ world }) {
  const spots = world.spots
  useSyncExternalStore(spots.subscribe, spots.snapshot)
  const ref = (id) => (el) => { if (el) spots._els.set(id, el); else spots._els.delete(id) }
  return (
    <div className="w3d-spots">
      {spots.items.map((s) => s.pin
        ? <div key={s.id} ref={ref(s.id)} className={'w3d-pin ' + (s.side ? 'w3d-side-' + s.side + ' ' : '') + (s.className || '')} style={{ visibility: 'hidden' }}><span className="w3d-pin-body">{s.content}</span></div>
        : (
          <button key={s.id} ref={ref(s.id)} type="button" disabled={!s.onTap}
            className={'w3d-spot w3d-spot-' + (s.state || 'idle') + (s.side ? ' w3d-side-' + s.side : '') + (s.dot === false ? ' w3d-nodot' : '') + (s.label ? '' : ' w3d-nolabel')}
            style={{ visibility: 'hidden' }} aria-label={s.label || s.id} onClick={() => s.onTap?.(s)}>
            {s.dot !== false && <span className="w3d-dot" aria-hidden="true" />}
            {s.label && <span className="w3d-tag"><span className="w3d-tag-t">{s.label}</span>{s.sub && <span className="w3d-tag-s">{s.sub}</span>}</span>}
          </button>
        ))}
    </div>
  )
}
