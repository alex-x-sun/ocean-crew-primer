/* More to explore, under sail: apparent wind, taking the helm, putting in a reef, rolling away some genoa.
   Nothing here is marked. The boat answers. */
import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Btn, Seg, Hint, Readout, Goal } from '../../../world/ui.jsx'
import { useScene, useLive, Wheel, wrap180, wrap360, pv, kn, grip, carGrip, boatDir, clamp } from './_sailing.jsx'
import { closeView } from './aboard.jsx'

const D2R = Math.PI / 180
const NAVY = 0x1f3a5f, BLUE = 0x3b82f6, ORANGE = 0xd0683a
const dirOf = (deg, out) => out.set(Math.sin(deg * D2R), 0, -Math.cos(deg * D2R)) // the way a compass bearing points
const pad3 = (v) => String(Math.round(wrap360(v)) % 360).padStart(3, '0') + '°'

const COURSES = [
  { id: 'ch', label: 'Close-hauled', course: 46, say: 'Sailing towards the wind you add your own speed to it. It feels stronger than it is, and it comes from further ahead.' },
  { id: 'beam', label: 'Beam', course: 90, say: 'Across the wind. Your own speed drags the breeze forward of the beam: the sails come in further than you would think.' },
  { id: 'broad', label: 'Broad', course: 135, say: 'Now you are partly running away from it. The breeze on deck drops, though the true wind has not changed.' },
  { id: 'run', label: 'Run', course: 172, say: 'Dead downwind you take your own speed off the wind. It feels warm and quiet. Turn back upwind and it will surprise you: reef before you turn.' },
]

/* Apparent: three arrows above the boat make a triangle: the true wind, the wind of your own speed, and their sum. */
export function Apparent({ done }) {
  const [c, setC] = useState('beam')
  const [cap, setCap] = useState(8)
  const tried = useRef(new Set(['beam']))
  const [nTried, setNTried] = useState(1)
  const [slowed, setSlowed] = useState(false)
  const capRef = useRef(null)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 14 }, boat: { heading: 90, sails: 'up' }, sim: { autoTrim: true, autoHelm: 90, maxSpeed: 8 },
      cam: pv({ target: [0, 3, -2], az: 200, el: 40, r: 52 * Math.max(1, (world.boat?.dims?.loa || 12.4) / 12.4) }, 0.1, 1.15), orbit: true, followHeading: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    const K = 0.75 // metres of arrow per knot
    const tw = world.fx.arrow({ from: [0, 6, 0], to: [0, 6, 1], color: NAVY, width: 0.34 })
    const bw = world.fx.arrow({ from: [0, 6, 0], to: [0, 6, 1], color: BLUE, width: 0.34 })
    const aw = world.fx.arrow({ from: [0, 6, 0], to: [0, 6, 1], color: ORANGE, width: 0.42 })
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Vector3()
    const place = () => {
      const b = world.boat, s = b.state
      C.set(s.x, 3.6, s.z).addScaledVector(dirOf(s.heading, d), -(b.dims?.loa || 12) * 0.3) // where the wind reaches you: the helm
      B.copy(C).addScaledVector(dirOf(s.heading, d), Math.max(0.01, s.speed) * K) // the wind of your own speed comes from dead ahead
      A.copy(B).addScaledVector(dirOf(world.wind.from, d), world.wind.kn * K) // the true wind comes from where it comes from
      tw.set({ from: A, to: B }); bw.set({ from: B, to: C }); aw.set({ from: A, to: C })
    }
    ctx.tick(place, 80)
    // the blue arrow is your own speed: take hold of its head and shorten it to slow her down
    grip(world, ctx, { id: 'own-speed', kind: 'pull', at: (o) => (o || new THREE.Vector3()).copy(B).setY(B.y + 0.2), axis: () => dirOf(world.boat.state.heading, new THREE.Vector3()), travel: 9 * K,
      value: () => world.sim.opts.maxSpeed ?? 8, set: (v) => capRef.current?.(Math.round(clamp(v, 0, 9) * 2) / 2), min: 0, max: 9, near: 400, label: 'Your own speed', verbs: ['slow her', 'let her go'] })
    ctx.ready(() => {
      world.spots.pin('aw-t', (o) => o.copy(A).lerp(B, 0.5).setY(A.y + 1.2), 'True wind', { className: 'w3d-fxlabel', side: 't' })
      world.spots.pin('aw-b', (o) => (world.boat.state.speed > 1.2 ? o.copy(B).lerp(C, 0.5).setY(A.y + 1.2) : false), 'Your own speed', { className: 'w3d-fxlabel', side: 't' })
      world.spots.pin('aw-a', (o) => o.copy(m.copy(A).lerp(C, 0.5)).setY(A.y - 0.2), 'What you feel', { className: 'w3d-fxlabel', side: 'b' })
    })
  })
  const live = useLive((w) => ({ v: kn(w.boat.state.speed), aws: kn(w.sim.out.aws ?? 0), awa: Math.round(Math.abs(w.sim.out.awa ?? 0)), twa: Math.round(Math.abs(w.sim.out.twa ?? 0)), tw: w.wind.kn }), 5)
  const pick = (id) => {
    setC(id); world.audio?.play('click')
    world.sim.course = COURSES.find((x) => x.id === id).course
    tried.current.add(id); setNTried(tried.current.size)
  }
  const hold = (v) => { setCap(v); world.sim.opts.maxSpeed = v; if (v <= 3) setSlowed(true) }
  capRef.current = hold
  const cur = COURSES.find((x) => x.id === c)
  return (
    <>
      <Goal title="See how your own speed bends the wind you feel" hold={1} doneText="The orange arrow is the wind you trim to: it changes with course and with speed." onDone={done}
        checks={[
          { label: `Three courses (${Math.min(nTried, 3)} of 3)`, ok: nTried >= 3, off: 'Pick another course below and watch the orange arrow swing.' },
          { label: 'Slowed her right down', ok: slowed, off: 'Take hold of the blue arrow (your own speed) and drag it short: under 3 knots.' },
        ]} />
      <Panel at="br" className="w3d-sail w3d-fade" style={{ maxWidth: 'min(25rem, 94vw)' }}>
        <Seg label="Course" value={c} onChange={pick} options={COURSES.map((x) => ({ id: x.id, label: x.label }))} />
        <div className="w3d-row">
          <Readout label="True wind" value={kn(live.tw)} unit="kn" />
          <Readout label="Boat" value={live.v} unit="kn" />
          <Readout label="You feel" value={live.aws} unit="kn" tone={Number(live.aws) > live.tw + 0.5 ? 'warn' : undefined} />
        </div>
        <div className="w3d-note">True wind {live.twa}° off the bow, felt at {live.awa}°. {cur.say}</div>
      </Panel>
    </>
  )
}

