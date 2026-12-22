import { useEffect, useRef, useState } from 'react'
import { Panel, Btn, Readout, Hint, Goal, Helm } from '../../../world/ui.jsx'
import { useScene, pv, near, useLive, beside, wrap360, kn } from './_sailing.jsx'
import { is } from '../../../boats.js'

// Lesson `points` · Points of Sail. Open sea, wind from the north, 12 kn. The learner steers; the sails look after themselves.

const POINTS = [['close-hauled', 40, 55], ['close reach', 55, 80], ['beam reach', 80, 105], ['broad reach', 105, 155], ['run', 155, 180]]
const pointOf = (a) => (a < 40 ? 'in irons' : (POINTS.find((p) => a < p[2]) || POINTS[4])[0])
const NOTES = {
  'in irons': 'Head to wind: sails flapping, no drive, no steering.',
  'close-hauled': 'As close to the wind as she will sail. Sails hauled almost fully in. Also called beating.',
  'close reach': 'Just off close-hauled. Sails eased a little.',
  'beam reach': 'Wind across the boat. Sails about half way out. Usually the fastest.',
  'broad reach': 'Wind over the back quarter. Sails well out.',
  run: 'Wind behind. Sails right out. Slow and rolly dead downwind: better to sail at an angle and gybe.',
}
const narrow = () => typeof window !== 'undefined' && window.innerWidth <= 640
const TINT = [0x1f63a0, 0x2f86ce, 0x2f8a43, 0x2f86ce, 0x1f63a0]

/** The wind rose on the sea: the no-go wedge and five points of sail each side. Returns { light(name, side) }. */
function paintRose(world, { radius = 23, inner = 8, labels = true } = {}) {
  const parts = {}, tints = {}
  parts['in irons'] = [world.fx.sector({ from: 320, to: 40, radius, inner, color: 0xc8102e, opacity: 0.2, label: labels ? 'NO-GO ZONE' : undefined })]
  POINTS.forEach(([name, a, b], i) => {
    parts[name + ':e'] = [world.fx.sector({ from: a, to: b, radius, inner, color: TINT[i], opacity: 0.12, label: labels ? name : undefined })]
    parts[name + ':w'] = [world.fx.sector({ from: 360 - b, to: 360 - a, radius, inner, color: TINT[i], opacity: 0.12 })]
    tints[name + ':e'] = tints[name + ':w'] = TINT[i]
  })
  let lit = null
  return {
    light(name, side) {
      const key = name === 'in irons' ? name : name + ':' + side
      if (key === lit) return
      lit = key
      for (const k in parts) for (const h of parts[k]) {
        const m = h.object.material, on = k === key, irons = k === 'in irons'
        m.opacity = on ? (irons ? 0.5 : 0.62) : irons ? 0.2 : 0.1
        if (!irons) m.color.setHex(on ? 0xf2c230 : tints[k]) // the sector she is in turns signal yellow: unmissable on blue water
      }
    },
  }
}
// to one side of north, so its label is clear of the hint bar at the top of the picture
const windArrow = (world, r = 29, x = -15) => world.fx.arrow({ flat: true, from: [x, -r + 3], dir: 180, len: 9, width: 2, color: 0x1f63a0, label: 'WIND', rel: 'boat' })

/* SteerRound: north-up view from above; a wind rose is painted on the sea round the boat and the sector the bow is
   in lights up. The learner steers with the wheel; the sails trim themselves; a row of dots fills as each point of sail is visited. */
export function SteerRound({ done }) {
  const [seen, setSeen] = useState({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 90, sails: 'up' }, sim: { autoTrim: true }, cam: near(world, narrow() ? { target: [3, 2, 1], az: 180, el: 66, r: 92 } : { target: [8, 2, 5], az: 180, el: 66, r: 90 }), orbit: false, followHeading: false })
    world.cam._yaw = 0
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.7 })
    const k = near(world, { r: 1 }).r // the rose shrinks with the picture for a small boat
    const rose = paintRose(world, { radius: 23 * k, inner: 8 * k })
    windArrow(world, 25 * k, (narrow() ? -15 : -25) * k)
    ctx.tick(() => { const h = world.boat.state.heading; rose.light(pointOf(Math.abs(world.sim.out.twa)), h < 180 ? 'e' : 'w') })
  })
  const o = useLive((w) => ({ p: pointOf(Math.abs(w.sim.out.twa)), speed: kn(w.sim.out.speed), tack: w.sim.out.tack }))
  useEffect(() => {
    if (o.p && o.p !== 'in irons' && !seen[o.p]) { setSeen((s) => ({ ...s, [o.p]: 1 })); world.audio?.play('click') }
  }, [o.p])
  return (
    <>
      <Goal title="Steer her onto every point of sail. The sails trim themselves" hold={0.4} doneText="All five, from close-hauled to a run. She sails everywhere but straight into the wind." onDone={done}
        checks={POINTS.map(([n]) => ({ label: n, ok: !!seen[n] }))}>
        {o.p === 'in irons' && <div className="w3d-goal-off">In the no-go zone: sails flapping, she is stopping. Turn away from the wind.</div>}
      </Goal>
      <Helm />
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Readout label="Speed" value={o.speed} unit="kn" />
          <Readout label="Tack" value={o.tack} />
        </div>
        <div className="w3d-note" style={{ marginTop: '.35rem' }}><b style={{ textTransform: 'capitalize' }}>{o.p}.</b> {NOTES[o.p]}</div>
      </Panel>
    </>
  )
}

