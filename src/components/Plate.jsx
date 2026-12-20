// Handbook drawings: the finished plates from the companion crew handbook, shown on the stage
// on a white mount. Tap one to open it full screen (zoomable on phones); Esc or tap closes it.
// A step names its plates in src/content/stage.jsx: `plate: ['mob', 'mobsail']`, optionally
// limited to some boats with `{ id, boats }`. `plateFirst: true` shows the drawing before the
// interactive figure (used where the drawing teaches more than the figure).
import { useEffect, useRef, useState } from 'react'
import { cx } from './ui.jsx'

const SRC = Object.fromEntries(Object.entries(import.meta.glob('../assets/plates/*.webp', { eager: true, import: 'default' }))
  .map(([p, url]) => [p.split('/').pop().replace('.webp', ''), url]))

// Title and a one-line description (alt text) for each drawing.
export const PLATES = {
  named: { tab: 'Parts', title: 'The yacht, named', alt: 'Side view and plan view of a cruising yacht with every part named: mast, forestay, backstay, shrouds, boom, pulpit, pushpit, stanchions, guard wires, bow, stern, keel and rudder; facing the bow, port is on your left and starboard on your right.' },
  'named-plan': { title: 'Bow, stern, port and starboard', alt: 'Plan view of a yacht: bow at the top, stern at the bottom, port on the left, starboard on the right; facing the bow, port is on your left and starboard on your right.' },
  below: { tab: 'Below decks', title: 'Below decks', alt: 'Cutaway of a cruising yacht from the side: helm, cockpit, companionway, galley, saloon, heads and forward cabin above; rudder, saildrive, engine, stove, keel, bilge and forward bunk below.' },
  sail: { tab: 'Sails', title: 'Sail anatomy', alt: 'A sloop with the mainsail and headsail and their halyards, sheets, outhaul and vang.' },
  controls: { tab: 'Controls', title: 'Sail controls', alt: 'A sloop with the lines that control the sails: main halyard, headsail halyard, mainsheet, boom vang, outhaul and headsail sheet.' },
  clip: { tab: 'Clipping on', title: 'Clipping on', alt: 'Plan view of a yacht heeled with the wind on one side: the jackstay runs along the deck from cockpit to bow, the windward side is the high side; close-ups of a tether clipped to the jackstay and to the harness attachment point.' },
  lifejacket: { tab: 'Life jacket', title: 'Your life jacket', alt: 'An inflated life jacket from the front: oral inflation tube, inflatable bladder, light, whistle, harness attachment point, waist belt, crotch strap, safety tether and manual inflation handle.' },
  winch: { tab: 'Winches', title: 'Winches', alt: 'A self-tailing winch in plan and side view: wrap the line clockwise, loaded end in, tail through the self-tailer; winch handle on top.' },
  clutch: { tab: 'Clutches', title: 'Clutches and jammers', alt: 'A clutch closed (it holds the line) and open with the lever up (the line runs free). Take the load on the winch before opening.' },
  'cleat-oxo': { title: 'Cleats: O-X-O', alt: 'Three steps of making a line fast on a cleat: a full turn round the base, a figure of eight across the horns, then a locking turn.' },
  lift: { title: 'Push and lift', alt: 'Two airflow diagrams: sailing downwind the sail blocks the wind and is pushed; sailing across the wind the air flows round the sail like a wing and lifts it forward and sideways.' },
  pos: { title: 'Points of sail', alt: 'A circle of yachts around the wind: the no-go zone in irons, then close-hauled, close reach, beam reach, broad reach and run on both tacks.' },
  'sail-shape': { title: 'Describing sail shape', alt: 'A sail section from luff to leech: the chord length, the draught (depth) and where the deepest point sits along the chord.' },
  tell: { tab: 'Tell tales', title: 'Tell tales', alt: 'Headsail tell tales: both streaming aft means the sail is well trimmed; windward tell tale lifting means sheet in or bear away; leeward tell tale fluttering means ease the sheet or head up.' },
  car: { tab: 'Car position', title: 'Headsail car position', alt: 'Three headsails: car in the starting position aimed at mid-luff, car forward for a fuller foot and less twist, car aft for a flatter foot and more twist.' },
  tack: { title: 'Tacking', alt: 'A yacht tacking from port tack to starboard tack, with the calls: “Ready about?”, “Lee-oh!”, head to wind, change sheets, starboard tack.' },
  gybe: { title: 'Gybing', alt: 'A yacht gybing, with the calls: “Stand by to gybe”, “Ready to gybe?”, turn slowly, “Gybe-oh!” and change sheets, starboard tack.' },
  lookout: { tab: 'Look out', title: 'Rule 5: Look out', alt: 'Plan view of a yacht heeled: the view to leeward is blocked by the headsail, and to windward spray and rain in strong winds; the crew sit to windward.' },
  collision: { tab: 'Risk of collision', title: 'Rule 7: Risk of collision', alt: 'Our yacht and an approaching vessel at three moments: the bearing stays the same while the range closes, so a collision is imminent.' },
  giveway: { title: 'Who gives way', alt: 'Two sailing yachts on opposite tacks: the one on port tack gives way. Two on the same tack: the windward yacht gives way.' },
  meet: { title: 'Who you will meet', alt: 'Vessels you are likely to meet: merchant ship, fishing boat, sailing yacht, motor vessel; and two day shapes: a black cylinder (constrained by her draught) and two cones point to point (fishing).' },
  mob: { tab: 'Under power', title: 'Man overboard under power', alt: 'Man overboard recovery under engine in six numbered steps, from shouting and throwing the lifebuoy to picking the person up at the swimming platform with the engine in neutral.' },
  mobsail: { tab: 'Under sail', title: 'Man overboard under sail', alt: 'Man overboard recovery under sail in six numbered steps: shout and point, tack, sail across the wind under main alone, tack again, turn upwind on a close reach, ease the mainsheet and stop beside the person.' },
  help: { tab: 'You overboard: HELP', title: 'If you are overboard: HELP', alt: 'A person in the water in a life jacket, curled up in the Heat Escape Lessening Position: head above water, arms close to the body, knees up and legs together.' },
  alongside: { title: 'Mooring alongside', alt: 'A yacht moored alongside a pontoon with bow line, stern line, bow spring, stern spring and fenders.' },
  coiling: { title: 'Coiling a rope', alt: 'Coiling a rope, seven drawings: 1 measure each coil with your arms spread wide; 2 coil clockwise into the left hand; 3 with about 2 m left, wrap the tail three times round the top of the coil; 4 pull a loop of the tail through the top of the coil; 5 lift the loop up over the top; 6 push the end through the loop and pull it snug; 7 the finished coil, ready to hang up.' },
  med: { title: 'Stern-to mooring', alt: 'Three yachts moored stern-to a quay: two stern lines each, fenders between the yachts, and a mooring line forward to a block on the seabed.' },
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