/* Helm: steer her yourself. A compass course, with your wake to show how straight you kept it; or by the wind, with the
   tell tales to show when you are too high or too low. */
export function Helm({ done }) {
  const [mode, setMode] = useState('compass')
  const st = useRef({ mode: 'compass', course: 250, t: 0, steered: 0 })
  const api = useRef({})
  const world = useScene((world, ctx) => {
    const S = st.current
    world.reset({ place: 'sea', wind: { from: 0, kn: 13 }, boat: { heading: 262, sails: 'up' }, sim: { autoTrim: true },
      cam: pv({ target: [0, 3.5, -12], az: 180, el: 13, r: 36, fov: 40 }, 0.12, 1.15), orbit: true, followHeading: true })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.6 })
    // the track she leaves: a wavy line is a wavy course
    const trail = []
    let path = null, mark = null, acc = 0
    const aim = () => {
      mark?.remove(); mark = null
      const s = world.boat.state, d = dirOf(S.course, new THREE.Vector3())
      if (S.mode !== 'compass') { world.spots.unpin('aim'); return }
      const p = [s.x + d.x * 260, s.z + d.z * 260]
      mark = world.fx.ring({ at: p, radius: 5, color: ORANGE, width: 1.2 })
      world.spots.pin('aim', (o) => o.set(p[0], 7, p[1]), 'Course ' + pad3(S.course), { className: 'w3d-fxlabel', side: 't' })
    }
    api.current.aim = aim
    api.current.mode = (m) => {
      S.mode = m
      const b = world.boat
      if (m === 'wind') {
        world.sim.opts.autoTrim = false
        b.set({ heading: 314, mainsheet: world.sim.bestSheet(44, 'main'), jibsheet: world.sim.bestSheet(44, 'jib') }, { dur: 2.5 })
      } else { world.sim.opts.autoTrim = true; S.course = 250; b.set({ heading: 262 }, { dur: 2.5 }) }
      trail.length = 0
      aim()
    }
    ctx.ready(aim)
    ctx.tick((dt) => {
      acc += dt
      if (acc < 0.4) return
      acc = 0
      const s = world.boat.state
      trail.push([s.x, s.z]); if (trail.length > 70) trail.shift()
      path?.remove(); path = trail.length > 2 ? world.fx.path(trail, { color: 0xffffff, width: 0.5 }) : null
      if (Math.abs(s.rudder) > 3) { S.steered += 0.4; if (S.steered > 12) { S.steered = -1e9; done?.() } }
    }, 80)
    ctx.off(() => { world.spots.unpin('aim') })
  })
  const live = useLive((w) => {
    const S = st.current, o = w.sim.out, h = w.boat.state.heading
    const off = Math.round(wrap180(h - S.course))
    let say
    if (S.mode === 'compass') say = Math.abs(off) <= 3 ? 'On course. Small moves, then wait: she answers late.' : off > 0 ? `${off}° to starboard of the course. A little port helm, and ease it off before she gets there.` : `${-off}° to port of the course. A little starboard helm, and ease it off before she gets there.`
    else {
      const t = o.jibTrim ?? 0
      say = (o.luffing ?? 0) > 0.35 || t < -0.45 ? 'Too high: the windward tell tale lifts and the luff starts to shake. Bear away a touch.'
        : t > 0.4 ? 'Too low: the leeward tell tale droops and she heels without going faster. Come up a touch.'
          : 'In the groove: both tell tales streaming. This is steering by the wind.'
    }
    return { h: pad3(h), v: kn(w.boat.state.speed), say }
  }, 5)
  const tiller = !!world && !world.boat.has('wheel') && !world.boat.has('wheel_p') && world.boat.has('tiller')
  const pick = (m) => { setMode(m); world.audio?.play('click'); api.current.mode?.(m) }
  return (
    <>
      <Hint>{mode === 'compass' ? 'Take the helm. Bring her on to the course and hold it. Look back at your wake.' : 'Sheets made fast. Steer to keep the tell tales flying.'}</Hint>
      <Panel at="br" className="w3d-sail w3d-fade">
        <Seg label="Steer" value={mode} onChange={pick} options={[{ id: 'compass', label: 'A compass course' }, { id: 'wind', label: 'By the wind' }]} />
        <Wheel tiller={tiller} />
        <div className="w3d-row">
          <Readout label="Heading" value={live.h} />
          {mode === 'compass' && <Readout label="Course" value={pad3(st.current.course)} />}
          <Readout label="Speed" value={live.v} unit="kn" />
        </div>
        <div className="w3d-note">{live.say}{tiller ? ' On a tiller the control is the stick itself: push it away from the side you want the bow to go.' : ''}</div>
      </Panel>
    </>
  )
}

