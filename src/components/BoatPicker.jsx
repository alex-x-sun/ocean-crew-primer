// Boat choice: a card per boat type (with a small 3D preview of each boat), and a compact
// switcher for the top bar (in the course outline on phones). The choice is saved in the browser; nobody has to choose before starting
// (the ocean racer is the default).
import { BOATS, BOAT_IDS, boatChosen, setBoat, useBoat } from '../boats.js'
import Yacht3D from '../shared/diagrams/Yacht3D.jsx'
import { cx } from './ui.jsx'

export function BoatCards({ started }) {
  const cur = useBoat()
  const first = !boatChosen() && !started
  return (
    <section aria-labelledby="boat-h" className="boat-pick sheet rounded-[14px] border border-line bg-sheet px-5 lg:px-10 py-6 lg:py-7">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="boat-h" className="text-[1.25rem] lg:text-[1.375rem] font-extrabold tracking-tight">{first ? 'Which boat will you sail?' : 'Your boat'}</h2>
        <p className="text-[0.875rem] text-ink-2">The 3D boat, the part names and the drills follow your choice. You can change it any time.</p>
      </div>
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3" role="radiogroup" aria-labelledby="boat-h">
        {BOAT_IDS.map((id) => {
          const b = BOATS[id], on = id === cur
          return (
            <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setBoat(id)}
              className={cx('boat-card card text-left flex flex-col gap-1 p-2.5 sm:p-3 transition hover:-translate-y-0.5', on ? 'pop bg-pop/25 outline outline-2 outline-ink' : '')}>
              <div className="w-full shrink-0 aspect-[4/3] sm:aspect-[5/4] -my-1 overflow-hidden" aria-hidden="true">
                <Yacht3D boat={id} preview initialView={[40, 24]} className="boat-prev h-full" title={b.name} />
              </div>
              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[0.9375rem] sm:text-[1.0625rem] font-extrabold leading-tight">{b.name}</span>
                  <span className="lbl text-[0.6875rem] font-bold text-muted">{b.size}</span>
                  {on && <span className="ml-auto text-[0.75rem] font-bold text-ok" aria-hidden="true">✓</span>}
                </div>
                <div className="text-[0.75rem] sm:text-[0.8125rem] font-semibold text-ink leading-snug">{b.who}</div>
                <div className="hidden sm:block text-[0.75rem] text-muted leading-snug">{b.desc}</div>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function BoatSwitch({ home = false }) {
  const cur = useBoat()
  return (
    <label className={cx('boat-switch soft rounded-[9px] h-8 pl-2.5 pr-1 items-center gap-1.5 text-[0.75rem] font-bold', home ? 'hidden sm:flex' : 'flex')} title="Boat type">
      <span className="hidden md:inline text-muted">Boat</span>
      <select value={cur} onChange={(e) => setBoat(e.target.value)} aria-label="Boat type" className="bg-transparent font-bold cursor-pointer outline-none">
        {BOAT_IDS.map((id) => <option key={id} value={id}>{BOATS[id].short}</option>)}
      </select>
    </label>
  )
}
