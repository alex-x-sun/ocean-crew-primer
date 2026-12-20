// Single-screen layout data: for every step, what goes in the centre (visual) and what the
// right-hand explanation panel says. Merged over the lesson definitions by the player.
//   say      → text for the right panel (used when the step has no body, or its body moves to the centre)
//   visual   → diagram shown in the centre (intuition steps have no interaction of their own)
//   bodyIn   → 'centre' moves a wide body (cards, grids, diagrams) into the centre stage
//   body     → replaces the lesson's body
import DeckMap from '../shared/diagrams/DeckMap.jsx'
import { HeelView, PointsOfSail, TellTaleSail, Balance } from '../shared/diagrams/SailDiagrams.jsx'
import { WatchClock, SearchPattern, BlindSpots, RowScenario, ROW } from '../shared/diagrams/Misc.jsx'
import { Bullets } from '../components/ui.jsx'
import { colors as S } from '../shared/tokens.js'
import { BRAND as B } from '../brand.js'
import { bt, Bt, getBoat, is, useBoat } from '../boats.js'
import { life } from '../lessons/m4.jsx'
import { emKind } from '../lessons/m6.jsx'

// Walkthroughs for the static figures (step 1 of most lessons): one term at a time, on the figure.
const T = (term, t, more) => ({ term, t, ...more })
const getBoatIs = (id) => getBoat() === id
const BIG = ['ocean', 'cruiser', 'catamaran', 'ketch']
// Handbook drawings (src/components/Plate.jsx): the plates are drawn on a cruising yacht, so the
// ones about yacht gear are left out for the boats that don't carry it.
const YACHT = [...BIG, 'keelboat']
const isBig = (b) => BIG.includes(b)
const TOUR = {
  '1.1': [
    T('Bow', 'The front of the boat. Everything forward is "forward"; the bowman works up here.', { part: 'bow' }),
    T('Stern', () => bt('stern'), { part: 'stern' }),
    T('Port', 'LEFT, when you look forward. Says the same thing in the dark, on any boat.', { part: 'port' }),
    T('Starboard', 'RIGHT, when you look forward.', { part: 'starboard' }),
    T('Foredeck', 'The working zone in front of the mast: headsail changes happen here.', { part: 'foredeck' }),
    T('Snake pit', 'Just behind the mast, where all the halyard tails end up. Think in zones first.', { part: 'snakepit' }),
    T('Cockpit', 'Where the helm, the trimmers and most of the watch live.', { part: 'cockpit' }),
    T('Sprayhood', 'Folding canvas hood over the companionway. Hold its frame, never the canvas.', { part: 'sprayhood' }),
    T('Mast', () => bt('mast'), { part: 'mast' }),
    T('Coffee grinder', 'Twin grinders drive the big winches: two people wind, one tails.', { part: 'grinder' }),
    T(() => (getBoatIs('keelboat') ? 'Jib winch' : getBoatIs('catamaran') ? 'Helm-station winches' : 'Primary winch'), () => bt('primary'), { part: 'primary' }),
    T('Wheel', 'One big wheel on a pedestal, with the compass in front of the helm.', { part: 'helm', boats: ['cruiser', 'ketch'] }),
    T('Helm station', 'Raised wheel at the back of the saloon, so you can see over the roof. The winches and engine controls are beside it.', { part: 'helm', boats: ['catamaran'] }),
    T('Trampoline', 'Netting between the two bows. Walk on it in calm water only, and never jump on it.', { part: 'trampoline' }),
    T('Mizzen', 'The second, shorter mast, in front of the wheel and the rudder post: that makes her a ketch.', { part: 'mizzen' }),
    T('Centreboard', 'Pivots down through the hull so the boat doesn’t slide sideways. Raise it in shallow water and on a run.', { part: 'centreboard' }),
    T('Toe straps', 'Feet under the straps, then lean out over the side: hiking out keeps the boat flat.', { part: 'toestraps' }),
    T('Tiller', 'Push the tiller away from you and the bow turns towards you. Steer facing forward, from the windward side.', { part: 'tiller' }),
    T('Swim platform', 'Folds down at the transom, with a ladder: the way back aboard from the water.', { part: 'swimplatform' }),
  ],
  '1.2': [
    T('Wind', () => (getBoatIs('catamaran') ? 'The wind pushes the sails, but a catamaran hardly heels: she sails flat. A monohull, shown here, leans away from the wind.' : 'The wind pushes the sails and heels the whole boat over, away from it.'), { pin: [60, 112] }),
    T('High side (A)', () => (getBoatIs('catamaran') ? 'On a catamaran the windward hull lifts only a little, but the rule is the same: move along the HIGH side.' : 'The windward side rises. Always move along the HIGH side.'), { pin: [144, 110], props: { picked: 'high' } }),
    T('Low side (B)', 'The leeward side dips toward the water. Waves wash over it, so it’s the side to stay off.', { pin: [281, 154], props: { picked: 'low' } }),
    T('One hand for the boat', 'Keep one hand on a shroud, guard wire or handhold at all times. The boat will lurch.', { pin: [240, 104] }),
  ],
  '1.3': [
    T('Primary winches', 'The biggest winches, either side of the cockpit. Load them CLOCKWISE, never with fewer than 3 turns.', { part: 'primary' }),
    T('Coffee grinder', 'Two people wind it to power a primary winch when the load is too big for a handle.', { part: 'grinder' }),
    T('Halyard winches & clutches', () => bt('halyards'), { part: 'halyardwinch' }),
    T('Snake pit', 'All the tails pile up here. Every line has TWO ends: watch what the other end is doing.', { part: 'snakepit' }),
    T('Cam cleats', 'Toothed jaws that grip the jib sheets. Lift the sheet up and out to let it go.', { part: 'camcleat' }),
  ],
  '2.2': [
    T('Tell tales', 'Strips of wool on both sides of the headsail luff, at three heights.', { pin: [132, 150] }),
    T('All streaming', 'Wool flying straight back on both sides means smooth airflow. That’s the target.', { pin: [150, 262] }),
    T('Windward flutters', 'The solid wool is lifting: sheet IN (or bear away).', { pin: [184, 40], props: { ww: ['flutter', 'flutter', 'flutter'] } }),
    T('Leeward flutters', 'The dashed wool is lifting: ease OUT (or head up). If in doubt, let it out.', { pin: [302, 60], props: { lw: ['flutter', 'flutter', 'flutter'] } }),
    T('Headsail car', 'Moving the car forward or aft changes the twist, so top and bottom break together.', { pin: [210, 330] }),
  ],
  '2.3': [
    T('CE: centre of effort', 'Where all the push of the sails adds up.', { pin: [222, 128] }),
    T('CLR: centre of lateral resistance', 'Where the keel grips the water.', { pin: [218, 284] }),
    T('Balanced', 'CE just aft of CLR: a touch of weather helm, ideal upwind.', { pin: [222, 128], props: { mode: 'balanced' } }),
    T('Weather helm', 'Too much main: CE moves aft and the bow wants to round UP into the wind.', { pin: [258, 128], props: { mode: 'weather' } }),
    T('Lee helm', 'CE forward of CLR: the bow wants to BEAR AWAY. Dangerous, risk of a gybe.', { pin: [126, 128], props: { mode: 'lee' } }),
  ],
  '3.1': [
    T('Cockpit', 'The watch leader runs the tack from here with four standard calls.', { part: 'cockpit' }),
    T('Running backstays', 'Swap sides on every tack. The working runner keeps its safety turn until “Lee ho”.', { part: 'runner' }),
    T('Headsail sheets', 'On the primary winches: the working sheet is released, the lazy one becomes the new working sheet.', { part: 'primary' }),
    T('Jib sheets', 'In your hand and a cam cleat: let go at “Lee ho”, cross low under the boom, trim the new one.', { part: 'camcleat' }),
    T('Mainsheet', 'Trimmed for the new tack once the boat is round.', { part: 'mainsheet' }),
  ],
  '3.2': [
    T('Mainsheet', () => (getBoatIs('dinghy') ? 'Pull the main in to the CENTRE first, then let it out smoothly as soon as the boom crosses.' : 'Winch the main to the CENTRE first, then ease it smoothly as soon as the boom crosses.'), { part: 'mainsheet' }),
    T('Boom', 'In a gybe it swings right across the cockpit. Heads down.', { part: 'boom' }),
    T('Running backstays', 'Swap runners during “Helm to weather”.', { part: 'runner' }),
    T(() => `${Bt('headsail')} sheets`, 'Hold the headsail sheets until “Gybe ho!”. Release early and the sails blow forward.', { part: 'yankee' }),
  ],
  '3.3': [
    T('V: Vang', 'Release the vang first, so the boom can lift.', { part: 'vang' }),
    T('M: Mainsheet', 'Ease until the main depowers.', { part: 'mainsheet' }),
    T('T: Topping lift', 'Grind it up to hold the boom while the sail comes down.', { part: 'boom' }),
    T('The reef', 'Luff cringle down to the boom, reefing line pulls the clew down. Then T-M-V to put the power back.', { part: 'mainsail' }),
  ],
  '3.4': [
    T('Forestay', () => bt('forestay'), { part: 'forestay' }),
    T('Furler', 'Drum at the foot of the forestay. Its line leads aft to the cockpit.', { part: 'furler' }),
    T(() => Bt('headsail'), () => (getBoatIs('ocean') ? 'The big headsail being changed. The clock runs while there’s no trimmed headsail.' : is('furl') ? `The ${bt('headsail')}: rolled in a few turns to reef it, all the way to put it away.` : getBoatIs('dinghy') ? 'The jib: small, and hoisted before you launch.' : 'The jib: small, hanked on, and sheeted to the side deck.'), { part: 'yankee' }),
    T('Staysail', 'The smaller headsail on the inner forestay.', { part: 'staysail' }),
    T('Bowsprit', 'The asymmetric spinnaker’s tack goes out here (Level 3).', { part: 'bowsprit' }),
  ],
  '4.1': [
    T('Night watches', 'Four hours long at night, so nobody is on deck too long in the dark.', { pin: [192, 23], props: { hour: 2 }, boats: ['ocean'] }),
    T('Day watches', 'Six hours long in the day.', { pin: [240, 215], props: { hour: 11 }, boats: ['ocean'] }),
    T('A and B swap', 'Five watches a day means the pattern flips each day: nobody keeps the same graveyard shift.', { pin: [84, 48], props: { hour: 11, day: 2 }, boats: ['ocean'] }),
    T('Mother watch', 'On top of A and B, a pair cooks and cleans for the day.', { pin: [130, 172], props: { hour: undefined }, boats: ['ocean'] }),
  ],
  '5.1': [
    T('You', () => (getBoatIs('dinghy') ? 'Sitting out on the windward side, as you do most of the time in a dinghy.' : 'Sitting on the windward side of the cockpit, like most of the watch.'), { pin: [110, 600], boats: ['ocean', 'cruiser', 'keelboat', 'dinghy', 'ketch'] }),
    T('You', 'At the helm station: to starboard, behind the saloon. With the wind from starboard, that’s the windward side.', { pin: [233, 548], boats: ['catamaran'] }),
    T('Leeward bow', 'Blind spot 1, hidden behind the headsail. Worst when the boat is well heeled.', { pin: [290, 180], boats: ['ocean', 'cruiser', 'keelboat', 'dinghy', 'ketch'] }),
    T('Leeward bow', 'Blind spot 1: the far bow, hidden behind the saloon roof and the jib. Walk across or step up to look.', { pin: [70, 150], boats: ['catamaran'] }),
    T('Windward', 'Blind spot 2 in strong winds: spray and rain sting your eyes and you want to look away.', { pin: [40, 340], boats: ['ocean', 'cruiser', 'keelboat', 'dinghy', 'ketch'] }),
    T('Windward', 'Blind spot 2 in strong winds: spray and rain sting your eyes and you want to look away.', { pin: [336, 330], boats: ['catamaran'] }),
    T('Behind you', 'Look behind as well as ahead: faster ships come up from astern.', { pin: [180, 820] }),
  ],
  '5.2': [
    T('Wind', 'Everything starts with where the wind comes from.', { pin: [40, 18] }),
    T('Port tack: give way', 'A has the wind on her PORT side. Port keeps clear of starboard: early and substantial action (Rule 16).', { pin: [90, 104], props: { sc: ROW[0] } }),
    T('Starboard tack: stand on', 'B holds course and speed (Rule 17), ready to act if A doesn’t.', { pin: [230, 104], props: { sc: ROW[0] } }),
    T('Same tack: windward keeps clear', 'Both on the same tack and overlapped: the windward boat (A) gives way.', { pin: [150, 62], props: { sc: ROW[1] } }),
  ],
  '6.2': [
    T('Datum', 'Where the search starts: the danbuoy and the GPS position when the alarm was raised.', { pin: [130, 152] }),
    T('Expanding square', 'Legs grow by one unit every two turns, so the boat sweeps outward without gaps.', { pin: [196, 122] }),
    T('Sector search', 'Out and back through the datum, turning 120° each time. Used when the position is well known.', { pin: [130, 152], props: { kind: 'sector' } }),
  ],
  '6.3': [
    T('Oxygen', 'Smother it: fire blanket, close the hatches and vents.', { pin: [270, 18], boats: BIG }),
    T('Fuel', 'Remove it: fuel valves OFF, gas off at the stop-cock and the cooker.', { pin: [100, 290], boats: BIG }),
    T('Heat', 'Cool it: an extinguisher at the BASE of the fire.', { pin: [300, 290], boats: BIG }),
  ],
}


