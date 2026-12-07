// Module: Why a Boat Sails — the physics, for a total beginner. Five short lessons, each one idea,
// one guided interaction with a clear goal, and one scenario check.
import { useEffect, useState } from 'react'
import { SailFlow, PushVsLift, sailCoeffs, usePhase, ApparentWind, apparent, PolarRose, polarSpeed, ZigZag, KeelView, leewayAt, HeelBalance, heelModel, REEFS, LIFT, DRAG } from '../shared/diagrams/Physics.jsx'
import { PointsOfSail } from '../shared/diagrams/SailDiagrams.jsx'
import { norm } from '../shared/diagrams/Boats.jsx'
import { Bullets, Callout, MCQ, QuizSet, Btn, Chip, Done, cx } from '../components/ui.jsx'

// Row of task pills: done = green, current = navy.
function Tasks({ tasks, at, won }) {
  return (
    <ol className="flex gap-1 mb-3" aria-label="Tasks">
      {tasks.map((t, i) => <li key={t} aria-current={i === at ? 'step' : undefined} className={cx('flex-1 rounded-md px-1.5 py-1 text-[0.6875rem] font-bold leading-tight text-center', won[i] ? 'bg-emerald-600 text-white' : i === at ? 'bg-navy text-white' : 'bg-slate-200 text-slate-600')}>{won[i] ? '✓ ' : ''}{t}</li>)}
    </ol>
  )
}
// Steps through tasks in order: task i is won once check(i) is true while it is the current task.
function useTasks(n, check, onDone) {
  const [at, setAt] = useState(0)
  const [won, setWon] = useState({})
  const hit = at < n && check(at)
  useEffect(() => { if (hit && !won[at]) setWon((w) => ({ ...w, [at]: true })) }, [hit, at])
  const all = Array.from({ length: n }, (_, i) => won[i]).every(Boolean)
  useEffect(() => { if (all) onDone() }, [all])
  return { at, won, all, next: () => setAt((a) => Math.min(n - 1, a + 1)) }
}
const Meter = ({ label, value, max = 1.5, color }) => (
  <div className="flex items-center gap-2 text-xs font-bold">
    <span className="w-10 shrink-0" style={{ color }}>{label}</span>
    <span className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden"><span className="block h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} /></span>
  </div>
)
const Range = ({ label, hint, ...p }) => (
  <label className="block mt-2 text-sm font-bold">{label} {hint && <span className="text-slate-500 font-normal">{hint}</span>}
    <input type="range" className="w-full accent-[#14213D]" {...p} />
  </label>
)

