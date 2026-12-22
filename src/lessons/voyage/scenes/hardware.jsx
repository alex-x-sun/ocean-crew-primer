import { useEffect, useRef, useState } from 'react'
import { useWorld } from '../../../world/Stage3D.jsx'
import * as THREE from 'three'
import { Panel, Btn, Goal, Readout } from '../../../world/ui.jsx'
import { grip, lower } from './aboard.jsx'

// Lesson `hardware` · Winch, Clutch, Cleat. Bench close-ups (place: 'studio', src/world/closeups/).
// The learner's finger is the hand on the rope: circle the drum to lay turns, circle the handle to grind,
// circle the cleat for O-X-O, lift the clutch lever. Whatever they do, the hardware answers; one calm line says why.
// The facts are the handbook's: clockwise, three turns before any load, a fourth turn then the self-tailer,
// two gears, handle away, one safety turn; ease with the flat of the hand; winch tight before a clutch opens; O-X-O.

/** Put a bench model on show and keep its state in React. `setup(model, world)` runs once it is there. */
function useBench(kind, opts, setup) {
  const world = useWorld()
  const [m, setM] = useState(null)
  const [st, setSt] = useState(null)
  const [ev, setEv] = useState(null)
  useEffect(() => {
    world.reset({ place: 'studio', orbit: true })
    const model = world.closeups.show(kind, opts)
    const v0 = typeof opts.view === 'function' ? opts.view(world) : opts.view
    world.cam.reset(narrow(world, lower(v0 || model.view, 0.14)), { orbit: true })
    const off = model.onChange((s, e, i) => { setSt(s); setEv({ e, i, n: Math.random() }); sound(world, e) })
    setup?.(model, world)
    setM(model); setSt(model.state)
    return () => { off(); world.spots?.clear() }
  }, [world])
  return [m, st, ev, world]
}
// On a phone the bench is seen from a little further off, so the whole piece fits the narrow stage.
function narrow(world, view) {
  if ((world.width || 1000) > 560 || !view.pos) return view
  const t = view.target, k = 1.45
  return { ...view, pos: view.pos.map((p, i) => t[i] + (p - t[i]) * k) }
}
const SOUNDS = { turn: 'thunk', wrong: 'whoosh', tailed: 'click', handle: 'click', slip: 'whoosh', flick: 'whoosh', safety: 'thunk', bang: 'pop', open: 'click', close: 'click', step: 'thunk', heavy: 'creak', tight: 'creak' }
function sound(world, e) { if (SOUNDS[e]) world.audio?.play(SOUNDS[e]) }

