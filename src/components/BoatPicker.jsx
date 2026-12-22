// Boat choice: a compact switcher for the top bar (in the course outline on phones).
// The choice is saved in the browser; nobody has to choose before starting.
import { BOATS, BOAT_IDS, setBoat, useBoat } from '../boats.js'
import { cx } from './ui.jsx'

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
