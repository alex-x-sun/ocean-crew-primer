import { useState } from 'react'
import { SearchPattern } from '../shared/diagrams/Misc.jsx'
import { Bullets, Callout, MCQ, QuizSet, Sequence, Sorter, Matcher, Cards, Chip, cx } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { bt, getBoat, has, is } from '../boats.js'

// Lesson 6.3 comes in three kinds: the ocean yacht (as in the guide), the cruising boats, and the day
// boats (dinghy and small keelboat: no galley or liferaft, day-boat emergencies instead).
export const emKind = (b = getBoat()) => (b === 'ocean' ? 'ocean' : b === 'dinghy' ? 'dinghy' : b === 'keelboat' ? 'keelboat' : 'passage')
const BIG = ['ocean', 'cruiser', 'catamaran', 'ketch']

// On deck after a man overboard, worded for the chosen boat.
const mobDeck = () => (getBoat() === 'ocean' ? MOB_DECK : MOB_DECK.map((t, i) => (
  i === 1 && !has('danbuoy') ? 'Throw the lifebuoy (and a throwing line if you have one)'
    : i === 3 ? (is('furl') ? `Once hove to: roll away the ${bt('headsail')}, then reef or drop the main` : 'Once hove to: let the jib sheet fly or drop the jib')
      : i === 4 && is('small') ? (getBoat() === 'dinghy' ? 'Sail back to the casualty and come alongside them on the windward side, stopped' : 'Get a boarding line or ladder ready on the PORT side')
        : i === 4 && getBoat() === 'catamaran' ? 'Get the boarding ladder on the stern steps ready' : t)))
export const MOB_DECK = ['At least one spotter pointing at the casualty at all times', 'Throw the danbuoy & horseshoe lifebuoy', 'Helm heaves to; crew check no lines in the water', 'Once hove to: ease Yankee/staysail halyards — drop headsails to the deck', 'Rescue swimmer in harness gets ready; rig the scramble net on the PORT side', 'Helm positions the yacht: casualty on the port side, midships']
export const MOB_BELOW = ['Make ALL crew aware', 'Press the MOB button on the GPS plotter', 'Pass up lifting hook, strop & scramble net', 'Start the engine — gear lever in NEUTRAL, no lines in the water', 'MAYDAY by VHF (confirm with Skipper) or sat comms', 'Call out range & bearing to the casualty for the helm', 'Log all comms and actions', 'Prepare a bunk to treat injury, drowning, hypothermia']

// Dinghy: the helm is alone once the crew is in the water, so the drill is about sailing back.
const DINGHY_FIRST = [
  { t: 'Shout “MAN OVERBOARD!” and keep looking at them', why: 'Raise the alarm first: other boats and the safety boat need to know.' },
  { t: 'Let the sheets fly: slow the boat down', why: 'Then slow down, so the gap stops growing.' },
  { t: 'Throw them anything that floats, if it’s close to hand', why: 'Then help them float and be seen, without losing sight of them.' },
]
const DINGHY_BACK = [
  { t: 'Sail away on a beam reach, a few boat lengths', why: 'First get room to turn: reach away a few boat lengths.' },
  { t: 'Tack round, and find them again', why: 'Then tack, and look for them straight away.' },
  { t: 'Bear away to get downwind of them', why: 'Then get downwind of them, so you can come back slowly.' },
  { t: 'Come back on a close reach, easing the sheets to slow down', why: 'Then come back on a close reach: you can stop by letting the sails flap.' },
  { t: 'Stop with them by the windward shroud, sails flapping', why: 'Stop alongside them on the windward side, so the boat drifts towards them, not over them.' },
  { t: 'Pull them in over the windward side by their buoyancy aid', why: 'Last, pull them in by the buoyancy aid, near the shroud, rolling them in.' },
]
const DINGHY_CASES = [
  { title: 'Capsized? Stay with the boat', tone: 'red', body: ['The boat floats and is much easier to see than a head', 'Never swim for the shore: it is always further than it looks', 'Helm to the centreboard, crew holds on inside the boat'] },
  { title: 'Trapped under the sail or the hull', body: ['Don’t panic: there is an air pocket under the hull', 'Push the sail up above you to make a gap, and follow a rope or the hull edge out', 'Your buoyancy aid pulls you up: let it'] },
  { title: 'If YOU fall out', tone: 'red', body: ['Shout, so the helm knows', 'Keep still and float on your back in your buoyancy aid', 'Swim back only if the boat is very close', 'Watch the boat and be ready to grab the side when it stops by you'] },
]