/** A button that keeps doing something while it is held (mouse, finger, Space or Enter). */
function HoldBtn({ onHold, children, ...rest }) {
  const t = useRef(0)
  const fn = useRef(onHold); fn.current = onHold
  const stop = () => { clearInterval(t.current); t.current = 0 }
  const start = () => { if (t.current) return; fn.current(1 / 30); t.current = setInterval(() => fn.current(1 / 30), 33) }
  useEffect(() => stop, [])
  return (
    <Btn {...rest} onPointerDown={(e) => { e.preventDefault(); start() }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start() }} onKeyUp={stop} onBlur={stop}>{children}</Btn>
  )
}
/** A small bar, 0..1. */
function Bar({ label, value, tone }) {
  return (
    <div className="w3d-readout" style={{ minWidth: '8.5rem' }}>
      <span className="w3d-lbl">{label}</span>
      <span aria-hidden="true" style={{ display: 'block', height: 8, border: '1px solid var(--w3d-ink, #1d1b18)', background: 'rgba(255,255,255,.5)', marginTop: 3 }}>
        <span style={{ display: 'block', height: '100%', width: Math.round(value * 100) + '%', background: tone === 'bad' ? 'var(--color-alert, #c8102e)' : 'var(--color-rust, #d0683a)', transition: 'width .12s linear' }} />
      </span>
    </div>
  )
}
const Row = ({ children, top }) => <div style={{ display: 'flex', gap: '.4rem .75rem', alignItems: 'flex-end', flexWrap: 'wrap', marginTop: top ? '.5rem' : 0 }}>{children}</div>
const Say = ({ children }) => (children ? <p style={{ margin: '.45rem 0 0', maxWidth: '19rem' }}>{children}</p> : null)
const WINCH_VIEW = { pos: [0.6, 0.76, 0.93], target: [0.08, 0.05, -0.01], fov: 30, frame: 'world', abs: true, rMin: 0.25, rMax: 6 }
// Grinding: the handle sweeps a wide circle, so on a wide screen the winch stands left of the card and below the goal.
const shift = (v, r, u) => ({ ...v, pos: [v.pos[0] + 0.875 * r, v.pos[1] + u, v.pos[2] - 0.484 * r], target: [v.target[0] + 0.875 * r, v.target[1] + u, v.target[2] - 0.484 * r] })
const back = (v, k) => ({ ...v, pos: v.pos.map((p, i) => v.target[i] + (p - v.target[i]) * k) })
const GRIND_VIEW = (world) => ((world.width || 1000) > 560 ? shift(back(WINCH_VIEW, 1.2), 0.07, 0.07) : shift(WINCH_VIEW, 0, 0.02))
/** A grip on the tail of the line: drag it away from the drum to pull (or towards it to ease). Springs back: hand over hand. */
function useTail(world, m, on, { label, verbs, toward = false, act }) {
  const fn = useRef(act); fn.current = act
  const [hands] = useState(() => !!world?.grab?.add)
  useEffect(() => {
    if (!m || !on || !world.grab?.add) return
    let v = 0
    const dir = new THREE.Vector3()
    const at = new THREE.Vector3()
    return grip(world, { id: 'tail', kind: 'pull', at: () => at.copy(m.point('drum')).lerp(m.point('tail'), 0.5), spring: true, min: 0, max: 1, travel: 0.32, label, verbs, gauge: false,
      axis: () => { dir.copy(m.point('tail')).sub(m.point('drum')).setY(0).normalize(); return toward ? dir.multiplyScalar(-1) : dir },
      value: () => v, set: (n) => { const d = n - v; v = n; if (d > 0) fn.current(d) }, load: () => m.state.load || 0 })
  }, [world, m, on])
  return hands
}
const turnsWord = (n) => (n === 0 ? 'no turns' : n === 1 ? '1 turn' : n + ' turns')
/** Ratchet clicks while the drum goes round. */
function useRatchet(world, m) {
  useEffect(() => {
    if (!m) return
    let last = m.v.drumA
    return world.onTick(() => { if (Math.abs(m.v.drumA - last) > 0.7) { last = m.v.drumA; world.audio?.play('ratchet') } })
  }, [world, m])
}

/* WinchLoad — the learner circles a finger round the drum to lay turns (clockwise grips, the other way falls off),
   pulls the sheet by hand (it slips back with fewer than three turns once there is load), then taps the jaws:
   the fourth turn goes on and the line climbs into the self-tailer. */
