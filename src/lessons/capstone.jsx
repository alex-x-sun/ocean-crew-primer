import { useState } from 'react'
import { KNOTS, KnotDiagram, KnotStep } from '../shared/diagrams/Knots.jsx'
import { Matcher, MCQ, Btn, Callout, cx, ShareScore } from '../components/ui.jsx'
import { useProgress } from '../progress.js'
import { BRAND as B } from '../brand.js'
import { bt, Bt, getBoat, is } from '../boats.js'

// 12 questions across knots, ropework, sailing knowledge, deck safety, hardware and emergencies.
// The ocean racer keeps the guide's questions; the other boats swap in their own where the gear differs.
const OCEAN = [
  { topic: 'Knots', get q() { return bt('bowlineQ') }, options: ['Bowline', 'Clove hitch', 'Reef knot', 'Rolling hitch'], a: 0 },
  { topic: 'Knots', q: B.text.stopperQ, options: ['Figure of eight', 'Admiralty stopper knot', 'Sheet bend', 'Overhand knot'], a: 1 },
  { topic: 'Ropework', q: B.text.winchQ, options: ['Two tugman’s hitches', 'A bowline round the drum', 'Two half hitches', 'Jammed in the self-tailer only'], a: 0 },
  { topic: 'Ropework', q: B.text.mooringQ, options: ['Bow and stern lines only', 'Bow & stern breast lines + two springs', 'Four springs', 'One line from the middle'], a: 1 },
  { topic: 'Sailing knowledge', q: 'Name the three corners of a sail.', options: ['Head, tack, clew', 'Luff, leech, foot', 'Head, foot, clew', 'Tack, luff, leech'], a: 0 },
  { topic: 'Sailing knowledge', q: 'Rope used to hoist a sail? Rope used to control it?', options: ['Sheet / halyard', 'Halyard / sheet', 'Vang / outhaul', 'Runner / sheet'], a: 1 },
  { topic: 'Sailing knowledge', q: 'Which part of the boat passes through the wind when tacking?', options: ['The stern', 'The bow', 'The boom', 'Neither'], a: 1 },
  { topic: 'Deck safety', q: 'Which side of the boat do you walk along underway?', options: ['The low side', 'The high side', 'Whichever is quickest', 'Depends on the job'], a: 1 },
  { topic: 'Deck safety', q: 'When do you wear your lifejacket?', options: ['At all times on deck', 'Only with wet weather gear', 'When reefed', 'At night only'], a: 0 },
  { topic: 'Hardware', q: 'Minimum turns on a winch when pulling in by hand?', options: ['One', 'Two', 'Three', 'Four'], a: 2 },
  { topic: 'Hardware', q: 'Before opening a loaded jammer you…', options: ['Hold the tail tightly', 'Transfer the load to a winch', 'Wrap the line round your hand', 'Hit it with a winch handle'], a: 1 },
  { topic: 'Emergencies', q: 'First action in a man overboard?', options: ['Stop the boat', 'Throw the danbuoy', 'Raise the alarm', 'Drop the sails'], a: 2 },
]
const SWAP = {
  // Small boats: a figure of eight is the stopper knot on light sheets; no mooring plan for a big yacht.
  small: {
    1: { topic: 'Knots', q: 'Which stopper knot goes in the end of every sheet on a small boat?', options: ['Figure of eight', 'Admiralty stopper knot', 'Sheet bend', 'Clove hitch'], a: 0 },
  },
  dinghy: {
    2: { topic: 'Ropework', q: 'How do you make a halyard fast on a horn cleat?', options: ['A round turn, figure-of-eight turns, then a locking hitch', 'Three round turns only', 'A bowline round the cleat', 'Two half hitches round its base'], a: 0 },
    3: { topic: 'Ropework', q: 'Coming in to a slipway, when do you raise the centreboard and the rudder?', options: ['Once the boat is on the trolley', 'As the water gets shallow, before they touch the bottom', 'Never: leave them down', 'Only the rudder, never the board'], a: 1 },
    7: { topic: 'Deck safety', q: 'Where do you sit when the dinghy is sailing upwind in a breeze?', options: ['On the low side, out of the spray', 'On the windward side, feet under the toe straps', 'In the middle of the boat', 'On the foredeck'], a: 1 },
    8: { topic: 'Deck safety', q: 'When do you wear your buoyancy aid?', options: ['At all times afloat, from before you launch', 'Only in strong winds', 'Only if you can’t swim', 'Only when racing'], a: 0 },
    9: { topic: 'Hardware', q: 'A gust hits and the jib sheet is in the cam cleat. How do you free it fast?', options: ['Pull the sheet up and back, out of the jaws', 'Push it further down into the jaws', 'Unscrew the cleat', 'Wait for the gust to pass'], a: 0 },
    10: { topic: 'Emergencies', q: 'The boat capsizes. Where do you stand to bring her back up?', options: ['On the centreboard, holding the jib sheet', 'On the mast', 'On the rudder', 'In the water, pushing the hull'], a: 0 },
  },
  keelboat: {
    3: { topic: 'Ropework', q: 'Mooring lines to leave the boat alongside a pontoon for the night?', options: ['Bow and stern lines only', 'Bow & stern lines + two springs', 'Four springs', 'One line from the middle'], a: 1 },
  },
  passage: {
    3: { topic: 'Ropework', get q() { return `Mooring lines to leave a ${bt('yacht')} alongside overnight?` }, options: ['Bow and stern lines only', 'Bow & stern breast lines + two springs', 'Four springs', 'One line from the middle'], a: 1 },
  },
  catamaran: {
    7: { topic: 'Deck safety', q: 'A catamaran hardly heels. Which side do you go forward on underway?', options: ['The leeward side, by the jib sheet', 'The windward side, holding on', 'Across the trampoline in any weather', 'Over the saloon roof'], a: 1 },
  },
}
const quiz = (b = getBoat()) => {
  const out = [...OCEAN]
  const sw = (m) => m && Object.entries(m).forEach(([i, q]) => { out[i] = q })
  if (b !== 'ocean') sw(is('small', b) ? SWAP.small : SWAP.passage)
  sw(SWAP[b])
  return out
}

