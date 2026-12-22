// Go Sailing: campaign order and the script for the 13 new voyages.
// Pure data, no engine calls. Field names follow the existing QUESTS objects
// (id, title, kind, chartIcon, requires, blurb, goal.title, goal.doneText, checks label/off, reward).
// New fields: chapter, level, introduces, cargo, opening, beats, log.
// `beats[].when` is plain language for whoever wires the trigger; `once` lines are said one time only.
// Level ids are provisional until the control-levels work confirms them.

export const LEVELS = ['helm', 'trim', 'reef', 'foredeck']

export const CHAPTERS = [
  { id: 'spring', level: 'helm', title: 'Spring: the wheel',
    handover: [{ who: 'Skipper', text: 'I have the sheets, Finn has the jib. You have the wheel. That is plenty.' }] },
  { id: 'summer', level: 'trim', title: 'Summer: the mainsheet',
    handover: [{ who: 'Skipper', text: 'I am putting the kettle on. She is yours to trim.' }] },
  { id: 'autumn', level: 'reef', title: 'Autumn: how much sail',
    handover: [
      { who: 'Skipper', text: 'My sister has a spare room in Farland and a roof that leaks. I am getting off here for a while.' },
      { who: 'Skipper', text: 'How much sail she carries is your call now. Call it early.' }] },
  { id: 'winter', level: 'foredeck', title: 'Early winter: the whole boat',
    handover: [
      { who: 'Bow', text: 'Sea Pink asked me to do bow for the series. Proper racing. You do not mind?' },
      { who: 'Bow', text: 'Jib sheets are the red ones. Do not let her talk you into the kite before you are ready.' }] },
]

// Where the ten existing voyages sit. `rewardChange` is a request, not an edit.
export const EXISTING = [
  { id: 'shakedown', chapter: 'spring', level: 'helm', order: 1 },
  { id: 'hat',       chapter: 'spring', level: 'helm', order: 2 },
  { id: 'mail',      chapter: 'spring', level: 'helm', order: 3 },
  { id: 'flotsam',   chapter: 'spring', level: 'helm', order: 5 },
  { id: 'lane',      chapter: 'spring', level: 'helm', order: 6, rewardChange: 'add item: Chart: eastern sheet',
    reward: { item: 'Chart: eastern sheet', text: 'Mackerel for the harbour, the village pennant, and the eastern sheet of the chart: Farland drew it themselves.' } },
  { id: 'race',      chapter: 'spring', level: 'helm', order: 7, requires: ['bread', 'flotsam', 'lane'] },
  { id: 'header',    chapter: 'summer', level: 'trim', order: 11, requires: ['sheet'], rewardChange: 'Tactical compass instead of Tell-tale ribbons',
    reward: { item: 'Tactical compass', text: 'A compass with a memory. It shows whether this wind is lifting you towards the mark or heading you away.' } },
  { id: 'rally',     chapter: 'summer', level: 'trim', order: 13, requires: ['eggs', 'lee', 'header', 'lampoil'] },
  { id: 'squall',    chapter: 'autumn', level: 'reef', order: 14, requires: ['rally'], rewardChange: 'add item: Barometer',
    reward: { item: 'Barometer', text: 'A storm jib for the sail locker, and a barometer for the bulkhead. When the needle drops, the weather is already on its way.' } },
  { id: 'lastlight', chapter: 'autumn', level: 'reef', order: 19, requires: ['regatta', 'leeshore', 'doctor'] },
]