export function WinchLoad({ done }) {
  const [say, setSay] = useState(null)
  const [w, st, ev, world] = useBench('winch', { turns: 0, load: 0, view: WINCH_VIEW }, (m) => { m.handleObj.visible = false; m.gestures(true) })
  useRatchet(world, w)
  useEffect(() => {
    if (!ev || !w) return
    const s = w.state
    if (ev.e === 'wrong') setSay('Anticlockwise it has nothing to bite on and falls straight off. Clockwise, always.')
    else if (ev.e === 'slip') setSay('Fewer than three turns: the load goes straight through to your hands. Three, before you take any weight.')
    else if (ev.e === 'heavy') setSay(s.turns >= 3 ? 'Too heavy to pull by hand now. One more turn and up into the self-tailer.' : 'Fewer than three turns: the load goes straight through to your hands. Three, before you take any weight.')
    else if (ev.e === 'needTurns') setSay('Fill the drum first: three turns, and the self-tailer takes the fourth.')
    else if (ev.e === 'tailed') { setSay('Four turns, and the jaws hold the tail. Both hands are free for the handle.'); world.fx.flash?.(w.point('tailer'), 'good') }
    if (ev.e === 'wrong' || ev.e === 'slip') world.fx.flash?.(w.point('drum'), 'off')
    else if (ev.e === 'turn') setSay(s.turns === 3 ? 'Three turns: enough friction to take a load. Now pull.' : s.turns > 3 ? null : 'And another.')
  }, [ev])
  const heavy = !!st && st.load > 0.3
  useEffect(() => {
    if (!w || !st) return
    world.spots.set([
      !st.tailed && { id: 'drum', at: () => w.point('top'), label: st.turns ? turnsWord(st.turns) : 'Circle the drum', sub: st.turns ? null : 'clockwise, seen from above', state: st.turns < 3 ? 'pulse' : 'idle', side: 't', onTap: () => w.addTurn(1) },
      st.turns >= 3 && !st.tailed && { id: 'tailer', at: () => w.point('tailer'), label: 'Self-tailer', sub: 'tap: fourth turn, into the jaws', state: heavy ? 'pulse' : 'idle', side: 'l', onTap: () => w.intoSelfTailer() },
    ].filter(Boolean))
  }, [w, st?.turns, st?.tailed, heavy])
  const pull = (k = 0.035) => { w.pullByHand(k); if (w.state.turns < 3 && w.state.load > 0.2) w._checkSlip() }
  const hands = useTail(world, w, !!st && !st.tailed, { label: 'Tail', verbs: ['', 'pull'], act: (d) => pull(d * 0.9) })
  return (
    <>
      {st && <Goal title="Load the winch: three turns, pull in the slack, into the self-tailer" hold={0.5} onDone={done} doneText="Loaded and self-tailing. Both hands free for the handle."
        checks={[
          { label: st.turns >= 3 ? 'Three turns on, clockwise' : `${turnsWord(st.turns)} on: three, clockwise`, ok: st.turns >= 3, off: say && st.turns < 3 && ev?.e !== 'turn' ? say : 'run your finger round the drum, clockwise seen from above' },
          { label: 'Slack pulled in by hand', ok: heavy || st.tailed, off: 'drag the tail of the line away from the winch, hand over hand' },
          { label: 'Fourth turn, up into the self-tailer', ok: st.tailed, off: 'tap the self-tailer on top' },
        ]} />}
      {st && (
        <Panel at="br">
          <Row><Readout label="On the drum" value={turnsWord(st.turns)} /><Bar label="Load" value={st.load} tone={st.slipping ? 'bad' : null} /></Row>
          <Say>{say}</Say>
          <Row top>
            {!st.tailed && !hands && <HoldBtn tone="pop" onHold={() => pull()}>Pull (hold)</HoldBtn>}
            {!st.tailed && st.turns > 0 && <Btn onClick={() => w.removeTurn()}>Turn off</Btn>}
            <Btn onClick={() => { w.set({ turns: 0, tailed: false, load: 0, handle: false, safety: false }); setSay(null) }}>Start again</Btn>
          </Row>
        </Panel>
      )}
    </>
  )
}

/* WinchGrind — opens loaded and self-tailing. Tap the handle to drop it in; circle to wind (clockwise is the fast gear and
   goes stiff as the load builds, the other way is the low gear); tap the handle again to stow it; tap the tail for the safety turn. */