function SearchDemo() {
  const [k, setK] = useState('expanding')
  const [n, setN] = useState(0)
  return (
    <div>
      <div className="flex gap-1.5">{[['expanding', 'Expanding box'], ['sector', 'Sector search']].map(([x, t]) => <Chip key={x} state={k === x ? 'sel' : null} onClick={() => { setK(x); setN(n + 1) }}>{t}</Chip>)}<Chip onClick={() => setN(n + 1)}>▶ Replay</Chip></div>
      <div className="grid sm:grid-cols-2 gap-3 mt-2 items-start">
        <div className="max-w-[260px] mx-auto w-full"><SearchPattern key={k + n} kind={k} animate /></div>
        <div className="text-sm">
          {k === 'expanding' ? <><b>Expanding box</b> — an anticlockwise square spiral: 090° 1×EDR → 000° 1× → 270° 2× → 180° 2× → 090° 3× → 000° 3× → …</> : <><b>Sector search</b> — from datum steer 000° 3×EDR, then turn 120° each time: legs of 3× and 6× EDR, back over datum. A second circuit uses the same headings +30°.</>}
          <Callout tone="info" title="EDR = Expected Detection Range">Drop the danbuoy & note GPS (datum). Sail away until the marker is visible only <b>50% of the time</b> — that distance is 1 EDR.</Callout>
        </div>
      </div>
    </div>
  )
}

