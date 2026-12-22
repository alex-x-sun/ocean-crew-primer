import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Slider, Seg, Readout, Hint } from '../../../world/ui.jsx'
import { useScene, pv, useLive, clamp, kn } from './_sailing.jsx'
import { is } from '../../../boats.js'

// Lesson `keel` · Keel and Heel. Open sea, wind from the north, close-hauled on port tack.

/* KeelWing: seen from above through a glassy sea, with the force arrows on. A dashed line shows where she points,
   an arrow where she actually goes. Take the keel off and she slides away downwind; slow her down and the keel loses its grip. */
export function KeelWing({ done }) {
  const [keel, setKeel] = useState('on')
  const [cap, setCap] = useState(7)
  const [view, setView] = useState('above')
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, xray: 0.75, boat: { heading: 50, sails: 'up', speed: 6 }, sim: { autoTrim: true, autoHelm: 50, drift: true, heel: 0.6 }, cam: pv({ target: [8, 1, -4], az: 200, el: 50, r: 42 }), followHeading: false })
    world.cam._yaw = 0
    ctx.ready(() => { if (KL(world) > 1.08) { world.cam.reset(pv({ target: [8, 1, -4], az: 200, el: 50, r: 42 * KL(world) }), { followHeading: false }); world.cam._yaw = 0 } })
    world.boat.moving = true
    world.fx.arrow({ flat: true, from: [-9, -21], dir: 180, len: 8, width: 1.8, color: 0x1f63a0, label: 'WIND', rel: 'boat' })
    const h = (50 * Math.PI) / 180, bow = world.boat.dims.loa / 2
    world.fx.path([[Math.sin(h) * (bow + 1), -Math.cos(h) * (bow + 1)], [Math.sin(h) * (bow + 21), -Math.cos(h) * (bow + 21)]], { color: 0x1d1b18, dashed: true, width: 0.4, rel: 'boat', label: 'WHERE SHE POINTS' })
    let track = null, shown = -99
    ctx.tick(() => {
      const lw = world.sim.out.leeway
      if (Math.abs(lw - shown) < 0.8) return
      shown = lw; track?.remove()
      track = world.fx.arrow({ flat: true, from: [Math.sin(h) * (bow + 1), -Math.cos(h) * (bow + 1)], dir: 50 + lw, len: 14, width: 0.55, color: 0xd0683a, label: 'WHERE SHE GOES', rel: 'boat' })
    })
    ctx.ready(() => world.boat.forces(true))
    ctx.off(() => { const k = world.boat.part('keel') || world.boat.part('centreboard'); if (k) k.visible = true })
  })
  const o = useLive((w) => ({ lee: Math.round(w.sim.out.leeway), speed: kn(w.sim.out.speed) }))
  const tried = useRef({})
  const mark = (k) => { tried.current[k] = 1; if (tried.current.keel && tried.current.slow) done?.() }
  const toggle = (v) => {
    setKeel(v)
    const k = world.boat.part('keel') || world.boat.part('centreboard'); if (k) k.visible = v === 'on'
    world.sim.opts.keel = v === 'on'
    world.audio?.play(v === 'on' ? 'thunk' : 'whoosh'); mark('keel')
  }
  const look = (v) => {
    setView(v)
    world.cam.followHeading = v === 'below'
    if (v === 'above') world.cam._yaw = 0
    world.cam.go(v === 'below' ? 'under' : pv({ target: [8, 1, -4], az: 200, el: 50, r: 42 * KL(world) }), { dur: 1.6 })
  }
  const line = keel === 'off' ? 'Nothing to push against: the sail’s sideways force wins and she slides off downwind.'
    : cap < 2.5 ? 'The keel is a wing too. No flow, no grip. That is why we build speed after a tack before pointing high.'
      : 'The keel lifts to windward and cancels most of the sideways push. What is left is drive, and a few degrees of leeway.'
  return (
    <>
      <Hint>Switch the keel off and watch where she goes.</Hint>
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Seg label={is('small') && !world.boat.has('keel') ? 'Centreboard' : 'Keel'} options={['on', 'off']} value={keel} onChange={toggle} />
          <Seg label="Look from" options={['above', 'below']} value={view} onChange={look} />
        </div>
        <Slider label="Let her sail at up to" value={cap} min={0.5} max={7} step={0.1} unit=" kn" onChange={(v) => { setCap(v); world.sim.opts.maxSpeed = v >= 6.9 ? null : v; if (v < 2.5) mark('slow') }} left="barely moving" right="full speed" />
        <div className="w3d-row">
          <Readout label="Leeway" value={o.lee} unit="°" tone={o.lee > 9 ? 'bad' : undefined} />
          <Readout label="Speed" value={o.speed} unit="kn" />
        </div>
        <div className="w3d-note">{line}</div>
      </Panel>
    </>
  )
}

/** Heel against a calm band of 10 to 25 degrees. */
const KL = (world) => Math.max(0.8, (world?.boat?.dims?.loa || 12.4) / 12.4)