export function WinchGrind({ done }) {
  const [say, setSay] = useState(null)
  const [w, st, ev, world] = useBench('winch', { turns: 4, view: GRIND_VIEW }, (m) => { m.set({ turns: 4, tailed: true, load: 0.22 }); m.gestures(true) })
  useRatchet(world, w)
  const full = !!st && st.load > 0.93
  const [handsG] = useState(() => !!world?.grab?.add)
  useEffect(() => {
    if (!ev || !w) return
    const s = w.state
    if (ev.e === 'needHandle') setSay('Nothing to wind with yet. Tap the handle.')
    else if (ev.e === 'safety') { setSay('One loose turn over the top. A stray boot cannot kick the line out of the jaws now.'); world.fx.flash?.(w.point('top'), 'good') }
    else if (ev.e === 'handle') setSay(s.handle ? 'It clicks home. One way round is the fast gear, the other way the low gear. The drum only ever turns one way.' : s.load > 0.93 ? 'Back in its pocket, every time. Left in the winch it trips someone, or goes over the side.' : null)
    else if (ev.e === 'grind' && s.gear === 1 && s.load > 0.5 && s.load < 0.93) setSay('Going stiff? Wind the other way: that is the low gear.')
    else if (ev.e === 'grind' && s.gear === 2 && s.load < 0.93) setSay('Low gear: slower, and much easier.')
  }, [ev])
  useEffect(() => { if (full && w?.state.handle) setSay('Bar tight. That is enough: stop, and take the handle out.') }, [full])
  useEffect(() => {
    if (!w || !st) return
    world.spots.set([
      !st.safety && !(st.handle && !full && handsG) && { id: 'handle', at: () => (w.state.handle ? w.point('top') : w.point('handle')), label: st.handle && full ? 'Handle out' : 'Winch handle', sub: st.handle ? (full ? 'tap to stow it' : 'drag the handle round') : 'tap to put it in', state: (!st.handle && !full) || (st.handle && full) ? 'pulse' : 'idle', side: 't', onTap: () => w.handle(!w.state.handle) },
      full && !st.handle && !st.safety && { id: 'safe', at: () => w.point('tail'), label: 'Safety turn', sub: 'tap: one more turn over the top', state: 'pulse', side: 'l', onTap: () => w.safetyTurn() },
    ].filter(Boolean))
  }, [w, st?.handle, st?.safety, full])
  // the handle is a grip: drag it round. Clockwise is the fast gear, the other way the low gear.
  const handleIn = !!st && st.handle
  useEffect(() => {
    if (!w || !handleIn || full || !world.grab?.add) return
    let turns = 0
    const knob = w.handleObj.getObjectByName('grip')
    const at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    return grip(world, { id: 'handle', kind: 'turn', at: () => (knob ? knob.getWorldPosition(at) : at.copy(w.point('top'))), centre: () => w.point('top'), normal: () => up,
      label: 'Handle', verbs: ['low gear', 'fast gear'], gauge: false, load: () => (w.state.gear === 1 ? Math.max(0, (w.state.load - 0.45) / 0.55) * 0.6 : 0),
      value: () => turns, set: (n) => { const d = n - turns; turns = n; w.grindBy(d * Math.PI * 2) } })
  }, [world, w, handleIn, full])
  return (
    <>
      {st && <Goal title="Wind the sheet bar tight, then make the winch safe" hold={0.5} onDone={done} doneText="Tight, handle away, safety turn on."
        checks={[
          { label: 'Handle in', ok: st.handle || full, off: 'tap the winch handle to put it in' },
          { label: 'Wound bar tight', ok: full, off: st.load > 0.5 && st.gear === 1 ? 'going stiff: wind the other way for the low gear' : 'drag the handle round and round' },
          { label: 'Handle out and stowed', ok: full && !st.handle, off: 'tap the handle to take it out' },
          { label: 'Safety turn over the top', ok: !!st.safety, off: 'tap the tail of the line' },
        ]} />}
      {st && (
        <Panel at="br">
          <Row><Bar label="Load on the sheet" value={st.load} /><Readout label="Gear" value={st.gear === 1 ? 'fast' : st.gear === 2 ? 'low' : '·'} /></Row>
          <Say>{say}</Say>
          <Row top>
            {st.handle && !full && !handsG && <HoldBtn tone="pop" onHold={(dt) => w.grind(1, dt)}>Wind ↻</HoldBtn>}
            {st.handle && !full && !handsG && <HoldBtn tone="pop" onHold={(dt) => w.grind(-1, dt)}>Wind ↺</HoldBtn>}
            <Btn onClick={() => { w.set({ turns: 4, tailed: true, load: 0.22, handle: false, safety: false }); setSay(null) }}>Start again</Btn>
          </Row>
        </Panel>
      )}
    </>
  )
}

