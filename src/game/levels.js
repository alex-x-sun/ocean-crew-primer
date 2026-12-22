// The control ladder and the sailing modes. Who holds which rope is decided here and nowhere else.
//
//   LEVELS   helm → trim → reef → foredeck      each level hands the player one more job; the crew do the rest
//   MODES    cruise | sport | acro  (+ 'free': free roam, which is a way of sailing, not a level)
//   resolve(quest, save, pick?) → { level, mode, questLevel, assists: { mainsheet, reef, jib, kite }, aids: {…}, keys: […] }
//
// A voyage declares `level`, optional `introduces` and optional `assists`. The player may sail any voyage at a higher
// (more manual) level than it asks; the game never puts them above the voyage's own. Stamps do not depend on level.
import { CHAPTERS, EXISTING } from './script/voyages-script.js'

export const LEVELS = [
  { id: 'helm', name: 'Helm', short: 'The wheel', text: 'You steer. The crew trim, reef and work the foredeck.', gives: [] },
  { id: 'trim', name: 'Trim', short: '+ mainsheet', text: 'The mainsheet is yours: heel against drive. The crew keep the jib and the reefs.', gives: ['mainsheet'] },
  { id: 'reef', name: 'Reef', short: '+ reefs', text: 'How much sail she carries is your call: ease, feather or reef. You can heave to.', gives: ['mainsheet', 'reef'] },
  { id: 'foredeck', name: 'Foredeck', short: '+ jib and kite', text: 'The whole boat: jib sheets, backing the jib, and the spinnaker.', gives: ['mainsheet', 'reef', 'jib', 'kite'] },
]
export const MODES = [
  { id: 'cruise', name: 'Cruise', text: 'The crew look after her: sheets eased in the gusts, no knock-down, a preventer on the boom, a hand on the wheel near shoals.' },
  { id: 'sport', name: 'Sport', text: 'Your controls are yours and the sea is honest: she rounds up, crash gybes and broaches if you let her.' },
  { id: 'acro', name: 'Acro', text: 'Everything by hand, whatever the voyage hands you. No aids at all.' },
  { id: 'free', name: 'Free roam', text: 'No objective. Sail where you like, in the mode you have chosen.', roam: true },
]
const ORDER = LEVELS.map((l) => l.id)
export const rank = (id) => Math.max(0, ORDER.indexOf(id))
export const levelOf = (id) => LEVELS[rank(id)]
export const modeOf = (id) => MODES.find((m) => m.id === id) || MODES[0]
const FROM_SCRIPT = Object.fromEntries(EXISTING.map((e) => [e.id, e.level]))

/** The level a voyage asks for (its own field, else the script's table, else the wheel alone). */
export const questLevel = (quest) => (quest && (quest.level || FROM_SCRIPT[quest.id])) || 'helm'

/** The lines spoken when a level is handed over (from the voyages script). */
export const handoverLines = (level) => CHAPTERS.find((c) => c.level === level)?.handover || []

/** The keys of each control: the hints show only the ones the player holds. `ctl` names the control that must be manual. */
export const KEYS = [
  { id: 'helm', label: 'Steer', keys: ['A', 'D'], touch: 'the wheel' },
  { id: 'mainsheet', ctl: 'mainsheet', label: 'Mainsheet', keys: ['W', 'S'], text: 'in / ease', touch: 'the lever' },
  { id: 'reef', ctl: 'reef', label: 'Reef', keys: ['R'], touch: 'Reef' },
  { id: 'heave', ctl: 'reef', label: 'Heave to', keys: ['H'] },
  { id: 'jib', ctl: 'jib', label: 'Jib', keys: ['Q', 'E'], text: 'port / starboard sheet' },
  { id: 'kite', ctl: 'kite', label: 'Kite', keys: ['K', 'G'], text: 'hoist or drop / gybe the pole' },
  { id: 'luff', label: 'Luff and slow', keys: ['Space'], touch: 'Brake' },
]

/**
 * Who holds what, for this voyage and this player.
 * save.level: the level the player has asked for (kept); save.mode: 'cruise' | 'sport' | 'acro'.
 * pick: a level chosen for this passage only (lowering in mid-passage is allowed).
 */
export function resolve(quest, save = {}, pick = null) {
  const ql = questLevel(quest)
  const mode = ['cruise', 'sport', 'acro'].includes(save.mode) ? save.mode : 'cruise'
  // free roam has no voyage to ask for anything: the highest level the player has been handed, or asked for
  const asked = quest ? ql : ORDER[Math.max(rank(save.level), ...Object.keys(save.handed || {}).map(rank), 0)]
  const level = pick && ORDER.includes(pick) ? pick : ORDER[Math.max(rank(asked), rank(save.level))]
  const gives = levelOf(level).gives
  const assists = { mainsheet: 'auto', reef: 'auto', jib: 'auto', kite: 'auto' }
  for (const k of gives) assists[k] = 'manual'
  // a voyage may hand over or keep back single ropes at its own level; a player who picked fewer ropes (or more) gets exactly what they picked
  if (quest?.assists && rank(level) === rank(ql)) for (const k of Object.keys(assists)) if (quest.assists[k] === 'auto' || quest.assists[k] === 'manual') assists[k] = quest.assists[k]
  if (mode === 'acro') for (const k of Object.keys(assists)) assists[k] = 'manual'
  const cruise = mode === 'cruise'
  const aids = {
    gustEase: cruise,        // the crew ease (or feather her) when a gust lays her over
    noKnockdown: cruise,     // she is never pressed past about 30°
    preventer: cruise,       // no crash gybe: the boom is held and let across gently
    shoalWarn: mode !== 'acro',
    shoalAvoid: cruise && save.avoid !== false, // a gentle hand on the wheel away from a shoal dead ahead
    ironsHelp: mode !== 'acro' && assists.jib === 'auto', // the crew back the jib to get her out of irons
    rescue: true,            // hauled off after grounding in every mode: nothing here ends a passage
  }
  const keys = KEYS.filter((k) => !k.ctl || assists[k.ctl] === 'manual').map((k) => k.id)
  return { level, mode, questLevel: ql, assists, aids, keys }
}