// ---------- Lesson 1: angle of attack ----------
const AOA_TASKS = ['Let it flap', 'Over-pull', 'Sweet spot', 'Downwind']
function AngleLab({ onDone }) {
  const [a, setA] = useState(17)
  const [run, setRun] = useState(false)
  const phase = usePhase()
  const { CL, CD, regime } = sailCoeffs(a)
  const T = useTasks(4, (i) => [a < 8, a >= 27, a >= 12 && a <= 22, run][i] && (i === 3 || !run), onDone)
  const brief = [
    'Ease the sheet (slide left) until the sail just flaps. Watch what happens to the lift.',
    'Now pull the sail in far too tight. Watch the air on the leeward (top) side.',
    'Find the sweet spot: smooth flow on both sides, big lift, little drag.',
    'Turn downwind: the sail goes out across the wind.',
  ][T.at]
  const state = run ? 'Running downwind: pure push.' : regime === 'luff' ? 'Luffing: the sail flaps, no lift.' : regime === 'stall' ? 'Stalled: the flow has broken away. Lift falls, drag soars.' : a >= 12 && a <= 22 ? 'Sweet spot: the air follows both sides of the sail.' : a < 12 ? 'Just filling: a little more.' : 'On the edge of stalling.'
  return (
    <div>
      <Tasks tasks={AOA_TASKS} at={T.at} won={T.won} />
      <div className="grid sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 items-center">
        <div className="w-full max-w-[440px] mx-auto"><SailFlow alpha={a} run={run} phase={phase} /></div>
        <div>
          <p className="text-sm font-semibold">{brief}</p>
          <Range label="Sheet:" hint="ease out ◄ ► pull in" min="0" max="45" value={a} disabled={run} onChange={(e) => setA(+e.target.value)} aria-label="Sail angle to the wind (angle of attack)" />
          <div className="text-xs text-slate-500">Angle between sail and wind: <b>{run ? '90' : a}°</b></div>
          <div className={cx('rounded-lg mt-2 px-3 py-2 text-sm font-bold', !run && regime === 'stall' ? 'bg-[#fbebe7] text-[#a83a2c]' : 'bg-slate-50 text-navy')}>{state}</div>
          <div className="mt-2 space-y-1">{!run && <Meter label="Lift" value={CL} color={LIFT} />}<Meter label="Drag" value={run ? 1.25 : CD} color={DRAG} /></div>
          {T.won[T.at] && T.at < 3 && <Btn small className="mt-3" onClick={T.next}>Next task →</Btn>}
          {T.at === 3 && <Btn small kind={run ? 'ok' : 'primary'} className="mt-3" onClick={() => setRun(!run)}>{run ? '↺ Back to sailing across the wind' : 'Turn downwind ⤵'}</Btn>}
          {T.all && <Done>Across the wind the sail is a wing (lift). Downwind it is a parachute (push).</Done>}
        </div>
      </div>
    </div>
  )
}

// ---------- Lesson 2: apparent wind ----------
const AW_TASKS = [
  { name: 'Beam reach', twa: 90, brief: 'Wind straight across the boat. Speed up from 0 to 7 knots and watch the red masthead indicator.', win: (s) => s >= 7, done: (r) => `The felt wind swung forward to ${Math.round(r.awa)}° and got stronger (${Math.round(r.aws)} kn). The sail must be pulled in to match.` },
  { name: 'Broad reach', twa: 140, brief: 'Now the wind comes from behind. Speed up to 6 knots. Is the felt wind stronger or weaker than the true 12 knots?', win: (s) => s >= 6, done: (r) => `Weaker: only ${Math.round(r.aws)} kn. Running away from the wind, you feel less of it. Downwind feels calm, even when it isn’t.` },
  { name: 'Close-hauled', twa: 50, brief: 'Head up towards the wind and speed up to 6 knots.', win: (s) => s >= 6, done: (r) => `Stronger: ${Math.round(r.aws)} kn at only ${Math.round(r.awa)}° off the bow. Upwind always feels windier than it is.` },
]
function ApparentLab({ onDone }) {
  const [speed, setSpeed] = useState(0)
  const T = useTasks(3, (i) => AW_TASKS[i].win(speed), onDone)
  const task = AW_TASKS[T.at]
  const r = apparent(task.twa, 12, speed)
  return (
    <div>
      <Tasks tasks={AW_TASKS.map((t) => t.name)} at={T.at} won={T.won} />
      <div className="grid sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4 items-center">
        <div className="w-full max-w-[400px] mx-auto"><ApparentWind twa={task.twa} speed={speed} /></div>
        <div>
          <p className="text-sm font-semibold">{task.brief}</p>
          <Range label="Boat speed:" hint={`${speed} knots`} min="0" max="9" value={speed} onChange={(e) => setSpeed(+e.target.value)} aria-label="Boat speed in knots" />
          <div className="grid grid-cols-2 gap-2 mt-2 text-center">
            <div className="rounded-lg bg-slate-50 px-2 py-1.5"><div className="text-[0.6875rem] font-bold text-slate-500">TRUE WIND</div><div className="font-black text-navy">12 kn · {task.twa}°</div></div>
            <div className="rounded-lg bg-[#fdf0e6] px-2 py-1.5"><div className="text-[0.6875rem] font-bold text-slate-500">FELT (APPARENT)</div><div className="font-black text-[#b4541a]">{Math.round(r.aws)} kn · {Math.round(r.awa)}°</div></div>
          </div>
          {T.won[T.at] && <Done>{task.done(r)}</Done>}
          {T.won[T.at] && T.at < 2 && <Btn small className="mt-2" onClick={() => { setSpeed(0); T.next() }}>Next: {AW_TASKS[T.at + 1].name} →</Btn>}
        </div>
      </div>
    </div>
  )
}