const REEF = [
  { at: 'a_vang_boom', label: 'Ease the vang', sub: 'so the boom can lift', note: 'Vang off. The boom is free to rise as the sail comes down.', cam: { az: 120, el: 16 }, act: (b) => b.set({ vang: 0 }, { dur: 0.8 }) },
  { at: 'a_mainsheet_boom', label: 'Ease the mainsheet', sub: 'take the power out', note: 'Mainsheet eased. The sail spills its wind, so the halyard is no longer fighting it.', cam: { az: 150, el: 26 }, act: (b, w) => b.set({ mainsheet: w.sim.bestSheet(50, 'main') * 0.35 }, { dur: 1 }) },
  { at: 'a_halyard_exit', label: 'Lower the halyard', sub: 'down to the mark', note: 'Halyard down to the mark. The sail slides down the mast and the new tack reaches the boom.', cam: { az: 215, el: 22 }, act: (b) => b.set({ reef: 0.8, halyardTension: 0.2 }, { dur: 2.4 }) },
  { at: 'a_main_tack', label: 'Hook on the new tack', sub: 'the ring at the mast', note: 'The reef cringle is on its hook at the gooseneck. That is the new front corner.', cam: { az: 110, el: 18 }, act: null },
  { at: 'a_halyard_exit', label: 'Halyard back up', sub: 'luff tight again', note: 'Halyard ground back up until the luff is tight.', cam: { az: 215, el: 22 }, act: (b) => b.set({ halyardTension: 0.9 }, { dur: 1.2 }) },
  { at: 'a_boom_end', label: 'Pull in the reef line', sub: 'new clew down to the boom', note: 'Reef line in: the new back corner is hard down on the boom. A smaller, flatter sail.', cam: { az: 160, el: 20 }, act: (b) => b.set({ reef: 1 }, { dur: 1.4 }) },
  { at: 'a_mainsheet_boom', label: 'Mainsheet in, vang on', sub: 'and sail', note: 'Sheet in, vang on. Look at the numbers: less heel, a lighter helm, and she has hardly slowed. If it blows harder still, the second reef goes in the same way.', cam: null, act: (b, w) => b.set({ mainsheet: w.sim.bestSheet(50, 'main'), vang: 0.6 }, { dur: 1.5 }) },
]

