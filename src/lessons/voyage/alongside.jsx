import { scenes } from './lazyScenes.js'
import { bt, Bt, has, is } from '../../boats.js'
const aboard = scenes(() => import('./scenes/aboard.jsx'))
const kit = scenes(() => import('./scenes/kit.jsx'))
const lines = scenes(() => import('./scenes/lines.jsx'))
const hw = scenes(() => import('./scenes/hardware.jsx'))
const castoff = scenes(() => import('./scenes/castoff.jsx'))

// Part 1 of the day sail: alongside, before the lines come off.
// Copy for the note card lives here; what happens on the boat is in scenes/ (loaded when first shown).

/** One line per deck part, shown on its tag when it is tapped (scenes/aboard.jsx). A function gets the boat id. */
export const PART_NOTES = {
  bow: ['Bow', 'The front. Anything towards it is “forward”.'],
  stern: ['Stern', 'The back. Anything towards it is “aft”.'],
  hull: ['Hull', 'The body of the boat. The part above the water is the topsides.'],
  foredeck: ['Foredeck', 'The deck in front of the mast. Headsail work happens here.'],
  cockpit: ['Cockpit', 'Where the boat is steered and the sails are trimmed. The safest place on deck.'],
  companionway: ['Companionway', 'The way down below. Clip on before you come up through it.'],
  wheel: ['Wheel', 'Steers the boat. Whoever holds it is “the helm”.'],
  tiller: ['Tiller', 'Steers the boat. Push it away from the way you want the bow to go.'],
  pulpit: ['Pulpit', 'The steel rail round the bow.'],
  pushpit: ['Pushpit', 'The steel rail round the stern. The lifebuoy lives on it.'],
  guardwires: ['Guard wires', 'The wires round the deck edge. They mark the edge; they are not for holding your weight.'],
  stanchions: ['Stanchions', 'The posts that carry the guard wires.'],
  hatch_fore: ['Forehatch', 'Hatch over the forecabin. Shut before we sail.'],
  sprayhood: ['Sprayhood', 'Canvas hood over the companionway. Hold its frame, never the cloth.'],
  swim_platform: ['Swim platform', 'Folds down at the stern. Also the way back aboard from the water.'],
  cleat_bow_p: ['Cleat', 'Mooring lines are made fast here. There is one at each corner and one amidships.'],
  winch_primary_s: ['Winch', 'A drum that gives you the strength to pull a loaded line. More on these soon.'],
  liferaft: ['Liferaft', 'In its canister, ready to launch. Know where it is.'],
  lifebuoy: ['Lifebuoy', 'Thrown at once to anyone in the water.'],
  jackstay_p: ['Jackstay', 'A webbing line along each side deck. Your tether clips to it.'],
  jackstay_s: ['Jackstay', 'A webbing line along each side deck. Your tether clips to it.'],
  anchor: ['Anchor', 'On the bow roller, ready to let go.'],
}
export const RIG_NOTES = {
  mast: ['Mast', () => bt('mast')],
  masthead: ['Masthead', 'The top. The wind indicator up there shows where the wind is coming from.'],
  boom: ['Boom', 'Holds the foot of the mainsail. It swings across the cockpit: always know where it is.'],
  spreaders: ['Spreaders', 'Struts that push the shrouds out so they can hold the mast up.'],
  shrouds: ['Shrouds', 'Wires that hold the mast up from each side.'],
  forestay: ['Forestay', () => `Wire from the mast to the bow. The ${bt('headsail')} sets on it.`],
  backstay: ['Backstay', 'Wire from the masthead to the stern.'],
  mainsail: ['Mainsail', 'The big sail behind the mast, set on the mast and the boom.'],
  headsail: [() => Bt('headsail'), 'The sail in front of the mast. Also called a headsail or jib.'],
  innerforestay: ['Inner forestay', 'A second stay behind the forestay. The staysail sets on it.'],
  runner_p: ['Running backstay', 'Holds the mast against the staysail’s pull. The windward one is always on.'],
  bowsprit: ['Bowsprit', 'A spar out over the bow for the downwind sails.'],
  keel: ['Keel', 'A heavy fin under the boat. It keeps her upright and stops her sliding sideways.'],
  rudder: ['Rudder', 'The fin that steers. It only works when water is flowing past it.'],
}
/** One line per control line (scenes/lines.jsx). */
export const LINE_NOTES = {
  main_halyard: ['Main halyard', 'Hoists the mainsail, and tensions its luff.'],
  jib_halyard: [() => `${Bt('headsail')} halyard`, 'Pulls the headsail up and tensions its luff. More tension moves the draught forward.'],
  furling_line: ['Furling line', () => `Rolls the ${bt('headsail')} up round the forestay. Ease it, and the sheet pulls the sail out.`],
  mainsheet: ['Mainsheet', 'Lets the boom out and pulls it in: the angle of the mainsail. Big loads: three turns on the winch, always.'],
  jibsheet: [() => Bt('headsailSheet'), 'Pulls the headsail in and lets it out. In to sail closer to the wind, eased as she bears away.'],
  traveller: ['Traveller', 'Slides the mainsheet’s lower end across the boat. Jam both its lines before taking anything off a winch.'],
  vang: ['Vang (kicker)', 'Pulls the boom down. Controls twist when the wind is aft. Let it off before any manoeuvre that lifts the boom.'],
  cunningham: ['Cunningham', 'Tightens the mainsail’s luff from below, like more halyard.'],
  outhaul: ['Outhaul', 'Pulls the clew along the boom: flatter sail when tight.'],
  car: ['Headsail car', 'Where the sheet turns on the deck. Forward tightens the leech, aft tightens the foot.'],
  leech_line: ['Leech line', 'A thin line in the back edge of a sail. A little tension stops the leech fluttering.'],
}
export const SAIL_NOTES = {
  head: ['Head', 'The top corner. The halyard goes here.'],
  tack: ['Tack', 'The front bottom corner.'],
  clew: ['Clew', 'The back corner. The sheets (or the outhaul, on the main) go here.'],
  luff: ['Luff', 'The front edge. When a sail “luffs”, this is where it starts to shake.'],
  leech: ['Leech', 'The back edge.'],
  foot: ['Foot', 'The bottom edge.'],
}
export const MOORING_NOTES = {
  bow_line: ['Bow line', 'Holds the bow in to the pontoon.'],
  stern_line: ['Stern line', 'Holds the stern in.'],
  bow_spring: ['Bow spring', 'Runs aft from the bow. Stops her moving forward.'],
  stern_spring: ['Stern spring', 'Runs forward from the stern. Stops her moving back.'],
  fenders: ['Fenders', 'At least four between the hull and the pontoon. More on the other side if someone may raft up.'],
}