// ---------- Lesson 3: points of sail and the speed polar ----------
const POS_TASKS = [
  { name: 'Edge of no-go', brief: 'Turn the boat as close to the wind as it will still sail. Too close and the speed drops to zero.', win: (rel, v) => v > 0 && rel <= 46, done: 'That’s close-hauled, about 40–45° off the wind. Any closer and the sails flap.' },
  { name: 'Fastest', brief: 'Find the heading where the boat goes fastest (the orange dot furthest out).', win: (rel, v) => v >= 8.0, done: 'Fastest with the wind a little behind the beam: a broad reach. The sails make lift AND the wind isn’t fighting you.' },
  { name: 'Dead downwind', brief: 'Now sail straight downwind, with the wind right behind you.', win: (rel) => rel >= 172, done: 'Running: easy, but slower than a reach. The sail only pushes now, and you can never go faster than the wind this way.' },
]
function PolarLab({ onDone }) {
  const [h, setH] = useState(90)
  const rel = Math.min(norm(h), 360 - norm(h))
  const v = polarSpeed(rel)
  const T = useTasks(3, (i) => POS_TASKS[i].win(rel, v), onDone)
  const task = POS_TASKS[T.at]
  return (
    <div>
      <Tasks tasks={POS_TASKS.map((t) => t.name)} at={T.at} won={T.won} />
      <div className="grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4 items-center">
        <div className="w-full max-w-[340px] mx-auto"><PolarRose heading={h} /></div>
        <div>
          <p className="text-sm font-semibold">{task.brief}</p>
          <Range label="Heading:" hint={`${Math.round(rel)}° off the wind`} min="0" max="359" value={h} onChange={(e) => setH(+e.target.value)} aria-label="Boat heading relative to the wind" />
          <div className="flex gap-1.5 mt-1"><Btn small kind="ghost" onClick={() => setH((x) => norm(x - 2))}>◄ 2°</Btn><Btn small kind="ghost" onClick={() => setH((x) => norm(x + 2))}>2° ►</Btn></div>
          <div className={cx('rounded-xl mt-2 p-3', v === 0 ? 'bg-red-50' : 'bg-slate-50')}>
            <div className="text-xs font-bold text-slate-500">BOAT SPEED (12 kn of wind)</div>
            <div className={cx('text-2xl font-black', v === 0 ? 'text-alert' : 'text-navy')}>{v.toFixed(1)} kn</div>
            {v === 0 && <div className="text-xs text-red-800">In the no-go zone: the sails flap and the boat stops.</div>}
          </div>
          {T.won[T.at] && <Done>{task.done}</Done>}
          {T.won[T.at] && T.at < 2 && <Btn small className="mt-2" onClick={T.next}>Next: {POS_TASKS[T.at + 1].name} →</Btn>}
          {T.all && <div className="fade-in grid grid-cols-[110px_1fr] gap-3 items-center mt-3"><ZigZag /><p className="text-sm"><b>So how do you get upwind?</b> Zig-zag: sail close-hauled on one side, <b>tack</b> through the wind, sail close-hauled on the other.</p></div>}
        </div>
      </div>
    </div>
  )
}

