import { useEffect, useState } from 'react'
import { SailAnatomy, SAIL_SLOTS, TellTaleSail, Balance } from '../shared/diagrams/SailDiagrams.jsx'
import { TopBoat, WindArrow, windInfo, pointOfSail, norm } from '../shared/diagrams/Boats.jsx'
import { Bullets, Callout, MCQ, QuizSet, Btn, Chip, Done, cx, LevelBadge } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'

// ---------- 2.1 Tap-to-label sail ----------
export function SailLabeler({ onDone }) {
  const names = Object.keys(SAIL_SLOTS)
  const [sel, setSel] = useState(null)
  const [placed, setPlaced] = useState({})
  const [fb, setFb] = useState({})
  const done = names.every((n) => placed[n] === n)
  useEffect(() => { if (done) onDone() }, [done])
  const tapSlot = (slot) => {
    if (!sel) return
    if (sel === slot) { setPlaced({ ...placed, [slot]: sel }); setFb({ ...fb, [slot]: 'ok' }); setSel(null) }
    else { setFb({ ...fb, [slot]: 'bad' }); setTimeout(() => setFb((f) => ({ ...f, [slot]: undefined })), 700) }
  }
  const tips = { Head: 'top corner — halyard attaches', Tack: 'front (lower forward) corner', Clew: 'aft corner — sheets / outhaul', Luff: 'front edge', Leech: 'aft edge', Foot: 'bottom edge' }
  return (
    <div className="grid sm:grid-cols-2 gap-4 items-start">
      <div className="max-w-[320px] mx-auto w-full"><SailAnatomy placed={placed} onSlot={tapSlot} showLabels={false} feedback={fb} /></div>
      <div>
        <p className="text-sm mb-2">Pick a label, then tap where it belongs. <b>Corners:</b> Head, Tack, Clew. <b>Edges:</b> Luff, Leech, Foot.</p>
        <div className="flex flex-wrap gap-1.5">
          {names.filter((n) => !placed[n]).map((n) => <Chip key={n} state={sel === n ? 'sel' : null} onClick={() => setSel(n)}>{n}</Chip>)}
        </div>
        {Object.keys(placed).length > 0 && <ul className="text-sm mt-3 space-y-0.5">{Object.keys(placed).map((n) => <li key={n}>✓ <b>{n}</b> — {tips[n]}</li>)}</ul>}
        {done && <Done>Sail anatomy nailed.</Done>}
      </div>
    </div>
  )
}

// ---------- 2.2 Headsail trim lab ----------
const TASKS = [
  { id: 'ww', title: 'Windward tell tales are fluttering', start: { sheet: 25, car: 50 }, brief: 'You’ve eased too far (or pointed too high). Fix it with the SHEET.', win: (s) => Math.abs(s.sheet - 50) <= 8, done: 'Sheeted in until both sides stream. (Bearing away a little works too.)' },
  { id: 'lw', title: 'Leeward tell tales are fluttering', start: { sheet: 80, car: 50 }, brief: 'Over-sheeted — the sail is stalling on the outside. Fix it with the SHEET.', win: (s) => Math.abs(s.sheet - 50) <= 8, done: 'If in doubt, let it out! A sail is fastest just before it starts to luff.' },
  { id: 'tw', title: 'Luff up: which windward tell tale breaks first?', start: { sheet: 50, car: 72 }, brief: 'Press “Luff up slightly” and watch the windward (orange) tell tales. Then fix the twist with the CAR.', luff: true, win: (s) => Math.abs(s.car - 50) <= 8, done: 'All three break together = correct twist. Top first → car forward. Bottom first → car aft.' },
]
function taleStates(sheet, car, luffing) {
  const twist = (car - 50) / 50 // + = car aft = more twist
  return [0, 1, 2].map((k) => {
    const h = k / 2 - 0.5 // -0.5 bottom … +0.5 top
    let aoa = (sheet - 50) / 50 - twist * h * 0.9 - (luffing ? 0.32 : 0)
    return aoa < -0.22 ? ['flutter', 'stream'] : aoa > 0.22 ? ['stream', 'flutter'] : ['stream', 'stream']
  })
}
function TrimLab({ onDone }) {
  const [t, setT] = useState(0)
  const task = TASKS[t]
  const [st, setSt] = useState(task.start)
  const [luff, setLuff] = useState(false)
  const [won, setWon] = useState({})
  useEffect(() => { setSt(TASKS[t].start); setLuff(false) }, [t])
  const states = taleStates(st.sheet, st.car, luff || (task.luff && false))
  const ok = task.win(st) && (!task.luff || luff)
  useEffect(() => { if (ok && !won[task.id]) setWon((w) => ({ ...w, [task.id]: true })) }, [ok])
  const all = TASKS.every((x) => won[x.id])
  useEffect(() => { if (all) onDone() }, [all])
  return (
    <div>
      <div className="flex gap-1 mb-3">{TASKS.map((x, i) => <button key={x.id} onClick={() => setT(i)} className={cx('flex-1 rounded-md px-2 py-1 text-[0.6875rem] font-bold leading-tight', won[x.id] ? 'bg-emerald-600 text-white' : i === t ? 'bg-navy text-white' : 'bg-slate-200 text-slate-600')}>Task {i + 1}</button>)}</div>
      <div className="grid sm:grid-cols-2 gap-4 items-start">
        <div className="max-w-[300px] mx-auto w-full">
          <TellTaleSail ww={states.map((s) => s[0])} lw={states.map((s) => s[1])} twist={0.15 + (st.car / 100) * 0.8} car={st.car / 100} />
        </div>
        <div>
          <div className="font-extrabold text-navy">{task.title}</div>
          <p className="text-sm mt-1">{task.brief}</p>
          <label className="block mt-3 text-sm font-bold">Sheet: <span className="text-slate-500 font-normal">ease out ◄ ► sheet in</span>
            <input type="range" min="0" max="100" value={st.sheet} onChange={(e) => setSt({ ...st, sheet: +e.target.value })} className="w-full accent-[#14213D]" /></label>
          <label className="block mt-2 text-sm font-bold">Headsail car: <span className="text-slate-500 font-normal">forward ◄ ► aft</span>
            <input type="range" min="0" max="100" value={st.car} onChange={(e) => setSt({ ...st, car: +e.target.value })} className="w-full accent-[#F37021]" /></label>
          {task.luff && <Btn small kind={luff ? 'ok' : 'ghost'} className="mt-2" onClick={() => setLuff(!luff)}>{luff ? '✓ Luffing up (tap to bear back)' : 'Luff up slightly ↺'}</Btn>}
          {ok ? <Done>{task.done}</Done> : task.id === 'tw' && luff && <div className="text-xs mt-2 text-slate-600">{states[2][0] === 'flutter' && states[0][0] !== 'flutter' ? 'Top breaks first → too much twist → move the car FORWARD.' : states[0][0] === 'flutter' && states[2][0] !== 'flutter' ? 'Bottom breaks first → too little twist → move the car AFT.' : ''}</div>}
          {ok && t < TASKS.length - 1 && <Btn small className="mt-2" onClick={() => setT(t + 1)}>Next task →</Btn>}
        </div>
      </div>
      <Callout tone="info" title="Remember">Tell tales only work with the apparent wind <b>on or forward of the beam</b>. On the mainsail, the top <b>leech</b> tell tale should fly about <b>50% of the time</b> upwind.</Callout>
    </div>
  )
}