const Deck = (props) => <DeckMap className="w-full max-w-[300px] mx-auto" {...props} />
const Fig = ({ children, w = 'max-w-[560px]' }) => <div className={`w-full ${w} mx-auto`}>{children}</div>

function Poster({ items, tone = 'navy' }) {
  return (
    <div className="grid gap-3 w-full max-w-[460px] mx-auto">
      {items.map(([big, small], i) => (
        <div key={i} className={`rounded-2xl px-5 py-4 text-white ${tone === 'red' ? 'bg-alert' : 'bg-navy'}`}>
          <div className="text-[0.6875rem] font-bold opacity-70 tracking-widest">{String(i + 1).padStart(2, '0')}</div>
          <div className="text-2xl font-black leading-tight">{big}</div>
          {small && <div className="text-sm opacity-90 mt-0.5">{small}</div>}
        </div>
      ))}
    </div>
  )
}

// Module 4 figures follow the kind of sailing: ocean passage, cruising passage or day sail.
function LifeFig() {
  const l = life(useBoat())
  if (l === 'ocean') return <Fig w="max-w-[380px]"><WatchClock hour={4} day={1} /></Fig>
  return l === 'passage'
    ? <Poster items={[['3 on · 3 off', 'two watches through the night'], ['Everyone cooks', 'a turn each: no mother watch'], ['Sleep when you can', 'the first night is the hardest']]} />
    : <Poster items={[['Before', 'forecast · a plan ashore · dress for the water'], ['During', 'drink · eat · stay warm · watch the sky'], ['After', 'rinse · stow · tell them you’re back']]} />
}
function MobFig() {
  return useBoat() === 'dinghy'
    ? <Poster tone="red" items={[['Shout', '“MAN OVERBOARD!”, and keep looking at them'], ['Slow down', 'let the sheets fly'], ['Sail back', 'reach away, tack, come back slowly']]} />
    : <Poster tone="red" items={[['Raise the alert', '“MAN OVERBOARD!”, loud, by everyone'], ['Stop the boat', 'crash stop or heave to'], ['Locate', 'one spotter points and does nothing else']]} />
}
function ShoutFig() {
  const day = life(useBoat()) === 'day'
  return <Poster items={[['IF IN DOUBT,', ''], ['SHOUT!', day ? 'Say it early, and point.' : 'The Skipper is on call 24 hours a day.']]} />
}
function FuelFig() {
  const l = life(useBoat())
  return <Poster items={{
    ocean: [['3,500–5,000 kcal', 'burned every day offshore'], ['Up to 22 people', 'in one confined space'], ['Fresh water', 'is precious: salt water for washing up']],
    passage: [['Little and often', 'eat and drink through the night'], ['4–8 people', 'in one small space'], ['Fresh water', 'only what the tanks hold']],
    day: [['A full bottle', 'each, every time'], ['A snack', 'cold + hungry = clumsy'], ['Sun', 'hat, sunscreen, sunglasses']],
  }[l]} />
}