/* WinchEase — opens loaded with the safety turn on. Tap the self-tailer to take the line out; hold the palm on the turns
   to surge the line out a little at a time; tap the top to lift and flick the turns off. Flicking a bar-tight line goes with a bang. */
const LOADED = { turns: 4, tailed: true, safety: true, load: 0.9, handle: false }
export function WinchEase({ done }) {
  const [say, setSay] = useState(null)
  const [w, st, ev, world] = useBench('winch', { turns: 4, view: WINCH_VIEW }, (m) => { m.handleObj.visible = false; m.set(LOADED) })
  const hard = useRef(false)
  const [ran, setRan] = useState(null)
  const handsE = useTail(world, w, !!st && !st.tailed && st.turns > 1, { label: 'Palm on the turns', verbs: ['', 'ease'], toward: true, act: (d) => w.ease(d * 0.5) })
  useEffect(() => {
    if (!ev || !w) return
    if (ev.e === 'untailed') setSay('Out of the jaws and kept tight in your hand. The turns are holding it now, not the self-tailer.')
    else if (ev.e === 'needUntail') setSay('It is locked in the self-tailer. Take it out first.')
    else if (ev.e === 'ease') setSay('Flat of the hand on the turns, fingers clear. The other hand feeds the line and it creeps round the drum.')
    else if (ev.e === 'flick') setSay(hard.current ? 'That went with a bang: the sheet was bar tight. Ease the pressure off first, then lift and flick.' : 'Straight up, and the turns spin off the top. All but the last, which takes the twists out as the sheet runs.')
    else if (ev.e === 'ran') { world.audio?.play('flog'); setRan(hard.current ? 'bang' : 'ok') }
  }, [ev])
  const light = !!st && st.load < 0.6
  useEffect(() => {
    if (!w || !st) return
    world.spots.set([
      st.tailed && { id: 'out', at: () => w.point('tailer'), label: 'Out of the self-tailer', sub: st.safety ? 'safety turn off, then out' : 'tap, and keep it tight', state: 'pulse', side: 'l', onTap: () => w.outOfSelfTailer() },
      !st.tailed && st.turns > 1 && { id: 'flick', at: () => w.point('top'), label: 'Lift and flick', sub: 'tap: let it all go', state: light ? 'pulse' : 'idle', side: 't', onTap: () => { hard.current = w.state.load > 0.6; w.flickOff() } },
    ].filter(Boolean))
  }, [w, st?.tailed, st?.safety, st?.turns, light])
  const gone = !!st && !st.tailed && st.turns <= 1
  return (
    <>
      {st && <Goal title="Let a loaded sheet go: ease it first, then flick it off" hold={0.5} onDone={done} doneText="Eased, then gone. Every line has two ends: look where the other one went."
        checks={[
          { label: 'Out of the self-tailer, kept tight', ok: !st.tailed, off: 'tap the self-tailer to take the line out' },
          { label: 'Eased until the load is light', ok: (!st.tailed && light && ran !== 'bang') || ran === 'ok', off: ran === 'bang' ? 'it went with a bang: load it again and ease before you flick' : 'drag the tail towards the winch to surge a little out' },
          { label: 'Lifted and flicked off', ok: ran === 'ok', off: ran === 'bang' ? 'load it again' : 'tap the top of the winch' },
        ]} />}
      {st && (
        <Panel at="br">
          <Bar label="Load on the sheet" value={st.load} />
          <Say>{say}</Say>
          <Row top>
            {!st.tailed && !gone && !handsE && <HoldBtn tone="pop" onHold={() => w.ease(0.03)}>Palm on, ease (hold)</HoldBtn>}
            <Btn onClick={() => { w.set(LOADED); setSay(null); setRan(null) }}>Load it again</Btn>
          </Row>
        </Panel>
      )}
    </>
  )
}