/* NoGo: from astern, close-hauled. Steer up into the painted wedge: the luff shakes, she slows and stops in irons.
   A button sails her out again; another lays the zig-zag to a buoy dead upwind and sails it. */
export function NoGo({ done }) {
  const [show, setShow] = useState(0) // 0 not yet, 1 sailing the beat, 2 there
  const [felt, setFelt] = useState({})
  const api = useRef({})
  const armed = useRef(false)
  const world = useScene((world, ctx) => {
    armed.current = false; ctx.later(3000, () => { armed.current = true }) // the sails take a moment to fill: that is not the learner luffing
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 48, sails: 'up' }, sim: { autoTrim: true }, cam: near(world, pv({ target: [3, 2.5, 1], az: 194, el: 21, r: 40 })), followHeading: true })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    world.fx.sector({ from: 320, to: 40, radius: 46, inner: 7, color: 0xc8102e, opacity: 0.26, label: 'NO-GO ZONE' })
    const sim = world.sim, st = world.boat.state
    let goal = null, beat = null
    api.current.out = () => { goal = world.sim.out.twa >= 0 ? wrap360(world.wind.from - 52) : wrap360(world.wind.from + 52); sim.opts.autoHelm = true; sim.course = goal }
    api.current.beat = () => {
      const x0 = st.x, z0 = st.z, d = 84
      world.props.add('buoy', { type: 'yellow', x: x0, z: z0 - d })
      world.fx.path([[x0, z0], [x0 + d / 2, z0 - d / 2], [x0, z0 - d]], { color: 0x1d1b18, dashed: true, head: true, width: 0.5 })
      world.fx.ring({ at: [x0, z0 - d], radius: 4, color: 0xd0683a, width: 0.5 })
      beat = { x0, z0, d, leg: 0 }
      sim.opts.autoHelm = true; sim.course = 45
      world.cam.followHeading = false; world.cam._yaw = 0
      world.cam.go(pv({ frame: 'world', target: [x0 + d / 4, 2, z0 - d / 2 + 6], az: 180, el: 58, r: 165 }, 0.12, 1.5), { dur: 2.2 })
    }
    ctx.tick((dt, t) => {
      if (goal != null && Math.abs(((st.heading - goal + 540) % 360) - 180) < 3) { goal = null; sim.opts.autoHelm = false }
      if (!beat) return
      for (let i = 0; i < 2; i++) world.boat.tick(dt, t) // the beat is shown at three times speed
      if (beat.leg === 0 && st.x > beat.x0 + beat.d / 2 - 7) { beat.leg = 1; sim.course = 315; world.audio?.play('flog') }
      if (beat.leg === 1 && st.z < beat.z0 + 2 - beat.d + 6) { beat = null; sim.opts.autoHelm = false; st.rudder = 0; setShow(2); done?.() }
    }, -2)
  })
  const o = useLive((w) => { const s = w.sim.out; return { a: Math.round(Math.abs(s.twa)), speed: kn(s.speed), irons: Math.abs(s.twa) < 34 && s.speed < 1.2, luff: s.luffing > 0.3 } })
  useEffect(() => {
    if (show || !armed.current) return
    if ((o.luff || o.irons) && !felt.edge) { setFelt((f) => ({ ...f, edge: 1 })); world.audio?.play('flog') }
    if (felt.edge && !o.luff && !o.irons && o.a >= 42 && parseFloat(o.speed) > 3.5 && !felt.back) setFelt((f) => ({ ...f, back: 1 }))
  }, [o.luff, o.irons, o.a, o.speed, show])
  const line = show === 1 ? 'Close-hauled one way, tack, close-hauled the other. That is beating.'
    : show === 2 ? 'There. She never pointed at the buoy once.'
      : o.irons ? 'In irons: stopped, sails flapping, no steering.'
        : o.luff ? 'The sails are shaking. This is as close as she goes.'
          : o.a < 50 ? 'Close-hauled: right on the edge of the zone.' : 'Turn her up towards the wind.'
  return (
    <>
      {show ? <Hint>Straight upwind is closed. So she zig-zags.</Hint> : (
        <Goal title="Steer up until the sails shake, then get her sailing again" hold={0.6} doneText="That edge is close-hauled: as near the wind as she goes." onDone={done}
          checks={[
            { label: 'Found the edge of the no-go zone', ok: !!felt.edge, off: 'Turn her up towards the wind (the red wedge) until the sails shake.' },
            { label: 'Sailing again, just outside it', ok: !!felt.back, off: o.irons ? 'In irons: stopped. Hold the helm hard over, or tap “Get her sailing again”.' : 'Bear away a little until the sails fill and she picks up speed.' },
          ]} />
      )}
      {show !== 1 && <Helm />}
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Readout label="Off the wind" value={o.a} unit="°" tone={o.a < 40 ? 'bad' : undefined} />
          <Readout label="Speed" value={o.speed} unit="kn" />
        </div>
        <div className="w3d-note" style={{ margin: '.35rem 0' }}>{line}</div>
        <div className="w3d-row">
          {o.irons && !show && <Btn tone="pop" onClick={() => api.current.out()}>Get her sailing again</Btn>}
          {!show && <Btn onClick={() => { setShow(1); api.current.beat() }}>So how do we get upwind?</Btn>}
        </div>
      </Panel>
    </>
  )
}

