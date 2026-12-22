// Boat types: the learner picks the kind of boat they will sail, and the 3D boat, the part names and
// the drills follow that choice. This file extends brand.js: the edition's own wording (BRAND) is
// used for the ocean yacht. The default boat is the cruising yacht (see MODELS below).
//
// Each profile lists the deck parts it has (`parts`; lessons ask with `has('tiller')`) and the words used
// in lessons (`t`). Lesson code reads them with `bt('key')` for the boat chosen right now.
import { useSyncExternalStore } from 'react'
import { BRAND as B } from './brand.js'

const ALL = ['bow', 'pulpit', 'foredeck', 'cockpit', 'pushpit', 'stern', 'port', 'starboard', 'topsides', 'companionway', 'mainhatch',
  'mast', 'boom', 'spreaders', 'shrouds', 'forestay', 'backstay', 'mainsail', 'yankee', 'primary', 'halyardwinch', 'traveller', 'vang',
  'mainsheet', 'cars', 'liferaft', 'lifebuoy', 'danbuoy', 'epirb', 'jackstays', 'guardwire', 'stanchions']

export const BOATS = {
  ocean: {
    id: 'ocean',
    name: 'Ocean yacht', short: 'Ocean',
    size: '~70 ft',
    who: 'Crew joining a big offshore yacht for an ocean passage.',
    desc: 'Cutter rig: Yankee and staysail, running backstays, twin wheels and coffee grinders.',
    winch: true,
    parts: [...ALL, 'innerforestay', 'runner', 'bowsprit', 'staysail', 'grinder', 'snakepit'],
    t: {
      boat: B.boat,
      headsail: 'Yankee', headsails: 'Yankee & staysail', headsailSheet: 'Yankee sheet',
      mast: `95 ft tall on a ${B.boat}. The boat itself is 70 ft long.`,
    },
  },
  cruiser: {
    id: 'cruiser',
    name: 'Cruising yacht', short: 'Cruiser',
    size: '~40 ft',
    who: 'Sailing school courses, charter weeks and family cruising.',
    desc: 'Sloop rig: one furling genoa, a single backstay, one big wheel, a sprayhood and a swim platform.',
    furl: true, winch: true,
    parts: [...ALL, 'helm', 'sprayhood', 'furler', 'anchor', 'swimplatform'],
    t: {
      boat: '40 ft cruising yacht',
      headsail: 'genoa', headsails: 'genoa', headsailSheet: 'Genoa sheet',
      mast: 'About 55 ft tall on a 40 ft cruiser, with the forestay going right to the top.',
    },
  },
  keelboat: {
    id: 'keelboat',
    name: 'Small keelboat', short: 'Keelboat',
    size: '~22 ft',
    who: 'Learn-to-sail courses, club sailing and day sailing.',
    desc: 'Fractional sloop: jib and main, a tiller, an open cockpit and a small cuddy. No lifelines.',
    small: true, winch: true,
    parts: ['bow', 'foredeck', 'cockpit', 'stern', 'port', 'starboard', 'topsides', 'companionway', 'mast', 'boom', 'spreaders', 'shrouds',
      'forestay', 'backstay', 'mainsail', 'yankee', 'primary', 'traveller', 'vang', 'mainsheet', 'cars', 'lifebuoy', 'tiller', 'outboard'],
    t: {
      boat: '22 ft keelboat',
      headsail: 'jib', headsails: 'jib', headsailSheet: 'Jib sheet',
      mast: 'About 30 ft tall on a 22 ft keelboat. The forestay joins it below the top.',
    },
  },
  dinghy: {
    id: 'dinghy',
    name: 'Sailing dinghy', short: 'Dinghy',
    size: '~14 ft',
    who: 'Your first sailing course, sailing clubs and summer camps.',
    desc: 'One or two people: main and a small jib, a centreboard, a kick-up rudder and toe straps for hiking out.',
    small: true, winch: false,
    parts: ['bow', 'foredeck', 'cockpit', 'stern', 'port', 'starboard', 'topsides', 'mast', 'boom', 'spreaders', 'shrouds', 'forestay',
      'mainsail', 'yankee', 'vang', 'mainsheet', 'cars', 'tiller', 'tillerext', 'rudder', 'centreboard', 'toestraps', 'camcleat'],
    t: {
      boat: '14 ft dinghy',
      headsail: 'jib', headsails: 'jib', headsailSheet: 'Jib sheet',
      mast: 'About 20 ft tall on a 14 ft dinghy. Two shrouds and the forestay hold it up.',
    },
  },
  catamaran: {
    id: 'catamaran',
    name: 'Cruising catamaran', short: 'Catamaran',
    size: '~40 ft',
    who: 'Charter holidays and liveaboard cruising in warm waters.',
    desc: 'Two hulls joined by a saloon: a trampoline at the bow, a furling jib, a big-roach main and two engines. She sails flat.',
    furl: true, winch: true, flat: true,
    parts: ['bow', 'cockpit', 'stern', 'port', 'starboard', 'topsides', 'companionway', 'mast', 'boom', 'spreaders', 'shrouds', 'forestay',
      'mainsail', 'yankee', 'primary', 'traveller', 'mainsheet', 'cars', 'pulpit', 'pushpit', 'liferaft', 'lifebuoy', 'danbuoy', 'epirb',
      'jackstays', 'guardwire', 'stanchions', 'helm', 'trampoline', 'bridle', 'hardtop', 'davits', 'furler', 'anchor'],
    t: {
      boat: '40 ft catamaran',
      headsail: 'jib', headsails: 'jib', headsailSheet: 'Jib sheet',
      mast: 'About 60 ft tall on a 40 ft catamaran, stepped on the front of the saloon roof.',
    },
  },
  ketch: {
    id: 'ketch',
    name: 'Ketch', short: 'Ketch',
    size: '~45 ft',
    who: 'Classic bluewater cruising, sail training and long passages.',
    desc: 'Two masts: a mainmast and a smaller mizzen in front of the wheel. A furling genoa, a centre cockpit and a long keel.',
    furl: true, winch: true,
    parts: [...ALL, 'helm', 'sprayhood', 'furler', 'anchor', 'mizzen', 'mizzensail', 'mizzenboom'],
    t: {
      boat: '45 ft ketch',
      headsail: 'genoa', headsails: 'genoa', headsailSheet: 'Genoa sheet',
      mast: 'The mainmast: about 58 ft tall on a 45 ft ketch. The mizzen aft is about 40 ft.',
    },
  },
}
// Boats that have a 3D model in public/models/ (built by tools/blender). Only these are offered in
// the picker; the other profiles above are kept so a boat comes back as soon as its model exists.
export const MODELS = ['cruiser', 'ocean', 'keelboat']
export const BOAT_IDS = MODELS
// The handbook and the lessons are written around a cruising yacht, so that is the boat you get first.
export const DEFAULT_BOAT = 'cruiser'

// ---------- the chosen boat, saved next to the progress (its own key, so "Reset" keeps it) ----------
const KEY = `${B.storageKey}:boat`
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
let saved = typeof localStorage !== 'undefined' ? read() : null
let current = MODELS.includes(saved) ? saved : DEFAULT_BOAT
const subs = new Set()
export const getBoat = () => current
/** Has this browser ever picked a boat? (Before that the home page offers the choice.) */
export const boatChosen = () => MODELS.includes(saved)
export function setBoat(id) {
  if (!MODELS.includes(id)) return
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
/** Is the boat of this kind? Flags: furl (roller-furling headsail), small (no lifelines), winch, flat (does not heel). */
export const is = (flag, id = current) => !!boat(id)[flag]
export const onBoat = (x, id = current) => !x || !x.boats || x.boats.includes(id)
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
export const Bt = (key, id) => cap(bt(key, id))
