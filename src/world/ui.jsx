// Controls a scene lays over the 3D canvas, in the page's own style (ink outlines, card colour, mono labels).
//   <Panel at="br|bl|tr|tl|bc|tc" title>…</Panel>      a card pinned to a corner of the stage
//   <Slider label value onChange min max step unit left right />
//   <Btn on onClick>…</Btn> · <Seg options={[{ id, label }] | ['a','b']} value onChange />
//   <Call who="Skipper" text="Ready about?" at="tc" tone="call|reply|alarm" />    a shouted call
//   <Readout label value unit tone /> · <Hint>one line telling what to do</Hint>
//   <Goal title checks={[{ label, ok, off }]} hold doneText onDone />    what a `do` step asks for, ticking live, then "done"
//   <Helm onSteer value />     the one steering control: wheel or tiller by boat, always in the same place
// (Things a learner pulls, turns or slides are grips on the boat itself: world.grab, see grab.js.)
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useWorld } from './Stage3D.jsx'
const cx = (...a) => a.filter(Boolean).join(' ')
const clampN = (v, a, b) => Math.min(b, Math.max(a, v))

export function Panel({ at = 'br', title, className, children, style }) {
  return (
    <div className={cx('w3d-panel', 'w3d-at-' + at, className)} style={style}>
      {title && <div className="w3d-panel-title">{title}</div>}
      {children}
    </div>
  )
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, unit = '', left, right, format }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <label className="w3d-slider">
      <span className="w3d-slider-top">
        <span className="w3d-lbl">{label}</span>
        <span className="w3d-slider-val">{format ? format(value) : Math.round(value * 100) / 100}{unit}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--pct': pct + '%' }}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
      {(left || right) && <span className="w3d-slider-ends"><span>{left}</span><span>{right}</span></span>}
    </label>
  )
}

export function Btn({ on, tone, className, children, ...rest }) {
  return <button type="button" className={cx('w3d-btn', on && 'on', tone && 'w3d-btn-' + tone, className)} {...rest}>{children}</button>
}

export function Seg({ options, value, onChange, label }) {
  const opts = options.map((o) => (typeof o === 'object' ? o : { id: o, label: String(o) }))
  return (
    <div className="w3d-seg-wrap">
      {label && <span className="w3d-lbl">{label}</span>}
      <div className="w3d-seg" role="group" aria-label={label}>
        {opts.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} className={cx(o.id === value && 'on')} onClick={() => onChange(o.id)}>{o.label}</button>)}
      </div>
    </div>
  )
}

export function Call({ who, text, at = 'tc', tone = 'call' }) {
  if (!text) return null
  return (
    <div key={text} className={cx('w3d-call', 'w3d-at-' + at, 'w3d-call-' + tone)} role="status">
      {who && <span className="w3d-call-who">{who}</span>}
      <span className="w3d-call-text">{text}</span>
    </div>
  )
}

export function Readout({ label, value, unit, tone }) {
  return (
    <div className={cx('w3d-readout', tone && 'w3d-tone-' + tone)}>
      <span className="w3d-lbl">{label}</span>
      <span className="w3d-readout-v">{value}{unit && <small>{unit}</small>}</span>
    </div>
  )
}

export function Hint({ at = 'tc', children }) {
  return <div className={cx('w3d-hint', 'w3d-at-' + at)}><span className="w3d-hint-dot" aria-hidden="true" />{children}</div>
}

/** What this step asks of the learner, in one line that never leaves the picture, with a live ○/✓ for each thing that
 *  has to be true. The first thing that is not yet true says what is off. When all of it has held for `hold` seconds the
 *  goal is met: a plain "done" line, once, and `onDone`. Nothing is scored and nothing ends: the learner can go on playing.
 *    checks: [{ label, ok, off }]   (label may be left out when there is only one)   ·   done: force the met state */