// the bench sits a little low in the picture, so a lever standing open stays clear of the hint bar
const CLUTCH_VIEW = { pos: [0.8, 0.8, 0.94], target: [0.08, 0.15, 0.12], fov: 32, frame: 'world', abs: true, rMin: 0.25, rMax: 6 }
/* Clutch — a loaded halyard in a clutch. Lift the lever (tap or drag it up) and it bangs open and the line runs.
   Tap the winch to wrap it, tap again to wind it tight: the load moves to the winch, and the lever lifts with a finger. */
export function Clutch({ done }) {
  const [say, setSay] = useState(null)
  const [safe, setSafe] = useState(false)
  const act = useRef(null)
  const [c, st, ev, world] = useBench('clutch', { loaded: [true, false, false], view: CLUTCH_VIEW }, (m) => { m.gestures(true, (what, i) => { if (what === 'winch') { act.current?.(); return true } return what === 'lever' && i !== 0 }) })
  const L = st?.lines[0]
  const held = !!st && st.winch === 0 && st.tight
  act.current = () => { const cs = c?.state; if (!cs || cs.lines[0].open || cs.lines[0].load < 0.3) return; if (cs.winch !== 0) c.toWinch(0); else if (!cs.tight) c.tighten(true) }
  useEffect(() => {
    if (!ev || !c || (ev.i != null && ev.i !== 0)) return
    if (ev.e === 'bang') setSay('The whole load, let go at once: the lever kicks and the halyard runs. On a real boat that is the sail coming down on the crew.')
    else if (ev.e === 'winch') setSay(c.state.winch === 0 ? 'Round the winch: three turns and into the self-tailer. It is not carrying anything yet.' : null)
    else if (ev.e === 'tight') setSay('A few turns of the handle and the winch has the load. The clutch is holding nothing.')
    else if (ev.e === 'open') { if (c.state.winch === 0) { setSay('It lifts with one finger. The line is on the winch, under control: ease it there.'); setSafe(true); world.fx.flash?.(c.point('lever0'), 'good') } }
    if (ev.e === 'bang') world.fx.flash?.(c.point('lever0'), 'off')
    else if (ev.e === 'eased') setSay('Eased out on the winch, as slowly as you like.')
    else if (ev.e === 'close') setSay(c.state.winch === 0 ? 'Closed while the winch holds the line. Now the winch can be freed for another job.' : null)
    else if (ev.e === 'reload') setSay(null)
  }, [ev])
  const ran = !!L && L.load < 0.3
  useEffect(() => {
    if (!c || !st) return
    world.spots.set([
      { id: 'lever', at: () => c.point('lever0'), label: 'Clutch lever', sub: L.open ? 'push down to close' : held ? 'lifts easily now' : 'holding the main halyard', state: held && !L.open ? 'pulse' : 'idle', side: 't', onTap: () => (c.state.lines[0].open ? c.close(0) : c.open(0)) },
      !L.open && !ran && !held && { id: 'winch', at: () => c.point('winch'), label: 'Winch', sub: st.winch === 0 ? 'tap: wind it tight' : 'tap: take the line round it', state: 'pulse', side: 'r', onTap: () => act.current() },
    ].filter(Boolean))
  }, [c, L?.open, st?.winch, st?.tight, ran])
  const onClutch = !L ? 0 : held ? 0 : L.load, onWinch = !L ? 0 : held ? L.load : 0
  return (
    <>
      {st && <Goal title="Open a loaded clutch without letting the halyard run" hold={0.5} onDone={done} doneText="Winch tight first, then the lever. Nothing moved."
        checks={[
          { label: 'Line taken round the winch', ok: st.winch === 0 || safe, off: ran ? 'the halyard ran: tap “Hoist it again”, then winch first' : 'tap the winch (or lift the lever and see what happens)' },
          { label: 'Wound tight: the winch has the load', ok: held || safe, off: 'tap the winch again to wind it tight' },
          { label: 'Lever lifted with one finger', ok: safe, off: 'now lift the clutch lever' },
        ]} />}
      {st && (
        <Panel at="br">
          <Row><Bar label="Load on the clutch" value={onClutch} tone={L.open ? 'bad' : null} /><Bar label="Load on the winch" value={onWinch} /></Row>
          <Say>{say}</Say>
          <Row top>
            {L.open && held && !ran && L.load > 0.05 && <Btn tone="pop" onClick={() => c.easeOut(0)}>Ease it on the winch</Btn>}
            {(ran || L.open) && <Btn onClick={() => { c.reload(0); setSay(null) }}>Hoist it again</Btn>}
          </Row>
        </Panel>
      )}
    </>
  )
}

