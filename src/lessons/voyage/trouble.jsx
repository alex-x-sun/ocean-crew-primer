import { scenes } from './lazyScenes.js'
const lookout = scenes(() => import('./scenes/lookout.jsx'))
const rules = scenes(() => import('./scenes/rules.jsx'))
const mob = scenes(() => import('./scenes/mob.jsx'))
const em = scenes(() => import('./scenes/emergency.jsx'))
import { has } from '../../boats.js'

// Part 3 of the day sail: other vessels, and the day something goes wrong.

export const lessons = [
  {
    id: 'lookout', title: 'Keeping a Look-out', minutes: 5,
    steps: [
      { kind: 'do', title: 'The ship behind the sail', scene: lookout.BlindSpot, say: <>
        <p>The first rule of the road is to <b>keep a proper look-out</b>, by sight and by hearing, all the time. It is everybody’s job on deck, not just the helm’s.</p>
        <p>A sailing boat has two blind spots: <b>to leeward, under the headsail</b>, and <b>to windward in rain and spray</b>, when nobody wants to face it.</p>
        <p>See or hear something? Say it. Never assume the skipper has seen it.</p>
      </> },
      { kind: 'do', title: 'Is she going to hit us?', scene: lookout.SteadyBearing, say: <>
        <p>You cannot judge a collision from how a ship looks. You judge it from her <b>bearing</b>: the direction she is in from you.</p>
        <p>Line her up with something on your own boat, a stanchion or a shroud, and watch. If she slides forward or back along the rail, she will pass. If she stays put and just gets bigger: <b>steady bearing, risk of collision</b>.</p>
        <p>And if you are not sure, the rule says to assume the risk is there.</p>
      </> },
    ],
  },
  {
    id: 'rules', title: 'Who Gives Way', minutes: 8,
    steps: [
      { kind: 'do', title: 'Port gives way to starboard', scene: rules.PortStarboard, say: <>
        <p>Two sailing boats meeting, with the wind on <b>different sides</b>: the one with the wind on her <b>port</b> side keeps out of the way.</p>
        <p>You are on port tack and a boat is coming on starboard. You have the wheel.</p>
      </> },
      { kind: 'do', title: 'Windward gives way to leeward', scene: rules.WindwardLeeward, say: <>
        <p>Both boats with the wind on the <b>same side</b>: the <b>windward</b> boat keeps out of the way of the leeward one.</p>
        <p>And if you are on port tack and cannot tell which tack a boat to windward is on: keep clear.</p>
        <p>Which side is windward? The side opposite the boom.</p>
      </> },
      { kind: 'look', title: 'Give way early, stand on steadily', scene: rules.GiveWayStandOn, say: <>
        <p>Every meeting has two roles, and both have a duty.</p>
        <p>The <b>give-way</b> boat acts <b>early and substantially</b>: one big, obvious change that the other boat cannot misread.</p>
        <p>The <b>stand-on</b> boat <b>keeps her course and speed</b>, so the other can plan round her. She acts only when it is clear the other boat is not doing her part.</p>
      </> },
      { kind: 'do', title: 'Who you will meet', scene: rules.WhoYouMeet, say: <>
        <p><b>Merchant ships.</b> Under power, so in open water they keep clear of sail. But never get in a big ship’s way in a narrow channel, or one showing a <b>cylinder</b> (held to the deep water by her draught). Her view is poor and her bridge may be nearly empty. Keep well clear, early.</p>
        <p><b>Fishing boats.</b> Nets and gear all round them. An <b>hourglass</b>, two cones point to point, means fishing. Wide berth.</p>
        <p><b>Motor boats.</b> Small can be very fast.</p>
        <p><b>Other yachts.</b> Not every skipper is experienced.</p>
      </> },
    ],
  },
  {
    id: 'mob', title: 'Man Overboard', minutes: 9,
    steps: [
      { kind: 'do', title: 'The first ten seconds', scene: mob.MobFirst, say: <>
        <p>The worst thing that happens on a boat. Staying attached is the real answer; this is for the day it fails.</p>
        <p><b>Raise the alarm. Stop the boat. Keep them in sight.</b></p>
        <ul>
          <li>Everyone shouts <b>“MAN OVERBOARD!”</b></li>
          <li>One person <b>points</b> and never looks away.</li>
          <li>Throw the <b>lifebuoy</b>.</li>
          <li>Press <b>MOB</b> on the GPS.</li>
          <li>Stop the boat, start the engine, {has('furler') ? 'furl' : 'drop'} the headsail.</li>
        </ul>
        <p>Watch the distance. That is why it has to be fast.</p>
      </> },
      { kind: 'do', title: 'Back for them, under engine', scene: mob.MobEngine, say: () => <>
        <p>Recovery is normally under engine: it is the quickest way back.</p>
        <ol>
          <li>Into the wind, headsail away, main centred.</li>
          <li><b>Check no lines are near the propeller</b>, then start the engine.</li>
          <li>Motor <b>downwind</b> of the casualty, keeping well clear.</li>
          <li>Turn and come back slowly <b>into the wind</b>.</li>
          <li>{has('swimplatform') ? 'Swim platform down. Pick them up there, engine in neutral.' : 'Pick them up amidships on the leeward side, engine in neutral.'}</li>
        </ol>
      </> },
      { kind: 'do', title: 'Back for them, under sail', scene: mob.MobSail, say: <>
        <p>No engine? The same thing can be done with the mainsail alone.</p>
        <ol>
          <li>Crash stop: tack, headsail away.</li>
          <li>Sail off across the wind on a beam reach.</li>
          <li>Tack, and bear away to get downwind of them.</li>
          <li>Come back on a <b>close reach</b>: pull the main in and she goes, let it out and she stops.</li>
        </ol>
        <p>That last leg is the trick: the mainsheet becomes your throttle.</p>
      </> },
      { kind: 'do', title: 'If it is you', scene: mob.MobYou, say: <>
        <p>If you are the one in the water, your job is to stay alive and be found.</p>
        <ul>
          <li>Make sure they know: <b>whistle</b>.</li>
          <li><b>Inflate</b> your life jacket. Light on.</li>
          <li>Cuffs and seals shut, hood up.</li>
          <li><b>HELP</b> position: knees up, legs together, arms in. Keep still.</li>
          <li>Back to the waves.</li>
          <li><b>Do not swim after the boat.</b> Let it come to you.</li>
        </ul>
        <p><b>Don’t panic.</b></p>
      </> },
      { kind: 'look', title: 'Over the side, still clipped on', scene: mob.MobTethered, say: <>
        <p>Someone who goes over while clipped on is still with the boat, but being dragged through the water, and that can drown them quickly.</p>
        <ul>
          <li>Shout, and <b>stop the boat</b> at once.</li>
          <li>Get their <b>head out of the water</b>.</li>
          <li>Clip a spare halyard to their tether and winch them out.</li>
          <li>Back aboard: airway, breathing, circulation. Watch them for 24 hours for shock, secondary drowning and cold.</li>
        </ul>
      </> },
    ],
  },
  {
    id: 'emergency', title: 'Fire, Flood, Liferaft', minutes: 7,
    steps: [
      { kind: 'do', title: 'Fire', scene: em.Fire, say: <>
        <p>Fire needs three things: <b>fuel, oxygen and heat</b>. Take any one away and it goes out.</p>
        <ul>
          <li>Raise the alarm: everyone must know.</li>
          <li>Shut off the <b>gas</b> and the <b>fuel</b>. Stop the engine if it is in the engine space.</li>
          <li>Close off its air.</li>
          <li>Extinguisher at the <b>base</b> of the fire. Blanket for a pan, or a person.</li>
          <li>Call for help; get the liferaft ready.</li>
        </ul>
        <p>Most fires are prevented at the stove: gas off at the stopcock as well as the cooker, every time.</p>
      </> },
      { kind: 'do', title: 'Water coming in', scene: em.Flood, say: <>
        <p>Usually a failed fitting below the waterline (a <b>seacock</b>), sometimes a hole from hitting something. Checking the bilges often is how you catch it early.</p>
        <ul>
          <li><b>Pump</b> straight away.</li>
          <li><b>Find</b> where it is coming from.</li>
          <li><b>Stop</b> it: close the seacock, or drive in a wooden bung.</li>
          <li>Raise the alarm; get the liferaft ready.</li>
          <li>Turn the boat to ease her motion, if you can.</li>
        </ul>
      </> },
      { kind: 'do', title: 'The liferaft', scene: em.Liferaft, say: <>
        <p>The boat is your best liferaft. You leave her only on the skipper’s word, and only if she is sinking or burning beyond control.</p>
        <ul>
          <li>On deck in life jackets and warm clothes.</li>
          <li>Distress call by every means.</li>
          <li>Grab bags: water, food, flares, handheld radio, papers, medication.</li>
          <li><b>Check the painter is made fast</b>, then launch to <b>leeward</b>.</li>
          <li>Strongest in first to help the rest. Stay dry if you can.</li>
          <li>Cut the painter last.</li>
        </ul>
      </> },
    ],
  },
]
