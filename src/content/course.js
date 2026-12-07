import m1 from '../lessons/m1.jsx'
import physics from '../lessons/physics.jsx'
import m2 from '../lessons/m2.jsx'
import m3 from '../lessons/m3.jsx'
import m4 from '../lessons/m4.jsx'
import m5 from '../lessons/m5.jsx'
import m6 from '../lessons/m6.jsx'
import capstone from '../lessons/capstone.jsx'

// Module numbers follow this order. Progress is saved per lesson id, so reordering never loses it.
export const MODULES = [m1, physics, m2, m3, m4, m5, m6]
MODULES.forEach((m, i) => { m.num = i + 1 })
export const FINISH = { id: 'finish', num: '✓', title: 'Before you board', levels: ['L1', 'L2'], lessons: [capstone] }
export const SECTIONS = [...MODULES, FINISH]
export const allLessons = () => SECTIONS.flatMap((m) => m.lessons)
export function findLesson(id) {
  for (const m of SECTIONS) { const lesson = m.lessons.find((l) => l.id === id); if (lesson) return { lesson, module: m } }
  return null
}
