// Boat types: the learner picks the kind of boat they will sail, and the 3D boat, the part names and
// the drills follow that choice. This file extends brand.js: the edition's own wording (BRAND) is
// used for the ocean racer, which stays the default for everyone who has not picked a boat.
//
// Each profile lists the deck parts it has (`parts`, by DeckMap id; anything else is simply not drawn
// and never asked for), the names that differ from the ocean racer (`label` / `def`) and the words used
// in lessons (`t`). Lesson code reads them with `bt('key')` for the boat chosen right now.
import { useSyncExternalStore } from 'react'
import { BRAND as B } from './brand.js'

const ALL = ['bow', 'pulpit', 'foredeck', 'cockpit', 'pushpit', 'stern', 'port', 'starboard', 'topsides', 'companionway', 'mainhatch',
  'mast', 'boom', 'spreaders', 'shrouds', 'forestay', 'backstay', 'mainsail', 'yankee', 'primary', 'halyardwinch', 'traveller', 'vang',
  'mainsheet', 'cars', 'liferaft', 'lifebuoy', 'danbuoy', 'epirb', 'jackstays', 'guardwire', 'stanchions']

export const BOATS = {
  ocean: {
    id: 'ocean',
    name: 'Ocean racer', short: 'Racer',
    size: '~70 ft',
    who: 'Crew joining a big offshore racing yacht or an ocean race.',
    desc: 'Cutter rig: Yankee and staysail, running backstays, twin wheels and coffee grinders.',
    parts: [...ALL, 'innerforestay', 'runner', 'bowsprit', 'staysail', 'grinder', 'snakepit'],
    label: {},
    def: {},
    t: {
      yacht: B.yacht,
      boat: B.boat,
      boats: B.boats,
      specs: B.text.boatSpecs,
      zones: 'bow · foredeck · mast & snake pit · cockpit · stern',
      headsail: 'Yankee', headsails: 'Yankee & staysail', headsailSheet: 'Yankee sheet',
      mast: `95 ft tall on a ${B.boat}. The boat itself is 70 ft long.`,
      stern: 'The back. Helms, life raft and the danbuoy live back here.',
      primary: 'One of 11 winches on board. These two trim the headsail sheets.',
      halyards: 'At the foot of the mast. A closed clutch (jammer) holds a loaded line on its own.',
      winchesFor: `On a ${B.boat} we use winches for almost everything.`,
      tonnes: '34-tonne yacht',
      clipHint: 'the orange dashed lines and the ringed fittings by the companionway & helms.',
      forestay: 'The new sail is hanked on here, tack first, below the old one.',
      bowlineQ: B.text.bowlineQ,
      mobHalyards: 'Yankee/staysail halyards',
      hardwareTitle: 'Heavy-Load Hardware: Winches, Jammers, Grinder & Cleats',
      zoneTitle: B.text.zoneTitle,
    },
  },
  cruiser: {
    id: 'cruiser',
    name: 'Cruising yacht', short: 'Cruiser',
    size: '~40 ft',
    who: 'Sailing school courses, charter weeks and family cruising.',
    desc: 'Sloop rig: one furling genoa, a single backstay, one big wheel, a sprayhood and a swim platform.',
    parts: [...ALL, 'helm', 'sprayhood', 'furler', 'anchor', 'swimplatform'],
    label: { yankee: 'Genoa', mainhatch: 'Forehatch', cars: 'Genoa Cars', helm: 'Wheel', halyardwinch: 'Coachroof Winches & Clutches' },
    def: {
      mast: 'About 55 ft of aluminium spar on a masthead rig: the forestay goes to the very top.',
      forestay: 'Wire from the masthead to the bow. The genoa rolls up around it on the furler.',
      yankee: 'Big overlapping headsail. Reefed or put away by rolling it round the forestay.',
      primary: 'The biggest winches, on the cockpit coamings: they trim the genoa sheets.',
      halyardwinch: 'Halyards and reefing lines run aft along the coachroof to these, so nobody goes to the mast.',
      mainhatch: 'Hatch over the forecabin. Shut it before you sail.',
      cars: 'Moveable sheet leads on the side deck: forward for more power, aft to flatten.',
      liferaft: 'A 6- or 8-person raft in a canister on the stern, with its painter tied to the boat.',
      helm: 'One large wheel on a pedestal, with the compass on top.',
      sprayhood: 'Folding canvas hood over the companionway: it keeps spray out of the cabin.',
      furler: 'Drum at the foot of the forestay. Pull the furling line and the genoa rolls up.',
      anchor: 'Anchor stowed on the bow roller, ready to let go.',
      swimplatform: 'Fold-down step at the transom, with a boarding ladder. Also the way back aboard from the water.',
    },
    extra: [
      { id: 'helm', label: 'Wheel', pass: 3, hit: [180, 712, 13] },
      { id: 'sprayhood', label: 'Sprayhood', pass: 1, hit: [180, 490, 12] },
      { id: 'swimplatform', label: 'Swim Platform', pass: 1, hit: [180, 820, 12] },
      { id: 'furler', label: 'Furler', pass: 2, hit: [180, 84, 10] },
      { id: 'anchor', label: 'Anchor', pass: 3, hit: [180, 52, 10] },
    ],
    t: {
      yacht: 'Cruising Yacht',
      boat: '40 ft cruising yacht',
      boats: 'Cruising yachts',
      specs: 'A typical 40 ft cruiser: a 55 ft mast, 4 to 6 winches, one big wheel, a sprayhood and 6 to 8 berths.',
      zones: 'bow · foredeck · mast & coachroof · cockpit · stern',
      headsail: 'genoa', headsails: 'genoa', headsailSheet: 'Genoa sheet',
      mast: 'About 55 ft tall on a 40 ft cruiser, with the forestay going right to the top.',
      stern: 'The back. Wheel, swim platform, lifebuoy and danbuoy live back here.',
      primary: 'The two big winches on the coamings. They trim the genoa sheets.',
      halyards: 'On the coachroof by the sprayhood: halyards are led aft, and a closed clutch holds a loaded line on its own.',
      winchesFor: 'On a cruising yacht the winches take the big loads: genoa sheets, halyards and reefing lines.',
      tonnes: '9-tonne yacht',
      clipHint: 'the orange dashed lines and the ringed fittings by the companionway & wheel.',
      forestay: 'The genoa rolls up around it. Pull the furling line to roll it in, ease it to let the sail out.',
      bowlineQ: 'Which knot secures the genoa sheets to the clew?',
      mobHalyards: 'roll away the genoa, ease the main halyard',
      hardwareTitle: 'Loaded Hardware: Winches, Jammers & Cleats',
      zoneTitle: B.text.zoneTitle,
    },
  },
  keelboat: {
    id: 'keelboat',
    name: 'Small keelboat', short: 'Keelboat',
    size: '~22 ft',
    who: 'Learn-to-sail courses, club racing and day sailing.',
    desc: 'Fractional sloop: jib and main, a tiller, an open cockpit and a small cuddy. No lifelines.',
    parts: ['bow', 'foredeck', 'cockpit', 'stern', 'port', 'starboard', 'topsides', 'companionway', 'mast', 'boom', 'spreaders', 'shrouds',
      'forestay', 'backstay', 'mainsail', 'yankee', 'primary', 'traveller', 'vang', 'mainsheet', 'cars', 'lifebuoy', 'tiller', 'outboard'],
    label: { yankee: 'Jib', primary: 'Jib Winch', cars: 'Jib Cars', companionway: 'Cuddy Hatch', lifebuoy: 'Lifebuoy' },
    def: {
      bow: 'The front end of the boat.',
      stern: 'The back end of the boat, with the rudder hung on the transom.',
      cockpit: 'Open cockpit where the whole crew sits, steers and trims.',
      companionway: 'Small hatch into the cuddy: sails, lifejackets and the paddle live below.',
      mast: 'About 30 ft of spar. The forestay joins it below the top: a fractional rig.',
      forestay: 'Wire from high on the mast to the bow: the jib hanks on here.',
      backstay: 'Wire from the masthead to the stern. Pull it on to bend the mast and flatten the main in a breeze.',
      yankee: 'Small headsail on the forestay, sheeted to the side deck.',
      primary: 'Small winches on the cockpit coamings for the jib sheets.',
      cars: 'Sheet leads on the side deck: move them to change the jib’s shape.',
      lifebuoy: 'Throw it to a casualty immediately.',
      tiller: 'Long wooden arm on the rudder. Push it away from you and the bow turns towards you.',
      outboard: 'Small engine on a bracket on the transom, for getting in and out of harbour.',
    },
    extra: [
      { id: 'tiller', label: 'Tiller', pass: 3, hit: [180, 700, 12] },
      { id: 'outboard', label: 'Outboard', pass: 3, hit: [118, 812, 11] },
    ],
    t: {
      yacht: 'Keelboat',
      boat: '22 ft keelboat',
      boats: 'Keelboats',
      specs: 'A typical 22 ft keelboat: a 30 ft mast, two small jib winches, a tiller, an open cockpit and 3 to 5 crew.',
      zones: 'bow · foredeck · mast · cockpit · stern',
      headsail: 'jib', headsails: 'jib', headsailSheet: 'Jib sheet',
      mast: 'About 30 ft tall on a 22 ft keelboat. The forestay joins it below the top.',
      stern: 'The back. The rudder hangs on the transom and the tiller comes forward into the cockpit.',
      primary: 'Small winches on the coamings. They trim the jib sheets.',
      halyards: 'Halyards are made fast on cleats at the mast foot.',
      winchesFor: 'Even on a small keelboat the jib sheets go round a winch once the wind builds.',
      tonnes: '1.5-tonne boat',
      clipHint: '',
      forestay: 'The jib hanks on here.',
      bowlineQ: 'Which knot secures the jib sheets to the clew?',
      mobHalyards: 'jib halyard',
      hardwareTitle: 'Winches, Jammers & Cleats',
      zoneTitle: 'Staying Aboard: High Side, Boom & Hand Holds',
    },
  },
}
export const BOAT_IDS = Object.keys(BOATS)
export const DEFAULT_BOAT = 'ocean'

