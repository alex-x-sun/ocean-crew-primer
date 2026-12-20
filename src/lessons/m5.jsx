import { useEffect, useState } from 'react'
import DeckMap from '../shared/diagrams/DeckMap.jsx'
import { BlindSpots, DayShape, ROW, RowScenario } from '../shared/diagrams/Misc.jsx'
import { TopBoat, WindArrow } from '../shared/diagrams/Boats.jsx'
import { Bullets, Callout, MCQ, QuizSet, Btn, Done, cx, LevelBadge, ShareScore } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { BRAND as B } from '../brand.js'

// ---------- Rule 7: constant bearing, decreasing range ----------
function BearingSim({ onDone }) {
  const [sc, setSc] = useState('collision')
  const [t, setT] = useState(0)
  const [answered, setAnswered] = useState({})
  useEffect(() => { if (answered.collision && answered.pass) onDone() }, [answered])
  // own boat moves up from (150,250); other from right towards collision point (150,90) or passing ahead
  const own = (k) => [150, 250 - 160 * k]
  const other = (k) => sc === 'collision' ? [290 - 140 * k, 90 + 0 * k] : [290 - 200 * k, 70 + 0 * k]
  const times = [0, 0.33, 0.66]
  const brg = (k) => {
    const [ox, oy] = own(k), [tx, ty] = other(k)
    return Math.round(((Math.atan2(tx - ox, -(ty - oy)) * 180) / Math.PI + 360) % 360)
  }
  const [ox, oy] = own(t), [tx, ty] = other(t)
  return (
    <div>
      <div className="flex gap-1.5 mb-2">{[['collision', 'Ship 1'], ['pass', 'Ship 2']].map(([k, n]) => <button key={k} onClick={() => { setSc(k); setT(0) }} className={cx('rounded-md px-3 py-1 text-xs font-bold', sc === k ? 'bg-navy text-white' : 'bg-slate-200')}>{n}{answered[k] ? ' ✓' : ''}</button>)}</div>
      <div className="grid sm:grid-cols-2 gap-4 items-start">
        <svg viewBox="0 0 300 280" className="w-full max-w-[300px] mx-auto">
          <rect className="panel-bg" width="300" height="280" fill={S.sea} rx="10" />
          {times.filter((k) => k <= t + 0.001).map((k) => {
            const [a, b] = own(k), [c, d] = other(k)
            return <g key={k}><line x1={a} y1={b} x2={c} y2={d} stroke={S.L1} strokeWidth="1.5" strokeDasharray="4 3" /><text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x={(a + c) / 2 + 4} y={(b + d) / 2}  fontWeight="700" fill={S.L1}>{String(brg(k)).padStart(3, '0')}°</text></g>
          })}
          <TopBoat x={ox} y={oy} heading={0} windFrom={300} L={36} />
          <g transform={`translate(${tx} ${ty}) rotate(270)`}><path d="M0,-22 L8,-10 L8,22 L-8,22 L-8,-10 Z" fill={S.charcoal} /></g>
          <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="10" y="272"  fill={S.slate500}>Take a bearing every few minutes</text>
        </svg>
        <div>
          <input type="range" min="0" max="0.66" step="0.01" value={t} onChange={(e) => setT(+e.target.value)} className="w-full accent-[#F37021]" aria-label="Time" />
          <div className="text-xs text-slate-500">Drag time forward — bearings appear at 3 sightings</div>
          <div className="text-sm mt-2">Bearings so far: {times.filter((k) => k <= t + 0.001).map((k) => <b key={k} className="mr-2">{String(brg(k)).padStart(3, '0')}°</b>)}</div>
          {t >= 0.65 && !answered[sc] && <div className="mt-3"><MCQ key={sc} q="Is there a risk of collision?" options={sc === 'collision' ? [
            { t: 'YES — the bearing isn’t changing while the range closes', ok: true, why: 'Constant bearing + decreasing range = collision risk (Rule 7). Wake the Skipper!' },
            { t: 'No — it’s still far away', ok: false, why: 'Distance doesn’t matter if the bearing is steady.' },
          ] : [
            { t: 'No — the bearing is changing appreciably', ok: true, why: 'A clearly changing bearing means it will pass. Keep watching though — and if in doubt, risk exists.' },
            { t: 'Yes — it’s getting closer', ok: false, why: 'Closer, yes — but the bearing is drawing ahead, so it will pass ahead.' },
          ]} onDone={() => setAnswered((a) => ({ ...a, [sc]: true }))} /></div>}
          {answered[sc] && <Done>{sc === 'collision' ? 'Constant bearing = collision course.' : 'Changing bearing = passing.'} {!answered.collision || !answered.pass ? 'Now try the other ship.' : ''}</Done>}
        </div>
      </div>
    </div>
  )
}

