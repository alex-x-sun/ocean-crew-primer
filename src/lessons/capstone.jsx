import { useState } from 'react'
import { KNOTS, KnotDiagram, KnotStep } from '../shared/diagrams/Knots.jsx'
import { Matcher, MCQ, Btn, Callout, cx, ShareScore } from '../components/ui.jsx'
import { useProgress } from '../progress.js'
import { BRAND as B } from '../brand.js'
import { bt, Bt, getBoat, is } from '../boats.js'

// Six questions on the guided course only: words, physics and deck safety.
// Boats where the deck-safety answer differs swap in their own question.
const QUIZ = [
  { topic: 'Words', q: 'Port is…', options: ['The left side, looking forward', 'The right side, looking forward', 'The side the wind blows onto', 'The back of the boat'], a: 0 },
  { topic: 'Words', q: 'Rope used to hoist a sail? Rope used to pull it in and let it out?', options: ['Sheet / halyard', 'Halyard / sheet', 'Kicker / outhaul', 'Outhaul / sheet'], a: 1 },
  { topic: 'Physics', q: 'Why can’t a boat sail straight into the wind?', options: ['The sails can’t make lift at that angle, they just flap', 'The keel stops working', 'The rudder isn’t big enough', 'It can, it’s just slower'], a: 0 },
  { topic: 'Physics', q: 'A gust heels the boat hard over and the helm has to fight it. First thing to do?', options: ['Pull the sheets in harder', 'Ease the mainsheet', 'Steer harder against it', 'Everyone moves to the low side'], a: 1 },
  { topic: 'Deck safety', q: 'Which side of the boat do you walk along underway?', options: ['The low side', 'The high side', 'Whichever is quickest', 'Depends on the job'], a: 1 },
  { topic: 'Deck safety', q: 'First action when someone falls overboard?', options: ['Jump in after them', 'Drop the sails', 'Shout “Man overboard!” and point', 'Go below for the skipper'], a: 2 },
]
const SWAP = {
  dinghy: {
    4: { topic: 'Deck safety', q: 'Where do you sit when the dinghy is sailing upwind in a breeze?', options: ['On the low side, out of the spray', 'On the windward side, feet under the toe straps', 'In the middle of the boat', 'On the foredeck'], a: 1 },
  },
  catamaran: {
    4: { topic: 'Deck safety', q: 'A catamaran hardly heels. Which side do you go forward on underway?', options: ['The leeward side, by the jib sheet', 'The windward side, holding on', 'Across the trampoline in any weather', 'Over the saloon roof'], a: 1 },
  },
}
const quiz = (b = getBoat()) => {
  const out = [...QUIZ]
  Object.entries(SWAP[b] || {}).forEach(([i, q]) => { out[i] = q })
  return out
}

// A boat without winches has no use for the tugman’s hitch (it makes a line fast on a winch).
export const knots = () => KNOTS.filter((k) => k.id !== 'tugman' || is('winch'))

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

export function KnotMatch({ onDone }) {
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
  if (!result) return <div className="text-sm text-slate-600">Finish the 6-question check and your readiness card appears here.</div>
  return <>
    <div className="text-[0.6875rem] font-extrabold uppercase tracking-widest text-l1">Readiness summary</div>
    <div className="text-4xl font-black text-navy">{result.score} / {QUIZ.length}</div>
    <div className="text-sm mt-1">{result.score >= 6 ? 'Ready to learn fast on deck. 🎉' : result.score >= 4 ? 'Solid foundation. Review the topics below before you join.' : 'Worth another pass through the topics marked “review”.'}</div>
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
  if (fin) return <div className="fade-in"><div className="text-3xl font-black text-navy">{p.capstone?.score} / {QUIZ.length}</div><div className="text-sm mt-1">Saved. Press Next to see your readiness card.</div><ShareScore label="Readiness Check" link="l/capstone/1" score={p.capstone?.score} total={QUIZ.length} /><Btn small kind="ghost" className="mt-3" onClick={() => { setFin(false); setN(n + 1) }}>Retake</Btn></div>
  return <Quiz key={n} onFinish={finish} />
}

const capstone = {
  id: 'capstone', title: 'Readiness Check', minutes: 3,
  steps: [
    { kind: 'check', title: '6-question check', say: <p>Six questions on what you just learned: the words, the physics and staying safe on deck. Your score is saved on this device.</p>, render: ({ done }) => <QuizStep onDone={done} /> },
    { kind: 'check', title: 'Your readiness card', free: true, render: () => <ReadinessCard />, body: () => <>
      <p>That’s the core course done. <b>Going further</b> is now open in the course outline: trim, sail handling, rules of the road, knots and emergencies, picked for your boat. Take them in any order.</p>
      <p className="mt-2">{B.text.assessedAboard}</p>
      <ul className="list-disc pl-4 space-y-1 mt-2">
        <li>Tie a bowline, a figure of eight and a clove hitch without looking</li>
        <li>{is('winch') ? 'Load a winch and ease a line under load' : 'Cleat a loaded sheet and free it fast'}</li>
        <li>Coil and throw a line</li>
        <li>Where the lifejackets, the lifebuoy and the VHF radio are on your boat</li>
      </ul>
    </> },
  ],
}
export default capstone
