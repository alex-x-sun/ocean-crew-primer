import { useEffect, useState } from 'react'
import { WatchClock, watchAt } from '../shared/diagrams/Misc.jsx'
import { Bullets, Callout, MCQ, QuizSet, YesNoDrill, Cards, Done, cx } from '../components/ui.jsx'
import { BRAND as B } from '../brand.js'

function Clock({ onDone }) {
  const [hour, setHour] = useState(9)
  const [day, setDay] = useState(1)
  const [seen, setSeen] = useState({})
  useEffect(() => { setSeen((s) => ({ ...s, [day]: true })) }, [day])
  useEffect(() => { if (seen[1] && seen[2]) onDone() }, [seen])
  const w = watchAt(hour, day)
  return (
    <div className="grid sm:grid-cols-2 gap-4 items-center">
      <div className="max-w-[260px] mx-auto w-full"><WatchClock hour={hour} day={day} /></div>
      <div>
        <input type="range" min="0" max="23" value={hour} onChange={(e) => setHour(+e.target.value)} className="w-full accent-[#14213D]" aria-label="Hour" />
        <div className="flex gap-1.5 mt-1">{[1, 2].map((d) => <button key={d} onClick={() => setDay(d)} className={cx('rounded-md px-3 py-1 text-xs font-bold', day === d ? 'bg-navy text-white' : 'bg-slate-200')}>Day {d}</button>)}</div>
        <div className="mt-3 rounded-xl bg-slate-50 p-3">
          <div className="text-2xl font-black text-navy">{String(hour).padStart(2, '0')}:00</div>
          <div className="text-sm font-bold"><span className={w === 'A' ? 'text-l2' : 'text-l1'}>Watch {w}</span> on deck · the other watch off (sleep!)</div>
          <div className="text-xs text-slate-600 mt-1">{hour >= 8 && hour < 20 ? '6 hours on / 6 off by day — a proper long sleep.' : '4 on / 4 off at night — six hours in the cold dark would feel endless.'}</div>
        </div>
        <div className="text-xs text-slate-500 mt-2">Toggle <b>Day 2</b>: 5 watches a day means the pattern flips, so nobody is stuck with the same graveyard shift.</div>
        <Callout tone="info" title="Mother Watch">Runs alongside: cooks & washes up, cleans heads/grab rails, keeps below tidy, helps re-pack sails, reminds the on-watch to drink, and stands in for any injured crew.</Callout>
      </div>
    </div>
  )
}

