import { useEffect, useRef, useState } from 'react'
import { useWorld } from '../Stage3D.jsx'
import { install } from '../closeups/index.js'

// Bench demos for the close-up models. ?act=a,b,c runs model methods in order (for screenshots).
function useCloseup(kind, opts) {
  const world = useWorld()
  const [m, setM] = useState(null)
  const [st, setSt] = useState(null)
  useEffect(() => {
    world.reset({ place: 'studio' })
    const cu = world.closeups || install(world)
    const model = cu.show(kind, opts)
    world.cam?.reset(model.view, {})
    model.onChange?.((s, ev) => setSt({ ...s, ev }))
    model.gestures?.(true)
    setM(model); window.__m = model
    const act = new URLSearchParams(location.search).get('act')
    if (act) (async () => { for (const a of act.split(',')) { const [f, ...args] = a.split(':'); await model[f](...args.map((x) => (x === 'true' ? true : x === 'false' ? false : +x))) } })()
    return () => world.reset({})
  }, [world])
  return [m, st]
}
const Bar = ({ children, st }) => (
  <div style={{ position: 'absolute', left: 12, bottom: 12, right: 12, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', background: '#f5ecdfd0', border: '1px solid #1d1b18', padding: 8, fontSize: 12 }}>
    {children}<code style={{ fontSize: 10, opacity: .7 }}>{JSON.stringify(st)}</code>
  </div>
)
const bs = { padding: '2px 8px', border: '1px solid #1d1b18', background: '#fbf6ee' }
const B = ({ on, children }) => <button style={bs} onClick={on}>{children}</button>

function WinchDemo() {
  const [w, st] = useCloseup('winch', {})
  const hold = useRef(0)
  const world = useWorld()
  useEffect(() => world.onTick((dt) => { if (hold.current && w) w.grind(hold.current, dt) }), [w])
  if (!w) return null
  const H = (d) => ({ onPointerDown: () => (hold.current = d), onPointerUp: () => (hold.current = 0), onPointerLeave: () => (hold.current = 0) })
  return <Bar st={st}>
    <B on={() => w.addTurn()}>+ turn</B><B on={() => w.addTurn(-1)}>wrong way</B><B on={() => w.removeTurn()}>- turn</B>
    <B on={() => w.pullByHand(0.15)}>pull by hand</B><B on={() => w.intoSelfTailer()}>self-tailer</B><B on={() => w.outOfSelfTailer()}>out of tailer</B>
    <B on={() => w.handle(!w.state.handle)}>handle</B>
    <button style={bs} {...H(1)}>grind fast (hold)</button><button style={bs} {...H(-1)}>grind slow (hold)</button>
    <B on={() => w.safetyTurn()}>safety turn</B><B on={() => w.ease(0.08)}>ease</B><B on={() => w.flickOff()}>flick off</B>
  </Bar>
}
function CleatDemo() {
  const [c, st] = useCloseup('cleat', {})
  if (!c) return null
  return <Bar st={st}>{[0, 1, 2, 3].map((n) => <B key={n} on={() => c.step(n)}>{['lead', 'O', 'X', 'O'][n]}</B>)}<B on={() => c.lockingHitch(!c.state.hitch)}>locking hitch</B><B on={() => c.load(c.state.load > 0.5 ? 0.1 : 1)}>load</B></Bar>
}
function ClutchDemo() {
  const [c, st] = useCloseup('clutch', {})
  if (!c) return null
  return <Bar st={st && { ev: st.ev, winch: st.winch, tight: st.tight }}>
    {[0, 1, 2].map((i) => <span key={i}><B on={() => (c.state.lines[i].open ? c.close(i) : c.open(i))}>lever {i}</B><B on={() => c.toWinch(c.state.winch === i ? null : i)}>winch {i}</B></span>)}
    <B on={() => c.tighten(!c.state.tight)}>tighten</B><B on={() => c.easeOut(c.state.winch)}>ease out</B>
  </Bar>
}
function JacketDemo() {
  const [j, st] = useCloseup('lifejacket', {})
  if (!j || !j.next) return null
  return <Bar st={st}><B on={() => j.next()}>next</B><B on={() => j.set('off')}>off</B><B on={() => j.fistCheck()}>fist</B><B on={() => j.light(!j.state.light)}>light</B><B on={() => j.hood(!j.state.hood)}>spray hood</B><B on={() => j.clip(j.state.clip === 'jackstay' ? null : 'jackstay')}>clip jackstay</B><B on={() => j.clip('guardwire')}>clip guard wire</B><B on={() => j.tug()}>tug</B></Bar>
}
export default { winch: WinchDemo, cleat: CleatDemo, clutch: ClutchDemo, lifejacket: JacketDemo }