// ---------- Lesson 4: the keel ----------
function KeelLab({ onDone }) {
  const [keel, setKeel] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [sawSkid, setSawSkid] = useState(false)
  const lw = leewayAt(speed, keel)
  const T = useTasks(2, (i) => (i === 0 ? !keel : keel && sawSkid && lw < 5.5), onDone)
  useEffect(() => { if (!keel) setSawSkid(true) }, [keel])
  return (
    <div>
      <Tasks tasks={['Take the keel off', 'Keel on: build speed']} at={T.at} won={T.won} />
      <div className="grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4 items-center">
        <div className="w-full max-w-[360px] mx-auto"><KeelView keel={keel} speed={speed} /></div>
        <div>
          <p className="text-sm font-semibold">{T.at === 0 ? 'The sail’s force (orange) points mostly sideways. What stops the boat being blown sideways? Take the keel off and see.' : 'Put the keel back and build up speed until the sideways slip (leeway) is 5° or less.'}</p>
          <div className="grid grid-cols-2 gap-1.5 mt-2" role="group" aria-label="Keel">
            <Chip state={keel ? 'sel' : null} onClick={() => setKeel(true)}>With keel</Chip>
            <Chip state={!keel ? 'sel' : null} onClick={() => setKeel(false)}>No keel</Chip>
          </div>
          <Range label="Boat speed:" hint={keel ? `${speed} knots` : '(no grip, no speed)'} min="0" max="7" value={keel ? speed : 0} disabled={!keel} onChange={(e) => setSpeed(+e.target.value)} aria-label="Boat speed in knots" />
          <div className={cx('rounded-lg mt-2 px-3 py-2 text-sm font-bold', !keel || lw > 20 ? 'bg-[#fbebe7] text-[#a83a2c]' : 'bg-slate-50 text-navy')}>{!keel ? 'Like a leaf on a pond: the boat skids sideways.' : speed < 0.5 ? 'Stopped: no water flows past the keel, so it makes no lift.' : `Leeway ${Math.round(lw)}°${lw > 20 ? ': too slow, the keel can’t grip yet' : lw > 5 ? ': gripping, keep building speed' : ': the keel has grip'}`}</div>
          {T.won[0] && T.at === 0 && <Btn small className="mt-2" onClick={() => { T.next(); setKeel(true); setSpeed(1) }}>Next: keel back on →</Btn>}
          {T.all && <Done>Water flowing past the keel makes lift towards the wind. More speed = more grip = less slip.</Done>}
        </div>
      </div>
    </div>
  )
}

