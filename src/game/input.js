// Keyboard (and a gamepad if one is plugged in) → what the hands are doing. Touch goes through the HUD's own controls.
//   const input = createInput({ onAction(name) })
//   one-shots: 'reef' (R) | 'kite' (K) | 'pole' (G) | 'heave' (H) | 'chart' | 'cam' | 'look' | 'log' | 'assist' (T: next level) | 'passages' | 'esc'
//   input.sheet  -1 (ease) … +1 (sheet in), held: W / S or ↑ / ↓        (mainsheet: from level `trim`)
//   input.jibP / input.jibS  true while Q / E is held: the port / starboard jib sheet   (level `foredeck`)
//   input.helm   -1 … +1 (arrow keys; A / D belong to <Helm>)           input.brake  true while Space is held (luff)
// The keys are always read; whether the player holds that rope at this level is decided in sailing.js (src/game/levels.js),
// so a key that is not yours yet can say whose job it is.
export function createInput({ onAction }) {
  const s = { sheet: 0, helm: 0, brake: false, jibP: false, jibS: false, _k: new Set() }
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target.type !== 'range'
  const ONE = { r: 'reef', k: 'kite', g: 'pole', h: 'heave', m: 'chart', c: 'cam', f: 'look', l: 'log', t: 'assist', p: 'passages', escape: 'esc' }
  const sync = () => {
    const k = s._k
    s.sheet = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    s.helm = (k.has('arrowright') ? 1 : 0) - (k.has('arrowleft') ? 1 : 0)
    s.brake = k.has(' ')
    s.jibP = k.has('q'); s.jibS = k.has('e')
  }
  const down = (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key.toLowerCase()
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault()
    if (!e.repeat && ONE[k]) onAction?.(ONE[k])
    s._k.add(k); sync()
  }
  const up = (e) => { s._k.delete(e.key.toLowerCase()); sync() }
  const blur = () => { s._k.clear(); sync() }
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur)
  s.pad = () => { // a gamepad adds to the keys: left stick steers, triggers work the sheet, bumpers the jib sheets
    const p = navigator.getGamepads?.()[0]
    if (!p) return null
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v)
    return { helm: dz(p.axes[0] || 0), sheet: (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0), brake: !!p.buttons[0]?.pressed, jibP: !!p.buttons[4]?.pressed, jibS: !!p.buttons[5]?.pressed }
  }
  s.dispose = () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur) }
  return s
}
