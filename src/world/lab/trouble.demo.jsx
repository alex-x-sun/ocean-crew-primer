// The look-out, rules and man-overboard lesson scenes on the bench (their own page, away from the rest of the course).
import * as lookout from '../../lessons/voyage/scenes/lookout.jsx'
import * as rules from '../../lessons/voyage/scenes/rules.jsx'
import * as mob from '../../lessons/voyage/scenes/mob.jsx'
const pick = (m) => Object.fromEntries(Object.entries(m).filter(([k, v]) => typeof v === 'function' && /^[A-Z]/.test(k) && k !== 'RAIN_CSS'))
export default { ...pick(lookout), ...pick(rules), ...pick(mob) }