// ---------- Lesson 5: heel and balance ----------
const HEEL_TASKS = [
  { name: 'Breeze builds', brief: 'Slide the wind up to 20 knots or more. Watch the heel and the rudder.' },
  { name: '20 kn: in the green', brief: 'The wind stays at 20 knots. Use the sheet and reefs to get the heel back into the green band (15–25°).', wind: 20 },
  { name: 'Squall 28 kn', brief: 'A squall: 28 knots. Get back into the green band.', wind: 28 },
]
function HeelLab({ onDone }) {
  const [wind, setWind] = useState(12)
  const [ease, setEase] = useState(false)
  const [reefs, setReefs] = useState(0)
  const T = useTasks(3, (i) => (i === 0 ? wind >= 20 : wind === HEEL_TASKS[i].wind && (() => { const h = heelModel({ wind, ease, reefs }).heel; return h >= 15 && h <= 25 })()), onDone)
  const task = HEEL_TASKS[T.at]
  const { heel, rudder } = heelModel({ wind, ease, reefs })
  const band = heel >= 15 && heel <= 25 ? 'ok' : heel > 25 ? 'over' : 'under'
  return (
    <div>
      <Tasks tasks={HEEL_TASKS.map((t) => t.name)} at={T.at} won={T.won} />
      <div className="grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4 items-center">
        <div className="w-full max-w-[380px] mx-auto"><HeelBalance wind={wind} ease={ease} reefs={reefs} /></div>
        <div>
          <p className="text-sm font-semibold">{task.brief}</p>
          <Range label="Wind:" hint={`${wind} knots`} min="6" max="30" value={wind} disabled={!!task.wind && !T.all} onChange={(e) => setWind(+e.target.value)} aria-label="Wind strength in knots" />
          <div className="grid grid-cols-3 gap-1.5 mt-2" role="group" aria-label="Sail area">{REEFS.map((r, i) => <Chip key={r.label} state={reefs === i ? 'sel' : null} onClick={() => setReefs(i)}>{r.label}</Chip>)}</div>
          <Btn small kind={ease ? 'ok' : 'ghost'} className="mt-2 w-full" onClick={() => setEase(!ease)}>{ease ? '✓ Mainsheet eased (tap to pull in)' : 'Ease the mainsheet'}</Btn>
          <div className="mt-3" aria-label={`Heel ${Math.round(heel)} degrees`}>
            <div className="relative h-3 rounded-full bg-slate-200 overflow-hidden">
              <span className="absolute inset-y-0 bg-emerald-200" style={{ left: `${(15 / 45) * 100}%`, width: `${(10 / 45) * 100}%` }} />
              <span className="absolute inset-y-0 bg-red-200" style={{ left: `${(30 / 45) * 100}%`, right: 0 }} />
              <span className="absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded bg-navy" style={{ left: `${Math.min(100, (heel / 45) * 100)}%` }} />
            </div>
            <div className="flex justify-between text-[0.6875rem] text-slate-500 font-bold mt-0.5"><span>0°</span><span>green 15–25°</span><span>45°</span></div>
          </div>
          <div className={cx('rounded-lg mt-2 px-3 py-2 text-sm', band === 'over' ? 'bg-[#fbebe7] text-[#a83a2c]' : 'bg-slate-50 text-navy')}>
            <b>{band === 'ok' ? 'In the groove.' : band === 'over' ? 'Over-pressed: slow, and fighting the helm.' : wind < 15 ? 'Light air: heel is small and that’s fine.' : 'Under-powered: you could carry more sail.'}</b>
            <div className={cx('text-xs mt-0.5', rudder > 8 && 'font-bold')}>Rudder needed to steer straight: {rudder}°{rudder > 8 ? ' (strong weather helm: the bow wants to round up into the wind)' : ''}</div>
          </div>
          {T.won[T.at] && T.at < 2 && <Btn small className="mt-2" onClick={() => { setWind(HEEL_TASKS[T.at + 1].wind); setEase(false); T.next() }}>Next: {HEEL_TASKS[T.at + 1].name} →</Btn>}
          {T.all && <Done>Ease first for a gust; reef when the wind stays up. Less heel, less weather helm, more speed.</Done>}
        </div>
      </div>
    </div>
  )
}

const P = ({ children }) => <p className="text-[0.9375rem] leading-relaxed">{children}</p>
const Fig = ({ children, w = 'max-w-[460px]' }) => <div className={`w-full ${w} mx-auto`}>{children}</div>

