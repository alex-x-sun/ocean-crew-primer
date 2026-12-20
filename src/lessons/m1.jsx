import { useEffect, useMemo, useRef, useState } from 'react'
import DeckMap, { PASS_NAMES, deckParts, partMap, clipTargets } from '../shared/diagrams/DeckMap.jsx'
import { HeelView } from '../shared/diagrams/SailDiagrams.jsx'
import { Cleat } from '../shared/diagrams/Misc.jsx'
import { Bullets, Callout, MCQ, Sequence, Btn, Chip, Done, cx, shuffle } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { BRAND as B } from '../brand.js'
import { bt, getBoat, is } from '../boats.js'

// ---------- 1.1 Progressive deck light-up ----------
function DeckLightUp({ onDone }) {
  const DECK_PARTS = deckParts(), PART = partMap()
  const [pass, setPass] = useState(1)
  const [maxPass, setMaxPass] = useState(1)
  const [seen, setSeen] = useState({})
  const [active, setActive] = useState(null)
  const parts = DECK_PARTS.filter((p) => p.pass === pass)
  const allSeen = parts.every((p) => seen[p.id])
  const earlier = DECK_PARTS.filter((p) => p.pass < pass).map((p) => p.id)
  const tap = (id) => { setActive(id); setSeen((s) => ({ ...s, [id]: true })) }
  const defRef = useRef()
  useEffect(() => { if (active) defRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [active])
  useEffect(() => { if (pass === 4 && allSeen) onDone() }, [pass, allSeen])
  return (
    <div className="grid xl:grid-cols-[1.5fr_1fr] gap-4 items-center">
      <div className="xl:sticky xl:top-0">
        <DeckMap highlight={active ? [active] : []} tappable={parts.map((p) => p.id)} onTap={tap} fit={pass === 2 ? undefined : 'deck'} className="w-full max-w-[300px] mx-auto" />
        <div className="text-[0.6875rem] text-slate-500 text-center mt-1">Tap a name, or tap the boat.</div>
      </div>
      <div>
        <div className="flex gap-1 mb-2" role="tablist" aria-label="Passes">{[1, 2, 3, 4].map((n) => <button key={n} role="tab" aria-selected={n === pass} disabled={n > maxPass} onClick={() => { setPass(n); setActive(null) }} className={cx('flex-1 text-center rounded-md py-1 text-[0.6875rem] font-bold disabled:cursor-not-allowed', n === pass ? 'bg-navy text-white' : n <= maxPass ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500')}>Pass {n}</button>)}</div>
        <div className="font-extrabold text-navy">Pass {pass}: {PASS_NAMES[pass]}</div>
        <div className="text-xs text-slate-500 mb-2">{Object.keys(seen).filter((k) => parts.some((p) => p.id === k)).length} / {parts.length} explored</div>
        {/* The meaning sits above the names, so it is in view the moment a name is tapped (below them it fell behind the step bar). */}
        <div ref={defRef} aria-live="polite" className="mb-2 min-h-[3.25rem] rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm">
          {active ? <div className="fade-in" key={active}><b>{PART[active].label}:</b> {PART[active].def}</div> : <span className="text-slate-500">Tap a name to light it up and read what it does.</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {parts.map((p) => <Chip key={p.id} state={active === p.id ? 'sel' : seen[p.id] ? 'ok' : null} onClick={() => tap(p.id)}>{p.label}</Chip>)}
        </div>
        {allSeen && pass < 4 && <Btn small className="mt-3" onClick={() => { setPass(pass + 1); setMaxPass((m) => Math.max(m, pass + 1)); setActive(null) }}>Light up pass {pass + 1}: {PASS_NAMES[pass + 1]} →</Btn>}
        {allSeen && pass === 4 && <Done>All four passes lit up — {DECK_PARTS.length} parts.</Done>}
        {earlier.length > 0 && <div className="text-[0.6875rem] text-slate-400 mt-3">Earlier passes stay tappable in the drill — keep them in your head!</div>}
      </div>
    </div>
  )
}

// ---------- 1.1 Mini-check: Skipper calls it, you tap it ----------
function CalloutDrill({ onDone }) {
  const DECK_PARTS = deckParts(), PART = partMap()
  const [round, setRound] = useState(0)
  const pool = useMemo(() => shuffle(DECK_PARTS.filter((p) => !['port', 'starboard'].includes(p.id)), Date.now() % 97).slice(0, 8), [round])
  const [i, setI] = useState(0)
  const [score, setScore] = useState(0)
  const [fb, setFb] = useState({})
  const [time, setTime] = useState(60)
  const [running, setRunning] = useState(false)
  const t = useRef()
  useEffect(() => {
    if (!running) return
    t.current = setInterval(() => setTime((x) => x - 1), 1000)
    return () => clearInterval(t.current)
  }, [running])
  const over = time <= 0 || i >= pool.length
  useEffect(() => { if (over && running) { setRunning(false); onDone() } }, [over, running])
  const [note, setNote] = useState(null)
  const tap = (id) => {
    if (!running || over || note) return
    const target = pool[i].id
    const next = (ms) => setTimeout(() => { setFb({}); setNote(null); setI((n) => n + 1) }, ms)
    if (id === target) { setScore(score + 1); setFb({ [id]: 'ok' }); setNote({ ok: true }); next(700) }
    else { setFb({ [id]: 'bad', [target]: 'hint' }); setNote({ ok: false, tapped: PART[id]?.label }); next(1800) }
  }
  const restart = () => { setRound(round + 1); setI(0); setScore(0); setTime(60); setRunning(true); setFb({}); setNote(null) }
  return (
    <div className="drill flex flex-col gap-3">
      {!running && i === 0 && (
        <div className="relative z-10 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-sheet px-4 py-3">
          <p className="text-sm flex-1 min-w-[14rem]">The Skipper calls out <b>8 parts</b>. Tap each one on the boat: point at a part and it lights up. You have <b>60 seconds</b>.</p>
          <Btn kind="red" onClick={restart}>Start the drill ⏱</Btn>
        </div>
      )}
      {running && !over && (
        <div className="relative z-10 rounded-xl bg-navy text-white px-4 py-3 flex items-center gap-4 shadow-lg" aria-live="polite">
          <div className="text-[0.6875rem] font-bold uppercase tracking-widest opacity-70 leading-tight w-12 shrink-0">Call<br /><span className="text-base opacity-100">{i + 1}/8</span></div>
          <div className="flex-1 min-w-0 text-center">
            {note
              ? <div className={cx('text-lg font-extrabold', note.ok ? 'text-[#9be3b8]' : 'text-[#ffb4ab]')}>{note.ok ? '✓ Correct!' : <>✗ That’s the {note.tapped}</>}</div>
              : <><div className="text-[0.6875rem] uppercase tracking-widest opacity-70">Skipper: tap the</div><div className="drill-call text-2xl sm:text-3xl font-black leading-tight">{pool[i].label}</div></>}
          </div>
          <div className="text-right text-sm font-bold leading-tight w-12 shrink-0"><span className={time <= 10 ? 'text-pop' : ''}>⏱ {time}s</span><br /><span className="opacity-70 font-semibold">{score} ✓</span></div>
        </div>
      )}
      {over && (
        <div className="relative z-10 fade-in flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-sheet px-4 py-3">
          <div className="text-3xl font-black text-navy">{score} / 8</div>
          <div className="text-sm flex-1 min-w-[12rem]">{score >= 7 ? 'Excellent — you won’t freeze when someone calls a part.' : score >= 5 ? 'Good start. Run it again to lock in the ones you missed.' : 'Worth another go — try the light-up passes again first.'}</div>
          <Btn small kind="ghost" onClick={restart}>Run it again</Btn>
        </div>
      )}
      <DeckMap wide fit="targets" initialView={typeof window !== 'undefined' && window.innerWidth >= 640 ? [80, 42] : [28, 50]} tappable={true} onTap={tap} feedback={fb} />
    </div>
  )
}

// ---------- 1.2 Clip-on picker ----------
function ClipOnDrill({ onDone }) {
  const CLIP_TARGETS = clipTargets()
  const [fb, setFb] = useState({})
  const [msg, setMsg] = useState(null)
  const found = CLIP_TARGETS.filter((t) => t.ok && fb[t.id] === 'ok').length
  useEffect(() => { if (found === 2) onDone() }, [found])
  const tap = (id) => {
    const t = CLIP_TARGETS.find((x) => x.id === id)
    setFb((f) => ({ ...f, [id]: t.ok ? 'ok' : 'bad' }))
    setMsg(t)
  }
  return (
    <div className="grid xl:grid-cols-[1.5fr_1fr] gap-4 items-center">
      <DeckMap targets={CLIP_TARGETS} onTap={tap} feedback={fb} showDrings fit="deck" highlight={msg ? [msg.id === 'drings' ? 'companionway' : msg.id === 'helm' && getBoat() === 'ocean' ? '' : msg.id === 'sheet' ? 'yankee' : msg.id] : []} accent={msg && !msg.ok ? S.red : S.ok} className="w-full max-w-[300px] mx-auto" />
      <div>
        <p className="text-sm">You’re heading forward in a building breeze. <b>Tap every place it is SAFE to clip your tether on.</b> Tap suspicious places too — find out why they’re traps.</p>
        <div className="text-xs text-slate-500 mt-1">{`Hint: ${bt('clipHint')}`}</div>
        <div className="text-sm font-bold mt-2">Safe clip-on points found: {found} / 2</div>
        {msg && <div className={cx('fade-in mt-2 rounded-lg px-3 py-2 text-sm', msg.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')} key={msg.id}><b>{msg.label}:</b> {msg.why}</div>}
        {found === 2 && <Callout tone="red" title="Never clip on to">Steering pedestal · Pulpit / pushpit · Sheets or running rigging · Standing rigging · Guard wires or stanchions</Callout>}
      </div>
    </div>
  )
}

// Small keelboat: no lifelines or jackstays, so the red lines are about the boom and the lifejacket.
const KEEL_ZONE = ['Keep your head below the boom, and stay clear of the mainsheet when it moves.', 'Lifejacket on whenever you are aboard: a small keelboat has no lifelines to stop a fall.']
// Dinghy: hiking out keeps her flat, and a capsize is part of learning, not an emergency.
const DINGHY_ZONE = ['Keep your head below the boom: in a dinghy it swings at head height.', 'Hike out with your feet under the toe straps to keep her flat; ease the mainsheet in a gust.', 'Lifejacket on, always. If she capsizes, stay with the boat: hold on, then right her by standing on the centreboard.']
const KEEL_CHECK = (
  <Callout tone="red" title="Staying aboard: red lines">
    <ul className="list-disc pl-4 space-y-0.5">
      <li>Lifejacket on and done up <b>whenever you are aboard</b>, crotch strap too.</li>
      <li>Sit on the <b>high side</b>; move across the boat <b>low</b>, with a hand on it.</li>
      <li>In every tack and gybe, <b>duck under the boom</b>: it swings fast and hits hard.</li>
      <li>Keep feet and hands out of the mainsheet and its blocks.</li>
    </ul>
  </Callout>
)
function KeelMCQ({ onDone }) {
  return <MCQ q="The helm calls “Ready about” while you are sitting on the high side. How do you cross to the new high side?"
    options={[
      { t: 'Stay low, keep a hand on the boat and move across under the boom as it comes over', ok: true, why: 'Right. Low and holding on keeps you in the boat and clear of the boom.' },
      { t: 'Stand up so you can see the jib and step across the cockpit', ok: false, why: 'Standing puts your head in the boom’s path and you off balance as the boat turns.' },
      { t: 'Wait on the old side until the boat is level again', ok: false, why: 'Then you are on the low side as the boat heels the new way. Move across as the boom comes over.' },
    ]} onDone={onDone} />
}

function SideAndCCZ({ onDone }) {
  const [side, setSide] = useState(null)
  const [ccz, setCcz] = useState(false)
  useEffect(() => { if (side === 'high' && ccz) onDone() }, [side, ccz])
  return (
    <div>
      <p className="text-sm mb-2"><b>Step A.</b> The yacht is heeling in a fresh breeze. You need to go forward. Which side do you walk along? Tap A or B.</p>
      <div className="max-w-md"><HeelView picked={side} onPick={setSide} /></div>
      {side && <div className={cx('fade-in rounded-lg px-3 py-2 text-sm mt-2', side === 'high' ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>
        {side === 'high' ? '✓ The high (windward) side. If you slip you fall INTO the boat, not over the side — and you clip on to windward for the same reason.' : '✗ The low side is where the water and the flogging sheets are. A slip there sends you over the guard wires.'}
      </div>}
      {side === 'high' && (
        <div className="mt-4">
          <MCQ q={B.text.zoneQ}
            options={[
              { t: 'Upwind: pass to windward of the traveller · Downwind: pass underneath the traveller', ok: true, why: B.text.safetyBrief },
              { t: 'Always step over the traveller — it’s quickest', ok: false, why: 'The traveller car and mainsheet can slam across in a tack or gybe. Never step over it.' },
              { t: 'Upwind: underneath · Downwind: to leeward of it', ok: false, why: 'Reversed. Upwind = windward of the traveller; downwind = underneath it.' },
            ]} onDone={() => setCcz(true)} />
        </div>
      )}
    </div>
  )
}

// ---------- 1.3 Coffee grinder levers ----------
function GrinderLevers({ onDone }) {
  const [port, setPort] = useState('toward')
  const [stb, setStb] = useState('aft')
  const [checked, setChecked] = useState(false)
  const win = stb === 'toward' && port !== 'toward'
  useEffect(() => { if (win && checked) onDone() }, [win, checked])
  const rot = { toward: 0, fwd: -90, aft: 90 }
  const Lever = ({ side, v }) => {
    const base = side === 'port' ? 180 : 0
    return (
      <g transform={`translate(${side === 'port' ? 150 : 210} 110)`}>
        <circle r="16" fill="#E2E8F0" stroke={S.charcoal} />
        <g transform={`rotate(${base + rot[v] * (side === 'port' ? -1 : 1)})`}><rect x="0" y="-5" width="40" height="10" rx="5" fill={v === 'toward' ? S.ok : S.slate500} /></g>
      </g>
    )
  }
  return (
    <div>
      <p className="text-sm">Task: the <b>starboard primary</b> is the working winch. Set the selection levers at the base of the grinder pedestal.</p>
      <svg viewBox="0 0 360 200" className="w-full max-w-md my-2">
        <rect width="360" height="200" fill={S.deck} rx="12" />
        <circle cx="40" cy="110" r="26" fill="#9AA5B1" stroke={S.charcoal} strokeWidth="2" /><text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="12" y="160" textAnchor="start" fontWeight="700"><tspan x="12">Port</tspan><tspan x="12" dy="1.2em">primary</tspan></text>
        <circle cx="320" cy="110" r="26" fill={S.L1} stroke={S.charcoal} strokeWidth="2" /><text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="348" y="160" textAnchor="end" fontWeight="700"><tspan x="348">Stbd primary</tspan><tspan x="348" dy="1.2em">(working)</tspan></text>
        <rect x="150" y="70" width="60" height="80" rx="10" fill="#CBD5E1" stroke={S.charcoal} />
        <text style={{ fontSize: 'calc(11px * var(--tk, 1) * var(--fit, 1))' }} x="180" y="30" textAnchor="middle"  fontWeight="700">▲ forward</text>
        <Lever side="port" v={port} /><Lever side="stb" v={stb} />
      </svg>
      <div className="grid grid-cols-2 gap-3 text-sm">
        {[['Port lever', port, setPort], ['Starboard lever', stb, setStb]].map(([n, v, set]) => (
          <div key={n}><div className="font-bold mb-1">{n}</div>
            <div className="flex flex-wrap gap-1">{[['toward', 'Toward its winch'], ['fwd', 'Forward'], ['aft', 'Aft']].map(([k, t]) => <Chip key={k} state={v === k ? 'sel' : null} onClick={() => { set(k); setChecked(false) }}>{t}</Chip>)}</div>
          </div>
        ))}
      </div>
      <Btn small className="mt-3" onClick={() => setChecked(true)}>Check & grind</Btn>
      {checked && <div className={cx('fade-in mt-2 rounded-lg px-3 py-2 text-sm', win ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>
        {win ? '✓ Engaged on the working winch only. Lever pointing TOWARD a winch = connected; forward or aft = disconnected. Only ONE winch at a time.' : port === 'toward' ? '✗ The port lever is still pointing at the port winch — both would be engaged. Only one winch at a time!' : '✗ The starboard lever must point toward the starboard (working) winch to engage it.'}
      </div>}
      {win && checked && <Callout tone="tip" title="Grinding as a pair">Stand on opposite sides of the pedestal, each holding <b>one inside and one outside handle</b> (stops heads banging), and don’t stand so close you hit your lifejacket buckle. Keep one eye on the other end of the line.</Callout>}
    </div>
  )
}

const m1 = {
  id: 'm1', num: 1, title: 'Know Your Boat & Deck Red Lines', minutes: 15,
  goal: 'Stop freezing when someone names a part of the yacht, and internalise the non-negotiable personal safety habits.',
  lessons: [
    {
      id: '1.1', title: 'Anatomy of a Sailboat', minutes: 6,
      steps: [
        { kind: 'intuition', title: 'Same names, same orders, every boat', body: () => <>
          <p className="text-[0.9375rem] leading-relaxed">On deck, nobody says “that rope thingy over there”. {B.text.sameNames} <b>the same names, techniques and orders</b> — precisely so that a shouted call is understood instantly, by everyone, in the dark.</p>
          <Bullets items={['Bow is the front, stern the back. Port is LEFT looking forward, starboard RIGHT.', `Think in zones first (${bt('zones')}), then fill in the kit.`, bt('specs')]} />
          <Callout tone="tip" title="How this lesson works">{`We light the deck up in 4 passes instead of dumping ~${Math.round(deckParts().length / 5) * 5} names on you at once. Then the Skipper tests you.`}</Callout>
        </> },
        { kind: 'interact', title: 'Progressive deck light-up', render: ({ done }) => <DeckLightUp onDone={done} /> },
        { kind: 'check', title: 'Skipper calls it, you tap it', render: ({ done }) => <CalloutDrill onDone={done} /> },
      ],
    },
    {
      id: '1.2', get title() { return bt('zoneTitle') }, minutes: 5,
      steps: [
        { kind: 'intuition', title: 'Prevention beats rescue', body: <>
          <p className="text-[0.9375rem] leading-relaxed">Man overboard is every sailor’s worst nightmare — and if it happens at night or in heavy weather there’s a significant risk you won’t be found. So the habits that keep you <b>attached to the boat</b> are non-negotiable.</p>
          <Bullets items={['Always move along the HIGH (windward) side.', 'One hand for you, one hand for the boat.', ...(getBoat() === 'dinghy' ? DINGHY_ZONE : getBoat() === 'keelboat' ? KEEL_ZONE : [B.text.zoneBullet, 'Clip on at all times — especially at night, on the foredeck and in heavy weather.'])]} />
        </> },
        { kind: 'interact', title: 'Heeled deck: pick your path', render: ({ done }) => <SideAndCCZ onDone={done} /> },
        { kind: 'interact', boats: ['ocean', 'cruiser', 'catamaran', 'ketch'], title: 'Tether picker: where can you clip on?', render: ({ done }) => <ClipOnDrill onDone={done} /> },
        { kind: 'check', title: 'Key takeaways', body: (b) => is('small', b) ? KEEL_CHECK : <>
          <Callout tone="red" title="Lifejacket red lines">
            <ul className="list-disc pl-4 space-y-0.5">
              <li>Lifejacket (150N, integral harness) on <b>at all times on deck</b>.</li>
              <li><b>Always</b> use the crotch strap. Waist belt: tight with your <b>fist</b> between strap and chest.</li>
              <li>It inflates by itself in the water, or pull the <b>toggle</b>; top it up by blowing into the tube.</li>
              <li>Spray hood packed <b>concertinaed</b> with tabs accessible — <b>not rolled</b>.</li>
              <li>Clip on <b>before</b> leaving the companionway; don’t unclip until you’re back <b>inside</b>.</li>
              <li><b>Tug-test</b> your clip every time. Clip on as far to windward as possible.</li>
            </ul>
          </Callout>
        </>, render: ({ done }) => is('small') ? <KeelMCQ onDone={done} /> : <MCQ q="Night watch change. You’re at the bottom of the companionway in oilskins and lifejacket. When do you clip on?"
          options={[
            { t: 'Before I climb out of the companionway — then tug-test it', ok: true, why: 'Right. And at night call out your name as you come up so the watch knows who’s on deck.' },
            { t: 'Once I’m in the cockpit and have found a jackstay', ok: false, why: 'The companionway exit is exactly where people get caught out by a lurch. Clip on BEFORE exiting.' },
            { t: 'Only if the watch leader says it’s rough', ok: false, why: 'Clip on at all times — always at night.' },
          ]} onDone={done} /> },
      ],
    },
    {
      id: '1.3', get title() { return bt('hardwareTitle') }, minutes: 5,
      steps: [
        { kind: 'intuition', title: 'Everything is big, heavy and loaded', body: () => <>
          {getBoat() === 'dinghy' ? <>
            <p className="text-[0.9375rem] leading-relaxed">{bt('winchesFor')} The loads are small, but a sheet that won’t come free in a gust is how a dinghy capsizes.</p>
            <Bullets items={['Every line has TWO ends: keep an eye on what the other end is doing.', 'Hold the sheet in your hand; use the cam cleat only to rest.', 'Never tie a sheet off or wrap it round your hand: you must be able to let go at once.', 'Coil the tails and keep them out of the water and out from under your feet.']} />
          </> : <>
          <p className="text-[0.9375rem] leading-relaxed">{getBoat() === 'ocean' ? <>On a {B.boat} we use winches for almost everything. They work under </> : `${bt('winchesFor')} They work under `}<b>enormous loads</b> and can injure you — or rip a sail — if you don’t respect them.</p>
          <Bullets items={['Every line has TWO ends — keep an eye on what the other end is doing.', 'Load clockwise. Never work a winch with fewer than 3 turns.', 'Ease with the flat of your hand against the drum, both hands on the tail.', 'To let go fast: ease the load, lift the line up and flick off every turn but the last.', 'Winch handles are never left on deck.']} />
          </>}
        </> },
        { kind: 'interact', boats: ['ocean', 'cruiser', 'keelboat', 'catamaran', 'ketch'], title: 'Load a winch — in the right order', render: ({ done }) => <Sequence prompt="Tap the steps in order to load and winch in a sheet."
          items={[
            { t: 'Load the rope CLOCKWISE around the drum', why: 'Start by putting the rope on the right way — clockwise.' },
            { t: '3 turns minimum, then pull in by hand', why: 'You need at least three turns before you pull hard by hand.' },
            { t: '4th turn, then into the self-tailer', why: 'Only once you can’t pull any more by hand.' },
            { t: 'Handle in & wind (reverse direction for the lower gear)', why: 'The handle goes in after the line is in the self-tailer.' },
            { t: 'Remove & stow the handle immediately', why: 'A handle left in a winch or on deck is a hazard.' },
            { t: 'Add one safety turn', why: 'The last thing you do — it stops the rope being kicked out of the self-tailer.' },
          ]} onDone={done} /> },
        { kind: 'interact', boats: ['ocean', 'cruiser', 'keelboat', 'catamaran', 'ketch'], title: 'Jammer trap', render: ({ done }) => <MCQ q="A halyard is loaded in a closed jammer and you’ve been asked to ease it. What do you do FIRST?"
          options={[
            { t: 'Put it on a winch and take the load until the white plate shows and the trigger clicks — then release', ok: true, why: 'Transfer the load to the winch first. The white plate visible = jammer open.' },
            { t: 'Hold the tail tightly and flip the jammer open', ok: false, why: 'A loaded line will run out and burn your hands — or worse.' },
            { t: 'Wrap the line round your hand so you can’t let go', ok: false, why: 'Never wrap a loaded line round any part of you.' },
            { t: 'Hit the jammer with a winch handle to open it', ok: false, why: 'Damages kit and the line releases uncontrolled.' },
          ]} onDone={done} /> },
        { kind: 'interact', boats: ['dinghy'], title: 'Cam cleat: letting go fast', render: ({ done }) => <MCQ q="A gust hits and the boat heels hard. The jib sheet is in its cam cleat. How do you let it out?"
          options={[
            { t: 'Pull the sheet UP and out of the cleat’s jaws, then ease it', ok: true, why: 'Right. A cam cleat only lets go when the rope is lifted out of the teeth.' },
            { t: 'Pull the sheet harder towards you', ok: false, why: 'That only pulls it deeper into the cleat and heels the boat more.' },
            { t: 'Wait for the gust to pass', ok: false, why: 'Too slow: ease at once, or the boat may capsize.' },
          ]} onDone={done} /> },
        { kind: 'interact', boats: ['ocean'], title: 'Coffee grinder levers', render: ({ done }) => <GrinderLevers onDone={done} /> },
        { kind: 'check', title: 'Cleats: O-X-O', body: <>
          <div className="max-w-sm"><Cleat /></div>
          <p className="text-sm mt-2">Full turn → figure of eight → full turn. Enough to hold a heavy yacht, and it <b>never jams</b> under load.</p>
        </>, render: ({ done }) => <div className="mt-3"><MCQ q="Why don’t we pile on extra figure-of-eights and a locking hitch on a mooring cleat?" options={[
          { t: 'OXO already holds the boat — extra turns just risk the line jamming under load', ok: true, why: getBoat() === 'dinghy' ? 'A jammed mooring line is dangerous when you need to cast off in a hurry, on any boat.' : `${bt('boats')} are heavy; a jammed mooring line is dangerous when you need to release it.` },
          { t: 'To save rope', ok: false, why: 'It’s about being able to release it under load, not saving rope.' },
          { t: 'Locking hitches are fine and recommended', ok: false, why: `They can jam solid under the load of a ${bt('tonnes')}.` },
        ]} onDone={done} /></div> },
      ],
    },
  ],
}
export default m1
