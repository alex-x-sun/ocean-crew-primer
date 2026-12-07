import { useEffect, useState } from 'react'
import { TopBoat, WindArrow } from '../shared/diagrams/Boats.jsx'
import { Bullets, Callout, MCQ, QuizSet, Sequence, Stepper, CommandDrill, Chip, Done, cx, LevelBadge, Btn } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { BRAND as B } from '../brand.js'
import { bt, Bt, getBoat, is } from '../boats.js'

// ---------- Command tables (shared with the print guide) ----------
export const TACK_CALLS = [
  { call: 'Ready to tack, runner back', meaning: 'Get to your stations and prepare.',
    actions: {
      'Working Winch': { options: ['Remove the safety turn', 'Check the sheet is flaked & clear to run — KEEP the safety turn', 'Spin the turns off and let go'], answer: 1, why: 'Prepare only. The safety turn stays on until “Helm’s a lee”.', wrong: { 0: 'Too early! The safety turn stays on until “Helm’s a lee”.', 2: 'Way too early — the sail would flog before the turn.' } },
      'Running Backstays': { options: ['Bring the lazy runner back to just touch the main, load it on the winch, handle in — DO NOT WINCH', 'Winch the lazy runner tight now', 'Take the safety turn off the working runner'], answer: 0, why: 'Lazy runner ready but not loaded. The working runner keeps its safety turn — it’s holding the mast up!', wrong: { 1: 'Don’t winch yet — it would fight the working runner and bend the rig.', 2: 'NO — the working runner supports the mast. Its safety turn stays on.' } },
    } },
  { call: 'Ready about?', meaning: 'A question: are you ready to tack?',
    actions: {
      'Working Winch': { options: ['Shout “YES!” (if ready)', 'Stay silent', 'Start easing the sheet'], answer: 0, why: 'It’s a question — answer it loudly.' },
      'Running Backstays': { options: ['Shout “YES!” (if ready)', 'Ease the working runner', 'Stay silent'], answer: 0, why: 'It’s a question — answer it loudly.' },
    } },
  { call: 'Helm’s a lee', meaning: 'The helm is starting the turn.',
    actions: {
      'Working Winch': { options: ['Remove the safety turn — keep the sheet IN the self-tailer', 'Let the sheet go completely', 'Do nothing yet'], answer: 0, why: 'Safety turn off, sheet still held by the self-tailer until “Lee ho”.', wrong: { 1: 'Too early — the headsail would flog before the bow is through the wind.', 2: 'This is the cue to take the safety turn off.' } },
      'Running Backstays': { options: ['Keep the safety turn on the working runner — wait', 'Release the working runner now', 'Winch the new runner on now'], answer: 0, why: 'The working runner STILL keeps its safety turn through the turn.', wrong: { 1: 'Not yet — the mast still needs it.', 2: 'Not until “Lee ho”.' } },
    } },
  { call: 'Lee ho', meaning: 'The bow is through the wind — sails cross over.',
    actions: {
      'Working Winch': { options: ['Spin the turns off, leaving the last one to strip twists — then LET GO', 'Keep holding until the sail is fully across', 'Put the handle in and grind'], answer: 0, why: 'The lazy crew now tails and grinds the new sheet in.', wrong: { 1: 'Holding on backs the headsail and stops the boat turning cleanly.', 2: 'That’s the job on the NEW (lazy) winch.' } },
      'Running Backstays': { options: ['Ease the old runner to the guard position & winch the new runner tight', 'Let the old runner run free immediately', 'Wait for the next call'], answer: 0, why: 'Then, once the headsails fill, send the old runner fully forward and take up its tricing line.', wrong: { 1: 'Ease to the guard position first — controlled.', 2: 'This IS the call.' } },
    } },
]
// The same calls on a boat without running backstays: no runner in the first call, and no runner role.
// Dinghy: the same four calls, but the crew holds the jib sheet in a hand and a cam cleat, with no winch.
const DINGHY_TACK = [
  { options: ['Uncleat the working jib sheet and hold it; check the new sheet is free', 'Let the jib sheet go now', 'Stand up to get ready'], answer: 0, why: 'Prepare only: the jib stays trimmed until the bow is through the wind.' },
  { options: ['Shout “YES!” (if ready)', 'Stay silent', 'Start easing the sheet'], answer: 0, why: 'It’s a question: answer it loudly.' },
  { options: ['Keep holding the sheet; stay low, ready to move', 'Let the sheet go completely', 'Cleat the sheet'], answer: 0, why: 'The helm is only starting the turn. Let go when the jib starts to back, at “Lee ho”.' },
  { options: ['Let go of the old sheet, cross low under the boom, and trim the new sheet on the new high side', 'Keep holding the old sheet', 'Stand up and step over the boom'], answer: 0, why: 'Low and quick: the boom swings across at head height.' },
]
export const jibRole = () => (getBoat() === 'dinghy' ? 'Jib Sheet' : 'Working Winch')
const tackCalls = () => (getBoat() === 'ocean' ? TACK_CALLS : TACK_CALLS.map((c, i) => ({ ...c, call: i === 0 ? 'Ready to tack' : c.call, actions: getBoat() === 'dinghy' ? { 'Jib Sheet': DINGHY_TACK[i] } : { 'Working Winch': c.actions['Working Winch'] } })))
const DINGHY_GYBE = [
  { options: ['Uncleat the jib sheet and hold it, and get low', 'Let the jib sheet go', 'Stand up to watch the boom'], answer: 0, why: 'Prepare, and get your head down: the boom is about to cross.' },
  { options: ['“Yes!” — or “No!” with an arm in the air', 'Nod', 'Say nothing'], answer: 0, why: 'If you’re not ready, call “No” and raise your arm.' },
  { options: ['Stay low in the middle of the boat and keep holding the jib sheet', 'Release the jib sheet now', 'Lean out on the old side'], answer: 0, why: 'The boom is coming across: keep low and your weight central, or she rolls.' },
  { options: ['Let the old sheet go, trim the new one, and move to the new high side', 'Keep holding the old sheet', 'Cleat both sheets'], answer: 0, why: 'Now the jib sets on the new side.' },
]
const gybeRole = () => (getBoat() === 'dinghy' ? 'Jib Sheet' : 'Headsail Working Winch')
const gybeCalls = () => (getBoat() === 'ocean' ? GYBE_CALLS : GYBE_CALLS.map((c, i) => ({
  ...c, meaning: c.meaning.replace(' Runners swap now.', ''),
  actions: getBoat() === 'dinghy' ? { 'Jib Sheet': DINGHY_GYBE[i] } : { 'Headsail Working Winch': { ...c.actions['Headsail Working Winch'], why: c.actions['Headsail Working Winch'].why.replace(' and the lazy runner brought back', '') } },
})))
export const GYBE_CALLS = [
  { call: 'Stand by to gybe', meaning: 'Prepare. Main is centred first.',
    actions: { 'Headsail Working Winch': { options: ['Flake the sheet clear to run — KEEP the safety turn', 'Remove the safety turn', 'Release the sheet'], answer: 0, why: 'Prepare only. Meanwhile the main is winched to the centre and the lazy runner brought back.' } } },
  { call: 'Ready to gybe?', meaning: 'A question that needs an answer.',
    actions: { 'Headsail Working Winch': { options: ['“Yes!” — or “No!” with an arm in the air', 'Nod', 'Say nothing'], answer: 0, why: 'If you’re not ready, call “No” and raise your arm — your shout may be drowned out.' } } },
  { call: 'Helm to weather', meaning: 'Helm starts the (slow) turn. Runners swap now.',
    actions: { 'Headsail Working Winch': { options: ['Remove the safety turn — but HOLD the sheet in the self-tailer', 'Release the headsail sheet now to get ahead', 'Grind the sheet in'], answer: 0, fail: 1, why: 'Safety turn off, sheet still held. Main is eased smoothly as soon as the boom crosses.', wrong: { 1: 'Released too early!', 2: 'No — you’re on the working sheet.' } } } },
  { call: 'Gybe ho', meaning: 'Stern through the wind — both headsails backed.',
    actions: { 'Headsail Working Winch': { options: ['NOW spin off the turns (keep the last to strip twists) and let go', 'Keep holding', 'Take a safety turn'], answer: 0, why: 'Only now. The lazy sheet crew pull the sail across and winch it in.' } } },
]