// ---------- 5.2 Who gives way arena ----------
const EXTRA = []
function Arena({ onDone, showL3 = true }) {
  const list = [...ROW.map((r) => ({ ...r, kind: 'tap' })), ...EXTRA]
  const [i, setI] = useState(0)
  const [pick, setPick] = useState(null)
  const [solved, setSolved] = useState({})
  const [missed, setMissed] = useState({})
  const miss = () => setMissed((v) => (solved[s.id] ? v : { ...v, [s.id]: true }))
  const s = list[i]
  const all = list.every((x) => solved[x.id])
  useEffect(() => { if (all) onDone() }, [all])
  const ok = s.kind === 'tap' ? pick === s.giveWay : solved[s.id]
  const mark = () => setSolved((v) => ({ ...v, [s.id]: true }))
  useEffect(() => { if (s.kind === 'tap' && pick) (pick === s.giveWay ? mark : miss)() }, [pick])
  return (
    <div>
      <div className="flex flex-wrap gap-1 mb-3">{list.map((x, k) => <button key={x.id} onClick={() => { setI(k); setPick(null) }} className={cx('w-8 h-8 rounded-md text-xs font-bold', solved[x.id] ? 'bg-emerald-600 text-white' : k === i ? 'bg-navy text-white' : 'bg-slate-200')}>{k + 1}</button>)}</div>
      <div className="flex items-center gap-2"><div className="font-extrabold text-navy">{i + 1}. {s.title}</div><LevelBadge level={s.level} /></div>
      {s.kind === 'tap' && <>
        <div className="text-sm mb-1">Tap the <b>give-way</b> vessel.</div>
        <div className="max-w-md"><RowScenario sc={s} picked={pick} onPick={(id) => setPick(id)} /></div>
        {pick && <div className={cx('fade-in text-sm rounded-lg px-3 py-2', ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>{ok ? '✓ ' : '✗ Not quite. '}{ok ? s.why : (s.hint || 'Look at which side the wind is coming over each boat (the boom is on the opposite side).')} {ok && <span className="block text-xs mt-1 opacity-80">{s.rule} · Give-way: early & substantial action (Rule 16). Stand-on: hold course & speed, act only if collision becomes imminent (Rule 17).</span>}</div>}
      </>}
      {ok && i < list.length - 1 && <Btn small className="mt-3" onClick={() => { setI(i + 1); setPick(null) }}>Next scenario →</Btn>}
      {all && <><Done>{B.shareScores ? `All ${list.length} right-of-way scenarios solved — ${list.length - Object.keys(missed).length} right first time.` : `All ${list.length} right-of-way scenarios solved.`}</Done><ShareScore label="COLREGS Arena" link="l/5.2/2" score={list.length - Object.keys(missed).length} total={list.length} /></>}
    </div>
  )
}

const m5 = {
  id: 'm5', num: 5, title: 'Rules of the Road — COLREGS', minutes: 15,
  goal: 'Apply the core right-of-way and collision rules visually, without getting lost in legal text.',
  lessons: [
    {
      id: '5.1', title: 'Lookout, Blind Spots & Big Ships', minutes: 6,
      steps: [
        { kind: 'intuition', title: 'Rule 5: LOOK OUT', body: <>
          <p className="text-[0.9375rem] leading-relaxed">The most fundamental rule: keep a proper lookout <b>by sight and hearing</b> at all times. It’s everyone’s job — if you see or hear something, <b>report it immediately</b> and never assume the Skipper or watch leader has seen it.</p>
          <div className="grid sm:grid-cols-2 gap-3 items-start mt-2">
            <DeckMap overlay={<BlindSpots />} className="w-full max-w-[260px] mx-auto" />
            <Bullets items={['Blind spot 1: the LEEWARD BOW, hidden behind the headsail — worst when well heeled and you sit to windward.', 'Blind spot 2: WINDWARD in strong winds — spray and rain sting your eyes and instinct says look away.', 'Look behind as well as ahead.']} />
          </div>
        </> },
        { kind: 'interact', title: 'Rule 7: is there a risk of collision?', render: ({ done }) => <BearingSim onDone={done} /> },
        { kind: 'check', title: 'Know the big ships', body: <div className="grid sm:grid-cols-2 gap-2 my-2">
          <div className="rounded-xl border border-slate-200 p-3 flex gap-3"><div className="w-10 shrink-0"><DayShape kind="cylinder" /></div><div className="text-sm"><b>Merchant ship constrained by draft</b> — cylinder by day. Limited view from the bridge, often only ~2 on watch, can draw 15 m and can’t easily turn. <b>Never assume they’ve seen you.</b></div></div>
          <div className="rounded-xl border border-slate-200 p-3 flex gap-3"><div className="w-10 shrink-0"><DayShape kind="hourglass" /></div><div className="text-sm"><b>Fishing / trawling</b> — hourglass (two cones) by day. Towing complex gear, unmanoeuvrable, often in groups. <b>Give them a wide berth.</b></div></div>
        </div>, render: ({ done }) => <MCQ q="By day you see a large ship showing a black cylinder. What does that tell you?" options={[
          { t: 'Constrained by her draft — she can’t manoeuvre much: keep well clear', ok: true, why: 'And with 15 m draft and limited view, assume she hasn’t seen you.' },
          { t: 'She is fishing', ok: false, why: 'Fishing = hourglass (two cones point to point).' },
          { t: 'She must give way to us because we’re under sail', ok: false, why: 'A vessel constrained by draft is not expected to manoeuvre for you.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '5.2', title: '“Who Gives Way?” Visual Arena', minutes: 9,
      steps: [
        { kind: 'intuition', title: 'Give-way vs stand-on', body: <>
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="rounded-xl bg-red-50 p-3 text-sm"><b className="text-alert">GIVE-WAY (Rule 16)</b><br />Take <b>early and substantial</b> action to keep well clear.</div>
            <div className="rounded-xl bg-emerald-50 p-3 text-sm"><b className="text-ok">STAND-ON (Rule 17)</b><br /><b>Hold course and speed</b> — act alone only once it’s clear the other boat isn’t doing her job.</div>
          </div>
          <Bullets items={['Opposite tacks → PORT keeps clear of starboard.', 'Same tack → WINDWARD keeps clear of leeward.', 'Windward side = the side opposite the mainsail.', 'Overtaking → the boat coming up from astern keeps clear (Rule 13), sail or power.', 'Power keeps clear of sail (Rule 18), but a sailing boat must not impede a big ship in a narrow channel (Rule 9).', 'Engine on = power-driven, even with a sail up (Rule 3). Crossing under power → the boat with the other on her STARBOARD side keeps clear (Rule 15).']} />
        </> },
        { kind: 'interact', title: 'Tap the give-way vessel', render: ({ done }) => <Arena onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="You’re the stand-on vessel and the give-way boat is clearly not altering course. What do you do?" options={[
          { t: 'Take action to avoid collision by your own manoeuvre', ok: true, why: 'Rule 17(a)(ii). Stand-on doesn’t mean stand into danger.' },
          { t: 'Hold course and speed no matter what — it’s their job', ok: false, why: 'Once it’s apparent they aren’t acting, you may (and must) avoid collision.' },
        ]} onDone={done} /> },
      ],
    },
  ],
}
export default m5