/* TackNames: from above. Two tags ride on the boat: the tack's name on the side the wind comes over, BOOM on the other.
   Head up / Bear away turn her 15° at a time; go through the wind either way and the names swap. */
export function TackNames({ done }) {
  const [been, setBeen] = useState({})
  const [flash, setFlash] = useState(null)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 90, sails: 'up' }, sim: { autoTrim: true }, cam: near(world, typeof window !== 'undefined' && window.innerWidth > 640 ? { target: [4, 3, 5], az: 180, el: 52, r: 46 } : pv({ target: [0, 3, 0], az: 180, el: 52, r: 44 })), orbit: true, followHeading: false })
    world.cam._yaw = 0
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    world.fx.sector({ from: 320, to: 40, radius: 26, inner: 8, color: 0xc8102e, opacity: 0.14 })
    windArrow(world, 19, -14)
    const sim = world.sim
    const wside = () => (sim.out.twa >= 0 ? 1 : -1)
    world.spots.pin('tack', (v) => beside(world, wside(), 5.2, 1.4, 0)(v), <TackTag world={world} />, { side: 't' })
    world.spots.pin('boom', (v) => world.boat.anchor('a_boom_end', v) || v.set(0, 3, 0), <span className="w3d-bigtag alt">Boom</span>, { side: 'b' })
    ctx.off(sim.onEvent((type) => {
      if (type !== 'tack' && type !== 'gybe') return
      world.audio?.play(type === 'gybe' ? 'thunk' : 'flog')
      setFlash(type === 'tack' ? 'Through the wind with the bow: a tack.' : 'Through the wind with the stern: a gybe.')
      ctx.later(4200, () => setFlash(null))
    }))
  })
  const o = useLive((w) => ({ tack: w.sim.out.tack, a: Math.abs(w.sim.out.twa), p: pointOf(Math.abs(w.sim.out.twa)) }))
  useEffect(() => { if (o.tack && o.a > 5 && !been[o.tack]) setBeen((s) => ({ ...s, [o.tack]: 1 })) }, [o.tack, o.a > 5])
  return (
    <>
      <Goal title="Steer her onto the other tack, by a tack or a gybe" hold={0.8} doneText="Both tacks. Named for the side the wind comes over: the boom is on the other." onDone={done}
        checks={[
          { label: 'Port tack', ok: !!been.port, off: 'Steer the bow (or the stern) through the wind until it comes over her port side.' },
          { label: 'Starboard tack', ok: !!been.starboard, off: 'Steer the bow (or the stern) through the wind until it comes over her starboard side.' },
        ]} />
      <Helm />
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Readout label="We are on" value={o.tack + ' tack'} />
          <Readout label="Point of sail" value={o.p} />
        </div>
        <div className="w3d-note" style={{ marginTop: '.35rem' }}>{flash || `Named for the side the wind comes over. The boom is on the other side${is('small') ? '' : ', so you can tell at a glance'}.`}</div>
      </Panel>
    </>
  )
}
function TackTag({ world }) {
  const t = useLive((w) => w.sim.out.tack, 4, world)
  return <span className="w3d-bigtag">{typeof t === 'string' ? t : ''} tack · wind over this side</span>
}
