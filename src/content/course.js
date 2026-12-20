import m1 from '../lessons/m1.jsx'
import physics from '../lessons/physics.jsx'
import m2 from '../lessons/m2.jsx'
import m3 from '../lessons/m3.jsx'
import m4 from '../lessons/m4.jsx'
import m5 from '../lessons/m5.jsx'
import m6 from '../lessons/m6.jsx'
import capstone from '../lessons/capstone.jsx'
import { lang1, lang3, lang4 } from '../lessons/basics.jsx'
import { knotsIntro, knotLessons, knotsQuiz } from '../lessons/knots.jsx'
import { onBoat } from '../boats.js'
import { mooring, anchoring, coiling, safetyBrief, glossary } from '../lessons/extra.jsx'
import { lights, sound, helm, vhf } from '../lessons/seamanship.jsx'

// The course is one guided path (four short modules and a check), then "Going further": optional
// lessons that open once the check is done. Lessons keep their ids from earlier versions, so saved
// progress carries over whatever order they are shown in. A lesson can be limited to some boats ({ boats: [...] }).
const all = [m1, physics, m2, m3, m4, m5, m6].flatMap((m) => m.lessons)
const L = (id, extra) => {
  const l = all.find((x) => x.id === id)
  if (!l) throw new Error(`No lesson ${id}`)
  return extra ? Object.assign(l, extra) : l
}

export const MODULES = [
  { id: 'lang', title: 'Speak the Language', goal: 'Understand what people say on deck: directions, parts of the boat, sails, lines and calls.',
    lessons: [L('1.1'), lang1, lang3, lang4] },
  { id: 'physics', title: 'Why a Boat Sails', goal: physics.goal,
    lessons: [L('ph.1'), L('ph.3'), L('ph.2'), L('ph.4')] },
  { id: 'safety', title: 'Staying Safe on Deck', goal: 'The habits that keep you on the boat and your hands out of trouble, and the first seconds of a man overboard.',
    lessons: [L('1.2'), L('1.3'), L('6.1')] },
  { id: 'moves', title: 'Your First Manoeuvres', goal: 'Tack and gybe: the calls, and your job at each one.',
    lessons: [L('3.1'), L('3.2')] },
]
MODULES.forEach((m, i) => { m.num = i + 1 })
export const FINISH = { id: 'finish', num: '✓', title: 'Before you board', lessons: [capstone] }
// Knots: a section of their own, open at any time. Bowline and the other must-know knots come first.
export const KNOTS_SECTION = { id: 'knots', title: 'Knots', always: true,
  goal: 'The knots you’ll tie on board: watch each one tied, tie it on screen, then practise with a real rope. Then coil a rope and stow it.',
  lessons: [knotsIntro, ...knotLessons, knotsQuiz, coiling] }
const LONG_TRIPS = ['ocean', 'cruiser', 'catamaran', 'ketch']
export const FURTHER = {
  id: 'further', title: 'Going further', further: true,
  goal: 'Optional lessons, in any order, for the boat you picked.',
  lessons: [safetyBrief, helm, L('2.2'), L('2.3'), L('3.3'), L('3.4'), L('5.1'), L('5.2'), lights, sound, mooring, anchoring, L('6.3'), vhf, L('6.2', { boats: ['ocean'] }),
    L('4.1', { boats: LONG_TRIPS }), L('4.2', { boats: LONG_TRIPS }), L('4.3', { boats: LONG_TRIPS }), glossary],
}
export const SECTIONS = [...MODULES, FINISH, KNOTS_SECTION, FURTHER]
export const allLessons = () => SECTIONS.flatMap((m) => m.lessons).filter((l) => onBoat(l))
export const coreLessons = () => [...MODULES, FINISH].flatMap((m) => m.lessons)
export const sectionLessons = (m) => m.lessons.filter((l) => onBoat(l))
export function findLesson(id) {
  for (const m of SECTIONS) { const lesson = m.lessons.find((l) => l.id === id); if (lesson) return { lesson, module: m } }
  return null
}