// Lesson 6.3: the big boats keep the fire triangle; day boats get their own figure.
function EmFig63() {
  const k = emKind(useBoat())
  if (k === 'dinghy') return <Poster tone="red" items={[['Water in the boat', 'bail, open the self-bailers'], ['Something breaks', 'make safe, then a tow'], ['Drifting away', 'stay with the boat and signal']]} />
  if (k === 'keelboat') return <Poster tone="red" items={[['Water in the boat', 'pump, bail, find the leak'], ['Something breaks', 'make safe, anchor, a tow'], ['Drifting away', 'anchor early, call for help']]} />
  return <Fig w="max-w-[500px]"><FireTriangle /></Fig>
}

function FireTriangle() {
  const pts = [[200, 30], [60, 270], [340, 270]]
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label="Fire triangle">
      <path d={`M${pts.map((p) => p.join(',')).join(' L')} Z`} fill="#FEE2E2" stroke={S.red} strokeWidth="6" strokeLinejoin="round" />
      <text style={{ fontSize: 'calc(44px * var(--tk, 1) * var(--fit, 1))' }} x="200" y="185" textAnchor="middle" >🔥</text>
      <text style={{ fontSize: 'calc(16px * var(--tk, 1) * var(--fit, 1))' }} x="200" y="20" textAnchor="middle"  fontWeight="800" fill={S.navy}>OXYGEN</text>
      <text style={{ fontSize: 'calc(16px * var(--tk, 1) * var(--fit, 1))' }} x="50" y="292" textAnchor="middle"  fontWeight="800" fill={S.navy}>FUEL</text>
      <text style={{ fontSize: 'calc(16px * var(--tk, 1) * var(--fit, 1))' }} x="350" y="292" textAnchor="middle"  fontWeight="800" fill={S.navy}>HEAT</text>
      <text style={{ fontSize: 'calc(12px * var(--tk, 1) * var(--fit, 1))' }} x="200" y="240" textAnchor="middle"  fontWeight="700" fill={S.red}>Remove any one side → the fire dies</text>
    </svg>
  )
}