/* Reefing: too much wind, too much heel. Work through the reef on the real boat, one job at a time, and watch her stand up. */
export function Reefing({ done }) {
  const [i, setI] = useState(0)
  const [note, setNote] = useState('24 knots and full sail. She is on her ear, and the helm is heavy. Time to make the mainsail smaller.')
  const [before, setBefore] = useState(null)
  const api = useRef({})
  const view = (world) => { const L = world.boat?.dims?.loa || 12.4; return pv({ target: [0, L * 0.3, -L * 0.05], az: 132, el: 14, r: L * 2.3, fov: 35 }, 0.1, 1.2) }
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 24 }, boat: { heading: 310, sails: 'up' }, sim: { autoTrim: false, autoHelm: 310 }, cam: view(world), orbit: true, followHeading: true })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 1 })
    let step = 0
    const v = new THREE.Vector3()
    const paint = () => {
      const s = REEF[step]
      world.spots.set(s ? [{ id: 'reef', at: s.at, label: s.label, sub: s.sub, state: 'pulse', onTap: go }] : [])
    }
    const go = () => {
      const s = REEF[step]; if (!s) return
      if (step === 0) setBefore({ heel: Math.round(Math.abs(world.boat.state.heel)), v: kn(world.boat.state.speed) })
      world.audio?.play(step === 2 || step === 5 ? 'ratchet' : 'click')
      s.act?.(world.boat, world)
      setNote(s.note)
      step++; setI(step)
      const n = REEF[step]
      if (n?.cam) { const p = world.boat.anchor(n.at, v); if (p) world.cam.go(closeView(world, p, { ...n.cam, r: (world.boat.dims?.loa || 12) * 0.7 }), { dur: 1.3 }) } else world.cam.go(view(world), { dur: 1.6 })
      if (!n) ctx.later(2500, () => done?.())
      paint()
    }
    api.current.again = () => {
      step = 0; setI(0); setBefore(null)
      world.boat.set({ reef: 0, halyardTension: 0.7, vang: 0.5 }, { dur: 1.5 })
      setNote('Reef shaken out: full sail again, and over she goes.')
      world.cam.go(view(world), { dur: 1.2 }); paint()
    }
    ctx.ready(() => {
      world.boat.set({ mainsheet: world.sim.bestSheet(50, 'main'), jibsheet: world.sim.bestSheet(50, 'jib'), vang: 0.5 })
      const s = REEF[0], p = world.boat.anchor(s.at, v)
      ctx.later(2600, () => { if (p && step === 0) world.cam.go(closeView(world, world.boat.anchor(s.at, v), { ...s.cam, r: (world.boat.dims?.loa || 12) * 0.85 }), { dur: 1.6 }) })
      paint()
    })
  })
  const live = useLive((w) => ({ heel: Math.round(Math.abs(w.boat.state.heel)), v: kn(w.boat.state.speed) }), 4)
  const all = i >= REEF.length
  return (
    <>
      <Goal title="Put one reef in, one job at a time" hold={0.4} doneText="One reef in: less heel, a lighter helm, hardly any slower." done={all} onDone={() => {}}
        checks={[{ label: `${Math.min(i, REEF.length)} of ${REEF.length} jobs`, ok: all, off: `Next: tap the glowing point on the boat (${REEF[Math.min(i, REEF.length - 1)].label}).` }]} />
      <Panel at="br" className="w3d-sail w3d-fade">
        <div className="w3d-row">
          <Readout label="Heel" value={live.heel} unit="°" tone={live.heel > 24 ? 'warn' : undefined} />
          <Readout label="Speed" value={live.v} unit="kn" />
          {before && <Readout label="Before" value={`${before.heel}° · ${before.v}`} />}
        </div>
        <div className="w3d-note"><b>{Math.min(i + (all ? 0 : 1), REEF.length)} of {REEF.length}.</b> {note}</div>
        {all && <Btn onClick={() => api.current.again?.()}>Shake the reef out</Btn>}
      </Panel>
    </>
  )
}