// A boat without winches has no use for the tugman’s hitch (it makes a line fast on a winch).
const knots = () => KNOTS.filter((k) => k.id !== 'tugman' || is('winch'))

// Reference cards under the matcher, each with a collapsible step-by-step drawer.
function KnotCards() {
  const KNOTS = knots()
  return (
    <div className="mt-5">
      <div className="font-extrabold text-[0.9375rem] mb-2">How to tie them</div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
        {KNOTS.map((k) => (
          <div key={k.id} className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col gap-2 has-[details[open]]:col-span-full">
            <div className="flex items-center gap-3">
              <span className="w-20 shrink-0"><KnotDiagram id={k.id} /></span>
              <div className="min-w-0 font-bold text-sm">{k.name}</div>
            </div>
            <details className="knot-steps group">
              <summary className="cursor-pointer select-none text-sm font-bold text-navy list-none flex items-center gap-1.5"><span className="inline-block transition group-open:rotate-90">▸</span> How to tie · {k.steps.length} steps</summary>
              <ol className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3">
                {k.steps.map((st, i) => (
                  <li key={i} className="flex flex-col gap-1.5">
                    <span className="rounded-md bg-slate-50 border border-slate-200"><KnotStep id={k.id} i={i} n={k.steps.length} /></span>
                    <span className="text-xs leading-snug"><b className="mr-1">{i + 1}.</b>{st}</span>
                  </li>
                ))}
              </ol>
            </details>
          </div>
        ))}
      </div>
    </div>
  )
}

function KnotMatch({ onDone }) {
  const pairs = knots().map((k) => ({ left: k.name, right: k.id === 'bowline' && getBoat() !== 'ocean' ? `${Bt('headsail')} sheets to the clew — secure loop, undoes easily after heavy load.` : k.use, id: k.id }))
  return (
    <>
    <Matcher pairs={pairs} onDone={onDone} renderLeft={(p) => (
      <span className="flex items-center gap-2"><span className="w-14 shrink-0 bg-white rounded"><KnotDiagram id={p.id} /></span><span>{p.left}</span></span>
    )} />
    <KnotCards />
    </>
  )
}

function Quiz({ onFinish }) {
  const [QUIZ] = useState(() => quiz())
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState([])
  const q = QUIZ[i]
  const picked = answers[i]
  return (
    <div>
      <div className="text-xs font-bold text-slate-500">Question {i + 1} / {QUIZ.length} · {q.topic}</div>
      <div className="font-bold mt-1 mb-2">{q.q}</div>
      <div className="grid gap-2">
        {q.options.map((o, k) => (
          <button key={k} disabled={picked != null} onClick={() => { const a = [...answers]; a[i] = k; setAnswers(a) }}
            className={cx('rounded-lg border-2 px-3 py-2 text-sm font-semibold text-left', picked == null ? 'border-slate-300 bg-white hover:border-navy' : k === q.a ? 'border-emerald-600 bg-emerald-600 text-white' : k === picked ? 'border-alert bg-alert text-white' : 'border-slate-200 bg-white opacity-60')}>{o}</button>
        ))}
      </div>
      {picked != null && <Btn small className="mt-3" onClick={() => (i < QUIZ.length - 1 ? setI(i + 1) : onFinish(answers, QUIZ))}>{i < QUIZ.length - 1 ? 'Next →' : 'See my readiness card'}</Btn>}
    </div>
  )
}