export function Goal({ title, checks = [], hold = 0.8, doneText = 'Done.', onDone, done: forced, at = 'tc', children }) {
  const world = useWorld()
  const all = checks.length > 0 && checks.every((c) => c.ok)
  const [met, setMet] = useState(false)
  const cb = useRef(onDone); cb.current = onDone
  const fired = useRef(false)
  useEffect(() => {
    if (met || !(all || forced)) return
    const t = setTimeout(() => setMet(true), forced ? 0 : hold * 1000)
    return () => clearTimeout(t)
  }, [all, forced, met, hold])
  useEffect(() => {
    if (!met || fired.current) return
    fired.current = true
    try { navigator.vibrate?.([10, 40, 18]) } catch { /* no buzzer */ }
    if (cb.current) cb.current(); else { try { world?.audio?.play?.('chime') } catch { /* silent is fine */ } }
  }, [met, world])
  const off = !met && checks.find((c) => !c.ok && c.off)
  const many = checks.length > 1 || (checks.length === 1 && checks[0].label)
  return (
    <div className={cx('w3d-hint', 'w3d-goal', 'w3d-at-' + at, met && 'w3d-goal-met', !met && all && 'w3d-goal-holding')} role="status" aria-live="polite">
      <div className="w3d-goal-top">
        <span className="w3d-goal-mark" aria-hidden="true">{met ? '✓' : ''}</span>
        <span className="w3d-goal-k">{met ? 'Done' : 'Goal'}</span>
        <span className="w3d-goal-title">{met ? doneText : title}</span>
      </div>
      {many && !met && (
        <ul className="w3d-goal-checks">
          {checks.map((c, i) => <li key={c.label || i} className={c.ok ? 'ok' : ''}><i aria-hidden="true">{c.ok ? '✓' : ''}</i>{c.label}</li>)}
        </ul>
      )}
      {off && <div className="w3d-goal-off" key={off.off}>{off.off}</div>}
      {children}
    </div>
  )
}

/** The helm: the one steering control, the same in every scene. A wheel, or a tiller on a boat that has one. Drag it
 *  sideways (or hold ← → on it, or A / D anywhere) and the rudder goes over; let go and it centres. The wheel or tiller
 *  on the boat herself is a grip that does the same. It always sits at the bottom left of the picture (on a phone,
 *  first under it) wherever the scene writes it; `inline` leaves it where it is written.
 *    onSteer(rudderDeg)  while the learner is steering   ·   value: a rudder angle to show while nobody is steering */