export const NEW_VOYAGES = [
  {
    id: 'bread', order: 4, chapter: 'spring', level: 'helm', kind: 'race', chartIcon: 'B',
    title: 'The bread run', requires: ['mail'], cargo: { trait: 'perishable' },
    blurb: 'Two trays of loaves, still warm, for the Farland shop. Farland is dead downwind and Kittiwake is taking the other half of the order. The shop pays for the bread that arrives first.',
    wind: 'from astern of the straight line to Farland, 12 kn', time: 'day',
    opening: [{ who: 'Skipper', text: 'Farland, straight downwind. Kittiwake has the same idea. Off you go.' }],
    beats: [
      { when: 'player holds a dead run for 10 s', who: 'Bow', text: 'Bit rolly. And we are not exactly flying, are we?' , once: true },
      { when: 'boom swings across unplanned', who: 'Bow', text: 'HEADS! ...That was the boom. It does that when the wind gets behind the sail.', once: true },
      { when: 'player bears off 25 to 40 degrees and speed rises', who: 'Skipper', text: 'Feel her pick up? Wind over the quarter, both sails pulling. Further to go, and quicker getting there.', once: true },
      { when: 'Farland bears about as far on the other side as the wind allows', who: 'Skipper', text: 'Now the other way. Bring the stern through the wind, gently: that is a gybe.', once: true },
      { when: 'player passes Kittiwake', who: 'Kittiwake', text: 'Where did you come from? You went miles out of the way!', once: true },
      { when: 'arrive behind Kittiwake', who: 'Shopkeeper', text: 'Hers came first, yours are warmer. Call it even.' },
      { when: 'arrive ahead of Kittiwake', who: 'Shopkeeper', text: 'Still warm! The straight road is not the fast one out there, then.' },
    ],
    goal: { title: 'Get the bread to Farland pier',
      doneText: 'Bread delivered. Downwind, a zig-zag beats a straight line.',
      checks: [
        { label: 'Wind on the quarter, not dead astern', off: ['Dead downwind she wallows. Turn 30 degrees either way and watch the speed.'] },
        { label: 'Gybed towards Farland', off: ['Farland is sliding away to one side. Time to gybe: stern through the wind.'] },
        { label: 'Stopped at Farland pier', off: ['Slow down and stop at the pier.'] } ] },
    reward: { stamp: 'bread run', item: 'Masthead wind vane', text: 'The baker\'s boy climbs the mast and fits a wind vane. Now you can see what the boat feels.' },
    log: 'Bread to Farland. Sailed further than Kittiwake and waited for her at the pier.',
  },
  {
    id: 'sheet', order: 8, chapter: 'summer', level: 'trim', introduces: 'trim', kind: 'passage', chartIcon: '8',
    title: 'Your sheet', requires: ['race'],
    blurb: 'The same triangle as your first day: fairway buoy, orange mark, and back. This time the mainsheet is in your hand. A pale boat sails beside you: that is how she went when the skipper trimmed.',
    wind: 'as shakedown', time: 'day',
    opening: [
      { who: 'Skipper', text: 'Same triangle as your first day. One difference.' },
      { who: 'Skipper', text: 'I am putting the kettle on. She is yours to trim.' },
      { who: 'Bow', text: 'Ease it till the sail flutters, pull in till it just stops. That is all there is.' } ],
    beats: [
      { when: 'over-sheeted, heeling, slower than ghost', who: 'Skipper', text: 'My tea is sliding. Let some out.', once: true },
      { when: 'sail luffing for 4 s', who: 'Bow', text: 'She is flapping. Pull in till it goes quiet.', once: true },
      { when: 'trim correct after an error', who: 'Bow', text: 'There. Flatter and faster. Funny how that works.', once: true },
      { when: 'rounding the orange mark onto the beat', who: 'Bow', text: 'Turning upwind: sheet comes in as the bow comes up.', once: true },
      { when: 'finish ahead of the ghost', who: 'Skipper', text: 'You beat me. I was making tea, mind.' },
      { when: 'finish behind the ghost', who: 'Skipper', text: 'Close. She tells you when she is happy: you are starting to hear it.' } ],
    goal: { title: 'Sail the triangle, trimming the mainsail yourself',
      doneText: 'Three legs, three trims. The sail is the throttle now.',
      checks: [
        { label: 'Reach to the fairway buoy', off: ['Sheet about half out on a reach.', 'If in doubt, let it out.'] },
        { label: 'Run to the orange mark', off: ['Wind behind: let the sheet right out.'] },
        { label: 'Beat back to the buoy', off: ['Upwind: sheet in hard, then steer to keep the sail just full.'] } ] },
    reward: { stamp: 'own sheet', item: 'Tell-tale ribbons', text: 'Ribbons for the shrouds. When they stream straight back, leave everything alone.' },
    log: 'Trimmed her myself round the triangle. The skipper made tea.',
  },
  {
    id: 'eggs', order: 9, chapter: 'summer', level: 'trim', kind: 'passage', chartIcon: 'E',
    title: 'Eggs for Farland', requires: ['sheet'], cargo: { trait: 'fragile', count: 144, heelLimit: 25, unit: 'dozen' },
    blurb: 'Twelve dozen eggs in open trays for the Farland bakery, on a day full of gusts. Every time she heels past twenty-five degrees, a dozen go. What is left when you arrive is what you are paid for.',
    wind: 'beam reach to Farland, 11 kn with gusts to 20 every 20 to 40 s; gusts visible as dark patches', time: 'day',
    opening: [{ who: 'Farmer', text: 'Twelve dozen. They do not like leaning. Neither do I.' }],
    beats: [
      { when: 'first dark patch approaching', who: 'Bow', text: 'Dark water coming. That is a gust, about ten seconds off.', once: true },
      { when: 'first breakage', who: 'Bow', text: 'That was a dozen. Smells like breakfast down here.', once: true },
      { when: 'player eases in a gust and stays under limit', who: 'Skipper', text: 'Eased as it hit. She stayed on her feet and did not slow down at all.', once: true },
      { when: 'second breakage', who: 'Skipper', text: 'Sheet out before the gust lands, not after.', once: true },
      { when: 'arrive 12 of 12', who: 'Baker', text: 'Not one cracked? In this? Who was on the sheet?' },
      { when: 'arrive 8 to 11', who: 'Baker', text: 'A few short. I have had worse off a cart.' },
      { when: 'arrive under 8', who: 'Baker', text: 'Well. Omelettes are on special today.' } ],
    goal: { title: 'Carry the eggs to Farland; keep her under 25 degrees',
      doneText: 'Eggs delivered. Heel is not speed: upright, she goes just as fast.',
      checks: [
        { label: '{n} of 12 dozen whole', off: ['Ease the sheet as the dark water arrives.', 'Too much heel and you are only spilling wind, and eggs.'] },
        { label: 'Stopped at Farland pier', off: ['Ease the sheet right out to slow down for the pier.'] } ] },
    reward: { stamp: 'eggs', item: 'Clinometer', text: 'A brass clinometer from the farmer, and whatever eggs survived for tomorrow\'s breakfast.' },
    log: 'Eggs to Farland in a gusty southerly. {n} dozen arrived as eggs.',
  },
  {
    id: 'lee', order: 10, chapter: 'summer', level: 'trim', kind: 'pickup', chartIcon: 'D',
    title: 'The lee of Gull Island', requires: ['sheet'], cargo: { trait: 'tow', onReturn: true },
    blurb: 'A child\'s dinghy has slipped its mooring and is sitting off the far side of Gull Island. Fetch it and tow it home. The short way is close under the cliffs.',
    wind: 'steady 13 kn blowing across Gull Island so the direct route passes through its lee', time: 'day',
    opening: [{ who: 'Bow', text: 'There is the dinghy, other side of Gull. Shortest way is tight round the cliff.' }],
    beats: [
      { when: 'boat enters wind shadow and speed drops below 1 kn', who: 'Bow', text: '...and now we are parked.', once: true },
      { when: '5 s later', who: 'Skipper', text: 'Look at the water. Dark and ruffled out there, glass in here. The island is standing in our wind.', once: true },
      { when: 'boat drifts or sails out of the shadow', who: 'Bow', text: 'Wind is back. Sheet in!', once: true },
      { when: 'alongside dinghy, stopped', who: 'Bow', text: 'Got her painter. She tows fine, but no sharp turns and no gybes.', once: true },
      { when: 'return leg, player stays outside the shadow', who: 'Skipper', text: 'Longer way round, and never stopped. Remember where that glass was: one day you will want it.', once: true },
      { when: 'return leg, player enters the shadow again', who: 'Bow', text: 'Parked again. With a dinghy. Brilliant.', once: true } ],
    goal: { title: 'Fetch the dinghy from behind Gull Island and tow it to Holm Harbour',
      doneText: 'Dinghy home. High land has a calm behind it, several islands long.',
      checks: [
        { label: 'Alongside the dinghy, stopped', off: ['No wind here: the island is blocking it. Work out to the ruffled water.', 'Steer for the dinghy; arrive slowly.'] },
        { label: 'Towed home to the harbour', off: ['Gentle turns with a tow. Go wide of the smooth water.'] } ] },
    reward: { stamp: 'gull lee', item: 'Polarised glasses', text: 'The child\'s mother gives you her sailing glasses. Gusts and calms show on the water like ink.' },
    log: 'Towed a dinghy home from Gull Island. Lost ten minutes in the lee going out. Not coming back.',
  },
  {
    id: 'lampoil', order: 12, chapter: 'summer', level: 'trim', kind: 'passage', chartIcon: 'O',
    title: 'Lamp oil', requires: ['sheet', 'mail'], cargo: { trait: 'heavy' },
    blurb: 'Four drums of oil for Skerry Light. She is heavy and will carry her way a long time. The keeper wants her laid alongside the jetty gently enough not to spill his tea.',
    wind: '12 kn along the jetty', time: 'day',
    opening: [{ who: 'Skipper', text: 'Loaded like this she will not stop when you ask. Start slowing three lengths early.' }],
    beats: [
      { when: 'within 150 m at over 4 kn', who: 'Bow', text: 'Coming in hot! Let the sheet fly!', once: true },
      { when: 'player eases and speed falls', who: 'Skipper', text: 'Sheet out, speed off. Sheet in a touch, speed on. That is your throttle.', once: true },
      { when: 'approach from upwind (cannot spill wind)', who: 'Skipper', text: 'From this side the sail stays full whatever you do. Go round and come up into the wind.', once: true },
      { when: 'touch jetty over 1.5 kn', who: 'Keeper', text: 'That is my jetty you are rearranging!', once: true },
      { when: 'alongside under 1 kn', who: 'Keeper', text: 'Did not feel a thing. Tie up here any time you like.' } ],
    goal: { title: 'Lay her alongside Skerry jetty at under one knot',
      doneText: 'Alongside like a feather. You can park her anywhere now.',
      checks: [
        { label: 'Approaching into the wind', off: ['Come at the jetty heading upwind, so easing the sheet empties the sail.'] },
        { label: 'Under 1 knot at the jetty', off: ['Ease the sheet to lose speed; pull a little in if she stops short.'] } ] },
    reward: { stamp: 'lamp oil', item: 'Fenders', text: 'A pair of fenders, and a mooring at Skerry jetty: you can start a sail from here.' },
    log: 'Oil to Skerry Light. Came alongside on the sheet alone.',
  },
  {
    id: 'regatta', order: 15, chapter: 'autumn', level: 'reef', kind: 'avoid', chartIcon: 'P',
    title: 'Regatta day', requires: ['squall'], cargo: { trait: 'perishable' },
    blurb: 'Forty dinghies are racing off the harbour mouth and the committee boat, anchored in the middle of them, has forgotten its lunch. Take it out through the fleet without spoiling anyone\'s race.',
    wind: '14 kn; fleet beating and running across your track', time: 'day',
    opening: [{ who: 'Bow', text: 'Soup for the committee. Forty boats between us and them, and every one thinks it has right of way.' }],
    beats: [
      { when: 'player on port, converging with a starboard-tack boat', who: 'Dinghy', text: 'STARBOARD!', once: true },
      { when: 'player gives way correctly', who: 'Bow', text: 'Wind over our left side: we are on port, we keep clear. You ducked her stern. Good.', once: true },
      { when: 'player on starboard, port boat converging, player holds course', who: 'Bow', text: 'We are on starboard. Hold your course: she is working out how to miss us, so do not surprise her.', once: true },
      { when: 'player on starboard dodges anyway', who: 'Dinghy', text: 'Make your mind up! I was going behind you!', once: true },
      { when: 'same tack, player to windward, converging', who: 'Bow', text: 'Same tack, and we are upwind of her. Windward boat keeps clear: that is us.', once: true },
      { when: 'player overtaking from astern', who: 'Bow', text: 'We are catching her from behind. Overtaking boat goes round, whichever side.', once: true },
      { when: 'contact or forced avoidance', who: 'Committee', text: 'Protest flag from the fleet. And the soup is getting cold.' },
      { when: 'alongside committee boat', who: 'Committee', text: 'Through the whole fleet and not one shout. Have a bowl.' } ],
    goal: { title: 'Take lunch to the committee boat through the racing fleet',
      doneText: 'Lunch delivered. Port gives way to starboard, windward to leeward, overtaker to overtaken.',
      checks: [
        { label: 'No boat forced to dodge you', off: ['Wind on your left side means port tack: you keep clear.', 'When it is your right of way, hold steady.'] },
        { label: 'Alongside the committee boat, stopped', off: ['She is anchored head to wind. Come up astern of her and luff.'] } ] },
    reward: { stamp: 'regatta', item: 'Hand-bearing compass', text: 'The race officer\'s spare compass. Sight another boat through it: if the bearing holds steady, you are going to meet.' },
    log: 'Soup through the fleet. Gave way on port, stood on on starboard.',
  },
  {
    id: 'leeshore', order: 16, chapter: 'autumn', level: 'reef', kind: 'pickup', chartIcon: 'T',
    title: 'Lee shore', requires: ['squall'], cargo: { trait: 'tow', onReturn: true },
    blurb: 'A fishing boat has a net round her propeller and twenty-two knots of wind is setting her down onto the Teeth. Get a line to her and claw the pair of you back out to sea.',
    wind: '22 kn blowing straight onto the reef', time: 'day, grey',
    opening: [{ who: 'Bow', text: 'That is the Marigold, off the Teeth, and she is not moving under her own power. Wind is pushing her straight on.' }],
    beats: [
      { when: 'full sail, heel over 30, leeway large', who: 'Bow', text: 'We are going sideways as fast as forwards! Too much sail!', once: true },
      { when: 'player reefs and pointing improves', who: 'Bow', text: 'Reef in, and look: she is pointing higher. Less sail, more upwind.', once: true },
      { when: 'alongside Marigold', who: 'Fisherman', text: 'Take my line. And do not hang about: I can hear the reef.', once: true },
      { when: 'towing, player bears away toward the reef', who: 'Fisherman', text: 'Not that way! Every yard downwind is a yard we cannot get back!', once: true },
      { when: 'towing, depth under 6', who: 'Bow', text: 'White water astern. Keep her as close to the wind as she will go.', once: true },
      { when: 'reach deep water with sea room', who: 'Fisherman', text: 'Sea room. Best thing a sailor can own. I owe you a lobster for life.' } ],
    goal: { title: 'Tow the Marigold clear of the Teeth',
      doneText: 'Both boats in deep water. A lee shore is a trap that closes slowly.',
      checks: [
        { label: 'Reefed for the wind', off: ['Overpowered, she slides sideways towards the reef. Reef.'] },
        { label: 'Line aboard the Marigold', off: ['Come up from downwind of her and stop alongside.'] },
        { label: 'Half a mile of sea room', off: ['Close-hauled, away from the reef. Tack if the other board is safer.'] } ] },
    reward: { stamp: 'lee shore', item: 'Lead line', text: 'The Marigold\'s old lead line. And from now on the fishing boats will show you where their nets are.' },
    log: 'Towed Marigold off the Teeth in a hard onshore wind. Reefed, and she pointed better for it.',
  },
  {
    id: 'doctor', order: 17, chapter: 'autumn', level: 'reef', kind: 'passage', chartIcon: 'Dr',
    title: 'The doctor\'s run', requires: ['squall', 'lane'], cargo: { trait: 'passenger', deadline: 'dusk' },
    blurb: 'The ferry is not running in this and Farland needs the doctor before dark. It is blowing twenty-five now. The forecast says it will ease through the afternoon; the forecast does not say when.',
    wind: '25 kn easing in steps to 10 kn over the passage, with one late gust back to 22', time: 'afternoon to dusk',
    opening: [{ who: 'Doctor', text: 'I am told you are the one who goes out in this. Before dark, if you can.' }],
    beats: [
      { when: 'start unreefed', who: 'Bow', text: 'Twenty-five knots. I would put two reefs in before we leave the wall.', once: true },
      { when: 'wind drops under 16, still reefed, speed low', who: 'Doctor', text: 'Forgive me, but are we slowing down? The sun is not.', once: true },
      { when: 'player shakes out a reef and speed rises', who: 'Bow', text: 'Reef out, and she is off again. Sail for the wind you have, not the wind you had.', once: true },
      { when: 'late gust with full sail, player reefs or eases in time', who: 'Bow', text: 'One last kick. You saw that coming.', once: true },
      { when: 'late gust, knocked down', who: 'Doctor', text: 'My bag is in the bilge. I will bill you for the thermometer.', once: true },
      { when: 'arrive before dusk', who: 'Skipper', text: 'I watched you come in from my sister\'s window. Reef out at the right moment. I could not have timed it better.' },
      { when: 'arrive after dusk', who: 'Skipper', text: 'Late, but in one piece. You carried the reef an hour too long. Everyone does, once.' } ],
    goal: { title: 'Deliver the doctor to Farland before dark',
      doneText: 'Doctor ashore. Reefing is a conversation with the wind, both ways.',
      checks: [
        { label: 'Sail to suit the wind', off: ['Overpowered: reef.', 'The wind has eased and she is sluggish: shake a reef out.'] },
        { label: 'Across the lane', off: ['Square across, astern of the ships.'] },
        { label: 'At Farland pier before dusk', off: ['The light is going. More sail if she will carry it.'] } ] },
    reward: { stamp: 'doctor', item: 'Doctor\'s pennant', text: 'The doctor\'s thanks, and a postcard from the skipper: "Roof fixed. Boat looked well. So did you."' },
    log: 'Doctor to Farland. Two reefs out of Holm, full sail by the lane.',
  },
  {
    id: 'fog', order: 18, chapter: 'autumn', level: 'reef', kind: 'passage', chartIcon: 'Fg',
    title: 'Bell in the fog', requires: ['regatta'],
    blurb: 'The fog came down while you were out past the fairway. You cannot see the buoy. You can hear it: every swell rings its bell. Somewhere to the east, something large is sounding one long blast every two minutes.',
    wind: '6 kn', time: 'day, visibility 60 m',
    opening: [{ who: 'Bow', text: 'Cannot see the bow from here. Listen, though. Bell. That is the fairway buoy.' }],
    beats: [
      { when: 'speed over 4 kn', who: 'Bow', text: 'Slow her down. We want to hear things before we meet them.', once: true },
      { when: 'bell louder on one side for 5 s', who: 'Bow', text: 'Louder on that side. Turn towards it.', once: true },
      { when: 'long blast heard, closer', who: 'Bow', text: 'One long blast: a ship under way. That is the lane. We stay this side of it.', once: true },
      { when: 'player rings own bell or horn', who: 'Bow', text: 'Good. Now she knows there is someone small out here too.', once: true },
      { when: 'buoy appears out of the fog', who: 'Bow', text: 'There! Red and white, dead ahead. Harbour is due south of it.', once: true },
      { when: 'pier lights seen', who: 'Harbour master', text: 'Heard your bell coming in. Sensible. Half the fleet is still out there shouting.' } ],
    goal: { title: 'Find the fairway buoy by ear, then the harbour',
      doneText: 'In. When you cannot see: slow down, be quiet, listen, and make your own noise.',
      checks: [
        { label: 'Fairway buoy found', off: ['Go slowly and steer towards the bell.', 'The long blasts are the shipping lane: keep them on one side.'] },
        { label: 'Inside the harbour, stopped', off: ['South from the buoy. Red light to port, green to starboard.'] } ] },
    reward: { stamp: 'fog', item: 'Brass bell', text: 'The harbour master finds you a ship\'s bell of your own.' },
    log: 'Fog. Found the fairway buoy by its bell and the harbour by compass.',
  },
  {
    id: 'pilot', order: 20, chapter: 'winter', level: 'foredeck', introduces: 'foredeck', kind: 'passage', chartIcon: 'Pi',
    title: 'Hove-to for the pilot', requires: ['lastlight'],
    blurb: 'The pilot cutter is on station beyond the lane, waiting for a parcel. There is nothing out there to tie to and it is too deep to anchor. A sailing boat has another way of standing still.',
    wind: '15 kn', time: 'day, cold and clear',
    opening: [{ who: 'Pilot', text: 'Tern, this is the cutter. Bring her up close under my lee and stop. Take your time: I am not going anywhere.' }],
    beats: [
      { when: 'first tack with jib manual, jib not released', who: 'Pilot', text: 'Your jib is aback. Hold it there a moment... see how it pushed your bow round? Now let it across.', once: true },
      { when: 'near cutter, player luffs and drifts past', who: 'Pilot', text: 'You will not stop like that for long. Tack, and leave the jib where it is.', once: true },
      { when: 'jib backed after tack, boat slows', who: 'Pilot', text: 'Jib aback, main eased. Now wheel hard the other way and leave it.', once: true },
      { when: 'hove-to stable for 5 s', who: 'Pilot', text: 'There. Jib pushes her off, rudder brings her up, and they argue for as long as you like. That is hove-to.', once: true },
      { when: 'parcel passed', who: 'Pilot', text: 'Parcel aboard. Stay for a brew if you want: you are parked.' } ],
    goal: { title: 'Heave to beside the pilot cutter and pass the parcel',
      doneText: 'Parcel delivered at sea. You can stop her anywhere there is water.',
      checks: [
        { label: 'Beside the cutter', off: ['Beyond the lane, to the east. Cross square.'] },
        { label: 'Hove-to: jib aback, helm to leeward', off: ['Tack without touching the jib sheet.', 'Ease the main, then turn the wheel back towards the wind and hold it.'] },
        { label: 'Steady for ten seconds', off: ['Let her settle. Small changes.'] } ] },
    reward: { stamp: 'pilot', item: 'Pilot flag', text: 'A red and white pilot flag. Heave to anywhere from now on: to read a bottle, eat lunch, or think.' },
    log: 'Hove to beside the pilot cutter and passed a parcel across. First trip without Finn.',
  },
  {
    id: 'wing', order: 21, chapter: 'winter', level: 'foredeck', kind: 'passage', chartIcon: 'Ww',
    title: 'Wing and wing', requires: ['pilot'],
    blurb: 'Firewood for the keeper, by the back way: the Sound, a channel between sandbanks barely four boat lengths wide, with the wind blowing straight down it. No room to zig-zag.',
    wind: '12 kn straight down the channel', time: 'day',
    opening: [{ who: 'Skipper', text: 'A note in the log, in her handwriting: "The Sound. Dead run, no room. Main one side, jib the other. Mind the boom."' }],
    beats: [
      { when: 'dead run, jib collapses behind main', who: 'Harbour master', text: 'Tern, your jib is asleep behind the main. Pull it across to the other side.', once: true },
      { when: 'goosewinged, speed rises', who: 'Harbour master', text: 'That is it: wings out both sides. Prettiest sight in the Sound.', once: true },
      { when: 'wanders by the lee, jib or main flicks', who: 'Harbour master', text: 'Steady. The moment the jib trembles, steer back under it.', once: true },
      { when: 'depth under 4', who: 'Harbour master', text: 'Pale water both sides. Stay in the blue ribbon.', once: true } ],
    goal: { title: 'Run the Sound with main and jib on opposite sides',
      doneText: 'Through the Sound. A zig-zag when you have room, wings when you have not.',
      checks: [
        { label: 'Jib set opposite the main', off: ['Pull the jib across to the side the boom is not on.'] },
        { label: 'Through the Sound without touching', off: ['Steer small. Watch the jib: it warns you before the boom does.'] },
        { label: 'Firewood at the jetty', off: ['Round up into the wind to stop.'] } ] },
    reward: { stamp: 'the sound', item: 'Whisker pole', text: 'The keeper turns a whisker pole from a spare oar. The jib will stay out on its own now.' },
    log: 'Ran the Sound wing and wing. The jib tells you first.',
  },
  {
    id: 'kite', order: 22, chapter: 'winter', level: 'foredeck', kind: 'passage', chartIcon: 'K',
    title: 'The kite', requires: ['wing'],
    blurb: 'There is a sailbag in the forepeak that has not been opened in years. Fourteen knots from the north-west, Stepping Stone three miles downwind. Hoist it, hang on, and get it down again before you have to turn.',
    wind: '14 kn from astern with two gusts to 20', time: 'day, low winter sun',
    opening: [{ who: 'Bow', text: 'Finn, shouting from Sea Pink as she passes: "You found the kite! Bear away in the puffs! AWAY, not up!"' }],
    beats: [
      { when: 'hoist attempted forward of a beam reach', who: 'Kittiwake', text: 'Not on that course, you will be flat! Wind well behind you first.', once: true },
      { when: 'hoist refused: too close to the wind', who: 'Kittiwake', text: 'Too close to the wind for a kite. Bear away till it is over your quarter.' },
      { when: 'hoist refused: dead downwind', who: 'Kittiwake', text: 'Not dead downwind: the main would blanket it. Come up a little.' },
      { when: 'spinnaker fills', who: 'Kittiwake', text: 'Look at her go! That is more sail than the rest of the boat put together.', once: true },
      { when: 'gust, player luffs, broach', who: 'Kittiwake', text: 'Broached! Let the sheet go! ...Everyone does that once. Turn away from the gust next time.', once: true },
      { when: 'gust, player bears away, speed surges', who: 'Bow', text: 'From Sea Pink, faintly: "THAT is it! Downhill in the puffs!"', once: true },
      { when: '400 m from Stepping Stone, kite still up', who: 'Kittiwake', text: 'Mark coming up. You cannot round with that thing flying.', once: true },
      { when: 'kite down before the mark', who: 'Kittiwake', text: 'Down and dry, with room to spare.', once: true },
      { when: 'rounds with kite up', who: 'Kittiwake', text: 'And now it is round the forestay. I will look the other way while you sort that out.', once: true } ],
    goal: { title: 'Fly the spinnaker to Stepping Stone and drop it before the mark',
      doneText: 'Kite up, kite down. Upwind you turn into a gust; under a kite you run away with it.',
      checks: [
        { label: 'Spinnaker flying', off: ['Bear away until the wind is well aft, then hoist.'] },
        { label: 'Rode the gusts', off: ['In a gust: steer downwind and ease. Never up.'] },
        { label: 'Dropped before Stepping Stone', off: ['Get it down while you are still pointing downwind.'] },
        { label: 'Round the mark', off: ['Now harden up round the island.'] } ] },
    reward: { stamp: 'kite', item: 'The spinnaker', text: 'She is yours to fly. Choose her colours.' },
    log: 'Flew the old kite to Stepping Stone. Got it down before the mark.',
  },
  {
    id: 'islands', order: 23, chapter: 'winter', level: 'foredeck', kind: 'race', chartIcon: '★', finale: true,
    title: 'Round the Islands', requires: ['kite'],
    blurb: 'The last race of the year, on the last good day of it: once round everything on the chart. Kittiwake, Old Harry, and Sea Pink with Finn on her bow. There is weather due by evening.',
    wind: 'start 12 kn; shifts on the beat; shadow behind Gull; squall on the final leg', time: 'noon to dusk',
    legs: [
      'Start line off Holm, beat to North mark with two wind shifts',
      'Reach along the north of Gull Island, shadow close inshore',
      'Square across the shipping lane, one ship in it',
      'Spinnaker run down the east side past Farland to Stepping Stone',
      'Beat home through the Gate into a squall',
      'Finish between the pier lights at dusk' ],
    opening: [
      { who: 'Committee', text: 'Round the Islands, all marks to port. One minute.' },
      { who: 'Bow', text: 'From Sea Pink, grinning: "No hard feelings when we wait for you at the bar!"' } ],
    beats: [
      { when: 'leg 1, first header', who: null, text: '' , note: 'No line. Nobody tells the player to tack any more.' },
      { when: 'leg 2, a rival sails into the Gull shadow and stops', who: 'Old Harry', text: 'Thirty years and I still go in there. Every time.', once: true },
      { when: 'leg 3, ship in the lane', who: 'Kittiwake', text: 'I am going ahead of her!', once: true, note: 'Kittiwake gets five short blasts and loses time; passing astern is faster.' },
      { when: 'leg 4, player hoists', who: 'Bow', text: 'From Sea Pink, alongside: "Nice hoist. Who taught you that?"', once: true },
      { when: 'leg 5, dark water to the south-west', who: null, text: '', note: 'The barometer has been falling since leg 3. No one warns the player.' },
      { when: 'leg 5, squall hits Sea Pink unreefed', who: 'Bow', text: 'From Sea Pink, on her ear: "We should have reefed! Go on, go ON!"', once: true },
      { when: 'finish first', who: 'Committee', text: 'Tern takes the gun. First time that name has been on the board.' },
      { when: 'finish second to fourth', who: 'Committee', text: 'Tern finishes. All the way round, everything the chart has.' },
      { when: 'alongside after the race', who: 'Bow', text: 'Who taught you to drop a kite that late?' },
      { when: 'on the quay', who: 'Skipper', text: 'Thirty years I have had her. She never once went round the islands that fast.' },
      { when: 'she hands over an envelope', who: 'Skipper', text: 'Papers are in there. There is a line for the name. I would keep it, but it is not mine to say any more.' } ],
    goal: { title: 'Round the Islands',
      doneText: 'Round the Islands. Sailed her yourself.',
      checks: [
        { label: 'North mark', off: ['Dead upwind. The wind will shift on the way: you know what to do with it.'] },
        { label: 'Gull Island', off: ['Leave Gull Island to port. Mind the smooth water under the cliffs.'] },
        { label: 'Across the lane', off: ['East across the lane. There is a ship in it.'] },
        { label: 'Stepping Stone', off: ['A long way downwind, past Farland. She has a sail for this.'] },
        { label: 'The Gate', off: ['Upwind for home, through the Gate. Look to the south-west as you go.'] },
        { label: 'Finish', off: ['Between the pier lights: red to port, green to starboard.'] } ] },
    reward: { stamp: 'round the islands', item: 'Ship\'s papers', text: 'She is yours. Name her.' },
    log: 'Round the Islands. Sailed her myself.',
  },
]

