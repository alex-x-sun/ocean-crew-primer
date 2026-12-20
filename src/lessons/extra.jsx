// Lessons added to match the crew handbook: mooring, anchoring, coiling a rope, the safety brief
// you get before leaving the dock, and an A–Z of sailing words.
import { useEffect, useMemo, useState } from 'react'
import { MooringLines } from '../shared/diagrams/Misc.jsx'
import { Bullets, Callout, MCQ, QuizSet, Matcher, Sorter, Sequence, Cards, Done, cx } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'

const P = ({ children }) => <p className="text-[0.9375rem] leading-relaxed mb-2">{children}</p>
const fs = (px) => ({ fontSize: `calc(${px}px * var(--tk, 1) * var(--fit, 1))` })
// Numbered how-to steps, big enough to fill the centre stage.
const Steps = ({ items }) => (
  <ol className="grid gap-2 w-full max-w-[560px] mx-auto">
    {items.map((t, i) => <li key={i} className="flex gap-3 items-start rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[0.9375rem] leading-snug">
      <span className="w-7 h-7 shrink-0 rounded-full bg-navy text-white grid place-items-center text-sm font-bold">{i + 1}</span><span>{t}</span></li>)}
  </ol>
)
const KEELED = ['ocean', 'cruiser', 'keelboat', 'catamaran', 'ketch']
const OVERNIGHT = ['ocean', 'cruiser', 'catamaran', 'ketch']

// ---------- Mooring alongside & stern-to ----------
export const mooring = {
  id: 'moor', title: 'Mooring Alongside & Stern-to', minutes: 4, boats: KEELED,
  steps: [
    { kind: 'intuition', title: 'Four lines and four fenders, every time', visual: <div className="w-full max-w-[460px] mx-auto"><MooringLines /></div>, body: <>
      <P>A moored yacht weighs tonnes and the wind and the wash of other boats keep pushing her about. She is only safe if she can’t move: not in, not out, not forward and not back.</P>
      <Bullets items={['Minimum: a bow line, a stern line and two springs. Add more lines in heavy weather.', 'Springs stop her surging: the bow spring leads AFT from the bow, the stern spring leads FORWARD from the stern.', 'At least 4 fenders between the boat and the pontoon or quay.', 'Put fenders out on the other side too, in case another yacht moors alongside you.', 'Make every line fast on its cleat with O-X-O, so it never jams.']} />
    </> },
    { kind: 'interact', title: 'What does each one do?', say: <p>Tap a line or a fender, then the job it does. Picture the boat moving and ask which line comes tight.</p>, render: ({ done }) => <Matcher onDone={done} pairs={[
      { left: 'Bow line', right: 'Holds the bow in to the pontoon' },
      { left: 'Stern line', right: 'Holds the stern in to the pontoon' },
      { left: 'Bow spring', right: 'Stops her moving forward' },
      { left: 'Stern spring', right: 'Stops her moving back' },
      { left: 'Fenders', right: 'Keep the hull off the pontoon' },
    ]} /> },
    { kind: 'intuition', title: 'Stern-to: the Mediterranean way', bodyIn: 'centre', say: <p>In many marinas, above all in the Mediterranean, there is no room to lie alongside. Yachts moor <b>stern-to</b>, side by side like cars in a car park, with the stern facing the quay.</p>, body: <>
      <Cards cards={[
        { title: 'At the stern', body: ['Two stern lines, one from each stern cleat, back to the quay', 'Tight enough that she can’t touch the quay', 'Loose enough to leave room to step ashore safely'] },
        { title: 'At the bow', body: ['A mooring line picked up from the quay and led forward, or the yacht’s own anchor', 'It holds the bow out and keeps her off the quay'] },
        { title: 'Fenders', body: ['Along both sides: your neighbours are a fender’s width away', 'Across the stern, against the quay'] },
      ]} />
    </> },
    { kind: 'check', title: 'Scenario check', render: ({ done }) => <QuizSet onDone={done} questions={[
      { q: 'You’re moored alongside and a gust pushes the boat forward along the pontoon. Which line comes tight?', options: [
        { t: 'The bow spring', ok: true, why: 'It runs aft from the bow to the pontoon, so it stops her moving forward.' },
        { t: 'The bow line', ok: false, why: 'The bow line holds the bow in. Forward and back are the springs’ job.' },
        { t: 'The stern spring', ok: false, why: 'The stern spring leads forward from the stern: it stops her moving BACK.' },
      ] },
      { q: 'The skipper says another yacht will raft up alongside you tonight. What do you get ready?', options: [
        { t: 'Fenders on the outside too, and lines for them to take', ok: true, why: 'Fenders go on the open side as well, so the boats never touch.' },
        { t: 'Nothing: they bring their own fenders', ok: false, why: 'Both boats put fenders out. Yours protect your hull.' },
        { t: 'Take in our springs so they can use the cleats', ok: false, why: 'Your own four lines stay on. Their lines go to their own cleats.' },
      ] },
      { q: 'Moored stern-to, the stern is creeping back towards the quay. What do you do?', options: [
        { t: 'Tighten the bow line or anchor chain, then the stern lines', ok: true, why: 'The bow line holds her off the quay. Take it up, then adjust the stern lines so there is still room to step ashore.' },
        { t: 'Put out another fender and leave it', ok: false, why: 'Fenders protect the hull, they don’t hold the boat off. Take up the bow line.' },
        { t: 'Let the stern lines go so she floats free', ok: false, why: 'She would swing into her neighbours. Never let go of a line without being told.' },
      ] },
    ]} /> },
  ],
}

