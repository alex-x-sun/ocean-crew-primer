import { lessons as alongside } from '../lessons/voyage/alongside.jsx'
import { lessons as undersail } from '../lessons/voyage/undersail.jsx'
import { lessons as trouble } from '../lessons/voyage/trouble.jsx'
import { lessons as home } from '../lessons/voyage/home.jsx'
import { knotsIntro, knotLessons } from '../lessons/knots.jsx'
import { coiling, safetyBrief, glossary } from '../lessons/extra.jsx'
import { lights, sound, helm, vhf } from '../lessons/seamanship.jsx'
import { apparentWind } from '../lessons/physics.jsx'
import { reefing, headsails } from '../lessons/sails.jsx'
import { onBoat } from '../boats.js'

// The course is one day sail, told in order and played on the 3D boat: alongside, under sail,
// keeping out of trouble, home again. Everything is open from the start; nothing is graded.
// After it come two side sections: the knots, and a few lessons that go beyond the day sail.
// A lesson can be limited to some boats ({ boats: [...] }).
export const MODULES = [
  { id: 'alongside', title: 'Alongside', goal: 'Meet the boat, put your kit on, learn her lines and hardware, and cast off.', lessons: alongside },
  { id: 'undersail', title: 'Under Sail', goal: 'Why she sails, how to trim her, how to move about on her, and how to tack and gybe.', lessons: undersail },
  { id: 'trouble', title: 'Keeping Out of Trouble', goal: 'Other vessels and who gives way; man overboard; fire, flood and the liferaft.', lessons: trouble },
  { id: 'home', title: 'Home Again', goal: 'Anchor for lunch, moor up, and put her to bed.', lessons: home },
]
MODULES.forEach((m, i) => { m.num = i + 1 })
export const KNOTS_SECTION = { id: 'knots', title: 'Knots', side: true,
  goal: 'The knots you’ll tie on board: watch each one tied, then practise with a real rope. Then coil a rope and stow it.',
  lessons: [knotsIntro, ...knotLessons, coiling] }
export const MORE = { id: 'more', title: 'More to Explore', side: true,
  goal: 'Beyond the day sail: night, fog, the radio and bigger sails.',
  lessons: [safetyBrief, helm, apparentWind, reefing, headsails, lights, sound, vhf, glossary] }
export const SECTIONS = [...MODULES, KNOTS_SECTION, MORE]
export const allLessons = () => SECTIONS.flatMap((m) => m.lessons).filter((l) => onBoat(l))
/** The day sail itself: what the progress bar counts. */
export const coreLessons = () => MODULES.flatMap((m) => m.lessons).filter((l) => onBoat(l))
export const sectionLessons = (m) => m.lessons.filter((l) => onBoat(l))
export function findLesson(id) {
  for (const m of SECTIONS) { const lesson = m.lessons.find((l) => l.id === id); if (lesson) return { lesson, module: m } }
  return null
}
