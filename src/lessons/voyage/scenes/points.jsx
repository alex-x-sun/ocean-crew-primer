import { useEffect, useRef, useState } from 'react'
import { Panel, Btn, Readout, Hint } from '../../../world/ui.jsx'
import { useScene, pv, near, useLive, Wheel, beside, wrap360, clamp, kn } from './_sailing.jsx'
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
    if (o.p && o.p !== 'in irons' && !seen[o.p]) setSeen((s) => { const n = { ...s, [o.p]: 1 }; if (Object.keys(n).length === 5) done?.(); return n })
  }, [o.p])
  return (
    <>
      <Hint>Steer her all the way round. The sails trim themselves.</Hint>
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Wheel tiller={!world.boat.has('wheel') && world.boat.has('tiller')} />
          <div style={{ flex: 1, minWidth: '9.5rem' }}>
            <div className="w3d-row">
              <Readout label="Speed" value={o.speed} unit="kn" />
              <Readout label="Tack" value={o.tack} />
            </div>
            <div className="w3d-note" style={{ marginTop: '.35rem' }}><b style={{ textTransform: 'capitalize' }}>{o.p}.</b> {NOTES[o.p]}</div>
            <div className="w3d-dots" style={{ marginTop: '.4rem' }} aria-label={`${Object.keys(seen).length} of 5 points of sail visited`}>
              {POINTS.map(([n]) => <i key={n} className={seen[n] ? 'on' : ''} title={n} />)}
            </div>
          </div>
        </div>
      </Panel>
    </>
  )
}

/* NoGo: from astern, close-hauled. Steer up into the painted wedge: the luff shakes, she slows and stops in irons.
   A button sails her out again; another lays the zig-zag to a buoy dead upwind and sails it. */
export function NoGo({ done }) {
  const [show, setShow] = useState(0) // 0 not yet, 1 sailing the beat, 2 there
  const api = useRef({})
  const world = useScene((world, ctx) => {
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
  const line = show === 1 ? 'Close-hauled one way, tack, close-hauled the other. That is beating.'
    : show === 2 ? 'There. She never pointed at the buoy once.'
      : o.irons ? 'In irons: stopped, sails flapping, no steering.'
        : o.luff ? 'The sails are shaking. This is as close as she goes.'
          : o.a < 50 ? 'Close-hauled: right on the edge of the zone.' : 'Turn her up towards the wind.'
  return (
    <>
      <Hint>{show ? 'Straight upwind is closed. So she zig-zags.' : 'Steer up into the wind and see how close she will go.'}</Hint>
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          {show !== 1 && <Wheel tiller={!world.boat.has('wheel') && world.boat.has('tiller')} />}
          <div style={{ flex: 1, minWidth: '9.5rem' }}>
            <div className="w3d-row">
              <Readout label="Off the wind" value={o.a} unit="°" tone={o.a < 40 ? 'bad' : undefined} />
              <Readout label="Speed" value={o.speed} unit="kn" />
            </div>
            <div className="w3d-note" style={{ margin: '.35rem 0' }}>{line}</div>
            <div className="w3d-row">
              {o.irons && !show && <Btn tone="pop" onClick={() => api.current.out()}>Get her sailing again</Btn>}
              {!show && <Btn onClick={() => { setShow(1); api.current.beat() }}>So how do we get upwind?</Btn>}
            </div>
          </div>
        </div>
      </Panel>
    </>
  )
}

/* TackNames: from above. Two tags ride on the boat: the tack's name on the side the wind comes over, BOOM on the other.
   Head up / Bear away turn her 15° at a time; go through the wind either way and the names swap. */
export function TackNames({ done }) {
  const api = useRef({}), turns = useRef(0)
  const [flash, setFlash] = useState(null)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 90, sails: 'up' }, sim: { autoTrim: true, autoHelm: 90 }, cam: near(world, typeof window !== 'undefined' && window.innerWidth > 640 ? { target: [4, 3, 5], az: 180, el: 52, r: 46 } : pv({ target: [0, 3, 0], az: 180, el: 52, r: 44 })), orbit: true, followHeading: false })
    world.cam._yaw = 0
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    world.fx.sector({ from: 320, to: 40, radius: 26, inner: 8, color: 0xc8102e, opacity: 0.14 })
    windArrow(world, 19, -14)
    const sim = world.sim
    const wside = () => (sim.out.twa >= 0 ? 1 : -1)
    world.spots.pin('tack', (v) => beside(world, wside(), 5.2, 1.4, 0)(v), <TackTag world={world} />, { side: 't' })
    world.spots.pin('boom', (v) => world.boat.anchor('a_boom_end', v) || v.set(0, 3, 0), <span className="w3d-bigtag alt">Boom</span>, { side: 'b' })
    let arc = null
    api.current.turn = (toward) => {
      const twa = sim.out.twa, a = Math.abs(twa), s = twa >= 0 ? 1 : -1 // s: +1 = the wind is clockwise of the bow
      let na = clamp(a + (toward ? -15 : 15), 0, 200), ns = s
      if (toward && na < 42) { na = 48; ns = -s } // heading up from close-hauled carries on through the wind: a tack
      if (!toward && na > 172) { na = 160; ns = -s } // bearing away from a run: a gybe
      na = Math.max(na, 48)
      const course = wrap360(world.wind.from - ns * na)
      arc?.remove()
      const st = world.boat.state, h0 = st.heading, d = ((course - h0 + 540) % 360) - 180, pts = []
      for (let i = 0; i <= 8; i++) { const b = ((h0 + (d * i) / 8) * Math.PI) / 180; pts.push([Math.sin(b) * 12, -Math.cos(b) * 12]) }
      arc = world.fx.path(pts, { color: 0xd0683a, width: 0.45, head: true, rel: 'boat' })
      sim.course = course
      if (++turns.current === 4) done?.()
    }
    ctx.off(sim.onEvent((type) => {
      if (type !== 'tack' && type !== 'gybe') return
      world.audio?.play(type === 'gybe' ? 'thunk' : 'flog')
      setFlash(type === 'tack' ? 'Through the wind with the bow: a tack.' : 'Through the wind with the stern: a gybe.')
      ctx.later(4200, () => setFlash(null))
    }))
  })
  const o = useLive((w) => ({ tack: w.sim.out.tack, a: Math.abs(w.sim.out.twa), p: pointOf(Math.abs(w.sim.out.twa)) }))
  return (
    <>
      <Hint>Head up, bear away, and watch which tack you are on.</Hint>
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Btn onClick={() => api.current.turn(true)}>↰ Head up{o.a < 58 ? ' (tack)' : ''}</Btn>
          <Btn onClick={() => api.current.turn(false)}>Bear away{o.a > 156 ? ' (gybe)' : ''} ↱</Btn>
        </div>
        <div className="w3d-row" style={{ marginTop: '.4rem' }}>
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