const physics = {
  id: 'physics', title: 'Why a Boat Sails: the Physics', levels: ['L1', 'L2'], minutes: 15,
  goal: 'Get a feel for why a boat sails: the sail as a wing, the wind you feel, the no-go zone, the keel and heel.',
  lessons: [
    {
      id: 'ph.1', title: 'Push and Lift: the Sail Is a Wing', levels: ['L1'], minutes: 3,
      steps: [
        { kind: 'intuition', title: 'Two ways the wind drives you', visual: <PushVsLift />, body: <>
          <P>With the wind behind you, the sail simply blocks it and gets <b>pushed</b>, like a parachute. That push is called <b>drag</b>.</P>
          <P>With the wind across the boat, the sail works like an aircraft wing. It bends the air round its curve: the air on the outside speeds up, and <b>faster air = lower pressure</b>. The sail is pulled towards the low pressure. That pull is <b>lift</b>, and it acts at right angles to the wind.</P>
          <Callout tone="tip" title="Myth">Air on the two sides does not have to “meet up again” at the back. The sail turns the airflow; turning the air one way pushes the sail the other way.</Callout>
        </> },
        { kind: 'interact', title: 'Find the sweet spot', say: <p>The slider sets the angle between the sail and the wind. Each dot is a puff of air: where the dots <b>spread out</b>, the air is moving faster. Too little angle and the sail <b>flaps</b>; too much and the flow <b>breaks away</b> (a stall). In between, lift is big and drag is small.</p>, render: ({ done }) => <AngleLab onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="Sailing across the wind, you have pulled the sail in hard. The boat feels sluggish and heels a lot, but isn’t going faster. What’s happening?" options={[
          { t: 'The sail is stalled: ease the sheet until the air flows smoothly again', ok: true, why: 'Over-pulled, the air breaks away from the leeward side. Lift drops and drag soars. If in doubt, let it out.' },
          { t: 'The sail is luffing: pull it in even harder', ok: false, why: 'A luffing sail flaps at the front. Here the sail is too tight, not too loose.' },
          { t: 'There isn’t enough wind', ok: false, why: 'There is plenty: the boat is heeling. The sail just isn’t using it well.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: 'ph.2', title: 'The Wind You Feel: Apparent Wind', levels: ['L1', 'L2'], minutes: 3,
      steps: [
        { kind: 'intuition', title: 'Ride a bike on a still day', visual: <Fig><ApparentWind twa={90} speed={6} /></Fig>, body: <>
          <P>Cycle on a windless day and you still feel a breeze in your face: the wind made by your own speed. A moving boat feels the same.</P>
          <P>The wind you feel on board is the <b>true wind</b> added to that <b>wind from boat speed</b>. Sailors call it the <b>apparent wind</b>. It is what the sails, the tell tales and the masthead indicator respond to.</P>
          <Bullets items={['Speed up and the apparent wind swings forward.', 'Upwind it feels stronger than the true wind; downwind it feels weaker.']} />
        </> },
        { kind: 'interact', title: 'Speed up and watch the wind move', say: <p>The <b>navy</b> arrow is the true wind, the <b>blue</b> one the wind from your own speed. Add them and you get the <b>orange</b> apparent wind. The red line at the mast is the wind indicator.</p>, render: ({ done }) => <ApparentLab onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="On a reach, a gust hits and the boat accelerates. A moment later the front of the sail starts to flap. Why?" options={[
          { t: 'The speed swung the apparent wind forward: pull the sail in', ok: true, why: 'Faster boat → apparent wind further forward → the sail’s angle to the wind shrinks and it luffs. Sheet in as you speed up, ease as you slow down.' },
          { t: 'The gust came from behind: ease the sail', ok: false, why: 'Easing would make the flapping worse. The felt wind moved forward, not back.' },
          { t: 'The sail is stalled', ok: false, why: 'A stall comes from too much angle. Flapping at the front means too little.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: 'ph.3', title: 'Points of Sail and the No-Go Zone', levels: ['L1'], minutes: 3,
      steps: [
        { kind: 'intuition', title: 'You can’t sail straight into the wind', visual: <Fig w="max-w-[520px]"><PointsOfSail /></Fig>, body: <>
          <P>Point the boat too close to the wind and the sail can’t meet the air at an angle: it just flaps. That’s the <b>no-go zone</b>, about 40–45° either side of the wind.</P>
          <P>Every other direction is a <b>point of sail</b>, from close-hauled through reaches to a run, each with its own speed.</P>
        </> },
        { kind: 'interact', title: 'Turn the boat, watch the speed', say: <p>The blue curve shows how fast a typical keelboat sails at each angle to a 12-knot wind. Turn the boat and follow the <b>orange dot</b>. The sails trim themselves, so you can focus on direction.</p>, render: ({ done }) => <PolarLab onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="The harbour you want is straight upwind. How do you get there?" options={[
          { t: 'Zig-zag: close-hauled on one tack, then tack and sail close-hauled on the other', ok: true, why: 'That’s beating to windward. Each leg sails at about 45° to the wind, so the course made good is upwind.' },
          { t: 'Pull the sails in really tight and point straight at it', ok: false, why: 'Straight into the wind is the no-go zone: the sails flap however tight they are.' },
          { t: 'Sail a run: it’s the easiest point of sail', ok: false, why: 'A run takes you straight downwind: the opposite direction.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: 'ph.4', title: 'The Keel: an Underwater Wing', levels: ['L1', 'L2'], minutes: 3,
      steps: [
        { kind: 'intuition', title: 'Most of the sail’s force is sideways', visual: <Fig w="max-w-[400px]"><KeelView keel speed={6} /></Fig>, body: <>
          <P>Sailing towards the wind, the sail’s force points mostly <b>sideways</b> and only a little <b>forward</b>. On its own it would blow the boat sideways.</P>
          <P>Under the water, the keel is a second wing. Once water flows past it, it makes its own lift, pointing <b>towards the wind</b>, and cancels the sideways push. What’s left drives you forward, with a little sideways slip called <b>leeway</b>.</P>
        </> },
        { kind: 'interact', title: 'Keel off, keel on', say: <p>The keel only works when the boat is <b>moving</b>: like a wing, it needs flow. At low speed it needs a bigger slip angle to grip. Watch the dashed track: that’s where the boat actually goes.</p>, render: ({ done }) => <KeelLab onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="Just after a tack the boat is slow, and it slides sideways more than usual. Why?" options={[
          { t: 'The keel needs water flowing past it to make lift: at low speed it grips less', ok: true, why: 'That’s why you ease the sails a little after a tack: build speed first, then point higher.' },
          { t: 'The keel is heavier on one side after a tack', ok: false, why: 'The keel is symmetrical; its grip comes from flow, not from which side it’s on.' },
          { t: 'The wind always gets stronger after a tack', ok: false, why: 'The wind doesn’t care that you tacked. The difference is your speed.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: 'ph.5', title: 'Heel and Balance', levels: ['L1', 'L2'], minutes: 3,
      steps: [
        { kind: 'intuition', title: 'A seesaw on its side', visual: <Fig w="max-w-[420px]"><HeelBalance wind={16} /></Fig>, body: (b) => <>
          <P>The sideways push acts <b>high up</b> in the sails; the heavy keel acts <b>low down</b>. The boat leans over (heels) until the two turning forces balance: the more it heels, the further the keel weight swings out to windward and the harder it pulls the boat upright.</P>
          <P>A little heel is normal. Too much and the boat slows down, and wants to turn into the wind: <b>weather helm</b>. The rudder has to fight it, which brakes the boat.</P>
          {b === 'catamaran' && <Callout tone="tip" title="On a catamaran">She hardly heels: her two hulls, set wide apart, hold her up instead of a heavy keel. So heel won’t warn you of too much wind. Watch the wind speed, reef early by the numbers, and ease the mainsheet in a gust.</Callout>}
          {b === 'dinghy' && <Callout tone="tip" title="On a dinghy">There is no heavy keel: <b>your body is the ballast</b>. Hike out, feet under the toe straps, and ease the mainsheet in a gust to keep her flat.</Callout>}
        </> },
        { kind: 'interact', title: 'Keep her in the groove', say: <p>Turn the wind up and keep the heel in the <b>green band</b>. Two tools: <b>ease the mainsheet</b> to spill power at once, or <b>reef</b> to make the sail smaller and lower. Reefing lowers the push, so its lever gets shorter too.</p>, render: ({ done }) => <HeelLab onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <QuizSet questions={[
          { q: 'A gust heels you to 35° and the helm has to fight to keep the boat straight. What’s the first thing to do?', options: [
            { t: 'Ease the mainsheet', ok: true, why: 'Easing spills power instantly. If the wind stays up, reef.' },
            { t: 'Pull the sheets in harder to go faster', ok: false, why: 'That adds heel and weather helm: slower and harder to steer.' },
            { t: 'Steer harder against it with the rudder', ok: false, why: 'A big rudder angle is a brake, and the boat may still round up.' },
          ] },
          { q: 'Why does a reef reduce heel so much?', options: [
            { t: 'Less sail area, and the push acts lower down, so its lever is shorter', ok: true, why: 'Both effects multiply: smaller force × shorter lever.' },
            { t: 'A reef makes the keel heavier', ok: false, why: 'The keel doesn’t change: the sail does.' },
          ] },
        ]} onDone={done} /> },
      ],
    },
  ],
}
export default physics
