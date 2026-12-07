import { useState } from 'react'
import { SearchPattern } from '../shared/diagrams/Misc.jsx'
import { Bullets, Callout, MCQ, QuizSet, Sequence, Sorter, Matcher, Cards, Chip, cx } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { bt, getBoat, has, is } from '../boats.js'

// On deck after a man overboard, worded for the chosen boat.
const mobDeck = () => (getBoat() === 'ocean' ? MOB_DECK : MOB_DECK.map((t, i) => (
  i === 1 && !has('danbuoy') ? 'Throw the lifebuoy (and a throwing line if you have one)'
    : i === 3 ? (is('furl') ? `Once hove to: roll away the ${bt('headsail')}, then reef or drop the main` : 'Once hove to: let the jib sheet fly or drop the jib')
      : i === 4 && is('small') ? (getBoat() === 'dinghy' ? 'Sail back to the casualty and come alongside them on the windward side, stopped' : 'Get a boarding line or ladder ready on the PORT side')
        : i === 4 && getBoat() === 'catamaran' ? 'Get the boarding ladder on the stern steps ready' : t)))
export const MOB_DECK = ['At least one spotter pointing at the casualty at all times', 'Throw the danbuoy & horseshoe lifebuoy', 'Helm heaves to; crew check no lines in the water', 'Once hove to: ease Yankee/staysail halyards — drop headsails to the deck', 'Rescue swimmer in harness gets ready; rig the scramble net on the PORT side', 'Helm positions the yacht: casualty on the port side, midships']
export const MOB_BELOW = ['Make ALL crew aware', 'Press the MOB button on the GPS plotter', 'Pass up lifting hook, strop & scramble net', 'Start the engine — gear lever in NEUTRAL, no lines in the water', 'MAYDAY by VHF (confirm with Skipper) or sat comms', 'Call out range & bearing to the casualty for the helm', 'Log all comms and actions', 'Prepare a bunk to treat injury, drowning, hypothermia']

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
  id: 'm6', num: 6, title: 'Emergencies & Man Overboard', levels: ['L1', 'L2', 'L3'], minutes: 15,
  goal: 'Lock in the first-10-second instincts and the fatal-mistake red lines for MOB, fire, flood and abandonment.',
  lessons: [
    {
      id: '6.1', title: 'Man Overboard: First 10 Seconds & Deck vs Below', levels: ['L1'], minutes: 6, guideRef: 'Spread 7 · page 14',
      steps: [
        { kind: 'intuition', title: 'Raise the alert · Stop the boat · Locate the casualty', body: <>
          <p className="text-[0.9375rem] leading-relaxed">Every second the yacht keeps sailing, the gap grows. The first actions are always the same — then the crew splits into <b>on deck</b> and <b>down below</b> jobs. Recovery is normally <b>under engine</b>.</p>
        </> },
        { kind: 'interact', title: 'The immediate 3 — in order', render: ({ done }) => <Sequence prompt="Someone just went over the side. Tap the first three actions in order." onDone={done} items={[
          { t: 'Shout “MAN OVERBOARD!” — everyone, loud (wake the Skipper)', why: 'Raise the alarm FIRST — everyone needs to know.' },
          { t: 'Stop the boat — crash stop / heave to', why: 'Then stop the boat, once the helm knows everyone on deck is safe.' },
          { t: 'Locate: ONE spotter points continuously and does NOTHING else', why: 'Then keep eyes and an arm on the casualty — constantly.' },
        ]} /> },
        { kind: 'interact', title: 'Deck vs down below', render: ({ done }) => <Sorter prompt="Which team does each job?" onDone={done}
          buckets={[{ id: 'deck', label: 'On deck', color: S.L1 }, { id: 'below', label: 'Down below', color: S.L2 }]}
          items={[...mobDeck().map((t) => ({ t, b: 'deck' })), ...MOB_BELOW.map((t) => ({ t, b: 'below' }))]} /> },
        { kind: 'check', title: 'Special cases', body: <Cards cards={[
          { title: 'Tethered MOB', tone: 'red', body: ['2+ crew pull the casualty’s HEAD out of the water', 'Clip a spare halyard to their tether — grind them up fast', 'Stop the boat at the same time', 'ABC check, then monitor 24 h (shock, secondary drowning, hypothermia)'] },
          { title: 'Hydrostatic squeeze', level: 'L3', body: 'Water pressure keeps blood in the core. Lift someone out vertically and their blood pressure can crash → heart failure. Recover HORIZONTALLY — or lie them flat immediately.' },
          { title: 'If YOU go overboard', tone: 'red', body: ['Make sure someone knows', 'Inflate LJ, spray hood on, light on, seal cuffs/ankles & hood', 'HELP position, waves to your back, minimal movement', 'Don’t swim after the boat (or to the danbuoy unless very close)', 'Whistle. DON’T PANIC.'] },
        ]} />, render: ({ done }) => <MCQ q="You’re the spotter. The helm shouts for help with a sheet. What do you do?" options={[
          { t: 'Keep pointing at the casualty — I do nothing else', ok: true, why: 'Lose sight of a head in waves and you may never find it again.' },
          { t: 'Quickly help, then look again', ok: false, why: 'The spotter’s ONLY job is to watch and point.' },
        ]} onDone={done} /> },
      ],
    },
    {
      id: '6.2', title: 'MOB Under Spinnaker & Search Patterns', levels: ['L3'], minutes: 4, l3: true, guideRef: 'Spread 7 · page 14',
      steps: [
        { kind: 'intuition', title: 'Under kite you’re racing AWAY from the casualty', body: <>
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
      id: '6.3', title: 'Fire, Flood, Helicopter & Liferaft Red Lines', levels: ['L1', 'L2'], minutes: 5, guideRef: 'Spread 7 · page 15',
      steps: [
        { kind: 'intuition', title: 'Fire needs oxygen, fuel and heat', body: <>
          <p className="text-[0.9375rem] leading-relaxed">Remove any one and the fire dies. Gas, diesel, oil and solvents are all aboard — so <b>prevention</b> first: gas off at the stop-cock <i>and</i> the cooker, no smoking below, report any gas smell or alarm.</p>
          <Callout tone="red" title="Fire response">Raise the alarm → fuel valves OFF (engine & generator) → engine off if it’s the engine space → close ventilation → extinguisher at the BASE of the fire → all comms → prepare liferafts & crew.</Callout>
        </> },
        { kind: 'interact', title: 'Fire match', render: ({ done }) => <Matcher prompt="Match the fire to the right weapon." onDone={done} pairs={[
          { left: 'Cooking oil pan / person on fire', right: 'Fire blanket' },
          { left: 'Nav station / electrical', right: 'Dry powder' },
          { left: 'General fire (not diesel/oil)', right: 'Foam' },
          { left: 'Engine bay', right: 'Auto suppression (manual override outside) + fuel off + engine off + close vents' },
        ]} /> },
        { kind: 'interact', title: 'Flood checklist', render: ({ done }) => <Sequence prompt="Water is coming in fast. Tap the actions in order." onDone={done} items={[
          'Start bilge pumping immediately', 'Close the watertight bulkhead doors', 'Find the source of the ingress', 'Close the seacock / plug the hole with a wooden bung', 'Prepare liferafts & crew for abandonment', 'All comms to raise the alarm',
        ]} /> },
        { kind: 'check', title: 'Survival & abandonment', body: <Cards cards={[
          { title: 'P-L-W-F survival order', body: ['Protection (injuries, canopy)', 'Location (EPIRB, flares, strobe, whistle)', 'Water (≥2 L/day; 3–4 days without)', 'Food — don’t eat until water is solved'] },
          { title: 'Helicopter rescue', tone: 'red', body: ['Stow loose gear — huge downdraught', 'Hand-held or smoke flare ONLY — NEVER a rocket flare', 'Let the hi-line touch the water (earth the static) before grabbing', 'Flake it into a bucket; follow the aircrew'] },
          { title: 'Abandonment golden rule', tone: 'red', body: ['Stay with the yacht unless sinking or uncontrollable fire', 'Fastnet 1979: 38 of 48 abandoned yachts were recovered', 'Launch leeward (windward if on fire), painter attached', 'Tie rafts together, cut the painter; seasick pills + urinate once in'] },
        ]} />, render: ({ done }) => <QuizSet onDone={done} questions={[
          { q: 'A helicopter is overhead. Which flare can you use?', options: [{ t: 'Hand-held or smoke flare', ok: true, why: 'Never a rocket flare near a helicopter.' }, { t: 'Rocket parachute flare', ok: false, why: 'NEVER a rocket flare with a helicopter nearby.' }] },
          { q: 'Heavy weather, crew are scared and the yacht is still afloat with no fire. Abandon to the liferaft?', options: [{ t: 'No — the yacht is the best liferaft. Stay aboard.', ok: true, why: 'Only if sinking or an uncontrollable fire, on the Skipper’s command.' }, { t: 'Yes — get off while we can', ok: false, why: 'Fastnet ’79: most abandoned yachts survived; several rafts capsized.' }] },
        ]} /> },
      ],
    },
  ],
}
export default m6