function ReadinessCard() {
  const p = useProgress()
  const result = p.capstone
  if (!result) return <div className="text-sm text-slate-600">Finish the 12-question check and your readiness card appears here.</div>
  return <>
    <div className="text-[0.6875rem] font-extrabold uppercase tracking-widest text-l1">Readiness summary</div>
    <div className="text-4xl font-black text-navy">{result.score} / 12</div>
    <div className="text-sm mt-1">{result.score >= 11 ? 'Ready to learn fast on deck. 🎉' : result.score >= 8 ? 'Solid foundation. Review the topics below before you join.' : 'Worth another pass through the topics marked “review”.'}</div>
    <div className="grid sm:grid-cols-2 gap-2 mt-4">
      {Object.entries(result.byTopic).map(([t, [ok, n]]) => (
        <div key={t} className={cx('rounded-lg px-3 py-2 text-sm font-semibold flex justify-between', ok === n ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
          <span>{t}</span><span>{ok === n ? '✓ strong' : `review (${ok}/${n})`}</span>
        </div>
      ))}
    </div>
  </>
}

function QuizStep({ onDone }) {
  const p = useProgress()
  const [n, setN] = useState(0)
  const [fin, setFin] = useState(false)
  const finish = (answers, QUIZ) => {
    const byTopic = {}
    QUIZ.forEach((q, i) => { byTopic[q.topic] = byTopic[q.topic] || [0, 0]; byTopic[q.topic][1]++; if (answers[i] === q.a) byTopic[q.topic][0]++ })
    p.setCapstone({ score: QUIZ.filter((q, i) => answers[i] === q.a).length, byTopic, at: Date.now() })
    setFin(true); onDone && onDone()
  }
  if (fin) return <div className="fade-in"><div className="text-3xl font-black text-navy">{p.capstone?.score} / 12</div><div className="text-sm mt-1">Saved. Press Next to see your readiness card.</div><ShareScore label="Readiness Check" link="l/capstone/2" score={p.capstone?.score} total={12} /><Btn small kind="ghost" className="mt-3" onClick={() => { setFin(false); setN(n + 1) }}>Retake</Btn></div>
  return <Quiz key={n} onFinish={finish} />
}

// Still to practise aboard, with the gear the chosen boat has.
const aboard = (b) => b === 'ocean' ? [B.text.assessorKnots, 'Load a winch and secure it with 2 tugman’s hitches', 'Coil and throw a mooring line', 'A MAYDAY call on the VHF using the prompt card (and the MOB button on the plotter)', B.text.agility]
  : b === 'dinghy' ? [B.text.assessorKnots, 'Cleat and free a loaded jib sheet in a cam cleat, and make a halyard fast on a horn cleat', 'Launch from a slipway and bring the boat back onto its trolley', 'Right a capsized dinghy from the centreboard and climb back aboard', 'Agility: cross the boat under the boom in a tack, and sit out with your feet under the toe straps']
    : b === 'keelboat' ? [B.text.assessorKnots, 'Put a loaded jib sheet on a winch and cleat it', 'Coil and throw a mooring line', 'A MAYDAY call on a handheld VHF using the prompt card', 'Agility: cross the boat under the boom in a tack, and climb aboard from the pontoon']
      : [B.text.assessorKnots, 'Put a loaded sheet on a winch, tail it, and make it fast', 'Coil and throw a mooring line', 'A MAYDAY call on the VHF using the prompt card (and the MOB button on the plotter)',
        b === 'catamaran' ? 'Agility: step between the hull and the bridgedeck with one hand for the boat, and climb back aboard from the stern steps' : 'Agility: move along the side deck with one hand for the boat, get into a bunk with the lee cloth up, and climb aboard from the dock']

const capstone = {
  id: 'capstone', title: 'Readiness Check', levels: ['L1', 'L2'], minutes: 10,
  steps: [
    { kind: 'interact', title: () => `Match the ${knots().length} knots to their job`, say: <p>This is about <i>what each knot is for</i>. Tying them is hands-on: grab a piece of rope or a shoelace and practise each one until you can do it without thinking.</p>, render: ({ done }) => <KnotMatch onDone={done} /> },
    { kind: 'check', title: '12-question check', say: <p>Twelve questions across knots, ropework, sailing knowledge, deck safety, hardware and emergencies, {B.text.quizSource}. Your score is saved on this device.</p>, render: ({ done }) => <QuizStep onDone={done} /> },
    { kind: 'check', title: 'Your readiness card', free: true, render: () => <ReadinessCard />, body: (b) => <>
      <p>{B.text.assessedAboard}</p>
      <ul className="list-disc pl-4 space-y-1 mt-2">{aboard(b).map((t, i) => <li key={i}>{t}</li>)}</ul>
    </> },
  ],
}
export default capstone