const helm = () => (has('tiller') ? 'tiller' : 'wheel')

export const lessons = [
  {
    id: 'aboard', title: 'Welcome Aboard', minutes: 6,
    steps: [
      { kind: 'look', title: 'Your boat for the day', scene: aboard.Arrive, say: () => <>
        <p>Morning. This is the boat, and today you are crew: we will take her out, sail her, and bring her home.</p>
        <p>Nothing here is a test. Touch things. If you get something wrong, the boat will show you what happens, and that is the lesson.</p>
        <p>Have a walk round her first.</p>
      </> },
      { kind: 'do', title: 'Walk round her', scene: aboard.NameParts, say: <>
        <p>On deck nobody says “that thing at the front”. Every part has one name, the same on every boat, so an order shouted in the dark means one thing.</p>
        <p>Tap the glowing points to hear each name. You do not have to remember them all today: you will hear them a hundred times.</p>
      </> },
      { kind: 'do', title: 'Port and starboard', scene: aboard.PortStarboard, say: <>
        <p>“Left” changes when you turn round. So a boat has her own sides: <b>port</b> is her left and <b>starboard</b> her right, as you face the bow. Turn round, and port is still port.</p>
        <p>The wind gives two more: the <b>windward</b> side is the one the wind reaches first, the <b>leeward</b> (say “loo-ard”) side is the sheltered one. Those two swap whenever the wind changes sides.</p>
      </> },
      { kind: 'do', title: 'The rig', scene: aboard.NameRig, say: <>
        <p>The mast is held up by wires on every side: forestay ahead, backstay behind, shrouds to each side. Together they are the <b>standing rigging</b>: it stands still.</p>
        <p>Tap the sails too. They are stowed now; touch one and it goes up.</p>
      </> },
      { kind: 'do', title: 'Under the water', scene: aboard.UnderWater, say: () => <>
        <p>Half the boat is out of sight. Look through the sea and there is the <b>keel</b>, a heavy fin that keeps her upright, and the <b>rudder</b> that steers her.</p>
        <p>Turn the {helm()} and watch the rudder. {has('tiller') ? 'A tiller works backwards: push it to port and the bow goes to starboard.' : 'A wheel works like a car: turn it the way you want to go.'} It only steers when water is moving past it.</p>
      </> },
    ],
  },
  {
    id: 'kit', title: 'Kit Up', minutes: 5,
    steps: [
      { kind: 'do', title: 'Life jacket on', scene: kit.LifeJacket, say: <>
        <p>This life jacket is yours for the trip. It has a harness built in, and it is <b>worn at all times on deck</b>.</p>
        <p>Adjust it every time you put it on: the waist belt is right when your <b>fist</b> just fits between the strap and your chest. Then the <b>crotch strap</b>, always: without it the jacket floats up over your head and leaves you underneath.</p>
        <p>When a crew mate has just put theirs on, check it for them. They will check yours.</p>
      </> },
      { kind: 'do', title: 'Pull the toggle', scene: kit.Inflate, say: <>
        <p>It inflates from a small gas bottle: by itself when it gets wet, or when you <b>pull the toggle</b>. If neither works, blow into the tube.</p>
        <p>Inflated, it turns you face up and holds you there, even if you are out cold. It works for swimmers and non-swimmers alike.</p>
        <p>Go on, pull it.</p>
      </> },
      { kind: 'do', title: 'Clip on', scene: kit.ClipOn, say: <>
        <p>People have gone overboard wearing a harness they never clipped on. The clip is the easy part: use it. Always at night, on the foredeck, and in heavy weather.</p>
        <p>The hook goes on the <b>jackstays</b> along the side decks, or the <b>fixed eyes</b> made for it. The windward side, so a slip lands you in the boat.</p>
        <p>Try it on other things too and see why not.</p>
      </> },
      { kind: 'look', title: 'One hand for you', scene: kit.OneHand, say: <>
        <p>The habits that keep sailors aboard are small ones:</p>
        <ul>
          <li>Move along the <b>high side</b>.</li>
          <li><b>One hand for you, one for the boat.</b></li>
          <li>Sit upwind of sails and rigging.</li>
          <li>Knife on you; torch on you at night.</li>
          <li>Never run, on board or on the pontoon.</li>
          <li>See a job, do it. Do a job, do it properly.</li>
        </ul>
      </> },
    ],
  },
  {
    id: 'lines', title: 'Lines and Sails', minutes: 5,
    steps: [
      { kind: 'do', title: 'Every line has one job', scene: lines.SailControls, say: <>
        <p>There are no “ropes” on a boat. Each one is a <b>line</b> with a name and one job, and they come in three kinds:</p>
        <ul>
          <li><b>Halyards</b> hoist a sail.</li>
          <li><b>Sheets</b> pull it in and let it out.</li>
          <li>The rest change its <b>shape</b>: vang, traveller, cunningham, the headsail car.</li>
        </ul>
        <p>Pick one. Its whole run lights up; move it and see what it does.</p>
      </> },
      { kind: 'do', title: 'Corners and edges', scene: lines.SailParts, say: <>
        <p>A sail has three corners and three edges, and trimmers talk about them all day: “the luff is lifting”, “more leech tension”.</p>
        <p><b>Head</b> at the top, <b>tack</b> at the front, <b>clew</b> at the back. <b>Luff</b> is the front edge, <b>leech</b> the back, <b>foot</b> the bottom.</p>
        <p>Sails are our engine. They are never trodden on, never left to flog, never sheeted in before they are fully up, never left rubbing on the rigging.</p>
      </> },
    ],
  },
  {
    id: 'hardware', title: 'Winch, Clutch, Cleat', minutes: 8,
    steps: [
      { kind: 'do', title: 'Load a winch', scene: hw.WinchLoad, say: <>
        <p><b>Clockwise</b>, always. <b>Three turns</b> before you take any load: fewer, and the line slips through your hands.</p>
        <p>Pull in what you can by hand. When it goes hard, add a turn and lead the line into the <b>self-tailer</b> on top.</p>
        <p>A sheet in a breeze pulls harder than you can. The winch holds that load on friction: the turns of line round the drum.</p>
      </> },
      { kind: 'do', title: 'Grind, then make it safe', scene: hw.WinchGrind, say: <>
        <p>Handle in the top, and wind. Most winches have <b>two gears</b>: when it gets hard, wind the other way.</p>
        <p>When you have finished: <b>handle out</b> and back in its pocket, never left on the winch or the deck. Then one more turn over the top, the <b>safety turn</b>, so a stray foot cannot kick the line out of the self-tailer.</p>
      </> },
      { kind: 'do', title: 'Ease, and let go', scene: hw.WinchEase, say: <>
        <p>Letting out is where hands get hurt: the line is loaded.</p>
        <p><b>To ease a little:</b> line out of the self-tailer but kept tight, the flat of your left hand pressed on the turns, and feed it out with the other.</p>
        <p><b>To let it go:</b> ease the pressure first, then lift the line straight up and flick the turns off the top, all but the last.</p>
        <p>The line you are pulling has two ends. Keep an eye on the other one.</p>
      </> },
      { kind: 'do', title: 'The clutch', scene: hw.Clutch, say: <>
        <p>A clutch (or jammer) grips a loaded line, so the winch is free for another job.</p>
        <p>To open one under load: <b>winch the line tight first</b>, so the winch has the load and not the clutch. Then the lever lifts easily. To close it, push the lever down while the line is under control.</p>
        <p>Makes differ a little; your skipper will show you the ones on board.</p>
      </> },
      { kind: 'do', title: 'The cleat: O-X-O', scene: hw.CleatOXO, say: <>
        <p>A full turn round the cleat, a figure of eight, one more full turn: <b>O-X-O</b>. That holds the boat and it never jams. Extra turns add nothing.</p>
        <p>Mooring lines are made fast on cleats, and a heavy boat needs them made fast properly.</p>
      </> },
    ],
  },
  {
    id: 'castoff', title: 'Casting Off', minutes: 6,
    steps: [
      { kind: 'do', title: 'Four lines, four fenders', scene: castoff.MooringLines, say: <>
        <p>Alongside, a boat is always held by at least four lines: a <b>bow line</b>, a <b>stern line</b> and two <b>springs</b>. At least four <b>fenders</b> sit between her and the pontoon.</p>
        <p>Each line stops one movement. Tap one and it lets go for a moment: watch what the boat does without it.</p>
      </> },
      { kind: 'do', title: 'Let go', scene: castoff.CastOff, say: <>
        <p>Let a line go <b>only when you are told</b>, bring <b>all</b> of it aboard so nothing trails near the propeller, and say “Bow line clear!” so the helm knows.</p>
        <p>The engine is running. The skipper says which lines come off and when; your job is the one you are standing next to.</p>
        <p>Once we are out: fenders in, lines coiled and put away.</p>
      </> },
      { kind: 'do', title: 'Sails up', scene: castoff.HoistSails, say: () => <>
        <p>We turn <b>head to wind</b> to hoist the main: pointing straight into the wind the sail goes up empty and easy.</p>
        <p>Then we turn away from the wind, the main fills, and the {bt('headsail')} {is('furl') ? 'is unrolled' : 'goes up'}. A sail is never sheeted in until it is all the way up.</p>
        <p>Engine off. This is the moment.</p>
      </> },
    ],
  },
]