function SailsForward() {
  return (
    <div className="rounded-xl bg-red-50 border border-alert/40 p-3 fade-in">
      <svg viewBox="0 0 300 160" className="w-full max-w-sm mx-auto">
        <rect width="300" height="160" fill={S.sea} rx="8" />
        <WindArrow x={40} y={110} dir={90} len={44} label="" />
        <TopBoat x={170} y={80} heading={270} windFrom={270 + 150} L={110} sails={false} />
        <path d="M118,80 Q70,30 40,52 Q70,70 118,80" fill={S.red} opacity=".75" />
        <path d="M118,80 Q76,120 46,108 Q78,98 118,80" fill={S.red} opacity=".55" />
        <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="150" y="150" textAnchor="middle"  fontWeight="800" fill={S.red}>Headsails blown FORWARD of the forestay</text>
      </svg>
      <div className="text-sm text-red-900 mt-1">Released before “Gybe ho” — the sails wrap in front of the forestay. Winching them back is slow, exhausting and can tear the sail or its hanks. <b>Hold the sheets until “Gybe ho!”</b></div>
    </div>
  )
}

function RoleSwitch({ calls, roles, onDone, failure }) {
  const [r, setR] = useState(0)
  const [done, setDone] = useState({})
  useEffect(() => { if (roles.every((x) => done[x])) onDone() }, [done])
  return (
    <div>
      {roles.length > 1 && <div className="flex gap-1.5 mb-3">{roles.map((x, i) => <Chip key={x} state={done[x] ? 'ok' : r === i ? 'sel' : null} onClick={() => setR(i)}>{done[x] ? '✓ ' : ''}{x}</Chip>)}</div>}
      <CommandDrill key={roles[r]} calls={calls} role={roles[r]} failure={failure} onDone={() => { setDone((d) => ({ ...d, [roles[r]]: true })); if (r < roles.length - 1) setTimeout(() => setR(r + 1), 900) }} />
    </div>
  )
}

