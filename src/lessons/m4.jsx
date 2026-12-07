import { useEffect, useState } from 'react'
import { WatchClock, watchAt } from '../shared/diagrams/Misc.jsx'
import { Bullets, Callout, MCQ, QuizSet, YesNoDrill, Sequence, Cards, Done, cx } from '../components/ui.jsx'
import { BRAND as B } from '../brand.js'
import { getBoat, is } from '../boats.js'

// Three kinds of day: the ocean racer races round the clock; the cruising boats (cruiser, catamaran,
// ketch) keep two watches on an overnight passage; the dinghy and the small keelboat come home the same day.
export const life = (b = getBoat()) => (b === 'ocean' ? 'ocean' : is('small', b) ? 'day' : 'passage')
const cat = (b) => b === 'catamaran'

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

// Overnight passage: two watches, 3 hours on and 3 off from 20:00 to 08:00.
const passageAt = (h) => (h >= 20 && h < 23 ? 'A' : h >= 23 || h < 2 ? 'B' : h < 5 ? 'A' : h < 8 ? 'B' : null)
function PassageClock({ onDone }) {
  const [hour, setHour] = useState(21)
  const [seen, setSeen] = useState({})
  const w = passageAt(hour)
  useEffect(() => { setSeen((s) => ({ ...s, [w || 'day']: true })) }, [w])
  useEffect(() => { if (seen.A && seen.B) onDone() }, [seen])
  const hours = [...Array(24)].map((_, i) => (i + 12) % 24)
  return (
    <div>
      <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-px rounded-lg overflow-hidden" aria-hidden="true">
        {hours.map((h) => { const x = passageAt(h); return <div key={h} className={cx('h-8', x === 'A' ? 'bg-l2' : x === 'B' ? 'bg-l1' : 'bg-amber-100', h === hour && 'ring-2 ring-inset ring-navy')} /> })}
      </div>
      <div className="flex justify-between text-[0.6875rem] text-slate-500 mt-1"><span>12:00</span><span>20:00</span><span>02:00</span><span>08:00</span><span>11:00</span></div>
      <input type="range" min="0" max="23" value={(hour + 12) % 24} onChange={(e) => setHour((+e.target.value + 12) % 24)} className="w-full accent-[#14213D] mt-2" aria-label="Hour" />
      <div className="mt-3 rounded-xl bg-slate-50 p-3">
        <div className="text-2xl font-black text-navy">{String(hour).padStart(2, '0')}:00</div>
        <div className="text-sm font-bold">{w ? <><span className={w === 'A' ? 'text-l2' : 'text-l1'}>Watch {w}</span> on deck · the other watch asleep below</> : 'Daytime: everyone is up, and people nap when they can.'}</div>
        <div className="text-xs text-slate-600 mt-1">{w ? '3 hours on, 3 off through the night. Two people per watch, so nobody is alone on deck.' : 'Keep one person on lookout at all times, even by day.'}</div>
      </div>
      <Callout tone="info" title="No mother watch">On a cruising boat everyone takes a turn: one person cooks, another washes up, and the on-watch makes the hot drinks.</Callout>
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

// Night-watch cards for the ocean racer (as in the guide), for a cruising passage and for a day sail.
const CARDS = {
  ocean: [
    { title: 'Watch changeover', body: ['Wake the next watch 20 min before (40 min if they need to eat).', 'Oilskins + lifejacket on below; clip on BEFORE leaving the companionway.', 'Whole new watch on deck 10 min early for the brief.', 'At night call out your name as you come up.'] },
    { title: 'Hot bunking', body: ['Everyone sleeps on the HIGH side (it’s faster).', 'Pair with someone on the opposite watch whose bunk is opposite yours.', 'Keep your bunk area tidy — your partner sleeps there too.'] },
    { title: 'Seasickness is normal', body: ['Most recover within 24–36 h or less.', 'On deck: clipped on, LOW side, AFT.', 'Below: use a bag — never the heads or galley sink.', 'Tell your Skipper. If you feel fine, look after those who aren’t.'] },
    { title: 'Living in a small space', body: ['Soft bag (no suitcases) + dry bags.', 'Lights off when done — batteries are precious.', 'Deal with friction quickly: never go to bed on an issue.'] },
  ],
  passage: (b) => [
    { title: 'Watch changeover', body: ['Wake the next watch 15–20 min before; longer if they need to eat.', 'Warm layers, oilskins and lifejacket on below; at night clip on before you leave the companionway.', 'Hand over: course, other ships in sight, sail plan, weather, anything the skipper said.', 'Red light only on deck at night, so everyone keeps their night vision.'] },
    { title: 'Sleeping aboard', body: cat(b) ? ['Sleep in the hull cabins, as far aft of the bows as you can: the motion is gentlest there.', 'Stow loose kit so nothing slides when she slams into a wave.', 'Keep your bunk tidy: you may share it with the other watch.'] : ['Rig the lee cloth so you can’t roll out of the bunk when she heels.', 'Sleep low and in the middle of the boat, where the motion is gentlest.', 'Keep your bunk tidy: you may share it with the other watch.'] },
    { title: 'Seasickness is normal', body: ['Most people feel better within a day.', cat(b) ? 'On deck: in the middle of the cockpit, looking at the horizon, clipped on at night.' : 'On deck: clipped on, LOW side, AFT, looking at the horizon.', 'Below: use a bag, never the heads or galley sink.', 'Tell the skipper. If you feel fine, look after those who aren’t.'] },
    { title: 'Living in a small space', body: ['Soft bag (no suitcases) + dry bags.', 'Lights off when done: the batteries run everything aboard.', 'Deal with friction quickly: never go to bed on an issue.'] },
  ],
  day: (b) => [
    { title: 'Before you go', body: ['Check the forecast and the tide for the whole time you’ll be out.', 'Tell someone ashore where you’re going and when you’ll be back.', b === 'dinghy' ? 'Check the boat: bungs in, buoyancy tanks closed, rudder and centreboard secure.' : 'Check the boat: bilge dry, outboard fuel, lifejackets, paddle and anchor aboard.'] },
    { title: 'Dress for the water', body: ['Dress for the water temperature, not the air.', b === 'dinghy' ? 'Wetsuit or drysuit, buoyancy aid ON before you launch.' : 'Warm layers and waterproofs, lifejacket ON before you step aboard.', 'Hat, sunscreen and sunglasses on a strap: the sun bounces off the water.'] },
    { title: 'Seasickness', body: ['Less common on a short sail, but it happens.', 'Look at the horizon, or ask to take the helm.', 'Tell the helm or your instructor: they can head home.'] },
    { title: 'Coming back', body: [b === 'dinghy' ? 'Rinse the boat and sails with fresh water, then roll or fold the sails.' : 'Put the sail cover on, coil the lines, and pump the bilge.', 'Check for damage and report it.', 'Tell your contact ashore that you’re back.'] },
  ],
}
const cardsFor = (b) => { const c = CARDS[life(b)]; return typeof c === 'function' ? c(b) : c }

const SKIPPER_CARDS = (b) => [
  { t: 'A cargo ship’s lights are now inside a 3-mile radius.', a: true, why: 'Any ship or yacht within three miles → wake the Skipper.' },
  { t: 'A distant vessel 6 miles off — but its compass bearing hasn’t changed in 10 minutes.', a: true, why: 'A collision course matters irrelevant of distance.' },
  { t: 'Fog rolls in and visibility drops suddenly.', a: true, why: 'Whenever visibility is reduced.' },
  { t: b === 'ocean' ? 'A crew member is incapacitated by seasickness — and a jammer has cracked.' : 'A crew member is badly seasick — and a sheet block has cracked.', a: true, why: 'Any injury/illness or damage to the yacht or systems.' },
  { t: 'The wind shifts 5°, within the range the Skipper briefed.', a: false, why: 'Within the Skipper’s briefed limits the watch leader handles it — log it.' },
  { t: 'The VHF picks up a PAN PAN call.', a: true, why: b === 'ocean' ? 'Any MAYDAY or PAN PAN, or urgent comms from the Race Office or ' + B.fleet + '.' : 'Any MAYDAY or PAN PAN, or the coastguard calling you.' },
]
const HELM_CARDS = (b) => [
  { t: 'A dark patch is racing across the water towards you from upwind.', a: true, why: 'A gust is coming: the helm needs a few seconds to get ready for it.' },
  { t: 'A motorboat is heading your way and isn’t turning.', a: true, why: 'Anything on a collision course: say it, and point at it.' },
  { t: 'You’re shivering and can’t stop.', a: true, why: 'Cold makes everyone slow and clumsy. Say so early, so the helm can head home.' },
  { t: 'The end of the jib sheet is trailing in the water.', a: false, why: 'Pull it in and coil it, then mention it.' },
  { t: 'A shackle at the foot of the mast has worked loose.', a: true, why: 'Any damage: the helm decides whether to carry on.' },
  { t: 'Your water bottle has rolled into the bottom of the boat.', a: false, why: 'Grab it when you’re not needed. No need to tell anyone.' },
]

const TITLE = { ocean: 'Life Offshore & Watch Routine', passage: 'Life Aboard on a Passage', day: 'A Day on the Water' }
const GOAL = {
  ocean: 'Know what to expect in your first 24 hours offshore so culture shock doesn’t cause safety or team friction.',
  passage: 'Know how a cruising crew shares the night, the galley and a small space, so your first passage goes smoothly.',
  day: 'Know how a good day sail is planned, what to wear and when to speak up, so you come home warm and safe.',
}

const m4 = {
  id: 'm4', num: 4, get title() { return TITLE[life()] }, levels: ['L2'], minutes: 10,
  get goal() { return GOAL[life()] },
  lessons: [
    {
      id: '4.1', get title() { return { ocean: 'Watches, Mother Watch & Hot Bunking', passage: 'Night Watches, Cooking & Sleeping Aboard', day: 'Before You Go & After You Land' }[life()] }, levels: ['L2'], minutes: 4, guideRef: 'Spread 6 · page 12',
      steps: [
        { kind: 'intuition', title: (b) => ({ ocean: 'Racing 24 hours a day', passage: 'Sailing through the night', day: 'A day in three parts' }[life(b)]), body: (b) => ({
          ocean: <>
            <p className="text-[0.9375rem] leading-relaxed">To race round the clock the crew works in <b>watches</b>: the on-watch runs the deck, the <b>mother watch</b> cooks and cleans, the off-watch rests. It usually takes <b>24–36 hours</b> to settle in — the first days feel hard and you won’t sleep well. That’s normal.</p>
          </>,
          passage: <>
            <p className="text-[0.9375rem] leading-relaxed">On an overnight passage a crew of four to eight splits into <b>two watches</b>. A common pattern is <b>3 hours on, 3 off</b> through the night; by day people rest when they can. There’s no mother watch: everyone takes a turn at cooking and washing up. The first night is the tiring one. That’s normal.</p>
          </>,
          day: <>
            <p className="text-[0.9375rem] leading-relaxed">On a day sail there are no watches: you go out and come home the same day. The day has three parts. <b>Before</b>: forecast, a plan someone ashore knows, the right clothes. <b>During</b>: drink, eat, stay warm, watch the sky. <b>After</b>: put the boat away and say you’re back.</p>
          </>,
        }[life(b)]) },
        { kind: 'interact', title: (b) => ({ ocean: 'Interactive 24-hour clock', passage: 'The night, hour by hour', day: 'Getting ready, in order' }[life(b)]), render: ({ done }) => {
          const l = life()
          if (l === 'ocean') return <Clock onDone={done} />
          if (l === 'passage') return <PassageClock onDone={done} />
          return <Sequence prompt="Tap the steps in the order you’d do them on the morning of a sail." onDone={done} items={[
            { t: 'Check the forecast and the tide', why: 'First the forecast: it decides whether you go at all.' },
            { t: 'Tell someone ashore your plan and when you’ll be back', why: 'Next, someone ashore needs your plan and a time to raise the alarm.' },
            { t: getBoat() === 'dinghy' ? 'Wetsuit on, buoyancy aid on' : 'Warm layers and lifejacket on', why: 'Then dress, lifejacket included, before you start work on the boat.' },
            { t: getBoat() === 'dinghy' ? 'Rig the boat and check the bungs' : 'Check the boat: bilge, fuel, kit', why: 'Then check the boat over.' },
            { t: getBoat() === 'dinghy' ? 'Launch' : 'Cast off', why: 'Last of all, go.' },
          ]} />
        } },
        { kind: 'check', title: 'Quick cards', body: (b) => <Cards cards={cardsFor(b)} />, render: ({ done }) => {
          const l = life()
          if (l === 'ocean') return <MCQ q="You’re called at 03:40 for the 04:00 watch and need to eat first. Were you called at the right time?" options={[
            { t: 'No — it should have been ~40 minutes before', ok: true, why: '20 min is normal; 40 min if the on-coming watch needs to eat.' },
            { t: 'Yes — 20 minutes is always right', ok: false, why: 'Allow 40 minutes if you need to eat.' },
          ]} onDone={done} />
          if (l === 'passage') return <MCQ q="You’re on the 02:00 watch. You’re called at 01:58, still in your sleeping bag. What should change?" options={[
            { t: 'Ask to be called 15–20 minutes early next time', ok: true, why: 'You need time to dress, put on a lifejacket and be on deck for the handover.' },
            { t: 'Nothing — just run up as you are', ok: false, why: 'On deck at night without warm layers and a lifejacket is how people get cold and hurt.' },
          ]} onDone={done} />
          return <MCQ q="You’ll be out for three hours on a calm, warm morning. Who needs to know your plan?" options={[
            { t: 'Someone ashore, with a time to raise the alarm', ok: true, why: 'If you don’t come back, someone has to notice, and know where to look.' },
            { t: 'Nobody — it’s a short sail', ok: false, why: 'Short sails go wrong too. Tell someone ashore, every time.' },
          ]} onDone={done} />
        } },
      ],
    },
    {
      id: '4.2', get title() { return life() === 'day' ? '“Tell the Helm?” Rapid-Fire Drill' : '“Wake the Skipper?” Rapid-Fire Drill' }, levels: ['L2'], minutes: 3, guideRef: 'Spread 6 · page 12',
      steps: [
        { kind: 'intuition', title: 'If in doubt, SHOUT!', body: (b) => (life(b) === 'day' ? <>
          <p className="text-[0.9375rem] leading-relaxed">On a small boat the helm is busy steering and can’t see everything. If you notice something, <b>say it early and point</b>: a few seconds’ warning is often all the helm needs. Nobody minds being told twice.</p>
        </> : <>
          <p className="text-[0.9375rem] leading-relaxed">The Skipper can only sleep if they trust they’ll be woken when it matters. Their standing orders say when — and <b>nobody should hesitate</b>. They’re on call 24 hours a day.</p>
        </>) },
        { kind: 'interact', title: (b) => (life(b) === 'day' ? 'Tell the helm now, or sort it yourself?' : 'Night watch: wake them or handle it?'), render: ({ done }) => (life() === 'day'
          ? <YesNoDrill yes="TELL THE HELM NOW" no="SORT IT YOURSELF" onDone={done} cards={HELM_CARDS(getBoat())} />
          : <YesNoDrill yes="WAKE THE SKIPPER" no="HANDLE ON WATCH" onDone={done} cards={SKIPPER_CARDS(getBoat())} />) },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => (life() === 'day'
          ? <MCQ q="You’re not sure whether the dark clouds upwind mean a squall. What do you do?" options={[
            { t: 'Tell the helm now — if in doubt, shout', ok: true, why: 'Doubt is a reason, not an excuse. The helm can reef or head home early.' },
            { t: 'Wait until you’re sure', ok: false, why: 'By the time you’re sure, the squall has arrived.' },
          ]} onDone={done} />
          : <MCQ q="You’re not sure whether a change in the weather is ‘significant’. What do you do?" options={[
            { t: 'Wake the Skipper — if in doubt, shout', ok: true, why: 'Doubt is a reason, not an excuse.' },
            { t: 'Wait an hour to see if it gets worse', ok: false, why: 'The Skipper would rather be woken early.' },
          ]} onDone={done} />) },
      ],
    },
    {
      id: '4.3', get title() { return life() === 'day' ? 'Hydration, Sun & Clean Water' : 'Hydration, Hygiene & Ocean Husbandry' }, levels: ['L2'], minutes: 3, guideRef: 'Spread 6 · page 12',
      steps: [
        { kind: 'intuition', title: (b) => (life(b) === 'day' ? 'Water, food and sun' : 'Fuel, water and a clean shared home'), body: (b) => <>
          <Bullets items={{
            ocean: ['Offshore you burn 3,500–5,000 kcal a day (vs 2,000–2,500 ashore).', 'Up to 22 people live in one confined space — hygiene stops illness spreading.', 'Fresh water is precious: salt water for washing up and washing, a small cup when brushing teeth.'],
            passage: ['On passage you burn more energy than ashore, and cold burns more: eat little and often, through the night too.', 'Four to eight people share a small space: wash your hands, above all before cooking, so illness doesn’t spread.', 'Fresh water is only what the tanks hold: a small cup when brushing teeth, and no long showers.'],
            day: ['Even on a short sail, wind and sun dry you out: take a full bottle each, every time.', 'Eat before you go and take a snack: cold and hunger make you tired and clumsy.', 'The sun bounces off the water: hat, sunscreen, and sunglasses on a strap.'],
          }[life(b)]} />
        </> },
        { kind: 'interact', title: 'Hydration check', render: ({ done }) => <UrineScale onDone={done} /> },
        { kind: 'check', title: 'MARPOL & husbandry', body: <>
          <Callout tone="red" title="MARPOL — the 2 rules">1. <b>Zero plastic overboard, ever</b> (including synthetic rope & nets). 2. <b>No food or other garbage within 12 miles of land.</b></Callout>
          <Callout tone="tip" title="Deck husbandry mantra">If you see a job — do it. If you do a job — do it properly. Anything that can move, will move.</Callout>
        </>, render: ({ done }) => <QuizSet onDone={done} questions={[
          life() === 'day'
            ? { q: 'You’re a mile out in the bay. Can the old plastic sail tie go over the side?', options: [{ t: 'No — no plastic overboard, ever', ok: true, why: 'Plastic never goes overboard, anywhere.' }, { t: 'Yes, it’s tiny', ok: false, why: 'Size doesn’t matter: plastic is NEVER allowed. Take it home.' }] }
            : { q: `You’re ${life() === 'ocean' ? 200 : 20} miles offshore. Can the old plastic sail tie go over the side?`, options: [{ t: 'No — no plastic overboard, ever', ok: true, why: 'Plastic never goes overboard, anywhere.' }, { t: 'Yes, we’re more than 12 miles out', ok: false, why: 'The 12-mile rule is for food/other garbage — plastic is NEVER allowed.' }] },
          { q: B.text.litterQ, options: [{ t: 'Use it as a man-overboard practice target', ok: true, why: 'Straight from the manual — and better still, ban loose packaging on deck.' }, { t: 'Ignore it — it’ll decompose', ok: false, why: 'Plastic bags last 10–20 years; bottles ~450.' }] },
        ]} /> },
      ],
    },
  ],
}
export default m4
