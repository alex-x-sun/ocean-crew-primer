// Side lessons from the crew handbook: coiling a rope, the safety brief you get before leaving
// the dock, and an A–Z of sailing words.
import { useMemo, useState } from 'react'
import { scenes } from './voyage/lazyScenes.js'
const _morebrief = scenes(() => import('./voyage/scenes/more-brief.jsx'))
const { BriefDeck, BriefBelow } = _morebrief
import { Callout } from '../components/ui.jsx'

// Numbered how-to steps, big enough to fill the centre stage.
const Steps = ({ items }) => (
  <ol className="grid gap-2 w-full max-w-[560px] mx-auto">
    {items.map((t, i) => <li key={i} className="flex gap-3 items-start rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[0.9375rem] leading-snug">
      <span className="w-7 h-7 shrink-0 rounded-full bg-navy text-white grid place-items-center text-sm font-bold">{i + 1}</span><span>{t}</span></li>)}
  </ol>
)
const OVERNIGHT = ['ocean', 'cruiser', 'catamaran', 'ketch']

// ---------- Coiling and stowing a rope ----------
export const coiling = {
  id: 'rope.coil', title: 'Coiling & Stowing a Rope', minutes: 3,
  steps: [
    { kind: 'look', title: 'A tidy rope is a fast rope', plate: ['coiling'], bodyIn: 'centre', say: <p>There are many ropes and lines on board. Left in a heap they tangle, and a tangled line can’t run out when you need it to. Every rope is neatly coiled before it is stowed.</p>, body: <Steps items={[
      'Use the width of your arms each time, so all the coils are the same length.',
      'Coil clockwise into your left hand, twisting your right hand away from you with each coil so the rope doesn’t kink.',
      'With about 2 m left, wrap the rope three times tightly round the coil near the top.',
      'Pull a loop of rope through the top of the coil.',
      'Push the end through the loop. Hang the coil up with a clove hitch or a round turn and two half hitches.',
    ]} /> },
  ],
}

export const safetyBrief = {
  id: 'brief', title: 'Your Safety Brief: What to Expect', minutes: 4, boats: OVERNIGHT,
  steps: [
    { kind: 'do', title: 'Every boat, before she leaves the dock', say: <p>Before a boat leaves the dock the skipper gives everyone a safety brief. It’s not a formality: it’s where you find out where everything is on <b>this</b> boat. Walk round the deck with the skipper, and ask whenever something isn’t clear.</p>, scene: BriefDeck },
    { kind: 'do', title: 'And below', say: <p>The same walk below: what puts a fire out, what calls for help, what keeps the water out. Your own kit comes next: lifejacket, tether, warm and dry clothes, water and sun cream.</p>, scene: BriefBelow },
    { kind: 'look', title: 'Good habits on board', bodyIn: 'centre', say: <p>Your own safety is your job, and so is your crewmates’. These habits come up on every brief.</p>, body: <>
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
    { kind: 'look', title: 'Look up any word you hear on deck', free: true, say: <p>All the basic words in one list. Type a few letters to find one. Come back here whenever a word on deck catches you out.</p>, render: () => <Glossary /> },
  ],
}