function LuffCurl() {
  const [v, setV] = useState(50)
  const state = v < 30 ? 'under' : v > 70 ? 'over' : 'ok'
  const curl = state === 'under' ? 34 : state === 'ok' ? 12 : 0
  return (
    <div>
      <svg viewBox="0 0 300 180" className="w-full max-w-sm">
        <rect width="300" height="180" fill={S.sea} rx="8" />
        <path d={`M60,160 Q${70 - curl},90 120,20 Q230,60 250,160 Z`} fill="#FBD5B5" stroke={S.L1} strokeWidth="2.5" />
        {curl > 0 && <path d={`M62,150 Q${72 - curl * 1.4},95 112,30`} fill="none" stroke={S.L1} strokeWidth="5" opacity=".6" />}
        <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="150" y="176" textAnchor="middle"  fontWeight="800" fill={state === 'ok' ? S.ok : S.red}>{state === 'under' ? 'UNDER-trimmed: luff curling hard → about to collapse → SHEET ON' : state === 'over' ? 'OVER-sheeted: no curl → slow → EASE until it curls' : 'Correct: a small, steady luff curl'}</text>
      </svg>
      <input type="range" min="0" max="100" value={v} onChange={(e) => setV(+e.target.value)} className="w-full max-w-sm accent-[#F37021]" aria-label="Spinnaker sheet" />
      <div className="text-xs text-slate-500">◄ ease · sheet on ►</div>
    </div>
  )
}

