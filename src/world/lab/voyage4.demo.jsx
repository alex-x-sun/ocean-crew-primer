// Bench entries for the anchoring, coming-home and emergency scenes, so they can be played without the lesson screen.
import * as anchor from '../../lessons/voyage/scenes/anchor.jsx'
import * as home from '../../lessons/voyage/scenes/home.jsx'
import * as em from '../../lessons/voyage/scenes/emergency.jsx'
const pick = (m) => Object.fromEntries(Object.entries(m).filter(([k, v]) => typeof v === 'function' && /^[A-Z]/.test(k)))
export default { ...pick(anchor), ...pick(home), ...pick(em) }