function HeelGauge({ heel = 0 }) {
  const pt = (a, r) => { const t = ((a * 2 - 90) * Math.PI) / 180; return `${Math.cos(t) * r} ${Math.sin(t) * r}` } // 0° straight up, 45° to the right
  const arc = (a, b, r) => `M${pt(a, r)} A${r} ${r} 0 0 1 ${pt(b, r)}`
  return (
    <svg className="w3d-heelgauge" viewBox="-8 -50 62 56" width="92" height="84" role="img" aria-label={`Heel ${heel} degrees`}>
      <path d={arc(0, 45, 40)} fill="none" stroke="#1d1b18" strokeOpacity=".25" strokeWidth="7" />
      <path d={arc(10, 25, 40)} fill="none" stroke="#7fb069" strokeWidth="7" />
      <path d={arc(30, 45, 40)} fill="none" stroke="#c8102e" strokeOpacity=".55" strokeWidth="7" />
      <g transform={`rotate(${clamp(heel, 0, 45) * 2})`} style={{ transition: 'transform .25s' }}>
        <path d="M0 2 V-44" stroke="#1d1b18" strokeWidth="2.5" strokeLinecap="round" /><path d="M-7 2 H7" stroke="#1d1b18" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <text x="50" y="4" textAnchor="end" fontSize="8" fill="#6f6961">45°</text>
    </svg>
  )
}

/* HeelControl: from astern at deck level, the horizon as the reference, the keel showing through the water. Wind
   slider, mainsheet slider and a reef switch; a gauge, the speed and two arrows (the push up high, the keel's weight down low) tell the story. */
export function HeelControl({ done }) {
  const [wind, setWind] = useState(14)
  const [sheet, setSheet] = useState(0.9)
  const [reef, setReef] = useState(0)
  const tried = useRef({})
  const small = is('small')
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 14 }, xray: 0.55, boat: { heading: 50, sails: 'up', mainsheet: 0.9, jibsheet: 0.85 }, sim: { autoTrim: false, autoHelm: 50 }, cam: pv({ target: [3.6, 4.4, -1], az: 180, el: 7, r: 37 }) })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 1 })
    const st = world.boat.state, d = world.boat.dims
    const push = world.fx.arrow({ from: [0, 8, 0], dir: [1, 0, 0], len: 2, color: 0xd0683a, width: 0.22, label: 'WIND PUSHES HERE' })
    const weight = world.fx.arrow({ from: [0, -2, 0], dir: [0, -1, 0], len: 2, color: 0x1f63a0, width: 0.22, label: is('small') && !world.boat.has('keel') ? 'CREW WEIGHT' : 'KEEL WEIGHT' })
    const a = new THREE.Vector3(), b = new THREE.Vector3(), lee = new THREE.Vector3()
    ctx.tick(() => {
      st.jibsheet = world.sim.bestSheet(world.sim.out.twa, 'jib')
      const inner = world.boat.inner; if (!inner) return
      const heel = Math.abs(st.heel), reefK = 1 - 0.17 * st.reef
      inner.localToWorld(a.set(0, (d.deckY || 1.2) + (d.P || d.mastHeight * 0.8) * 0.42 * reefK, -d.loa * 0.06))
      lee.set(1, 0, 0).applyQuaternion(world.boat.group.quaternion).multiplyScalar(st.heel >= 0 ? 1 : -1)
      push.set({ from: a, dir: lee, len: 0.6 + heel * 0.13 })
      inner.localToWorld(b.set(0, -(d.draft || 2) * 0.85, -d.loa * 0.02))
      weight.set({ from: b, dir: [0, -1, 0], len: 2.4 })
    }, 1)
  })
  const o = useLive((w) => ({ heel: Math.round(Math.abs(w.sim.out.heel)) || 0, speed: kn(w.sim.out.speed) }))
  useEffect(() => { if (o.heel > 26) tried.current.over = 1; if (tried.current.over && o.heel < 22 && (tried.current.ease || tried.current.reef)) done?.() }, [o.heel])
  const helm = Math.max(0, Math.round((o.heel - 12) * 0.55))
  const line = o.heel > 27 ? `Over on her ear. She is slower like this, and it takes ${helm}° of rudder to hold her straight: a brake.`
    : o.heel >= 10 ? 'In the groove: leaning on the wind, driving, light on the helm.'
      : 'Bolt upright: easy, but there is power going spare.'
  return (
    <>
      <Hint>Turn the wind up. Then ease the main{small ? '' : ', or reef,'} and watch her stand up.</Hint>
      <Panel at="br" className="w3d-sail">
        <Slider label="Wind" value={wind} min={8} max={30} step={1} unit=" kn" onChange={(v) => { setWind(v); world.wind.kn = v }} />
        <Slider label="Mainsheet" value={sheet} onChange={(v) => { setSheet(v); world.boat.set({ mainsheet: v }); if (v < 0.6) tried.current.ease = 1 }} left="ease" right="pull in" format={() => ''} />
        <Seg label="Reef" options={[{ id: 0, label: 'full sail' }, { id: 1, label: '1 reef' }, { id: 2, label: '2 reefs' }]} value={reef} onChange={(v) => { setReef(v); world.boat.set({ reef: v }, { dur: 1.4 }); world.audio?.play('flog'); if (v) tried.current.reef = 1 }} />
        <div className="w3d-row" style={{ alignItems: 'center' }}>
          <HeelGauge heel={o.heel} />
          <Readout label="Heel" value={o.heel} unit="°" tone={o.heel > 27 ? 'bad' : o.heel >= 10 ? 'good' : undefined} />
          <Readout label="Speed" value={o.speed} unit="kn" />
        </div>
        <div className="w3d-note">{line}</div>
      </Panel>
    </>
  )
}
