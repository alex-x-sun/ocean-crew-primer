import { scenes } from './lazyScenes.js'
import { bt, is } from '../../boats.js'
const wind = scenes(() => import('./scenes/wind.jsx'))
const points = scenes(() => import('./scenes/points.jsx'))
const keel = scenes(() => import('./scenes/keel.jsx'))
const trim = scenes(() => import('./scenes/trim.jsx'))
const deck = scenes(() => import('./scenes/deck.jsx'))
const tack = scenes(() => import('./scenes/tack.jsx'))
const gybe = scenes(() => import('./scenes/gybe.jsx'))

// Part 2 of the day sail: out at sea, under sail.

export const lessons = [
  {
    id: 'wind', title: 'Wind in the Sails', minutes: 5,
    steps: [
      { kind: 'do', title: 'Where is the wind?', scene: wind.FindWind, say: <>
        <p>Everything on a sailing boat is said relative to the wind, so the first habit is knowing where it is. Look at the ripples on the water, the indicator at the masthead, the feel of it on your face.</p>
        <p>The side it reaches first is <b>windward</b>, the high side. The other is <b>leeward</b>, the low side, with the boom over it.</p>
        <p>Drag the wind round and watch the whole boat answer.</p>
      </> },
      { kind: 'do', title: 'Pushed, or pulled', scene: wind.SailWing, say: <>
        <p>With the wind behind, a sail is simply pushed. Upwind it works like an aircraft wing: air bends round the curve, speeds up over the outside, and <b>faster air means lower pressure</b>. The difference in pressure is <b>lift</b>.</p>
        <p>Lift pulls partly forward and partly sideways. Sheeted hard in, most of it is sideways; eased, more of it drives the boat. The keel deals with the sideways part.</p>
        <p>Work the sheet and find where the lift is longest.</p>
      </> },
    ],
  },
  {
    id: 'points', title: 'Points of Sail', minutes: 6,
    steps: [
      { kind: 'do', title: 'Steer round the wind', scene: points.SteerRound, say: <>
        <p>A boat can sail in any direction except straight at the wind. Each direction has a name, a <b>point of sail</b>, and each wants the sails set differently: hauled in close to the wind, eased further and further as you turn away from it.</p>
        <p>You have the helm. Take her right round; the sails will look after themselves this time.</p>
      </> },
      { kind: 'do', title: 'The no-go zone', scene: points.NoGo, say: <>
        <p>Within about <b>40°</b> either side of the wind the sails cannot fill: they just shake. Point there and the boat stops. Sailors call it being <b>in irons</b>.</p>
        <p>To get somewhere that lies upwind you zig-zag: close-hauled one way, then <b>tack</b> and close-hauled the other. That is <b>beating</b>.</p>
      </> },
      { kind: 'do', title: 'Which tack are we on?', scene: points.TackNames, say: <>
        <p>Wind over the port side: <b>port tack</b>. Wind over the starboard side: <b>starboard tack</b>. Quick way to tell: the boom is on the other side.</p>
        <p>Turning the bow towards the wind is <b>heading up</b>. Turning it away is <b>bearing away</b>.</p>
        <p>It matters later: who gives way to whom depends on which tack each boat is on.</p>
      </> },
    ],
  },
  {
    id: 'keel', title: 'Keel and Heel', minutes: 5,
    steps: [
      { kind: 'do', title: 'The wing under the boat', scene: keel.KeelWing, say: <>
        <p>Upwind, most of the sail’s force is <b>sideways</b>. What stops the boat being blown sideways is the keel: a second wing, working in water, lifting the other way.</p>
        <p>What is left over drives her forward, with a little sideways slip called <b>leeway</b>. Take the keel away and see how much it was doing.</p>
        <p>A keel needs flow. Going slowly, it grips less.</p>
      </> },
      { kind: 'do', title: 'Stand her up', scene: keel.HeelControl, say: <>
        <p>The wind pushes high up in the sails; the keel’s weight hangs low. So she leans, or <b>heels</b>, until the two balance. Some heel is normal and safe.</p>
        <p>Too much and she slows down and fights the helm. Two cures: <b>ease the mainsheet</b>, which works at once, or <b>reef</b>: make the sail smaller and lower.</p>
        <p>Turn the wind up and try both.</p>
      </> },
    ],
  },
  {
    id: 'trim', title: 'Trim', minutes: 8,
    steps: [
      { kind: 'do', title: 'If in doubt, let it out', scene: trim.TrimSheet, say: <>
        <p>Two rules cover most of sail trim:</p>
        <ul><li><b>If in doubt, let it out.</b></li><li><b>A flappy sail is an unhappy sail.</b></li></ul>
        <p>A sail pulled in too hard looks tidy but mostly heels the boat. A sail let out too far flaps. It works best <b>just before it starts to flap</b>: ease until the luff trembles, then pull in until it stops.</p>
        <p>The sheet is in your hands.</p>
      </> },
      { kind: 'do', title: 'Read the tell tales', scene: trim.TellTales, say: () => <>
        <p>Tell tales are strips of wool on the sail. They show the air on both sides. Both streaming straight back: the flow is good.</p>
        <ul>
          <li><b>Windward</b> one lifting: <b>sheet in</b>, or bear away.</li>
          <li><b>Leeward</b> one hanging: <b>ease</b>, or head up.</li>
        </ul>
        <p>Close-hauled, the helm steers by them: leeward ones straight aft, windward ones just lifting. They only work with the wind on or forward of the beam.</p>
      </> },
      { kind: 'do', title: 'The car and twist', scene: trim.CarTwist, say: <>
        <p>The top of a sail meets slightly different wind from the bottom, so it should open a little towards the top: that is <b>twist</b>. On the headsail the <b>car</b> sets it. Forward pulls down on the leech (less twist, fuller foot); aft pulls along the foot (flatter below, more twist).</p>
        <p>Start with the sheet aimed at the middle of the luff. Then head up a touch: <b>top</b> tell tale breaks first, car <b>forward</b>. <b>Bottom</b> first, car <b>aft</b>. All together: right.</p>
      </> },
      { kind: 'do', title: 'The mainsail’s ribbons', scene: trim.MainLeech, say: <>
        <p>The mainsail’s tell tales are on its back edge, the leech. Ease the main until they all fly, then bring it in until the <b>top one flies about half the time</b>.</p>
        <p>Three lines share the job: the <b>sheet</b> sets the angle, and with the <b>traveller</b> (upwind) and the <b>vang</b> (off the wind) controls how much the top of the sail twists open.</p>
      </> },
    ],
  },
  {
    id: 'deck', title: 'Moving About', minutes: 5,
    steps: [
      { kind: 'do', title: 'Take the high side', scene: deck.HighSide, say: <>
        <p>Under sail the deck is a slope, and it moves. To go anywhere, go along the <b>high, windward side</b>, low and unhurried, with <b>one hand for you and one for the boat</b>.</p>
        <p>You need to get to the mast. Pick your way.</p>
      </> },
      { kind: 'do', title: 'Mind the boom', scene: deck.BoomZone, say: <>
        <p>The boom and the mainsheet are the two things on deck that can move fast without warning. In a tack or a gybe they cross the whole cockpit.</p>
        <p>So in any manoeuvre: be in the cockpit, sit low, and know which way the boom is going. Seat the crew, then see who is clear.</p>
      </> },
      { kind: 'do', title: 'Going forward, clipped on', scene: deck.GoForward, say: <>
        <p><b>Clip on before you come out of the companionway</b>, and do not unclip until you are back inside it.</p>
        <p>Your tether has two hooks so that you are never attached to nothing: clip the next one <b>before</b> you undo the last. Clip to windward, and think about where you would end up at the end of that tether.</p>
        <p>Tug it, every time.</p>
      </> },
    ],
  },
  {
    id: 'tack', title: 'Tacking', minutes: 8,
    steps: [
      { kind: 'look', title: 'Through the wind', scene: tack.TackWatch, say: <>
        <p>To <b>tack</b>, the bow turns through the wind and the sails change sides. The mainsail crosses by itself. The headsail has to be let go on one side and pulled in on the other.</p>
        <p>Three calls run it:</p>
        <ul>
          <li><b>“Ready about?”</b> A real question. If you are ready: “Yes!”</li>
          <li><b>“Helm’s a-lee”</b> The helm starts the turn.</li>
          <li><b>“Lee-ho”</b> She is through the wind.</li>
        </ul>
        <p>Watch one first.</p>
      </> },
      { kind: 'do', title: 'Your winch, three calls', scene: tack.TackTrimmer, say: () => <>
        <p>You are on the {bt('headsail')} sheets.</p>
        <ul>
          <li><b>“Ready about?”</b> Working sheet flaked and clear to run. <b>Do not take the safety turn off.</b> Three turns on the lazy winch, slack pulled in, handle ready but not on.</li>
          <li><b>“Helm’s a-lee”</b> Safety turn off. Sheet stays in the self-tailer.</li>
          <li><b>“Lee-ho”</b> Spin the turns off, all but the last, and <b>let go</b>. Pull in on the new side, into the self-tailer, and grind until she is trimmed.</li>
        </ul>
        <p>Then tidy the lines. The helm will not wait for you; nor will a real one.</p>
      </> },
      { kind: 'do', title: 'The other two stations', scene: tack.TackStations, say: <>
        <p><b>At the helm:</b> on “Ready about?” keep going. Before you turn, look out to windward at right angles to the boat: that is about where the bow will end up. Turn steadily, and start to straighten up before you think you need to.</p>
        <p><b>On the mainsheet:</b> take up the slack in both traveller lines and jam them. Through the turn, pull in any slack so the sheet cannot catch on anything or anyone. Trim once she has settled.</p>
      </> },
    ],
  },
  {
    id: 'gybe', title: 'Gybing', minutes: 7,
    steps: [
      { kind: 'look', title: 'Stern through the wind', scene: gybe.GybeWatch, say: <>
        <p>A <b>gybe</b> is the other way to change tack: the <b>stern</b> goes through the wind. The sails stay full the whole way, so the mainsail will come across with a bang unless somebody controls it.</p>
        <p>Four calls:</p>
        <ul>
          <li><b>“Stand by to gybe”</b> Get to your station.</li>
          <li><b>“Ready to gybe?”</b> “Yes”, or “No!” with an arm in the air.</li>
          <li><b>“Helm to weather”</b> The turn begins.</li>
          <li><b>“Gybe-ho”</b> The stern is through the wind.</li>
        </ul>
      </> },
      { kind: 'do', title: 'On the mainsheet', scene: gybe.GybeMain, say: <>
        <p>The mainsheet is the job that makes a gybe safe.</p>
        <p>On “Ready to gybe?” haul the main in, by hand and then on the winch, until the <b>boom is in the centre of the boat</b>. Jam both traveller lines. <b>Only then</b> answer “Yes”.</p>
        <p>On “Gybe-ho” the boom comes across a short way: ease the sheet out smoothly on the new side. If the boom moves before the call, ease anyway.</p>
      </> },
      { kind: 'do', title: 'The headsail in a gybe', scene: gybe.GybeJib, say: () => <>
        <p>Same winches, same moves as a tack, with one difference that matters: <b>hold the old sheet until “Gybe-ho”</b>.</p>
        <p>Let it go early and the {bt('headsail')} blows forward and wraps round the front of the forestay. Getting it back is slow, hard work and can tear the sail.</p>
        <p>After every tack and every gybe: tidy the lines.</p>
      </> },
    ],
  },
]