export const STAGE_BASE = {
  'lang.1': [{ plate: ['named-plan'] }],
  'lang.3': [{ plate: ['sail', 'controls'] }],
  'ph.1': [{ plate: ['lift'] }],
  'ph.3': [{ plate: ['pos'] }],
  moor: [{ plate: ['alongside'], plateFirst: true }, {}, { plate: ['med'] }],
  brief: [{ plate: ['lifejacket', 'below'] }],
  'rope.coil': [{ plate: ['coiling'] }],
  '1.1': [
    { visual: <Deck highlight={['bow', 'foredeck', 'mast', 'cockpit', 'stern']} />, plate: [{ id: 'named', boats: YACHT }, { id: 'below', boats: BIG }] },
    { say: <p>Tap a name or a spot on the boat to light it up and read what it does. The deck comes in <b>four passes</b> (zones, rig & sails, hardware, safety gear), so you’re never handed 40 names at once.</p> },
    { say: <p>The Skipper calls a part, you tap it on the plan. <b>Eight calls, 60 seconds.</b> On deck there’s no time to look anything up, and that’s the point of this drill. Run it as often as you like.</p> },
  ],
  '1.2': [
    { visual: <Fig><HeelView picked="high" /></Fig>, plate: [{ id: 'clip', boats: BIG }, 'lifejacket'], plateFirst: isBig },
    { say: (b) => b === 'catamaran' ? <p>A catamaran sails nearly flat, but she still has a <b>high side</b> and a <b>low side</b>. Pick the one you’d walk along, then decide how to get past the mainsheet and traveller.</p> : <p>A heeled boat has a <b>high side</b> and a <b>low side</b>. Pick the one you’d walk along, then decide how to get past the <b>Cockpit Cautionary Zone</b> around the mainsheet and traveller.</p> },
    { say: <p>Tap the places you’d <b>clip your tether</b> to. Tap the tempting ones too: each one tells you why it’s a trap.</p> },
    {},
  ],
  '1.3': [
    { visual: <Deck highlight={['primary', 'grinder', 'halyardwinch', 'snakepit', 'camcleat']} />, plate: [{ id: 'winch', boats: YACHT }, { id: 'clutch', boats: YACHT }] },
    { say: <p>Loading a winch is always the same sequence, and <b>the order is what keeps your fingers safe</b>. Tap the steps in order. A wrong tap tells you why.</p> },
    { say: <p>A jammer holds a loaded line without a winch. Open it under load and <b>the line runs free</b>. What do you do first?</p> },
    { say: <p>A cam cleat holds a sheet without tying it off, and lets go the moment you lift the rope out. In a gust that has to be <b>instant</b>.</p> },
    { say: <p>The coffee grinder can drive either primary winch. A lever pointing <b>toward</b> a winch engages it. Set both levers so only the working winch is connected, then grind.</p> },
    { bodyIn: 'centre', plate: ['cleat-oxo'], say: () => <p><b>O-X-O</b>: a full turn, a figure of eight, a full turn. That’s all a {bt('boat')} needs on a cleat, and it can always be released under load.</p> },
  ],
  '2.2': [
    { visual: <Fig w="max-w-[400px]"><TellTaleSail ww={['stream', 'flutter', 'stream']} /></Fig>, plate: ['tell', 'car'] },
    { say: <p>Move the sheet and the car and watch the wool. Get <b>every tell tale streaming</b> on both sides to finish the three tasks.</p> },
    { say: <p>One trim scenario. Which tell tale breaks first tells you whether the sail has <b>too much twist or too little</b>.</p> },
  ],
  '2.3': [
    { visual: <Fig><Balance mode="balanced" /></Fig>, plate: ['sail-shape'] },
    { say: <p>Pick the conditions and see how the sail shape should change: <b>deep and twisted</b> for power, <b>flat</b> for pointing.</p> },
    { say: <p>The sails’ <b>centre of effort</b> against the keel’s <b>centre of lateral resistance</b> decides whether the boat wants to turn. Switch the trim and watch the seesaw.</p> },
    { say: <p>Choosing between two headsails near the crossover point.</p> },
  ],
  '3.1': [
    { bodyIn: 'centre', visual: <Deck highlight={['helm', 'tiller', 'runner', 'primary', 'mainsheet']} />, plate: ['tack'], say: <p>Tacking turns the <b>bow</b> through the wind, and every sail changes sides. Four standard calls run it, and each station (highlighted on the deck) has one job per call.</p> },
    { say: (b) => b === 'ocean' ? <p>Hear each call, then choose your action. First as the <b>working winch</b>, then on the <b>running backstays</b>. Same calls, different jobs.</p> : b === 'dinghy' ? <p>Hear each call, then choose your action on the <b>jib sheet</b>: when to hold it, when to let go and how to cross the boat.</p> : <p>Hear each call, then choose your action on the <b>working winch</b>: the {bt('headsail')} sheet you let go when the boat tacks.</p> },
    { say: (b) => <p>One question on the {b === 'ocean' ? 'running backstays' : 'working sheet'}.</p> },
    { say: (b) => <p>One question on the {b === 'ocean' ? 'running backstays' : 'working sheet'}.</p> },
    { say: <p>One question on crossing the boat as she tacks.</p> },
  ],
  '3.2': [
    { visual: <Deck highlight={['boom', 'mainsheet', 'traveller', 'runner']} />, plate: ['gybe'] },
    { say: (b) => b === 'dinghy' ? <p>Run the gybe calls on the <b>jib sheet</b>. Stay low: the boom crosses at head height.</p> : <p>Run the gybe calls from the headsail working winch. Let the sheet go <b>too early</b> and you’ll see what happens to the sails.</p> },
    { say: <p>One question on the mainsheet during a gybe.</p> },
  ],
  '3.3': [
    { bodyIn: 'centre', visual: <Deck highlight={['vang', 'mainsheet', 'boom', 'mainsail']} />, say: <p>Reefing makes the mainsail smaller when the wind builds, and you’ll do it again and again. Learn the two memory hooks: <b>VMT</b> to get the reef in, <b>TMV</b> to put the power back.</p> },
    { say: <p>Tap the cards in the order you’d put a reef in. Notice the start follows <b>V-M-T</b> and the end follows <b>T-M-V</b>.</p> },
    { say: <p>Shaking a reef out has one trap. Which end do you <b>release first</b>?</p> },
  ],
  '3.4': [
    { visual: <Deck highlight={['forestay', 'yankee', 'mainsail']} /> }, // dinghy intro (the other boats skip it)
    { visual: <Deck highlight={['forestay', 'furler', 'yankee', 'staysail', 'bowsprit']} />, tourToo: true }, // furling intro
    { visual: <Deck highlight={['forestay', 'yankee', 'staysail', 'bowsprit']} />, tourToo: true },
    { say: <p>Step through a fast headsail change, scene by scene. The aim is to keep the time with <b>no trimmed headsail</b> as short as possible.</p> },
    { say: () => <p>A furling {bt('headsail')} is reefed and put away by <b>rolling it up</b>, not by changing it. Step through rolling it in and letting it out under control.</p> },
    { say: <p><b>{B.text.spinnakerIntro}</b> of the asymmetric spinnaker: hoist, trim, broach, gybe and drop. {B.text.spinnakerSkip}</p> },
    { say: (b) => <p>One question on {is('furl', b) ? `furling the ${bt('headsail', b)}` : 'the headsail change'}.</p> },
    { say: (b) => <p>One question on {is('furl', b) ? `furling the ${bt('headsail', b)}` : 'the headsail change'}.</p> },
    { say: <p>One question on the kite in a gust.</p> },
  ],
  '4.1': [
    { visual: <LifeFig />, plate: [{ id: 'below', boats: BIG }] },
    { say: (b) => ({
      ocean: <p>Slide through the 24 hours and switch between day 1 and day 2 to see who’s <b>on deck</b>, who’s on <b>mother watch</b> and who’s <b>asleep</b>.</p>,
      passage: <p>Slide through the night to see which <b>watch</b> is on deck and which is <b>asleep</b>, from 20:00 to 08:00.</p>,
      day: <p>Put the morning of a day sail <b>in order</b>, from the forecast to casting off.</p>,
    }[life(b)]) },
    { bodyIn: 'centre', say: (b) => ({
      ocean: <p>Four things that make the first days offshore easier, and one question about when the next watch should be woken.</p>,
      passage: <p>Four things that make the first night at sea easier, and one question about being called for your watch.</p>,
      day: <p>Four things to get right before, during and after a day sail, and one question about your plan.</p>,
    }[life(b)]) },
  ],
  '4.2': [
    { visual: <ShoutFig /> },
    { say: (b) => (life(b) === 'day' ? <p>You’re crewing. For each card, decide: <b>tell the helm now</b>, or <b>sort it yourself</b>?</p> : <p>It’s night and you’re on watch. For each card, decide: <b>wake the Skipper</b> or <b>handle it on watch</b>? The answers come from typical standing orders.</p>) },
    { say: <p>One last check: what to do when you’re not sure.</p> },
  ],
  '4.3': [
    { visual: <FuelFig /> },
    { say: (b) => <p>Tap the colour you’d be happy to see. <b>Dehydration</b> creeps up {life(b) === 'day' ? 'even on a short sail' : 'at sea'} and makes seasickness and mistakes worse.</p> },
    {},
  ],
  '5.1': [
    {
      visual: <Deck overlay={<BlindSpots />} />,
      plate: ['lookout', 'collision'],
      body: () => <>
        <p>The most fundamental rule: keep a proper lookout <b>by sight and hearing</b> at all times. It’s everyone’s job. If you see or hear something, <b>report it immediately</b>, and never assume the Skipper or watch leader has seen it.</p>
        <Bullets items={[getBoatIs('catamaran') ? 'Blind spot 1: the LEEWARD BOW, hidden behind the saloon roof and the jib. From the helm station you can’t see the far side well: walk across and look.' : 'Blind spot 1: the LEEWARD BOW, hidden behind the headsail. Worst when well heeled and you sit to windward.', 'Blind spot 2: WINDWARD in strong winds. Spray and rain sting your eyes and instinct says look away.', 'Look behind as well as ahead.']} />
      </>,
    },
    { say: <p>Watch the other vessel’s compass bearing as time passes. If the <b>bearing doesn’t change</b> and the <b>distance keeps closing</b>, there is a risk of collision.</p> },
    { bodyIn: 'centre', plate: ['meet'], say: <p>Big ships show shapes by day. Two you must know: the <b>cylinder</b> and the <b>hourglass</b>.</p> },
  ],
  '5.2': [
    { visual: <Fig><RowScenario sc={ROW[0]} reveal /></Fig>, plate: ['giveway'], plateFirst: true },
    { say: <p>Eight encounters. Tap the boat that must keep clear. Check the <b>tack</b> first, then which boat is <b>to windward</b>.</p> },
    { say: <p>What the stand-on vessel does when the other boat isn’t doing her job.</p> },
  ],
  '6.1': [
    { visual: <MobFig />, plate: [{ id: 'mob', boats: BIG }, { id: 'mobsail', boats: YACHT }, 'help'], plateFirst: (b) => b !== 'dinghy' },
    { say: <p>Someone has just gone over the side. Tap the <b>first three actions</b> in order.</p> },
    { say: (b) => (b === 'dinghy' ? <p>Now sail back to them. Tap the steps <b>in order</b>, from reaching away to pulling them aboard.</p> : <p>Sort each job: <b>on deck</b> or <b>down below</b>?</p>) },
    { bodyIn: 'centre', say: (b) => (b === 'dinghy' ? <p>Capsize and falling out: three things worth knowing, and a question about your first move.</p> : <p>Three special cases worth knowing, and a question for the spotter.</p>) },
  ],
  '6.2': [
    { visual: <Fig w="max-w-[380px]"><SearchPattern kind="expanding" size={260} /></Fig> },
    { say: <p>Ditching the kite has a <b>strict order</b>. Get it wrong and the boat can run over the sail.</p> },
    { say: <p>If the casualty is lost from sight, the boat searches in a pattern. Play the <b>expanding square</b> and the <b>sector search</b>.</p> },
    { say: <p>Why does the halyard go last?</p> },
  ],
  '6.3': [
    { visual: <EmFig63 /> },
    { say: (b) => (BIG.includes(b) ? <p>Match each kind of fire to the right way to fight it.</p> : <p>Match each problem to the <b>first thing you do</b> about it.</p>) },
    { say: (b) => (BIG.includes(b) ? <p>Water is coming in fast. Put the <b>flooding actions</b> in order.</p> : <p>A safety boat has come to tow you in. Put the steps <b>in order</b>.</p>) },
    { bodyIn: 'centre', say: (b) => (b === 'catamaran' ? <p>Survival priorities, helicopter rescue, and what to do if a <b>catamaran capsizes</b>.</p> : BIG.includes(b) ? <p>Survival priorities, helicopter rescue, and the <b>golden rule of abandonment</b>.</p> : <p>Three things to know before you go out, and two questions on <b>staying with the boat</b> and <b>cold water</b>.</p>) },
  ],
}

// Attach the walkthroughs to each lesson's first (figure) step.
export const STAGE = Object.fromEntries(Object.entries(STAGE_BASE).map(([id, steps]) => [id, TOUR[id] ? steps.map((x, i) => (i === 0 || x.tourToo ? { ...x, tour: TOUR[id] } : x)) : steps]))