// ---------- Anchoring ----------
function ScopeLab({ onDone }) {
  const [depth, setDepth] = useState(6)
  const [chain, setChain] = useState(12)
  const ratio = chain / depth
  const good = depth >= 4 && depth <= 10 && ratio >= 4 && ratio <= 5.5
  const [won, setWon] = useState(false)
  useEffect(() => { if (good && !won) { setWon(true); onDone && onDone() } }, [good])
  // Drawing: 1 m = 9 px down and along. The chain lies on the seabed before rising to the bow.
  const sea = 40, bed = sea + depth * 9, bowX = 330
  const reach = Math.sqrt(Math.max(chain * chain - depth * depth, 0)) * 9
  const anchorX = Math.max(bowX - Math.min(reach, 300), 18)
  const lift = Math.min(depth * 9, Math.max(depth * 9 * (2.5 / ratio), 0))
  const touch = Math.min(bowX - 20, anchorX + (bowX - anchorX) * Math.min(0.85, 1 - 1.6 / ratio))
  const verdict = depth < 4 ? ['bad', 'Too shallow: as the tide drops or she swings, she could touch the bottom.']
    : depth > 10 ? ['bad', 'Very deep for a lunch stop: you need a lot of chain, and the anchor is hard to set. Look for 4–10 m.']
    : ratio < 4 ? ['bad', `Only ${ratio.toFixed(1)}× the depth: the chain pulls UP on the anchor and it can drag.`]
    : ratio > 5.5 ? ['warn', `${ratio.toFixed(1)}× holds well, but she now swings round a big circle. Check the shore, the shallows and other boats.`]
    : ['ok', `${ratio.toFixed(1)}× the depth: the chain lies along the seabed and pulls the anchor flat, so it digs in.`]
  return (
    <div className="grid md:grid-cols-[1.4fr_1fr] gap-4 items-center">
      <svg viewBox="0 0 360 190" className="w-full" role="img" aria-label={`Anchoring in ${depth} metres with ${chain} metres of chain`}>
        <rect width="360" height="190" rx="12" fill={S.sea} />
        <rect y={bed} width="360" height={190 - bed} fill="#D6CFC0" />
        <line x1="0" x2="360" y1={sea} y2={sea} stroke={S.L2} strokeWidth="2" />
        <path d={`M${bowX - 8},${sea - 10} L${bowX + 26},${sea - 10} L${bowX + 18},${sea + 6} L${bowX - 2},${sea + 6} Z`} fill="#fff" stroke={S.navy} strokeWidth="2" />
        <path d={`M${anchorX},${bed - 2} L${touch},${bed - 2} Q${(touch + bowX) / 2},${bed - 2 - lift * 0.1} ${bowX - 4},${sea + 2}`} fill="none" stroke={S.charcoal} strokeWidth="2.5" strokeDasharray="5 3" />
        <g transform={`translate(${anchorX} ${bed - 4})`} stroke={verdict[0] === 'bad' && ratio < 4 ? S.red : S.navy} strokeWidth="2.5" fill="none" strokeLinecap="round">
          <path d="M0,-12 L0,2 M-8,-4 Q0,6 8,-4" />
        </g>
        <text x={bowX + 34} y={(sea + bed) / 2} style={fs(11)} fontWeight="800" fill={S.navy} textAnchor="end">{depth} m</text>
        <text x="12" y="24" style={fs(11)} fontWeight="700" fill={S.charcoal}>{chain} m of chain · {ratio.toFixed(1)}× depth</text>
        {anchorX <= 18 && <text x="20" y={bed - 14} style={fs(10)} fill={S.slate500}>◄ anchor further off</text>}
      </svg>
      <div>
        <label className="block text-sm font-bold">Depth here: {depth} m
          <input type="range" min="2" max="14" value={depth} onChange={(e) => setDepth(+e.target.value)} className="w-full accent-[#14213D]" /></label>
        <label className="block mt-2 text-sm font-bold">Chain let out: {chain} m
          <input type="range" min="4" max="70" value={chain} onChange={(e) => setChain(+e.target.value)} className="w-full accent-[#F37021]" /></label>
        <div className={cx('fade-in mt-3 rounded-lg px-3 py-2 text-sm', verdict[0] === 'ok' ? 'bg-emerald-50 text-emerald-900' : verdict[0] === 'warn' ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-900')} aria-live="polite">{verdict[1]}</div>
        {won && <Done>That’s a safe anchorage: 4–10 m deep, 4–5 times the depth in chain.</Done>}
      </div>
    </div>
  )
}

export const anchoring = {
  id: 'anchor', title: 'Anchoring for Lunch or the Night', minutes: 4, boats: KEELED,
  steps: [
    { kind: 'intuition', title: 'Shelter, a good bottom, and enough chain', bodyIn: 'centre', say: <p>When we stop in a bay for lunch or for the night, we anchor. The anchor only holds if it lies flat and digs in, and that depends on how much chain you let out.</p>, body: <Steps items={[
      'Pick a spot with good shelter and good holding (sand or mud), 4–10 m deep.',
      'Head slowly into the wind and let the boat stop.',
      'Drop the anchor once she has stopped, then go slowly astern while the chain runs out.',
      'Let out 4–5 times as much chain as the depth.',
      'She will swing round the anchor: make sure she can’t hit the shallows, the shore or another boat.',
    ]} /> },
    { kind: 'interact', title: 'How much chain?', say: <p>Set the depth and let out the chain. Find a spot that is a safe depth, with the right amount of chain for it.</p>, render: ({ done }) => <ScopeLab onDone={done} /> },
    { kind: 'check', title: 'Scenario check', render: ({ done }) => <QuizSet onDone={done} questions={[
      { q: 'The depth sounder reads 6 m. Roughly how much chain do you let out?', options: [
        { t: '24–30 m', ok: true, why: '4–5 times the depth: 6 × 4 = 24, 6 × 5 = 30.' },
        { t: '6–8 m', ok: false, why: 'With so little chain it pulls straight up on the anchor and she drags.' },
        { t: 'All of it, to be safe', ok: false, why: 'Too much chain gives a huge swinging circle and is hard work to bring back in.' },
      ] },
      { q: 'When do you let the anchor go?', options: [
        { t: 'Once the boat has stopped, head to wind', ok: true, why: 'Then go slowly astern so the chain lies out along the bottom instead of piling on top of the anchor.' },
        { t: 'While still moving forward, to save time', ok: false, why: 'The boat would run over her own chain and the anchor won’t set.' },
        { t: 'As soon as you enter the bay', ok: false, why: 'First pick the spot: shelter, a good bottom, 4–10 m, and room to swing.' },
      ] },
      { q: 'Anchored for the night, the wind is going to change direction. What do you check?', options: [
        { t: 'That she can swing all the way round without hitting anything', ok: true, why: 'She will turn to face the new wind, round a circle as wide as the chain is long.' },
        { t: 'Nothing: the anchor holds her in place', ok: false, why: 'The anchor holds her, but she swings round it. Check the whole circle.' },
      ] },
    ]} /> },
  ],
}

// ---------- Coiling and stowing a rope ----------
export const coiling = {
  id: 'rope.coil', title: 'Coiling & Stowing a Rope', minutes: 3,
  steps: [
    { kind: 'intuition', title: 'A tidy rope is a fast rope', bodyIn: 'centre', say: <p>There are many ropes and lines on board. Left in a heap they tangle, and a tangled line can’t run out when you need it to. Every rope is neatly coiled before it is stowed.</p>, body: <Steps items={[
      'Use the width of your arms each time, so all the coils are the same length.',
      'Coil clockwise into your left hand, twisting your right hand away from you with each coil so the rope doesn’t kink.',
      'With about 2 m left, wrap the rope three times tightly round the coil near the top.',
      'Pull a loop of rope through the top of the coil.',
      'Push the end through the loop. Hang the coil up with a clove hitch or a round turn and two half hitches.',
    ]} /> },
    { kind: 'interact', title: 'Coil it in the right order', say: <p>The steps are mixed up. Tap them in the order you’d coil a rope and hang it up.</p>, render: ({ done }) => <Sequence onDone={done} seed={4} items={[
      { t: 'Coil clockwise, an arm’s width each time', why: 'Start with the coils: they all have to be the same length.' },
      { t: 'Twist your hand away with each coil', why: 'You twist as you go, on every coil, so the rope lies flat without kinks.' },
      { t: 'With 2 m left, wrap three times round the top', why: 'Only once the rope is nearly all coiled.' },
      { t: 'Pull a loop through the top of the coil', why: 'The loop comes after the three wraps.' },
      { t: 'Push the end through the loop', why: 'That locks the coil. It’s the last step before you hang it.' },
      { t: 'Hang it up with a clove hitch', why: 'Hang it last, once the coil is locked.' },
    ]} /> },
    { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ onDone={done} q="Your coil keeps twisting into figure-of-eight kinks. What are you doing wrong?" options={[
      { t: 'Not twisting the rope away from me with each coil', ok: true, why: 'A small twist on every coil cancels the twist the coiling puts in. Coil clockwise and twist away.' },
      { t: 'Making the coils too big', ok: false, why: 'Size matters for neatness (an arm’s width each time), but kinks come from not twisting.' },
      { t: 'Using a rope that is too long', ok: false, why: 'Any length coils neatly if you twist away with each coil.' },
    ]} /> },
  ],
}

// ---------- The safety brief ----------
const AT_HAND = [
  { t: 'Lifebuoy (life ring) and throwing line', b: 'deck' }, { t: 'Liferaft', b: 'deck' }, { t: 'Emergency steering', b: 'deck' }, { t: 'Safety knives', b: 'deck' },
  { t: 'Fire extinguishers and fire blanket', b: 'below' }, { t: 'First aid kit', b: 'below' }, { t: 'Gas and fuel shut-off valves', b: 'below' },
  { t: 'Seacocks (through-hull valves)', b: 'below' }, { t: 'Flares (pyrotechnics)', b: 'below' }, { t: 'VHF radio', b: 'below' },
]
export const safetyBrief = {
  id: 'brief', title: 'Your Safety Brief: What to Expect', minutes: 4, boats: OVERNIGHT,
  steps: [
    { kind: 'intuition', title: 'Every boat, before she leaves the dock', bodyIn: 'centre', say: <p>Before a boat leaves the dock the skipper gives everyone a safety brief. It’s not a formality: it’s where you find out where everything is on <b>this</b> boat. Ask whenever something isn’t clear.</p>, body: <>
      <Cards cards={[
        { title: 'On deck', body: ['High side, one hand for the boat', 'Trip hazards: hatches, blocks, cleats, ropes, jackstays', 'The boom, the mainsheet and flogging lines', 'Winches: turns, easing, safety turn, where the handles live'] },
        { title: 'Your own kit', body: ['Lifejacket: fit, crotch strap, how it inflates, whistle and light', 'Tether: when, where and how to clip on', 'Wet-weather gear: stay warm and dry', 'Sun and water: sunburn and dehydration sneak up'] },
        { title: 'Safety kit', body: ['Where it is on deck, where it is below', 'Who uses it, and how'] },
        { title: 'Living aboard', body: ['The heads, fresh water and the batteries', 'Moving about below, cooking, lee cloths', 'The gas routine and the skipper’s standing orders'] },
      ]} />
    </> },
    { kind: 'interact', title: 'On deck or down below?', say: <p>On the brief you’ll be shown where the safety kit lives. Guess where each one is usually kept.</p>, render: ({ done }) => <Sorter onDone={done} prompt="Where is it usually kept?" buckets={[{ id: 'deck', label: 'On deck', color: S.L1 }, { id: 'below', label: 'Down below', color: S.navy }]}
      items={AT_HAND.map((x) => ({ ...x, whyNot: x.b === 'deck' ? 'This one has to be reached in seconds from the cockpit or the deck.' : 'This one lives down below, out of the spray. Know exactly where.' }))} /> },
    { kind: 'check', title: 'Tethers and lifejackets', render: ({ done }) => <QuizSet onDone={done} questions={[
      { q: 'You need to move from one strongpoint to another along the deck. How do you stay attached?', options: [
        { t: 'Clip the second tether on before unclipping the first', ok: true, why: 'Two tethers mean you are never unclipped, not even for a second.' },
        { t: 'Unclip, walk quickly, clip on again', ok: false, why: 'That second is when the wave comes. Use your second tether.' },
        { t: 'Hold the guard wire instead', ok: false, why: 'Hold on as well, but stay clipped on. Never clip to guard wires either.' },
      ] },
      { q: 'Before you trust your tether, what do you ask yourself?', options: [
        { t: '“If I fall, where will this tether let me end up?”', ok: true, why: 'Clip on as far to windward as you can, and short enough that you stay on the boat.' },
        { t: '“Is it the right colour for my watch?”', ok: false, why: 'The length and where it’s clipped matter, not the colour.' },
      ] },
      { q: 'How does your lifejacket inflate?', options: [
        { t: 'Automatically in the water, or pull the toggle; top it up by mouth', ok: true, why: 'A gas bottle fills it when it gets wet, or when you pull the toggle. The tube lets you top it up by blowing.' },
        { t: 'Only by blowing into the tube', ok: false, why: 'The tube is only for topping up. The gas bottle does the work.' },
      ] },
      { q: 'A crewmate has just put on their lifejacket. What do you do?', options: [
        { t: 'Check it fits: crotch strap on, belt tight with a fist inside', ok: true, why: 'Look after each other: check theirs, and they check yours.' },
        { t: 'Nothing, it’s their own job', ok: false, why: 'Everyone checks the person next to them. It’s part of the buddy system.' },
      ] },
    ]} /> },
    { kind: 'check', title: 'Good habits on board', bodyIn: 'centre', say: <p>Your own safety is your job, and so is your crewmates’. These habits come up on every brief.</p>, body: <>
      <Callout tone="tip" title="Seamanlike habits">
        <ul className="list-disc pl-4 space-y-0.5">
          <li>Sit <b>upwind</b> of sails and rigging, above all when a sail is coming down.</li>
          <li>Keep your <b>knife</b> on you, and your <b>torch</b> at hand at night.</li>
          <li><b>Never run</b>, on board or on the pontoon.</li>
          <li>Be aware of what is happening around you, and look out for others on the foredeck.</li>
          <li>If you see a job, do it. If you do a job, do it properly.</li>
        </ul>
      </Callout>
    </> },
  ],
}

// ---------- Glossary ----------
export const GLOSSARY = [
  ['Aft', 'Towards the back of the boat'], ['Bearing away', 'Turning away from the wind'],
  ['Boom', 'Pole running at a right angle from the mast, along the foot of the mainsail'], ['Bow', 'Front end of the boat'],
  ['Cleat', 'Fitting for securing lines, such as mooring lines'], ['Clew', 'Aft corner of a sail'],
  ['Cunningham', 'Adjusts the tension of the mainsail’s luff'], ['Fairlead', 'Guides a line and prevents chafe'],
  ['Foot', 'Bottom edge of a sail'], ['Forestay', 'Fixed wire from the masthead to the bow, on which the headsail is set'],
  ['Gybe', 'Turning the boat so that its stern passes through the wind'], ['Halyard', 'Line used to hoist a sail'],
  ['Hank', 'Clip on the luff of a headsail that attaches it to a stay'], ['Head', 'Top corner of a sail'],
  ['Head up', 'Turn towards the wind'], ['Headsail', 'Any sail forward of the mast'],
  ['Headsail car', 'Movable block that changes the headsail’s sheeting angle'], ['In irons', 'Pointing into the wind, sails flapping, possibly moving backwards'],
  ['Jackstay', 'Strong strap along each side deck. Clip your tether to it, so that Jack stays on the boat'], ['Jammer / clutch', 'Holds a line in place when it is not on a winch'],
  ['Leech', 'Aft edge of a sail'], ['Leeward', 'The side away from the wind, downwind'],
  ['Luff', 'Forward edge of a sail'], ['Luffing', 'Pointing into the wind so the sail flaps'],
  ['Mainsheet', 'Line that controls the position of the mainsail'], ['Mast', 'Vertical pole that holds up the sails and boom'],
  ['Outhaul', 'Tensions the foot of the sail'], ['Port', 'Left side of the boat, looking forward'],
  ['Port tack', 'Wind coming over the port side'], ['Pulpit', 'Metal railing around the bow'],
  ['Pushpit', 'Metal railing around the stern'], ['Reaching', 'Sailing with the sail eased, the wind roughly across the boat'],
  ['Reefing', 'Reducing sail area'], ['Rig', 'The arrangement of a boat’s mast, sails and spars'],
  ['Rudder', 'Underwater blade used for steering'], ['Running', 'Sailing with the wind behind, sail eased right out'],
  ['Sail trim', 'Adjusting the sails to the wind and course. Poor trim shows as luffing, too much heel, or tell tales not flying'],
  ['Seacock', 'Valve on a through-hull fitting that can be shut from inside the boat'], ['Sheet', 'Line used to control the trim of a sail'],
  ['Shrouds', 'Fixed wires supporting the mast sideways'], ['Spreader', 'Strut sticking out sideways from the mast to hold the shrouds out'],
  ['Stanchion', 'Metal post supporting the guard wires'], ['Starboard', 'Right side of the boat, looking forward'],
  ['Starboard tack', 'Wind coming over the starboard side'], ['Stern', 'Back end of the boat'],
  ['Tack', '(1) Forward corner of a sail. (2) Turning the bow through the wind'], ['Traveller', 'Track that lets the lower end of the mainsheet move from side to side'],
  ['Vang (kicker)', 'Stops the boom from rising'], ['Windward', 'The side the wind is coming from, upwind'],
]

function Glossary() {
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? GLOSSARY.filter(([w, d]) => w.toLowerCase().includes(s) || d.toLowerCase().includes(s)) : GLOSSARY
  }, [q])
  return (
    <div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a word…" aria-label="Search the glossary"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm mb-2" />
      <div className="text-xs text-slate-500 mb-2" aria-live="polite">{list.length} of {GLOSSARY.length} words</div>
      <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 max-h-[55vh] overflow-y-auto pr-1">
        {list.map(([w, d]) => <div key={w} className="text-sm border-b border-slate-100 pb-1"><dt className="font-extrabold text-navy inline">{w}</dt><dd className="inline"> · {d}</dd></div>)}
      </dl>
      {!list.length && <div className="text-sm text-slate-500">No word matches “{q}”.</div>}
    </div>
  )
}

export const glossary = {
  id: 'words', title: 'Sailing Words A–Z', minutes: 3,
  steps: [
    { kind: 'intuition', title: 'Look up any word you hear on deck', free: true, say: <p>All the basic words in one list. Type a few letters to find one. Come back here whenever a word on deck catches you out.</p>, render: () => <Glossary /> },
    { kind: 'check', title: 'Six words, six meanings', say: <p>Tap a word, then what it means.</p>, render: ({ done }) => <Matcher onDone={done} seed={11} pairs={[
      ['Jackstay', 'Strap along the side deck you clip your tether to'], ['Seacock', 'Valve on a through-hull fitting'], ['In irons', 'Stuck pointing into the wind'],
      ['Pushpit', 'Metal railing around the stern'], ['Vang (kicker)', 'Stops the boom from rising'], ['Fairlead', 'Guides a line and prevents chafe'],
    ].map(([left, right]) => ({ left, right }))} /> },
  ],
}