/* Furling: the genoa rolls round its own forestay. Ease the sheet, pull the furling line, move the car. */
export function Furling({ done }) {
  const [roll, setRoll] = useState(0)
  const [car, setCar] = useState(false)
  const used = useRef(false)
  const api = useRef({})
  const world = useScene((world, ctx) => {
    const L = world.boat?.dims?.loa || 12.4
    world.reset({ place: 'sea', wind: { from: 0, kn: 22 }, boat: { heading: 305, sails: 'up' }, sim: { autoTrim: true, autoHelm: 305 },
      cam: pv({ target: [0, L * 0.32, -L * 0.2], az: 128, el: 12, r: L * 2.2, fov: 35 }, 0.1, 1.2), orbit: true, followHeading: true })
    world.boat.moving = true
    world.boat.set({ reef: 1 })
    world.fx.windStreaks(true, { density: 1 })
    world.boat.lineGlow?.('furling_line')
    const v1 = new THREE.Vector3(), v2 = new THREE.Vector3()
    ctx.ready(() => {
      // the furling line comes aft along the side deck to the cockpit: take hold of it there and haul aft
      grip(world, ctx, { id: 'furling-line', kind: 'pull', near: 200,
        at: (o) => { const f = world.boat.anchor('a_furler', v1), c = world.boat.anchor('a_clutch_p', v2) || world.boat.anchor('a_car_p', v2); if (!f || !c) return false; return (o || new THREE.Vector3()).copy(f).lerp(c, 0.32).setY(c.y + 0.45) },
        axis: () => boatDir(world, 0, 0, 1), travel: 5, value: () => api.current.roll || 0, set: (v) => api.current.pull?.(clamp(v, 0, 1)), min: 0, max: 1,
        zone: () => [0.3, 0.6], load: () => 0.5, label: 'Furling line', verbs: ['let out', 'roll away'] })
      carGrip(world, ctx, { onSet: (v) => api.current.car?.(v) })
    })
  })
  const live = useLive((w) => ({ heel: Math.round(Math.abs(w.boat.state.heel)), v: kn(w.boat.state.speed) }), 4)
  const pull = (v) => {
    api.current.roll = v; setRoll(v); world.boat.set({ jib: 1 - v })
    if (Math.round(v * 20) % 2 === 0) world.audio?.play('ratchet', { gain: 0.5 })
  }
  api.current.pull = pull
  api.current.car = (v) => setCar(v > 0.45)
  const say = roll < 0.08 ? 'One reef in the main already, and still too much sail forward. The genoa rolls up round its own forestay: ease the sheet a little, then pull the furling line.'
    : roll > 0.92 ? 'All rolled away, with two turns of sheet round it. This is how she is left in harbour, and how you get rid of a headsail in a hurry.'
      : !car ? 'A smaller sail, and its clew has moved forward and up. The sheet now pulls along the foot and the top of the sail twists open. Move the sheet car forward.'
        : 'Car forward: the sheet pulls down on the leech again and the whole sail works. Keep a little tension on the sheet as you roll, so the roll is tight.'
  return (
    <>
      <Goal title="Roll the genoa down to a working size, then lead the sheet for it" hold={1} doneText="A smaller headsail that still sets properly." onDone={done}
        checks={[
          { label: 'Rolled to about half', ok: roll >= 0.3 && roll <= 0.6, off: roll > 0.6 ? 'Too much rolled away: let some out again.' : 'Drag the furling line aft to roll some of the genoa away.' },
          { label: 'Sheet car forward', ok: car, off: 'The clew has moved forward and up: slide the sheet car forward along its track.' },
        ]} />
      <Panel at="br" className="w3d-sail w3d-fade">
        <div className="w3d-row">
          <Readout label="Heel" value={live.heel} unit="°" tone={live.heel > 24 ? 'warn' : undefined} />
          <Readout label="Speed" value={live.v} unit="kn" />
        </div>
        <div className="w3d-note">{say}</div>
      </Panel>
    </>
  )
}