const URINE = ['#FBFBF2', '#F7F3C2', '#F4EB9A', '#EFDB6A', '#E8C94A', '#D9AD2C', '#C08E22', '#9A6C18']
function UrineScale({ onDone }) {
  const [p, setP] = useState(null)
  useEffect(() => { if (p != null) onDone && onDone() }, [p])
  return (
    <div>
      <div className="font-bold text-sm mb-2">“What colour is your urine?” Tap the colour you’d be happy to see.</div>
      <div className="grid grid-cols-8 gap-1">{URINE.map((c, i) => <button key={i} onClick={() => setP(i)} className={cx('h-14 rounded-lg border-2', p === i ? 'border-navy' : 'border-transparent')} style={{ background: c }}><span className="text-xs font-bold text-slate-700">{i + 1}</span></button>)}</div>
      {p != null && <div className={cx('fade-in text-sm rounded-lg px-3 py-2 mt-2', p <= 1 ? 'bg-emerald-50 text-emerald-900' : p <= 3 ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-900')}>
        {p <= 1 ? '✓ 1–2 (clear to pale straw) = well hydrated. Keep sipping from your sports bottle.' : p <= 3 ? 'Getting dehydrated — drink now. Aim for 1–2.' : 'Dehydrated! Just 5% dehydration = at least a 30% drop in physical AND mental performance.'}
      </div>}
    </div>
  )
}

const m4 = {
  id: 'm4', num: 4, title: 'Life Offshore & Watch Routine', levels: ['L2'], minutes: 10,
  goal: 'Know what to expect in your first 24 hours offshore so culture shock doesn’t cause safety or team friction.',
  lessons: [
    {
      id: '4.1', title: 'Watches, Mother Watch & Hot Bunking', levels: ['L2'], minutes: 4, guideRef: 'Spread 6 · page 12',
      steps: [
        { kind: 'intuition', title: 'Racing 24 hours a day', body: <>
          <p className="text-[0.9375rem] leading-relaxed">To race round the clock the crew works in <b>watches</b>: the on-watch runs the deck, the <b>mother watch</b> cooks and cleans, the off-watch rests. It usually takes <b>24–36 hours</b> to settle in — the first days feel hard and you won’t sleep well. That’s normal.</p>
        </> },
        { kind: 'interact', title: 'Interactive 24-hour clock', render: ({ done }) => <Clock onDone={done} /> },
        { kind: 'check', title: 'Quick cards', body: <Cards cards={[
          { title: 'Watch changeover', body: ['Wake the next watch 20 min before (40 min if they need to eat).', 'Oilskins + lifejacket on below; clip on BEFORE leaving the companionway.', 'Whole new watch on deck 10 min early for the brief.', 'At night call out your name as you come up.'] },
          { title: 'Hot bunking', body: ['Everyone sleeps on the HIGH side (it’s faster).', 'Pair with someone on the opposite watch whose bunk is opposite yours.', 'Keep your bunk area tidy — your partner sleeps there too.'] },
          { title: 'Seasickness is normal', body: ['Most recover within 24–36 h or less.', 'On deck: clipped on, LOW side, AFT.', 'Below: use a bag — never the heads or galley sink.', 'Tell your Skipper. If you feel fine, look after those who aren’t.'] },
          { title: 'Living in a small space', body: ['Soft bag (no suitcases) + dry bags.', 'Lights off when done — batteries are precious.', 'Deal with friction quickly: never go to bed on an issue.'] },
        ]} />, render: ({ done }) => <MCQ q="You’re called at 03:40 for the 04:00 watch and need to eat first. Were you called at the right time?" options={[
          { t: 'No — it should have been ~40 minutes before', ok: true, why: '20 min is normal; 40 min if the on-coming watch needs to eat.' },
          { t: 'Yes — 20 minutes is always right', ok: false, why: 'Allow 40 minutes if you need to eat.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '4.2', title: '“Wake the Skipper?” Rapid-Fire Drill', levels: ['L2'], minutes: 3, guideRef: 'Spread 6 · page 12',
      steps: [
        { kind: 'intuition', title: 'If in doubt, SHOUT!', body: <>
          <p className="text-[0.9375rem] leading-relaxed">The Skipper can only sleep if they trust they’ll be woken when it matters. Their standing orders say when — and <b>nobody should hesitate</b>. They’re on call 24 hours a day.</p>
        </> },
        { kind: 'interact', title: 'Night watch: wake them or handle it?', render: ({ done }) => <YesNoDrill yes="WAKE THE SKIPPER" no="HANDLE ON WATCH" onDone={done} cards={[
          { t: 'A cargo ship’s lights are now inside a 3-mile radius.', a: true, why: 'Any ship or yacht within three miles → wake the Skipper.' },
          { t: 'A distant vessel 6 miles off — but its compass bearing hasn’t changed in 10 minutes.', a: true, why: 'A collision course matters irrelevant of distance.' },
          { t: 'Fog rolls in and visibility drops suddenly.', a: true, why: 'Whenever visibility is reduced.' },
          { t: 'A crew member is incapacitated by seasickness — and a jammer has cracked.', a: true, why: 'Any injury/illness or damage to the yacht or systems.' },
          { t: 'The wind shifts 5°, within the range the Skipper briefed.', a: false, why: 'Within the Skipper’s briefed limits the watch leader handles it — log it.' },
          { t: 'The VHF picks up a PAN PAN call.', a: true, why: 'Any MAYDAY or PAN PAN, or urgent comms from the Race Office or ' + B.fleet + '.' },
        ]} /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="You’re not sure whether a change in the weather is ‘significant’. What do you do?" options={[
          { t: 'Wake the Skipper — if in doubt, shout', ok: true, why: 'Doubt is a reason, not an excuse.' },
          { t: 'Wait an hour to see if it gets worse', ok: false, why: 'The Skipper would rather be woken early.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '4.3', title: 'Hydration, Hygiene & Ocean Husbandry', levels: ['L2'], minutes: 3, guideRef: 'Spread 6 · page 12',
      steps: [
        { kind: 'intuition', title: 'Fuel, water and a clean shared home', body: <>
          <Bullets items={['Offshore you burn 3,500–5,000 kcal a day (vs 2,000–2,500 ashore).', 'Up to 22 people live in one confined space — hygiene stops illness spreading.', 'Fresh water is precious: salt water for washing up and washing, a small cup when brushing teeth.']} />
        </> },
        { kind: 'interact', title: 'Hydration check', render: ({ done }) => <UrineScale onDone={done} /> },
        { kind: 'check', title: 'MARPOL & husbandry', body: <>
          <Callout tone="red" title="MARPOL — the 2 rules">1. <b>Zero plastic overboard, ever</b> (including synthetic rope & nets). 2. <b>No food or other garbage within 12 miles of land.</b></Callout>
          <Callout tone="tip" title="Deck husbandry mantra">If you see a job — do it. If you do a job — do it properly. Anything that can move, will move.</Callout>
        </>, render: ({ done }) => <QuizSet onDone={done} questions={[
          { q: 'You’re 200 miles offshore. Can the old plastic sail tie go over the side?', options: [{ t: 'No — no plastic overboard, ever', ok: true, why: 'Plastic never goes overboard, anywhere.' }, { t: 'Yes, we’re more than 12 miles out', ok: false, why: 'The 12-mile rule is for food/other garbage — plastic is NEVER allowed.' }] },
          { q: B.text.litterQ, options: [{ t: 'Use it as a man-overboard practice target', ok: true, why: 'Straight from the manual — and better still, ban loose packaging on deck.' }, { t: 'Ignore it — it’ll decompose', ok: false, why: 'Plastic bags last 10–20 years; bottles ~450.' }] },
        ]} /> },
      ],
    },
  ],
}
export default m4