// In-play captions are one margin note of about 90 characters. 13 of the 99 lines above are longer;
// all of them split cleanly at sentence ends with this helper.
export function splitCaption(text, max = 90) {
  const parts = text.match(/[^.!?]+[.!?]+["']?\s*/g) || [text]
  const out = []
  let cur = ''
  for (const p of parts) {
    if (cur && (cur + p).trim().length > max) { out.push(cur.trim()); cur = '' }
    cur += p
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

// Departure cards for the chart: all 23 voyages. Three lines each, English up to 60 characters,
// Chinese up to 30. `symbol` is from the chart's fixed set (pier, light, buoy, wreck, race mark,
// anchorage, bottle, net, fog, squall, lane, reef). `sheet` is provisional until the map is confirmed:
// home (Holm and the fairway), north (the Teeth, Skerry Light, Rock Garden), west (Gull Island),
// east (the lane, Farland, Stepping Stone). Sheets are earned: north by 'mail', east by 'lane', west by 'lee'.
export const CARDS = [
  { id: 'shakedown', symbol: 'buoy', sheet: 'home',
    en: { to: 'Out to the fairway buoy, round the orange mark, and back', gain: 'A box of stores and a burgee for the masthead', avoid: 'Nothing. Just feel her go' },
    zh: { to: '出港到航道浮标，绕橙色标再回来', gain: '一箱补给，一面桅顶船旗', avoid: '没有要躲的，先感受她' } },
  { id: 'hat', symbol: 'bottle', sheet: 'home',
    en: { to: 'Turn back for the skipper\'s hat and stop beside it', gain: 'A boathook', avoid: 'Arriving too fast to reach it' },
    zh: { to: '掉头去捞船长的帽子，停在它旁边', gain: '一根钩篙', avoid: '冲得太快够不着' } },
  { id: 'mail', symbol: 'light', sheet: 'north',
    en: { to: 'Mail to Skerry Light, dead upwind through the Gate', gain: 'The northern sheet of the chart', avoid: 'The Teeth: pale water and gulls' },
    zh: { to: '顶风穿过 the Gate，把信送到灯塔', gain: '北幅海图', avoid: 'the Teeth：浅色的水和海鸥' } },
  { id: 'bread', symbol: 'pier', sheet: 'east',
    en: { to: 'Warm bread to Farland, dead downwind, before Kittiwake', gain: 'A wind vane for the masthead', avoid: 'The boom, when the wind gets behind the sail' },
    zh: { to: '正顺风送热面包到 Farland，抢在对手前', gain: '桅顶风向标', avoid: '风绕到帆后时横扫的帆桁' } },
  { id: 'flotsam', symbol: 'reef', sheet: 'north',
    en: { to: 'Six drifting crates, before the reef gets them', gain: 'A salvage pennant', avoid: 'The white water at the reef\'s edge' },
    zh: { to: '六个漂流货箱，赶在上礁前捞起', gain: '救捞旗', avoid: '礁石边的白水' } },
  { id: 'lane', symbol: 'lane', sheet: 'east',
    en: { to: 'Across the shipping lane to fetch fish from Farland', gain: 'The eastern sheet of the chart', avoid: 'Ships that cannot stop or turn for you' },
    zh: { to: '横穿航道，去 Farland 取鱼', gain: '东幅海图', avoid: '停不下也转不了的大船' } },
  { id: 'race', symbol: 'race mark', sheet: 'home',
    en: { to: 'One lap against three club boats: beat, reach, run', gain: 'A racing pennant and a time to beat', avoid: 'Crossing the line before the gun' },
    zh: { to: '和三条船比一圈：迎风、横风、顺风', gain: '赛旗和一个待破的时间', avoid: '鸣枪前越线' } },
  { id: 'sheet', symbol: 'buoy', sheet: 'home',
    en: { to: 'The first-day triangle again, with the mainsheet yours', gain: 'Tell-tale ribbons for the shrouds', avoid: 'Nothing. A pale boat keeps you company' },
    zh: { to: '重走第一天的三角航线，主缭归你', gain: '侧支索上的气流线', avoid: '没有要躲的，有条影子船陪你' } },
  { id: 'eggs', symbol: 'pier', sheet: 'east',
    en: { to: 'Twelve dozen eggs to Farland on a gusty day', gain: 'A clinometer, and breakfast', avoid: 'Heeling past 25 degrees: a dozen break each time' },
    zh: { to: '阵风天送十二打鸡蛋到 Farland', gain: '倾角仪，还有早饭', avoid: '侧倾过 25 度，每次碎一打' } },
  { id: 'lee', symbol: 'anchorage', sheet: 'west',
    en: { to: 'Fetch a drifting dinghy from behind Gull Island', gain: 'Sailing glasses, and the western sheet', avoid: 'The glassy water under the cliffs' },
    zh: { to: '去 Gull Island 背后拖回一条小艇', gain: '偏光镜和西幅海图', avoid: '悬崖下镜面一样的水' } },
  { id: 'header', symbol: 'race mark', sheet: 'north',
    en: { to: 'Beat to the North mark while the wind keeps shifting', gain: 'A tactical compass', avoid: 'Staying on the tack that points away' },
    zh: { to: '风一直在摆，迎风驶到北标', gain: '战术罗经', avoid: '赖在越走越偏的那一舷' } },
  { id: 'lampoil', symbol: 'light', sheet: 'north',
    en: { to: 'Oil drums to Skerry jetty, laid alongside gently', gain: 'Fenders, and a mooring at the jetty', avoid: 'Hitting the jetty with way on' },
    zh: { to: '送灯油到灯塔栈桥，轻轻靠上', gain: '碰垫和栈桥的系泊权', avoid: '带着速度撞上栈桥' } },
  { id: 'rally', symbol: 'reef', sheet: 'north',
    en: { to: 'Six gates through the Rock Garden, against the clock', gain: 'A pilot\'s whistle', avoid: 'The white ring round every rock' },
    zh: { to: '礁石间六道门，计时', gain: '引水哨', avoid: '每块石头外面那圈白水' } },
  { id: 'squall', symbol: 'squall', sheet: 'west',
    en: { to: 'Ride out a squall and shelter in Quiet Cove', gain: 'A storm jib and a barometer', avoid: 'Meeting thirty knots under full sail' },
    zh: { to: '扛过飑线，躲进 Quiet Cove', gain: '风暴前帆和气压表', avoid: '满帆迎上三十节的风' } },
  { id: 'regatta', symbol: 'race mark', sheet: 'home',
    en: { to: 'Lunch to the committee boat, through forty dinghies', gain: 'A hand-bearing compass', avoid: 'Boats on starboard, and boats to leeward' },
    zh: { to: '穿过四十条小帆船，给裁判船送午饭', gain: '手持罗经', avoid: '右舷受风的船和下风的船' } },
  { id: 'leeshore', symbol: 'reef', sheet: 'north',
    en: { to: 'Tow a disabled fishing boat clear of the Teeth', gain: 'A lead line, and the fishermen\'s goodwill', avoid: 'The lee shore: every yard downwind is lost' },
    zh: { to: '把失去动力的渔船拖离 the Teeth', gain: '测深锤，渔民从此帮你', avoid: '下风岸：往下漂一米都回不来' } },
  { id: 'doctor', symbol: 'pier', sheet: 'east',
    en: { to: 'The doctor to Farland before dark, in an easing gale', gain: 'The doctor\'s pennant, and a postcard', avoid: 'Too much sail early, too little late' },
    zh: { to: '大风渐小，天黑前送医生到 Farland', gain: '医生的信号旗和一张明信片', avoid: '起初帆太多，后来帆太少' } },
  { id: 'fog', symbol: 'fog', sheet: 'home',
    en: { to: 'Find the fairway buoy by its bell, then the harbour', gain: 'A brass bell of your own', avoid: 'The long blasts: ships moving in the lane' },
    zh: { to: '循着钟声找到航道浮标，再进港', gain: '一口自己的铜钟', avoid: '长声汽笛：航道里在走的大船' } },
  { id: 'lastlight', symbol: 'light', sheet: 'home',
    en: { to: 'Home at dusk: the Gate, the fairway buoy, the pier', gain: 'The harbour master\'s lantern', avoid: 'The fishing boat\'s line of floats' },
    zh: { to: '黄昏回港：the Gate、浮标、码头', gain: '港务长的提灯', avoid: '渔船那一串网浮子' } },
  { id: 'pilot', symbol: 'anchorage', sheet: 'east',
    en: { to: 'Stop beside the pilot cutter at sea and pass a parcel', gain: 'A pilot flag; heave to anywhere', avoid: 'Sliding past: there is nothing to tie to' },
    zh: { to: '在外海停在引水船旁，递过包裹', gain: '引水旗，以后随处可顶风停泊', avoid: '滑过头：海上没有东西可系' } },
  { id: 'wing', symbol: 'light', sheet: 'north',
    en: { to: 'Firewood down the Sound, dead before the wind', gain: 'A whisker pole', avoid: 'Sandbanks both sides, and the boom' },
    zh: { to: '正顺风穿过窄水道送柴火', gain: '撑帆杆', avoid: '两侧的沙洲，还有帆桁' } },
  { id: 'kite', symbol: 'race mark', sheet: 'east',
    en: { to: 'Fly the old spinnaker downwind to Stepping Stone', gain: 'The spinnaker, in colours you choose', avoid: 'Turning up in a gust; rounding with it flying' },
    zh: { to: '升起旧球帆，顺风滑到 Stepping Stone', gain: '球帆归你，颜色自己挑', avoid: '阵风里迎上去；带着球帆绕标' } },
  { id: 'islands', symbol: 'race mark', sheet: 'home',
    en: { to: 'Once round everything on the chart, against three boats', gain: 'Your name on the board, and the ship\'s papers', avoid: 'Everything you have met this year' },
    zh: { to: '和三条船比，绕整张海图一圈', gain: '奖杯板上的名字，和船的文书', avoid: '这一年遇到过的每一样' } },
]

// Agreed with the game engine work: level ids are final (helm, trim, reef, foredeck).
// Fallbacks for features that may not be built this round. Use `lines` in place of the beat with the same `when`.
export const FALLBACKS = {
  lee: { ifMissing: 'tow',
    change: 'The dinghy is anchored behind Gull Island and has lost its oars. Carry a pair of oars out, stop alongside, and bring the child home for tea. Same two crossings of the shadow; no tow.',
    blurb: 'A child rowed out behind Gull Island and lost both oars over the side. Take a spare pair out to her and bring her home. The short way is close under the cliffs.',
    lines: [{ when: 'alongside dinghy, stopped', who: 'Bow', text: 'Oars aboard her, child aboard us. Home, and not through the glass this time.' }],
    goalTitle: 'Take oars to the dinghy behind Gull Island and bring the child home',
    checks: ['Alongside the dinghy, stopped', 'Home to the harbour'] },
  leeshore: { ifMissing: 'tow',
    change: 'Marigold needs a heavier anchor to hold off the reef. Carry it out (cargo trait heavy), stop alongside her, then claw yourself off to sea room with her catch aboard. Reefing to point higher is unchanged.',
    blurb: 'A fishing boat has a net round her propeller and her anchor is dragging towards the Teeth in twenty-two knots. Take her the big anchor from the quay, then claw your own way back out.',
    lines: [
      { when: 'alongside Marigold', who: 'Fisherman', text: 'That will hold her. Take my catch in for me, and do not hang about: I can hear the reef.' },
      { when: 'reach deep water with sea room', who: 'Fisherman', text: 'Sea room. Best thing a sailor can own. I owe you a lobster for life.' }],
    goalTitle: 'Take an anchor to the Marigold, then get clear of the Teeth',
    checks: ['Reefed for the wind', 'Anchor passed to the Marigold', 'Half a mile of sea room'] },
  fog: { ifMissing: 'directional sound',
    change: 'Fog stays visual. The bell is heard at a volume that rises with nearness, and Finn calls its direction every few seconds; the chart margin shows a ring pulse each time it tolls.',
    lines: [
      { when: 'every 6 s while buoy unseen', who: 'Bow', text: 'Bell {fine on the port bow | broad to starboard | dead ahead | astern of us}.' },
      { when: 'long blast heard, closer', who: 'Bow', text: 'One long blast, out to the east: a ship under way. That is the lane. We stay this side of it.' }] },
  windRose: { ifMissing: 'draggable wind rose',
    change: 'Free sail offers four winds on its departure card: light westerly, fresh northerly, gusty southerly, strong easterly.' },
  gear: { ifMissing: 'visible gear and boat name',
    change: 'Rewards stay in the logbook as now. Instruments still switch on their display (wind vane arrow, clinometer, steady-bearing light). The name the player gives the boat in the finale is printed in the chart title block and on the logbook cover.' },
}

// Places for the new voyages, using the game map's names. New spots are described for placement.
export const PLACES = {
  bread:    { start: 'north-west of the fairway buoy, so Farland village is dead downwind', dest: 'Farland village', note: 'wind from about west; the lane is crossed on the way, one gap guaranteed' },
  sheet:    { start: 'as shakedown', dest: 'as shakedown' },
  eggs:     { start: 'harbour mouth', dest: 'Farland village' },
  lee:      { start: 'west of the Teeth, about (-1000, 100) (as placed in the game)', dest: 'new spot: 250 m off the lee side of Gull Island, opposite Quiet Cove side', home: 'harbour mouth' },
  lampoil:  { start: 'the Gate, north side', dest: 'Skerry Light jetty' },
  regatta:  { start: 'harbour mouth', dest: 'new spot: committee boat anchored 150 m north-east of the fairway buoy' },
  leeshore: { start: 'fairway buoy', dest: 'new spot: Marigold 200 m upwind of the reef, east of the Gate; sea room = 800 m upwind of the reef' },
  doctor:   { start: 'harbour', dest: 'Farland village' },
  fog:      { start: '500 m north of the fairway buoy', dest: 'fairway buoy, then harbour' },
  pilot:    { start: 'fairway buoy', dest: 'pilot cutter 85 m east of the shipping lane (as placed in the game)' },
  wing:     { start: 'new feature: the Sound, a 60 m wide channel between sandbanks about 500 m long, north of the Gate on the way to Skerry Light', dest: 'Skerry Light jetty' },
  kite:     { start: 'open water to the north-west (as placed in the game)', dest: 'Stepping Stone (the islet)', note: 'needs a clear downwind run of at least 1.5 km' },
  islands:  { start: 'line off the harbour mouth', dest: 'North mark, north of Gull Island, across the lane, Farland, Stepping Stone, the Gate, harbour mouth' },
}

// Pacing pass after the first bot run. These beats are merged into the voyages on import.
const MORE_BEATS = {
  lee: [
    // The tow now ends at the Bar slipway (short), not Holm; the lost oar gives the reach home something to do.
    { when: 'tow made fast', who: 'Bow', text: 'One oar in her, one missing. It will have drifted the same way she did: downwind.', once: true },
    { when: 'tow leg, oar within 150 m (spawn it 300 m downwind of the dinghy spot, outside the shadow)', who: 'Bow', text: 'Oar! Fine on the bow. Wide, slow turn, or the dinghy will overtake us.', once: true },
    { when: 'oar picked up', who: 'Bow', text: 'Got it. A matched pair again.', once: true },
    { when: 'tow leg, sharp turn over 40 degrees in 3 s', who: 'Bow', text: 'Easy! She swings wide on that rope. Turn like a bus.', once: true },
    { when: 'tow leg, first gust', who: 'Skipper', text: 'See her surge on the tow line when the gust came? Ease for her as well as for us.', once: true },
    { when: 'arrive at the Bar slipway', who: 'Child', text: 'You found my oar too! I only looked away for a minute.' },
  ],
  doctor: [
    { when: 'clear of the harbour mouth, reefed', who: 'Doctor', text: 'Is it always like this? ...Do not answer. Just keep doing whatever you are doing.', once: true },
    { when: 'first drop in wind (25 to 20)', who: 'Bow', text: 'Tops are coming off the waves less. I think it is easing. Maybe.', once: true },
    { when: 'approaching the lane', who: 'Bow', text: 'Lane ahead, and a ship in it. Slow as we are, we go behind her.', once: true },
    { when: 'east of the lane', who: 'Doctor', text: 'I can see the church. And, I notice, quite a lot of the sun still.', once: true },
  ],
  leeshore: [
    { when: 'outbound, 400 m from Marigold', who: 'Bow', text: 'Look at the reef behind her. Every wave that breaks there is where she is going.', once: true },
    { when: 'towing, first tack completed', who: 'Fisherman', text: 'Tacked with a boat on a string. I have seen it done worse by better.', once: true },
  ],
  islands: [
    { when: 'start gun', who: 'Committee', text: 'All clear. See you at dusk.', once: true },
    { when: 'leg 1, first crossing with Sea Pink, player on starboard', who: 'Bow', text: 'From Sea Pink, ducking your stern: "Yes, yes, starboard. I taught you that!"', once: true },
    { when: 'leg 1, first crossing with Sea Pink, player on port', who: 'Bow', text: 'From Sea Pink: "Starboard! ...Sorry. Habit."', once: true },
    { when: 'round North mark', who: 'Old Harry', text: 'Well sailed up that beat. Who is that on Tern these days?', once: true },
    { when: 'leg 2, player passes outside the shadow', who: 'Kittiwake', text: 'Why are you all the way out there? ...Oh.', once: true },
    { when: 'leg 2 ends', who: 'Old Harry', text: 'Tell-tales streaming, boat flat. Somebody taught you properly.', once: true },
    { when: 'leg 3, player passes astern of the ship', who: 'Pilot', text: 'Tern, pilot cutter. Tidy crossing. Good luck.', once: true },
    { when: 'leg 4, passing Farland', who: 'Skipper', text: 'A figure on Farland pier, waving a tea towel. No words carry this far.', once: true },
    { when: 'leg 4, first gust under kite, player bears away', who: 'Kittiwake', text: 'She is surfing! Look at that wake!', once: true },
    { when: 'leg 4, 400 m from Stepping Stone', who: 'Bow', text: 'From Sea Pink, kite already coming down: "Drop it! I am not sorting out your wrap from here!"', once: true },
    { when: 'round Stepping Stone', who: 'Old Harry', text: 'Halfway, and the glass is falling. Home is upwind, of course. It always is.', once: true },
    { when: 'leg 5, player reefs before the squall', who: 'Fisherman', text: 'The Marigold, hauling pots, lifts a hand as you pass. Her nets are well clear of your track.', once: true },
    { when: 'leg 5, through the Gate', who: 'Keeper', text: 'Skerry Light, flashing early for you. Four boats out, and one of them reefed. Good.', once: true },
    { when: 'leg 6, fairway buoy', who: 'Harbour master', text: 'Lantern is out on the pier head. Bring her in.', once: true },
  ],
}
for (const [id, beats] of Object.entries(MORE_BEATS)) NEW_VOYAGES.find(v => v.id === id).beats.push(...beats)
PLACES.lee.home = 'the Bar (slipway): the tow ends here, not at Holm'
PLACES.islands.note = 'Target 20 to 25 minutes at 6 knots. Shorten the course before adding anything: North mark close above the Gate, the north side of Gull, the lane, Stepping Stone, the Gate, finish. Save at each mark so the race can be resumed.'
{ const lee = NEW_VOYAGES.find(v => v.id === 'lee')
  lee.goal.title = 'Fetch the dinghy from behind Gull Island and tow it to the Bar'
  lee.goal.checks[1] = { label: 'Towed to the slipway on the Bar', off: ['Gentle turns with a tow. Go wide of the smooth water.', 'Her other oar is adrift downwind: worth a slow, wide turn.'] }
  lee.log = 'Towed a dinghy home from Gull Island. Lost ten minutes in the lee going out. Not coming back.' }

// Finale shortened to about 24 minutes: the lane crossing is dropped (the lane is already played in 'lane' and 'doctor').
{ const v = NEW_VOYAGES.find(q => q.id === 'islands')
  v.legs = [
    'Start line off Holm, beat to North mark with two wind shifts',
    'Reach along the north of Gull Island, shadow close inshore',
    'Spinnaker run to Stepping Stone',
    'Beat home through the Gate into a squall',
    'Finish between the pier lights at dusk' ]
  v.beats = v.beats
    .filter(b => !/leg 3|Farland/.test(b.when))
    .map(b => ({ ...b, when: b.when.replace(/leg ([456])/, (_, n) => 'leg ' + (n - 1)) }))
  v.goal.checks = v.goal.checks.filter(c => c.label !== 'Across the lane')
  v.goal.checks.find(c => c.label === 'Stepping Stone').off = ['A long way downwind. She has a sail for this.']
  PLACES.islands.dest = 'North mark, north of Gull Island, Stepping Stone, the Gate, harbour mouth'
  PLACES.islands.note = 'About 24 minutes at 6 knots, no lane crossing. Resume at each mark.' }