const m6 = {
  id: 'm6', num: 6, title: 'Emergencies & Man Overboard', minutes: 15,
  goal: 'Lock in the first-10-second instincts and the fatal-mistake red lines for MOB, fire, flood and abandonment.',
  lessons: [
    {
      id: '6.1', get title() { return getBoat() === 'dinghy' ? 'Man Overboard: First 10 Seconds & Sailing Back' : 'Man Overboard: First 10 Seconds & Deck vs Below' }, minutes: 6,
      steps: [
        { kind: 'intuition', title: (b) => (b === 'dinghy' ? 'Shout · Slow down · Sail back' : 'Raise the alert · Stop the boat · Locate the casualty'), body: (b) => (b === 'dinghy' ? <>
          <p className="text-[0.9375rem] leading-relaxed">If your crew falls out, every second you keep sailing the gap grows. There’s no engine and nobody below: the helm does everything. <b>Shout, keep looking at them, let the sheets fly</b> to slow down, then <b>sail back</b> on a set pattern and pick them up on the windward side.</p>
        </> : <>
          <p className="text-[0.9375rem] leading-relaxed">Every second the yacht keeps sailing, the gap grows. The first actions are always the same — then the crew splits into <b>on deck</b> and <b>down below</b> jobs. Recovery is normally <b>under engine</b>.</p>
        </>) },
        { kind: 'interact', title: 'The immediate 3 — in order', render: ({ done }) => getBoat() === 'dinghy' ? <Sequence key="dinghy" prompt="Your crew just fell out. Tap the first three actions in order." onDone={done} items={DINGHY_FIRST} /> : <Sequence prompt="Someone just went over the side. Tap the first three actions in order." onDone={done} items={[
          { t: 'Shout “MAN OVERBOARD!” — everyone, loud (wake the Skipper)', why: 'Raise the alarm FIRST — everyone needs to know.' },
          { t: 'Stop the boat — crash stop / heave to', why: 'Then stop the boat, once the helm knows everyone on deck is safe.' },
          { t: 'Locate: ONE spotter points continuously and does NOTHING else', why: 'Then keep eyes and an arm on the casualty — constantly.' },
        ]} /> },
        { kind: 'interact', title: (b) => (b === 'dinghy' ? 'Sailing back to them' : 'Deck vs down below'), render: ({ done }) => getBoat() === 'dinghy' ? <Sequence key="back" prompt="Tap the steps in order: from sailing away to getting them back aboard." onDone={done} items={DINGHY_BACK} /> : <Sorter prompt="Which team does each job?" onDone={done}
          buckets={[{ id: 'deck', label: 'On deck', color: S.L1 }, { id: 'below', label: 'Down below', color: S.L2 }]}
          items={[...mobDeck().map((t) => ({ t, b: 'deck' })), ...MOB_BELOW.map((t) => ({ t, b: 'below' }))]} /> },
        { kind: 'check', title: (b) => (b === 'dinghy' ? 'Capsize & falling out' : 'Special cases'), body: (b) => b === 'dinghy' ? <Cards cards={DINGHY_CASES} /> : <Cards cards={[
          { title: 'Tethered MOB', tone: 'red', body: ['2+ crew pull the casualty’s HEAD out of the water', 'Clip a spare halyard to their tether — grind them up fast', 'Stop the boat at the same time', 'ABC check, then monitor 24 h (shock, secondary drowning, hypothermia)'] },
          { title: 'Hydrostatic squeeze', level: 'L3', body: 'Water pressure keeps blood in the core. Lift someone out vertically and their blood pressure can crash → heart failure. Recover HORIZONTALLY — or lie them flat immediately.' },
          { title: 'If YOU go overboard', tone: 'red', body: ['Make sure someone knows', 'Inflate LJ, spray hood on, light on, seal cuffs/ankles & hood', 'HELP position, waves to your back, minimal movement', has('danbuoy') ? 'Don’t swim after the boat (or to the danbuoy unless very close)' : 'Don’t swim after the boat (or to the lifebuoy unless very close)', 'Whistle. DON’T PANIC.'] },
        ]} />, render: ({ done }) => getBoat() === 'dinghy' ? <MCQ q="Your crew falls out while you’re reaching. What’s your first move?" options={[
          { t: 'Shout, keep looking at them, and let the sheets fly', ok: true, why: 'Raise the alarm, keep them in sight, and slow the boat before you do anything else.' },
          { t: 'Tack straight back towards them', ok: false, why: 'Tack at once and you arrive too fast and out of control, on top of them. Slow down, reach away, then tack.' },
        ]} onDone={done} /> : <MCQ q="You’re the spotter. The helm shouts for help with a sheet. What do you do?" options={[
          { t: 'Keep pointing at the casualty — I do nothing else', ok: true, why: 'Lose sight of a head in waves and you may never find it again.' },
          { t: 'Quickly help, then look again', ok: false, why: 'The spotter’s ONLY job is to watch and point.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '6.2', title: 'MOB Under Spinnaker & Search Patterns', minutes: 4,
      steps: [
        { kind: 'intuition', title: 'Under kite you’re sailing fast AWAY from the casualty', body: <>
          <Bullets items={['Preferred: blow the tack line (the kite flies like a flag, the boat slows) and do a swift, controlled letterbox drop. Note your heading for the reciprocal.', 'Extreme conditions: the Skipper may order the kite DITCHED — lines dumped or cut in a strict order.', 'Extra lines in use: be doubly sure none are in the water before starting the engine; release the foreguy.']} />
        </> },
        { kind: 'interact', title: 'Ditching drill — strict order', render: ({ done }) => <Sequence prompt="The order is given to ditch the spinnaker. Tap the lines in the order they’re dumped/cut." onDone={done}
          wrongMsg="⚠ Wrong order — the yacht risks running over the spinnaker and fouling the prop/keel!"
          items={[
            { t: 'Lazy sheet', why: '⚠ Sheets go first (lazy, then active) — otherwise the boat may run over the kite and foul prop/keel!' },
            { t: 'Active sheet', why: '⚠ Lazy sheet before active sheet. Wrong order risks running over the spinnaker!' },
            { t: 'Tack line', why: '⚠ The tack line goes only after both sheets — the kite then lifts and streams from the masthead.' },
            { t: 'Halyard — only once the wind is on/forward of the beam', why: '⚠ The halyard goes LAST, once the helm has turned so the wind is on or forward of the beam.' },
          ]} /> },
        { kind: 'interact', title: 'Search patterns', free: true, render: () => <SearchDemo /> },
        { kind: 'check', title: 'Scenario check', render: ({ done }) => <MCQ q="Why is the halyard cut LAST when ditching?" options={[
          { t: 'So the kite flies clear of the yacht before it hits the water', ok: true, why: 'With the wind on/forward of the beam it blows away from the boat.' },
          { t: 'Because it’s the hardest to reach', ok: false, why: 'It’s about where the sail ends up — clear of the boat, not under it.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '6.3', get title() { return { ocean: 'Fire, Flood, Helicopter & Liferaft Red Lines', passage: 'Fire, Flood, Helicopter & Liferaft Red Lines', keelboat: 'Leaks, Breakages, a Tow & Calling for Help', dinghy: 'Swamping, Breakages, a Tow & Calling for Help' }[emKind()] }, minutes: 5,
      steps: [
        { kind: 'intuition', title: (b) => (BIG.includes(b) ? 'Fire needs oxygen, fuel and heat' : 'Three things that go wrong on a day sail'), body: (b) => {
          const k = emKind(b)
          if (k === 'ocean') return <>
          <p className="text-[0.9375rem] leading-relaxed">Remove any one and the fire dies. Gas, diesel, oil and solvents are all aboard — so <b>prevention</b> first: gas off at the stop-cock <i>and</i> the cooker, no smoking below, report any gas smell or alarm.</p>
          <Callout tone="red" title="Fire response">Raise the alarm → fuel valves OFF (engine & generator) → engine off if it’s the engine space → close ventilation → extinguisher at the BASE of the fire → all comms → prepare liferafts & crew.</Callout>
        </>
          if (k === 'passage') return <>
            <p className="text-[0.9375rem] leading-relaxed">Remove any one and the fire dies. Gas, diesel and oil are all aboard, so <b>prevention</b> first: gas off at the bottle <i>and</i> the cooker, no smoking below, report any gas smell or alarm.</p>
            <Callout tone="red" title="Fire response">Raise the alarm → fuel and gas OFF → engine off if it’s the engine space → close hatches → extinguisher at the BASE of the fire → MAYDAY → liferaft and grab bag ready.</Callout>
          </>
          return <>
            <p className="text-[0.9375rem] leading-relaxed">{k === 'dinghy' ? 'A dinghy has no engine, galley or liferaft: what goes wrong is simpler.' : 'A small keelboat has no galley and no liferaft: what goes wrong is simpler.'} <b>Water in the boat</b>, <b>something breaks</b>, or you’re <b>drifting where you don’t want to go</b>. Each has a first move you should know before you leave the shore.</p>
            <Callout tone="red" title="The golden rule">Stay with the boat{k === 'dinghy' ? '. It floats' : ' while she floats'}: it’s far easier to see than a head in the water, and the shore is always further than it looks.</Callout>
          </>
        } },
        { kind: 'interact', title: (b) => (BIG.includes(b) ? 'Fire match' : 'Problem and first fix'), render: ({ done }) => {
          const k = emKind()
          if (k === 'ocean') return <Matcher prompt="Match the fire to the right weapon." onDone={done} pairs={[
          { left: 'Cooking oil pan / person on fire', right: 'Fire blanket' },
          { left: 'Nav station / electrical', right: 'Dry powder' },
          { left: 'General fire (not diesel/oil)', right: 'Foam' },
          { left: 'Engine bay', right: 'Auto suppression (manual override outside) + fuel off + engine off + close vents' },
        ]} />
          if (k === 'passage') return <Matcher key="p" prompt="Match the fire to the right weapon." onDone={done} pairs={[
            { left: 'Cooking oil pan / person on fire', right: 'Fire blanket' },
            { left: 'Chart table / electrical', right: 'Dry powder' },
            { left: 'General fire (not diesel/oil)', right: 'Foam' },
            { left: 'Engine compartment', right: 'Extinguisher through the engine-box port + fuel off + engine off + hatches closed' },
          ]} />
          return <Matcher key={k} prompt="Match each problem to the first fix." onDone={done} pairs={k === 'dinghy' ? [
            { left: 'Boat full of water after a capsize', right: 'Bail, open the self-bailers and sail fast' },
            { left: 'Tiller extension snaps', right: 'Steer with the tiller itself, sitting further aft' },
            { left: 'Rudder blade breaks', right: 'Drop the sails, then paddle or ask for a tow' },
            { left: 'Too tired to sail home, drifting out', right: 'Stay with the boat and signal: arms slowly up and down' },
          ] : [
            { left: 'Water rising over the floor boards', right: 'Pump and bail, then find the leak' },
            { left: 'Tiller snaps at the rudder head', right: 'Drop the sails, anchor if shallow, and ask for a tow' },
            { left: 'Outboard won’t start, wind dying, tide setting out', right: 'Anchor before you drift into deep water' },
            { left: 'A shroud breaks', right: 'Tack at once, so the other shroud takes the load' },
          ]} />
        } },
        { kind: 'interact', title: (b) => (BIG.includes(b) ? 'Flood checklist' : 'Taking a tow'), render: ({ done }) => {
          const k = emKind()
          if (k === 'ocean') return <Sequence prompt="Water is coming in fast. Tap the actions in order." onDone={done} items={[
          'Start bilge pumping immediately', 'Close the watertight bulkhead doors', 'Find the source of the ingress', 'Close the seacock / plug the hole with a wooden bung', 'Prepare liferafts & crew for abandonment', 'All comms to raise the alarm',
        ]} />
          if (k === 'passage') return <Sequence key="p" prompt="Water is coming in fast. Tap the actions in order." onDone={done} items={[
            'Start pumping: electric and manual bilge pumps', 'Find the source of the water', 'Close the seacock / plug the hole with a wooden bung', 'MAYDAY or PAN PAN on the VHF', 'Liferaft and grab bag ready for abandonment',
          ]} />
          return <Sequence key={k} prompt="A safety boat comes to tow you in. Tap the steps in order." onDone={done} items={k === 'dinghy' ? [
            { t: 'Drop the jib, and the main if they ask', why: 'First take the sails down, so you don’t sail past the tow.' },
            { t: 'Raise the centreboard most of the way', why: 'Then lift the board: with it down she sheers about on the line.' },
            { t: 'Make the tow line fast round the foot of the mast', why: 'Then tie on to the strongest point: the foot of the mast.' },
            { t: 'Lead the line over the bow', why: 'Then lead it over the bow, so it pulls her straight.' },
            { t: 'Sit back and steer to follow the towing boat', why: 'Last, weight back and steer in their wake.' },
          ] : [
            { t: 'Drop and stow the sails', why: 'First take the sails down, so you don’t sail past the tow.' },
            { t: 'Make the tow line fast on the bow cleat', why: 'Then tie on to the bow cleat (round the mast foot too, if the cleat looks weak).' },
            { t: 'Lead it through the bow fairlead', why: 'Then lead it through the fairlead, so it pulls her straight.' },
            { t: 'Steer to follow the towing boat', why: 'Last, steer in their wake.' },
          ]} />
        } },
        { kind: 'check', title: (b) => (BIG.includes(b) ? 'Survival & abandonment' : 'Capsize, cold water & calling for help'), body: (b) => {
          const k = emKind(b)
          if (k === 'ocean') return <Cards cards={[
          { title: 'P-L-W-F survival order', body: ['Protection (injuries, canopy)', 'Location (EPIRB, flares, strobe, whistle)', 'Water (≥2 L/day; 3–4 days without)', 'Food — don’t eat until water is solved'] },
          { title: 'Helicopter rescue', tone: 'red', body: ['Stow loose gear — huge downdraught', 'Hand-held or smoke flare ONLY — NEVER a rocket flare', 'Let the hi-line touch the water (earth the static) before grabbing', 'Flake it into a bucket; follow the aircrew'] },
          { title: 'Abandonment golden rule', tone: 'red', body: ['Stay with the yacht unless sinking or uncontrollable fire', 'Fastnet 1979: 19 of the 24 abandoned yachts were found still afloat', 'Launch leeward (windward if on fire), painter attached', 'Tie rafts together, cut the painter; seasick pills + urinate once in'] },
        ]} />
          if (k === 'passage') return <Cards cards={[
            { title: 'P-L-W-F survival order', body: ['Protection (injuries, canopy)', 'Location (EPIRB, flares, strobe, whistle)', 'Water (≥2 L/day; 3–4 days without)', 'Food — don’t eat until water is solved'] },
            { title: 'Helicopter rescue', tone: 'red', body: ['Stow loose gear — huge downdraught', 'Hand-held or smoke flare ONLY — NEVER a rocket flare', 'Let the hi-line touch the water (earth the static) before grabbing', 'Flake it into a bucket; follow the aircrew'] },
            b === 'catamaran'
              ? { title: 'Catamaran: stay with her', tone: 'red', body: ['Two hulls and foam buoyancy: a catamaran very rarely sinks', 'If she capsizes she can’t be righted, but she floats upside down', 'Get out through the escape hatch in the hull, or wait in the air pocket', 'Stay with her: she is your best liferaft, and easy to see'] }
              : { title: 'Abandonment golden rule', tone: 'red', body: ['Stay with the yacht unless sinking or uncontrollable fire', 'Fastnet 1979: 19 of the 24 abandoned yachts were found still afloat', 'Launch the raft to leeward (windward if on fire), painter attached', 'Grab bag in; seasick pills + urinate once in'] },
          ]} />
          return <Cards cards={[
            k === 'dinghy'
              ? { title: 'Can’t right her?', tone: 'red', body: ['Stay with the boat and hold on to it', 'Sit on the upturned hull, out of the water if you can', 'Signal and wait: the safety boat or the coastguard will come'] }
              : { title: 'Taking on water', tone: 'red', body: ['A keelboat has ballast: if she fills, she can sink', 'Pump and bail first, then look for the leak', 'Call for help early: VHF or a phone in a waterproof pouch'] },
            { title: 'Calling for help', body: ['Arms slowly up and down: the signal for “I need help”', 'Whistle on your buoyancy aid', 'VHF or a phone in a waterproof pouch: call the coastguard', k === 'dinghy' ? 'Tell your contact ashore your plan before you go' : 'Hand-held flare, if you carry one'] },
            { title: 'Cold water', tone: 'red', body: ['The first minute is the dangerous one: cold shock makes you gasp', 'Float on your back and get your breath back before you do anything', 'Then get out of the water, or onto the hull, as soon as you can'] },
          ]} />
        }, render: ({ done }) => {
          const k = emKind()
          if (k === 'ocean') return <QuizSet onDone={done} questions={[
          { q: 'A helicopter is overhead. Which flare can you use?', options: [{ t: 'Hand-held or smoke flare', ok: true, why: 'Never a rocket flare near a helicopter.' }, { t: 'Rocket parachute flare', ok: false, why: 'NEVER a rocket flare with a helicopter nearby.' }] },
          { q: 'Heavy weather, crew are scared and the yacht is still afloat with no fire. Abandon to the liferaft?', options: [{ t: 'No — the yacht is the best liferaft. Stay aboard.', ok: true, why: 'Only if sinking or an uncontrollable fire, on the Skipper’s command.' }, { t: 'Yes — get off while we can', ok: false, why: 'Fastnet ’79: most abandoned yachts survived; several rafts capsized.' }] },
        ]} />
          if (k === 'passage') return <QuizSet key="p" onDone={done} questions={[
            { q: 'A helicopter is overhead. Which flare can you use?', options: [{ t: 'Hand-held or smoke flare', ok: true, why: 'Never a rocket flare near a helicopter.' }, { t: 'Rocket parachute flare', ok: false, why: 'NEVER a rocket flare with a helicopter nearby.' }] },
            getBoat() === 'catamaran'
              ? { q: 'The catamaran has capsized and is floating upside down. What do you do?', options: [{ t: 'Stay with her: shelter inside through the escape hatch, or hold on outside', ok: true, why: 'She floats upside down and is far easier to find than a liferaft.' }, { t: 'Swim for the liferaft and cut it free', ok: false, why: 'The upturned cat is the better liferaft: stay with her.' }] }
              : { q: 'Heavy weather, crew are scared and the yacht is still afloat with no fire. Abandon to the liferaft?', options: [{ t: 'No — the yacht is the best liferaft. Stay aboard.', ok: true, why: 'Only if sinking or an uncontrollable fire, on the Skipper’s command.' }, { t: 'Yes — get off while we can', ok: false, why: 'Fastnet ’79: most abandoned yachts survived; several rafts capsized.' }] },
          ]} />
          return <QuizSet key={k} onDone={done} questions={[
            { q: k === 'dinghy' ? 'You capsize half a mile out and can’t right her. Swim for the shore?' : 'You’re drifting half a mile out with a broken tiller. Swim for the shore to get help?', options: [{ t: 'No — stay with the boat and signal', ok: true, why: 'The boat is far easier to see than a swimmer. The shore is always further than it looks.' }, { t: 'Yes — it isn’t far', ok: false, why: 'Cold water saps your strength in minutes. Stay with the boat.' }] },
            { q: 'You fall in and gasp at the cold. What first?', options: [{ t: 'Float on your back and get your breath back', ok: true, why: 'Cold shock passes in about a minute. Don’t swim hard until it has.' }, { t: 'Swim hard for the boat at once', ok: false, why: 'Swimming while you gasp is how people breathe in water. Float first.' }] },
          ]} />
        } },
      ],
    },
  ],
}
export default m6