// ---------- 2.3 Gears ----------
const GEARS = {
  1: { name: '1st gear · low ratio', when: 'Choppy waves, unstable wind, just after a tack', depth: 0.9, draft: 0.35, twist: 0.85, groove: 'WIDE', how: ['Ease outhaul (deeper)', 'Ease mainsheet/vang (more twist)', 'Ease both headsail sheets a little', 'Halyards tight → draft well forward'] },
  2: { name: '2nd gear · medium', when: 'Medium–strong, consistent wind; moderate sea', depth: 0.6, draft: 0.42, twist: 0.5, groove: 'MEDIUM', how: ['Tighten outhaul', 'Tighten mainsheet & vang, traveller up a little', 'Sheet headsails on a little (less twist)', 'Ease halyards slightly — draft still forward-ish'] },
  3: { name: '3rd gear · high ratio', when: 'Flat water, medium wind', depth: 0.32, draft: 0.5, twist: 0.2, groove: 'NARROW', how: ['Outhaul tight (flat)', 'Headsail & main sheets tight — minimum twist', 'Ease all halyards slightly → draft aft', 'Helm must be very precise'] },
}
function GearSelector({ onDone }) {
  const [g, setG] = useState(1)
  const [seen, setSeen] = useState({ 1: true })
  useEffect(() => { if (seen[1] && seen[2] && seen[3]) onDone() }, [seen])
  const G = GEARS[g]
  const chord = 220, depthPx = G.depth * 50, dx = 40 + G.draft * chord
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5">{[1, 2, 3].map((n) => <Chip key={n} state={g === n ? 'sel' : null} onClick={() => { setG(n); setSeen({ ...seen, [n]: true }) }}>{['Choppy / post-tack', 'Moderate', 'Flat water'][n - 1]}</Chip>)}</div>
      <div className="grid sm:grid-cols-2 gap-4 mt-3 items-center">
        <svg viewBox="0 0 300 200" className="w-full">
          <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="10" y="18"  fontWeight="800" fill={S.slate500}>MAIN SECTION (from above)</text>
          <path d={`M40,120 Q${dx},${120 - depthPx * 2} 260,120`} fill="none" stroke={S.navy} strokeWidth="5" />
          <line x1="40" y1="120" x2="260" y2="120" stroke={S.slate300} strokeDasharray="4 4" />
          <line x1={dx} y1="120" x2={dx} y2={120 - depthPx} stroke={S.L1} strokeWidth="2" />
          <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x={dx} y="140" textAnchor="middle"  fill={S.L1}>max draft {Math.round(G.draft * 100)}%</text>
          <circle cx="40" cy="120" r="5" fill={S.charcoal} /><text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="40" y="160" textAnchor="middle" >luff</text><text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="260" y="160" textAnchor="middle" >leech</text>
          <g transform="translate(230 20)"><text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="0" y="0"  fontWeight="700" fill={S.slate500}>twist</text>
            <line x1="10" y1="60" x2={10 + G.twist * 40} y2="8" stroke={S.L3} strokeWidth="4" /><line x1="10" y1="60" x2="10" y2="8" stroke={S.slate300} strokeDasharray="3 3" /></g>
          <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x="150" y="190" textAnchor="middle"  fontWeight="800" fill={S.navy}>Groove: {G.groove}</text>
        </svg>
        <div>
          <div className="font-extrabold text-navy">{G.name}</div>
          <div className="text-xs text-slate-500 mb-1">{G.when}</div>
          <ul className="text-sm list-disc pl-4 space-y-0.5">{G.how.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </div>
      <Callout tone="info" title="Who controls what on the main">Upwind: <b>traveller = angle</b>, <b>mainsheet = twist</b>. Off the wind: <b>mainsheet = angle</b>, <b>vang = twist</b>. Outhaul = depth (lower sail). Halyard tension moves the draft: tighter → forward.</Callout>
    </div>
  )
}
function BalanceToggle({ onDone }) {
  const [m, setM] = useState('balanced')
  const [seen, setSeen] = useState({ balanced: true })
  useEffect(() => { if (seen.weather && seen.lee) onDone() }, [seen])
  return (
    <div>
      <div className="grid grid-cols-3 gap-1.5">{[['lee', 'Oversized headsail'], ['balanced', 'Balanced'], ['weather', 'Oversized main']].map(([k, t]) => <Chip key={k} state={m === k ? 'sel' : null} onClick={() => { setM(k); setSeen({ ...seen, [k]: true }) }}>{t}</Chip>)}</div>
      <div className="max-w-md mx-auto mt-2"><Balance mode={m} /></div>
      <p className="text-sm">The boat pivots around the <b>CLR</b> (keel). Sail power acts at the <b>CE</b>. Aim for a <b>little weather helm</b> upwind — if you regularly need <b>more than ~8° of rudder</b>, the drag is slowing you: change the sail plan.</p>
    </div>
  )
}