export function Helm({ max = 30, tiller: asTiller, label: lbl, onSteer, value, inline, at = 'bl', grip = true }) {
  const world = useWorld()
  // a boat with no wheel is steered with a tiller: show that instead (the model may land after the first paint)
  const [, setLanded] = useState(0)
  useEffect(() => world?.boat?.onLoad?.(() => setLanded((n) => n + 1)), [world])
  const tiller = asTiller ?? (!!world?.boat?.has?.('tiller') && !world.boat.has('wheel'))
  const label = lbl ?? (tiller ? 'Tiller' : 'Wheel')
  const [v, setV] = useState(0)
  const held = useRef(false), key = useRef(0), cur = useRef(0)
  const steer = useRef(onSteer); steer.current = onSteer
  const shown = useRef(value); shown.current = value
  useEffect(() => {
    if (!world) return
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target.type !== 'range'
    const down = (e) => { if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'a') key.current = -1; if (k === 'd') key.current = 1 }
    const up = (e) => { const k = e.key.toLowerCase(); if ((k === 'a' && key.current === -1) || (k === 'd' && key.current === 1)) key.current = 0 } // letting go of A while D is down must not centre the helm
    addEventListener('keydown', down); addEventListener('keyup', up)
    // the wheel (or tiller) on the boat is a grip too
    const grips = []
    const aft = world.camera.position.clone(), c = aft.clone() // (three.js itself stays out of this file: it is loaded before the world is)
    const setFrac = (f) => { cur.current = clampN(f, -1, 1) * max; setV(cur.current) }
    const hand = { onStart: () => { held.current = true }, onEnd: () => { held.current = false }, value: () => cur.current / max, set: setFrac, min: -1, max: 1, gauge: false, near: 16 }
    const arm = () => {
      const b = world.boat, g = world.grab
      if (!grip || !g || !b?.group) return
      for (let i = grips.length - 1; i >= 0; i--) { const part = grips[i].id.slice(5); if (!b.has?.(part) || g.get(grips[i].id) !== grips[i]) { grips[i].remove(); grips.splice(i, 1) } } // another boat came alongside
      for (const part of ['wheel', 'wheel_p', 'wheel_s']) {
        if (!b.has?.(part) || g.get('helm:' + part)) continue
        grips.push(g.add({ ...hand, id: 'helm:' + part, kind: 'turn', centre: 'part:' + part, radius: () => g.radius(part, 0.45) * 0.97, perTurn: 2.4,
          normal: () => aft.set(0, 0, 1).transformDirection(b.group.matrixWorld), verbs: ['port', 'starboard'] }))
      }
      if (b.has?.('tiller') && !b.has('wheel') && !g.get('helm:tiller')) {
        const end = (side) => (out) => { const p = world.spots.locate('part:tiller', c); if (!p) return false; return out.set(side * 0.5, 0, 0).transformDirection(b.group.matrixWorld).multiplyScalar(0.5).add(p) }
        grips.push(g.add({ ...hand, id: 'helm:tiller', kind: 'slide', at: 'part:tiller', a: end(1), b: end(-1), verbs: ['turn to port', 'turn to starboard'] }))
      }
    }
    let n = 0
    const off = world.onTick((dt) => {
      if (n++ % 20 === 0) arm() // world.reset clears every grip: put the helm's own back
      let t = cur.current
      if (key.current) t = clampN(t + key.current * 70 * dt, -max, max)
      else if (!held.current) {
        const want = Number.isFinite(shown.current) ? clampN(shown.current, -max, max) : 0
        if (t !== want) t = Math.abs(t - want) < 0.5 ? want : want + (t - want) * Math.exp(-5 * dt)
      }
      if (t !== cur.current) { cur.current = t; setV(t) }
      const mine = held.current || key.current
      if (world.boat?.state && (!world.sim?.opts?.autoHelm || mine)) world.boat.state.rudder = cur.current
      if (mine && Math.abs(cur.current) > 2) steer.current?.(cur.current)
    }, -1)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); off(); for (const g of grips) g.remove(); if (world.boat?.state) world.boat.state.rudder = 0 }
  }, [world, max, grip])
  const set = (n) => { cur.current = n; setV(n) }
  const release = () => { held.current = false }
  const body = (
    <label className={cx('w3d-wheel', 'w3d-helm', !inline && 'w3d-at-' + at, !inline && 'w3d-helm-dock')}>
      <span className="w3d-lbl">{label} <small>drag · A D</small></span>
      <span className="w3d-wheel-box">
        {tiller ? (
          // from above: the tiller goes one way, the rudder blade (and the bow) the other
          <svg viewBox="-50 -50 100 100" aria-hidden="true">
            <path d="M-13 50 C-15 30 -15 22 -12 12 H12 C15 22 15 30 13 50" fill="none" stroke="currentColor" strokeWidth="3" opacity=".35" />
            <g style={{ transform: `rotate(${-v * 1.3}deg)`, transformOrigin: '0px 12px', transition: 'transform .06s linear' }}>
              <line x1="0" y1="12" x2="0" y2="-44" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
              <line x1="0" y1="12" x2="0" y2="40" stroke="currentColor" strokeWidth="8" strokeLinecap="round" opacity=".55" />
              <circle cy="-44" r="5.5" fill="#d0683a" />
            </g>
            <circle cy="12" r="4.5" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="-50 -50 100 100" aria-hidden="true" style={{ transform: `rotate(${v * 3}deg)` }}>
            <circle r="42" fill="none" stroke="currentColor" strokeWidth="5" />
            <circle r="7" fill="currentColor" />
            {[0, 60, 120, 180, 240, 300].map((a) => <line key={a} x1="0" y1="0" x2="0" y2="-48" stroke="currentColor" strokeWidth="3" strokeLinecap="round" transform={`rotate(${a})`} />)}
            <circle cy="-42" r="4.5" fill="#d0683a" />
          </svg>
        )}
        <input type="range" aria-label={label} min={-max} max={max} step="1" value={Math.round(v)}
          onChange={(e) => { held.current = true; set(parseFloat(e.target.value)) }}
          onPointerDown={() => { held.current = true }} onPointerUp={release} onPointerCancel={release} onKeyUp={release} onBlur={release} />
      </span>
      <span className="w3d-wheel-ends"><span>◀ port</span><span>starboard ▶</span></span>
    </label>
  )
  if (inline) return body
  const dock = world?.host?.parentElement?.querySelector(':scope > .w3d-ui')
  return dock ? createPortal(body, dock) : body
}