function GybeType() {
  const [k, setK] = useState('inside')
  return (
    <div>
      <div className="flex gap-1.5">{[['inside', 'Inside gybe · lighter wind'], ['outside', 'Outside gybe · stronger wind']].map(([x, t]) => <Chip key={x} state={k === x ? 'sel' : null} onClick={() => setK(x)}>{t}</Chip>)}</div>
      <div className="text-sm mt-2">{k === 'inside' ? <>Sail gybes <b>between its own luff and the forestay</b>. Sheets run between tack line and forestay — <b>tack line OVER the sheets</b>.</> : <>Sail gybes <b>round the outside of itself</b>. Sheets run outside the tack line — <b>tack line UNDER the sheets</b>; ease the clew much further forward.</>}</div>
    </div>
  )
}

function Letterbox({ onDone }) {
  const [pick, setPick] = useState(null)
  useEffect(() => { if (pick === 'in') onDone && onDone() }, [pick])
  return (
    <div>
      <svg viewBox="0 0 300 200" className="w-full max-w-sm">
        <rect width="300" height="200" fill={S.deck} rx="8" />
        <line x1="40" y1="100" x2="270" y2="100" stroke={S.charcoal} strokeWidth="8" strokeLinecap="round" />
        <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="150" y="92" textAnchor="middle"  fill={S.slate500}>boom · the “letterbox” = gap between boom and main foot</text>
        <path d="M60,120 Q150,170 260,118" fill="none" stroke={S.L1} strokeWidth="4" />
        <text style={{ fontSize: 'calc(10px * var(--tk, 1) * var(--fit, 1))' }} x="250" y="150"  fontWeight="700" fill={S.L1}>lazy sheet / kite</text>
        {[['in', 110, 'Inboard'], ['out', 180, 'Outboard']].map(([k, y, t]) => (
          <g key={k} className="hit" onClick={() => setPick(k)}>
            <circle cx={k === 'in' ? 150 : 150} cy={k === 'in' ? 128 : 182} r="11" fill={pick === k ? (k === 'in' ? S.ok : S.red) : '#fff'} stroke={S.navy} strokeWidth="2" />
            <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="170" y={k === 'in' ? 132 : 186}  fontWeight="700" fill={S.navy}>{t} of the lazy sheet</text>
          </g>
        ))}
      </svg>
      {pick && <div className={cx('fade-in text-sm rounded-lg px-3 py-2', pick === 'in' ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>{pick === 'in' ? '✓ INBOARD. Crew line up on the windward side of the boom, inboard of the lazy sheet and the sail.' : '✗ If the kite fills while you are outboard of it, it will knock you over the side.'}</div>}
    </div>
  )
}

const m3 = {
  id: 'm3', num: 3, title: 'Deck Choreography & Standard Commands', levels: ['L1', 'L2', 'L3'], minutes: 20,
  goal: B.text.commandsGoal,
  lessons: [
    {
      id: '3.1', title: 'Tacking Playbook', levels: ['L1'], minutes: 6, guideRef: 'Spread 5 · page 10',
      steps: [
        { kind: 'intuition', title: (b) => (b === 'ocean' ? 'Four calls, four stations' : 'Four calls, three stations'), body: (b) => <>
          <p className="text-[0.9375rem] leading-relaxed">Tacking turns the <b>bow</b> through the wind; every sail changes sides. The watch leader runs it with four standard calls — and each station has one job per call.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 my-3">{tackCalls().map((c, i) => <div key={i} className="rounded-lg bg-navy text-white px-2 py-2 text-xs font-bold"><span className="text-l1">{i + 1}</span> “{c.call}”</div>)}</div>
          <Bullets items={b === 'ocean'
            ? ['Stations: helm · running backstays · headsail sheets (working + lazy) · mainsheet.', 'Low side becomes high side — be in a safe spot, ideally in the cockpit.', 'Snake-pit crew: watch for flogging Yankee sheets.']
            : [`Stations: ${is('small', b) ? 'tiller' : 'helm'} · ${bt('headsail')} sheets (working + lazy) · mainsheet.`, 'Low side becomes high side — be in a safe spot, ideally in the cockpit.', is('small', b) ? 'Duck under the boom as you cross: on a small boat it swings at head height.' : `Watch for the flogging ${bt('headsail')} sheets as the sail crosses.`]} />
        </> },
        { kind: 'interact', title: (b) => (b === 'ocean' ? 'Role drill: Working Winch, then Running Backstays' : b === 'dinghy' ? 'Role drill: Jib Sheet' : 'Role drill: Working Winch'), render: ({ done }) => <RoleSwitch calls={tackCalls()} roles={getBoat() === 'ocean' ? ['Working Winch', 'Running Backstays'] : [jibRole()]} onDone={done} /> },
        { kind: 'check', boats: ['cruiser', 'keelboat', 'catamaran', 'ketch'], title: 'Scenario check', render: ({ done }) => <MCQ q={`“Helm’s a lee!” You’re on the WORKING ${bt('headsail')} sheet. What do you do?`} options={[
          { t: 'Take the safety turn off — and keep the sheet in the self-tailer (or cleat) until “Lee ho”', ok: true, why: 'Ready to let go, but the sail stays trimmed until the bow is through the wind.' },
          { t: 'Let the sheet go straight away', ok: false, why: 'Too early: the sail flogs and the boat slows before it has turned.' },
          { t: 'Nothing yet, wait for “Lee ho”', ok: false, why: '“Helm’s a lee” is your cue to take the safety turn off, so you can let go cleanly on “Lee ho”.' },
        ]} onDone={done} /> },
        { kind: 'check', boats: ['ocean'], title: 'Scenario check', render: ({ done }) => <MCQ q="“Helm’s a lee!” You’re on the WORKING runner. What do you do?" options={[
          { t: 'Nothing new — the working runner keeps its safety turn until “Lee ho”', ok: true, why: 'It’s still supporting the mast through the turn.' },
          { t: 'Remove its safety turn like the headsail sheets', ok: false, why: 'Different job: runners keep the safety turn on at “Helm’s a lee”.' },
        ]} onDone={done} /> },
        { kind: 'check', boats: ['dinghy'], title: 'Scenario check', render: ({ done }) => <MCQ q="“Lee ho!” The bow is through the wind and the boom is coming across. What do you do?" options={[
          { t: 'Let go of the old jib sheet, duck under the boom and move to the new high side', ok: true, why: 'Low and quick, then trim the new sheet and sit out.' },
          { t: 'Stand up so you can step over the boom', ok: false, why: 'Standing puts your head in the boom’s path and can tip the boat.' },
          { t: 'Keep holding the old jib sheet until the boat is level', ok: false, why: 'The jib would stay backed and stop the boat. Let it go at “Lee ho”.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '3.2', title: 'Gybing Playbook', levels: ['L1'], minutes: 4, guideRef: 'Spread 5 · page 10',
      steps: [
        { kind: 'intuition', title: 'The stern goes through the wind — and the main comes across with a bang', body: (b) => <>
          <Bullets items={b === 'ocean'
            ? ['“Stand by to gybe” → main is winched to the CENTRE first; lazy runner brought back.', '“Ready to gybe?” → “Yes”, or “No” + arm in the air.', '“Helm to weather” → slow turn; swap runners now; ease the main smoothly as soon as the boom crosses — don’t wait for “Gybe ho”.', '“Gybe ho” → only now release the headsail sheets.']
            : [`“Stand by to gybe” → main is ${is('small', b) ? 'pulled in' : 'winched'} to the CENTRE first.`, '“Ready to gybe?” → “Yes”, or “No” + arm in the air.', '“Helm to weather” → slow turn; ease the main smoothly as soon as the boom crosses — don’t wait for “Gybe ho”.', '“Gybe ho” → only now release the headsail sheets.']} />
          <Callout tone="red" title="Red line">Hold the headsail sheets until “Gybe ho!”</Callout>
        </> },
        { kind: 'interact', title: 'Command timeline — don’t release early', render: ({ done }) => <RoleSwitch calls={gybeCalls()} roles={[gybeRole()]} failure={getBoat() === 'dinghy' ? undefined : <SailsForward />} onDone={done} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="On “Helm to weather” the boom has just crossed. You’re on the mainsheet. What now?" options={[
          { t: 'Ease the mainsheet out smoothly — don’t wait for “Gybe ho”', ok: true, why: 'The main has already swapped sides; a controlled ease stops the boat rounding up.' },
          { t: 'Wait for “Gybe ho” before touching it', ok: false, why: '“Gybe ho” only comes once both headsails are backed — too late for the main.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '3.3', title: 'Slab Reefing & Shaking Out', levels: ['L1'], minutes: 4, guideRef: 'Spread 5 · page 10',
      steps: [
        { kind: 'intuition', title: 'VMT down, TMV up', body: (b) => <>
          {b === 'dinghy' && <Callout tone="tip" title="On a dinghy">Most dinghies are reefed ashore, before you launch, by rolling the main round the mast or the boom. Slab reefing on the water, below, is what you’ll meet when you step up to a keelboat or a yacht.</Callout>}
          <p className="text-[0.9375rem] leading-relaxed">Reefing reduces sail area — quick and done time and again. Two memory hooks:</p>
          <div className="grid sm:grid-cols-2 gap-2 my-2">
            <div className="rounded-xl bg-navy text-white p-3"><div className="text-2xl font-black text-l1">V · M · T</div><div className="text-sm">Depower: <b>V</b>ang off → <b>M</b>ainsheet eased → <b>T</b>opping lift up (support the boom)</div></div>
            <div className="rounded-xl bg-navy text-white p-3"><div className="text-2xl font-black text-l2">T · M · V</div><div className="text-sm">Re-trim: <b>T</b>opping lift off → <b>M</b>ainsheet in → <b>V</b>ang on</div></div>
          </div>
        </> },
        { kind: 'interact', title: 'Card sorter: put in a reef', render: ({ done }) => <Sequence prompt="Tap the cards in order to put in a reef."
          items={[
            { t: 'Vang: release (ease so the boom doesn’t bounce up)' },
            { t: 'Mainsheet: ease until the main depowers' },
            { t: 'Topping lift: grind up to support the boom' },
            { t: 'Ease halyard; reef cringle onto the cunningham / handy billy' },
            { t: 'Grind halyard to luff tension (reefing line in by hand)' },
            { t: 'Grind reefing line until the clew is down to the boom' },
            { t: 'Topping lift: ease off' },
            { t: 'Mainsheet: trim in' },
            { t: 'Vang: apply as required' },
          ]} onDone={done} /> },
        { kind: 'check', title: 'Trap question: shaking out', render: ({ done }) => <MCQ q="Shaking OUT a reef: which do you release first?" options={[
          { t: 'The reefing line (aft / clew end) — THEN the cunningham (luff)', ok: true, why: 'Aft end before the luff — otherwise the mainsail sliders are pulled out of the mast track.' },
          { t: 'The cunningham (luff) — then the reefing line', ok: false, why: 'Releasing the luff first can rip the sliders out of the mast track.' },
          { t: 'Both together', ok: false, why: 'Order matters: aft end first.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '3.4', get title() { return is('furl') ? `Furling the ${Bt('headsail')} & Asymmetric Spinnaker Basics` : getBoat() === 'dinghy' ? 'Asymmetric Spinnaker Basics' : 'Headsail Changes & Asymmetric Spinnaker Basics' }, levels: ['L2', 'L3'], minutes: 6, guideRef: 'Spread 5 · page 11',
      steps: [
        { kind: 'intuition', boats: ['dinghy'], title: 'A small jib, and a kite for fun', body: <>
          <p className="text-[0.9375rem] leading-relaxed">A dinghy’s jib is small: you hoist it before launching, and on many dinghies it rolls up round its own luff. Nobody changes headsails afloat.</p>
          <Callout tone="tip">The skill here is the <b>asymmetric spinnaker</b> (“kite”): hoist it, trim it and drop it with two people, while the helm keeps the boat flat.</Callout>
        </> },
        { kind: 'intuition', boats: ['cruiser', 'catamaran', 'ketch'], title: 'Roll it in, roll it out', body: () => <>
          <p className="text-[0.9375rem] leading-relaxed">A cruising {bt('headsail')} lives on a <b>roller furler</b>: you reef it by rolling a few turns in, and put it away by rolling it all the way. Nobody goes to the bow.</p>
          <Callout tone="tip">Always keep a hand on the line that is NOT doing the work: ease the sheet as the furling line comes in, and hold the furling line as the sheet lets the sail out.</Callout>
        </> },
        { kind: 'intuition', boats: ['ocean', 'keelboat'], title: 'Measure the time you’re bareheaded', body: <>
          <p className="text-[0.9375rem] leading-relaxed">A headsail change is judged by how long the yacht has <b>no trimmed headsail</b> (“bareheaded”) — not the total time. So we do a <b>racing change</b>.</p>
          <Callout tone="tip">Communication is the secret: bow team, snake pit and cockpit work in unison — keep your head up and watch the other end of the boat.</Callout>
        </> },
        { kind: 'interact', boats: ['ocean', 'keelboat'], title: `Racing headsail change ${B.stepL2}`, render: ({ done }) => <Stepper onDone={done} scenes={[
          { title: '1 · New sail up — tack first, windward side', body: <p className="text-sm">Bring the new sail up from below <b>tack first</b> and along the <b>windward</b> side to the bow. Tack it on and hank it to the bottom of the forestay (undo the lowest 1–2 hanks of the old sail if needed).</p> },
          { title: '2 · Prepare the halyard', body: <p className="text-sm">Halyard on its winch, jammer released, halyard <b>flaked</b> for a smooth drop. Foredeck crew line up along the foot.</p> },
          { title: '3 · Drop at the bowman’s speed', body: <p className="text-sm">On the bowman’s signal ease the halyard smoothly — <b>match the drop speed to how fast the bowman can un-hank</b>. Tie the old sail down with pre-positioned sail ties.</p> },
          { title: '4 · Swap sheets — working sheet first', body: <p className="text-sm">Cockpit eases the sheets; the clew crew moves them old → new clew, <b>working sheet first</b>. Move the leeward car to its new setting.</p> },
          { title: '5 · Swap the halyard — never let go', body: <p className="text-sm">Bowman moves the halyard from old head to new head. <b>Never let go of the end</b>, even once it’s connected.</p> },
          { title: '6 · Hoist smartly, trim at once', body: <p className="text-sm">Hoist when bow, mast & cockpit are ready; final tension under the bowman’s control. Ease enough sheet that hoisters aren’t fighting a filled sail — then trim immediately. Old sail back on the windward side, flaked luff-forward.</p> },
        ]} /> },
        { kind: 'interact', boats: ['cruiser', 'catamaran', 'ketch'], title: (b) => `Furling and unfurling the ${bt('headsail', b)}`, render: ({ done }) => <Stepper onDone={done} scenes={[
          { title: '1 · Roll it in: ease the sheet a little', body: <p className="text-sm">Bear away a touch so the {bt('headsail')} is not flogging. Take the furling line round a winch; ease the working sheet just enough to <b>keep a little tension</b> on it.</p> },
          { title: '2 · Pull the furling line, steadily', body: <p className="text-sm">Haul the furling line in while the sheet is eased in step with it, so the sail rolls up <b>tight and smooth</b>. If it suddenly goes hard, stop and look forward: a sheet or a halyard may be wrapped.</p> },
          { title: '3 · Reefed? Move the car forward', body: <p className="text-sm">Stopping with a few turns in makes a <b>reefed {bt('headsail')}</b>. Move the {bt('headsail')} car forward so the smaller sail still sets well.</p> },
          { title: '4 · All the way: sheets wrapped twice, line made fast', body: <p className="text-sm">To put it away, roll until the sheets wrap twice round the sail, then <b>cleat the furling line</b>. A loose furling line lets the {bt('headsail')} unroll in a gust.</p> },
          { title: '5 · Let it out: hold the furling line', body: <p className="text-sm">Pull on the working sheet and let the furling line out <b>under control</b>, with a turn on a winch or cleat, so it doesn’t run out and snarl on the drum.</p> },
        ]} /> },
        { kind: 'interact', title: `Asymmetric spinnaker ${B.stepL3}`, render: ({ done }) => <Stepper onDone={done} scenes={[
          { title: 'Scene 1 · The hoist', body: <>
            <Bullets items={['Helm steers deep downwind so main & headsail blanket the kite.', 'Mast crew sweat the halyard to the top and call “HALYARD MADE!”', 'Trimmer must NOT sheet on before “made” — then sheet hard and fast to pop the wool.', 'Drop the headsail so the kite can breathe. Tack line to set luff tension.']} />
            <div className="mt-2"><MCQ q="The kite is half-way up. The trimmer is keen. When do they sheet on?" options={[{ t: 'Only on “Halyard made!”', ok: true, why: 'A kite that fills half-hoisted is a nightmare for the halyard crew.' }, { t: 'Now, to help the hoist', ok: false, why: 'Never before “made” — it fills and fights the halyard.' }]} /></div>
          </> },
          { title: 'Scene 2 · Trim & broach', body: <>
            <p className="text-sm mb-2">Eyes on the luff: keep a <b>small luff curl</b>. Trimmer talks to helm: “losing pressure — come up”, “lots of pressure — come down”.</p>
            <LuffCurl />
            <div className="mt-3 font-bold text-sm">Broach! (rapid, uncontrolled turn to windward) — reaction order:</div>
            <Sequence items={['Dump the vang & mainsheet', 'Rapidly EASE (not dump) the spinnaker sheet', 'Pump the helm to get the rudder biting again']} />
          </> },
          { title: 'Scene 3 · Gybe & letterbox drop', body: <>
            <GybeType />
            <p className="text-sm mt-3">The 6-step gybe is <b>one fluid move</b>: tack line on tight → helm “helm to weather”, slow continuous turn → old sheet eased big so the clew floats forward of the forestay → new trimmer tails slack (don’t load early) → grind the new sheet on as the old one is dumped → big mainsheet ease as the main flicks over, foreguy re-attached.</p>
            <div className="mt-3 font-bold text-sm">Letterbox drop: where do the crew stand?</div>
            <Letterbox />
          </> },
        ]} /> },
        { kind: 'check', boats: ['cruiser', 'catamaran', 'ketch'], title: 'Scenario check', render: ({ done }) => <MCQ q={`You’re rolling the ${bt('headsail')} in and the furling line suddenly goes very hard. What do you do?`} options={[{ t: 'Stop, ease a little, and look forward for a wrapped sheet or halyard', ok: true, why: 'Forcing it on a winch can break the furler or tear the sail. Find what is caught first.' }, { t: 'Put it on the winch and grind harder', ok: false, why: 'A winch has enough power to break the furler. Never force it.' }, { t: 'Let go of the furling line', ok: false, why: `The ${bt('headsail')} would unroll and flog. Keep control and find the cause.` }]} onDone={done} /> },
        { kind: 'check', boats: ['ocean', 'keelboat'], title: 'Scenario check', render: ({ done }) => <MCQ q="Racing headsail change: which sheet is swapped to the new clew first?" options={[{ t: 'The working sheet', ok: true, why: 'Working sheet first, so the new sail can be trimmed the moment it’s up.' }, { t: 'The lazy sheet', ok: false, why: 'Working first.' }]} onDone={done} /> },
        { kind: 'check', boats: ['dinghy'], title: 'Scenario check', render: ({ done }) => <MCQ q="The kite is up and a gust lays the dinghy over. What do you do first?" options={[{ t: 'Ease the spinnaker sheet and the mainsheet, and hike hard', ok: true, why: 'Easing spills the power at once; your weight brings her back up.' }, { t: 'Pull the spinnaker sheet in', ok: false, why: 'That adds power and heel: a capsize.' }, { t: 'Let go of everything and sit in the middle', ok: false, why: 'Ease, don’t dump: keep control of the sheets and keep hiking.' }]} onDone={done} /> },
      ],
    },
  ],
}
export default m3