const m2 = {
  id: 'm2', num: 2, title: 'How Sails Work & Trim Intuition', minutes: 15,
  goal: 'Build visual intuition for wind angle, airflow, tell tales, twist and boat balance.',
  lessons: [
    {
      id: '2.2', title: 'Reading Tell Tales & Twist', minutes: 6,
      steps: [
        { kind: 'intuition', title: 'Wool that shows you the air', body: <>
          <p className="text-[0.9375rem] leading-relaxed">Tell tales are strips of wool on each side of the headsail luff. Streaming straight back = smooth airflow. Fluttering/lifting = turbulent air on that side.</p>
          <Bullets items={['Windward one flutters → sheet IN (or bear away).', 'Leeward one flutters → ease OUT (or head up).', 'Two rules: “If in doubt, let it out” and “A flappy sail is an unhappy sail”.', 'Over-trimmed is slower than under-trimmed: the sail is most efficient just before it collapses.']} />
        </> },
        { kind: 'interact', title: 'Headsail trim lab (2 sliders)', render: ({ done }) => <TrimLab onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="You luff up slightly and the BOTTOM windward tell tale breaks first. What do you adjust?" options={[
          { t: 'Move the headsail car AFT', ok: true, why: 'Bottom first = too little twist. Car aft adds twist (and flattens the foot).' },
          { t: 'Move the headsail car FORWARD', ok: false, why: 'That’s the fix when the TOP breaks first (too much twist).' },
          { t: 'Ease the halyard', ok: false, why: 'Halyard tension moves the draft position, not the twist.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '2.3', title: 'Sailing Gears & Helm Balance', minutes: 4,
      steps: [
        { kind: 'intuition', title: 'Change gear like a car', body: <>
          <p className="text-[0.9375rem] leading-relaxed">Sail shape is like gear selection. Rough water or just after a tack you want <b>power and forgiveness</b> (1st gear: deep, twisted, draft forward, wide groove). Flat water you want <b>pointing and speed</b> (3rd gear: flat, little twist, draft aft, narrow groove).</p>
          <Callout tone="tip">Small changes add up: on a long passage, good trim saves <b>hours</b> and makes a more comfortable boat.</Callout>
        </> },
        { kind: 'interact', title: '3-gear selector', render: ({ done }) => <GearSelector onDone={done} /> },
        { kind: 'interact', title: 'CE vs CLR balance seesaw', render: ({ done }) => <BalanceToggle onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="Close to the crossover between two headsails, the sea is choppy and the wind has been dropping. Which sail?" options={[
          { t: 'The LARGER sail', ok: true, why: 'Choppy = bigger (power to punch through); dropping trend = bigger. Flat or building = smaller.' },
          { t: 'The SMALLER sail', ok: false, why: 'Smaller suits flat water or a building breeze.' },
        ]} onDone={done} /> },
      ],
    },
  ],
}
export default m2