/* CleatOXO — circle a finger round the cleat and the mooring line follows: a round turn, a figure of eight, a round turn.
   Going on past the last O is allowed and answered; "Load it" pulls the line bar tight, "Let go" takes it all off. */
export function CleatOXO({ done }) {
  const [say, setSay] = useState(null)
  const [c, st, ev] = useBench('cleat', {}, (m) => { m.gestures(true); m.load(0.35) })
  const n = st?.step ?? 0
  useEffect(() => {
    if (!ev || !c) return
    if (ev.e === 'extra') setSay('More turns do not hold more. They only take longer to get off when you are in a hurry.')
    else if (ev.e === 'step') {
      const k = c.state.step
      if (k) setSay(k === 1 ? 'O: a full turn round the base. This turn takes the load.' : k === 2 ? 'X: over the top, under a horn and back across: a figure of eight.' : 'O again, and that is all it needs. It holds a heavy boat and it will never jam.')
    }
  }, [ev])
  const [tight, setTight] = useState(false)
  return (
    <>
      {st && <Goal title="Make fast on the cleat: O, X, O" hold={0.5} onDone={done} doneText="O · X · O. Made fast, and it will never jam."
        checks={[
          { label: 'O: a round turn round the base', ok: n >= 1, off: 'run your finger round the cleat: the line follows' },
          { label: 'X: a figure of eight over the top', ok: n >= 2, off: 'keep going: cross over the top' },
          { label: 'O: one more round turn', ok: n >= 3, off: 'once more round to finish' },
        ]} />}
      {st && (
        <Panel at="br">
          <div aria-label={`${n} of 3 laid`} style={{ display: 'flex', gap: '.5rem', fontFamily: 'var(--s-serif, Georgia, serif)', fontSize: '1.6rem', fontWeight: 650, lineHeight: 1 }}>
            {['O', 'X', 'O'].map((l, i) => <span key={i} style={{ opacity: i < n ? 1 : 0.22, transition: 'opacity .25s' }}>{l}</span>)}
          </div>
          <Say>{say}</Say>
          <Row top>
            {n < 3 && <Btn tone="pop" onClick={() => c.step(n + 1)}>{['Round turn', 'Figure of eight', 'Round turn'][n]}</Btn>}
            {n > 0 && <Btn onClick={() => { c.load(tight ? 0.35 : 1); setTight(!tight); if (!tight) setSay(n < 3 ? 'It holds even now, but only while someone keeps hold of the tail.' : 'Bar tight, and nothing moves.') }}>{tight ? 'Slacken' : 'Load it'}</Btn>}
            {n > 0 && <Btn onClick={() => { c.step(0); c.load(0.35); setTight(false); setSay(n >= 3 ? 'Three movements and it is off, loaded or not.' : null) }}>Let go</Btn>}
          </Row>
        </Panel>
      )}
    </>
  )
}
