// Handbook drawings: the finished plates from the companion crew handbook, shown on the stage
// on a white mount. Tap one to open it full screen (zoomable on phones); Esc or tap closes it.
// A step that is not a 3D scene names its plates: `plate: ['coiling']`, optionally
// limited to some boats with `{ id, boats }`. `plateFirst: true` shows the drawing before the
// interactive figure (used where the drawing teaches more than the figure).
import { useEffect, useRef, useState } from 'react'
import { cx } from './ui.jsx'

// Only the drawings a step still names are bundled. The 3D scenes replaced the rest; those files stay in
// src/assets/plates/ (add a name to this pattern and an entry below to show one again).
const SRC = Object.fromEntries(Object.entries(import.meta.glob('../assets/plates/{coiling}.webp', { eager: true, import: 'default' }))
  .map(([p, url]) => [p.split('/').pop().replace('.webp', ''), url]))

// Title and a one-line description (alt text) for each drawing.
export const PLATES = {
  coiling: { title: 'Coiling a rope', alt: 'Coiling a rope, seven drawings: 1 measure each coil with your arms spread wide; 2 coil clockwise into the left hand; 3 with about 2 m left, wrap the tail three times round the top of the coil; 4 pull a loop of the tail through the top of the coil; 5 lift the loop up over the top; 6 push the end through the loop and pull it snug; 7 the finished coil, ready to hang up.' },
}

/** The plates a step asks for, for the chosen boat: [{ id, title, alt, src }] */
export function platesFor(list, boat) {
  return (list || []).map((p) => (typeof p === 'string' ? { id: p } : p))
    .filter((p) => SRC[p.id] && (!p.boats || p.boats.includes(boat)))
    .map((p) => ({ ...PLATES[p.id], ...p, src: SRC[p.id] }))
}

// One or more drawings on the stage; with several, small tabs switch between them.
export function PlateView({ plates }) {
  const [i, setI] = useState(0)
  const [big, setBig] = useState(false)
  const p = plates[Math.min(i, plates.length - 1)]
  if (!p) return null
  return (
    <figure className="plate">
      {plates.length > 1 && (
        <div className="plate-tabs" role="tablist" aria-label="Handbook drawings">
          {plates.map((q, k) => <button key={q.id} role="tab" aria-selected={k === i} className={cx('plate-tab', k === i && 'on')} onClick={() => setI(k)}>{q.tab || q.title}</button>)}
        </div>
      )}
      <button type="button" className="plate-mount" onClick={() => setBig(true)} aria-label={`${p.title}: open full screen`}>
        <img src={p.src} alt={p.alt} className="plate-img" decoding="async" />
      </button>
      <figcaption className="plate-cap lbl">Handbook drawing · {p.title}<span className="plate-zoom"> · tap to enlarge</span></figcaption>
      {big && <PlateZoom plate={p} onClose={() => setBig(false)} />}
    </figure>
  )
}

function PlateZoom({ plate, onClose }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d?.showModal?.()
    const prev = document.activeElement
    return () => prev?.focus?.()
  }, [])
  return (
    <dialog ref={ref} className="plate-dlg" aria-label={plate.title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget || e.target.tagName === 'IMG') ref.current.close() }}>
      <img src={plate.src} alt={plate.alt} />
      <div className="plate-dlg-bar"><span>{plate.title}</span><button type="button" onClick={() => ref.current.close()} className="plate-x">Close ✕</button></div>
    </dialog>
  )
}

// The switch between the lesson's own figure and the handbook drawing.
export function FigureOrPlate({ figure, plates, first, label = 'Diagram' }) {
  const [view, setView] = useState(first || !figure ? 'plate' : 'fig')
  if (!figure) return <PlateView plates={plates} />
  return (
    <div className="plate-switch-wrap">
      <div className="plate-switch" role="group" aria-label="Figure">
        <button type="button" aria-pressed={view === 'fig'} className={cx(view === 'fig' && 'on')} onClick={() => setView('fig')}>{label}</button>
        <button type="button" aria-pressed={view === 'plate'} className={cx(view === 'plate' && 'on')} onClick={() => setView('plate')}>Handbook drawing</button>
      </div>
      {view === 'fig' ? figure : <PlateView plates={plates} />}
    </div>
  )
}