// ---------- the chosen boat, saved next to the progress (its own key, so "Reset" keeps it) ----------
const KEY = `${B.storageKey}:boat`
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
let saved = typeof localStorage !== 'undefined' ? read() : null
let current = BOATS[saved] ? saved : DEFAULT_BOAT
const subs = new Set()
export const getBoat = () => current
/** Has this browser ever picked a boat? (Before that the home page offers the choice.) */
export const boatChosen = () => !!BOATS[saved]
export function setBoat(id) {
  if (!BOATS[id]) return
  current = id; saved = id
  try { localStorage.setItem(KEY, id) } catch { /* private mode */ }
  subs.forEach((f) => f())
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
export const useBoat = () => useSyncExternalStore(subscribe, getBoat, getBoat)

export const boat = (id = current) => BOATS[id] || BOATS[DEFAULT_BOAT]
/** A lesson word for the boat chosen right now. */
export const bt = (key, id = current) => boat(id).t[key] ?? BOATS.ocean.t[key]
/** Does the boat have this deck part? */
export const has = (part, id = current) => boat(id).parts.includes(part)
/** Keep a lesson item only on the boats it names: { boats: ['ocean'] }. */
export const onBoat = (x, id = current) => !x || !x.boats || x.boats.includes(id)
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
export const Bt = (key, id) => cap(bt(key, id))
