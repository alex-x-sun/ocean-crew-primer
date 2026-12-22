import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Seg, Readout, Goal } from '../../../world/ui.jsx'
import { useScene, pv, useLive, clamp, kn, sheetGrip, windStrengthGrip } from './_sailing.jsx'
import { is } from '../../../boats.js'

// Lesson `keel` · Keel and Heel. Open sea, wind from the north, close-hauled on port tack.

/* KeelWing: seen from above through a glassy sea, with the force arrows on. A dashed line shows where she points,
   an arrow where she actually goes. Take the keel off and she slides away downwind; slow her down and the keel loses its grip. */
export function KeelWing({ done }) {
  const [keel, setKeel] = useState('on')
  const [slow, setSlow] = useState(false)
  const [tried, setTried] = useState({})
  const [view, setView] = useState('above')
  const act = useRef({})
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
    ctx.ready(() => {
      world.boat.forces(true)
      // the two things to try are on the boat herself: her keel, and her sails
      const d = world.boat.dims
      world.spots.set([
        { id: 'keel', at: (v) => world.boat.inner.localToWorld(v.set(0, -(d.draft || 2) * 0.6, -d.loa * 0.02)), label: 'Keel', sub: 'tap: take it off, put it back', state: 'pulse', onTap: () => act.current.keel?.() },
        { id: 'sails', at: 'a_boom_end', label: 'Sails', sub: 'tap: spill the wind, fill again', side: 'r', state: 'pulse', onTap: () => act.current.slow?.() },
      ])
    })
    ctx.off(() => { const k = world.boat.part('keel') || world.boat.part('centreboard'); if (k) k.visible = true })
  })
  const o = useLive((w) => ({ lee: Math.round(w.sim.out.leeway), speed: kn(w.sim.out.speed) }))
  const mark = (k) => setTried((t) => (t[k] ? t : { ...t, [k]: 1 }))
  act.current.keel = () => {
    const v = keel === 'on' ? 'off' : 'on'
    setKeel(v)
    const k = world.boat.part('keel') || world.boat.part('centreboard'); if (k) k.visible = v === 'on'
    world.sim.opts.keel = v === 'on'
    world.audio?.play(v === 'on' ? 'thunk' : 'whoosh'); world.fx.flash?.(world.spots.pos?.('keel') || 'a_mast_base', v === 'on' ? 'good' : 'off')
    if (v === 'off') mark('keel')
  }
  act.current.slow = () => {
    const v = !slow
    setSlow(v); world.sim.opts.maxSpeed = v ? 1.2 : null
    world.audio?.play(v ? 'flog' : 'creak')
    if (v) mark('slow')
  }
  const look = (v) => {
    setView(v)
    world.cam.followHeading = v === 'below'
    if (v === 'above') world.cam._yaw = 0
    world.cam.go(v === 'below' ? 'under' : pv({ target: [8, 1, -4], az: 200, el: 50, r: 42 * KL(world) }), { dur: 1.6 })
  }
  const line = keel === 'off' ? 'Nothing to push against: the sail’s sideways force wins and she slides off downwind.'
    : slow ? 'The keel is a wing too. No flow, no grip. That is why we build speed after a tack before pointing high.'
      : 'The keel lifts to windward and cancels most of the sideways push. What is left is drive, and a few degrees of leeway.'
  return (
    <>
      <Goal title="Find out what the keel does: tap the keel, then the sails" hold={0.5} doneText="No keel, or no speed over the keel: either way she slides sideways." onDone={done}
        checks={[
          { label: 'Keel off: where does she go?', ok: !!tried.keel, off: 'Tap the KEEL under her to take it off, and watch the orange arrow.' },
          { label: 'Keel on, but slow', ok: !!tried.slow, off: keel === 'off' ? 'Put the keel back (tap it), then tap the SAILS to slow her right down.' : 'Now tap the SAILS to spill the wind and slow her right down.' },
        ]} />
      <Panel at="br" className="w3d-sail">
        <Seg label="Look from" options={['above', 'below']} value={view} onChange={look} />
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
  const [reef, setReef] = useState(0)
  const [blown, setBlown] = useState(false)
  const act = useRef({})
  const small = is('small')
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 14 }, xray: 0.55, boat: { heading: 50, sails: 'up', mainsheet: 0.9, jibsheet: 0.85 }, sim: { autoTrim: false, autoHelm: 50 }, cam: pv({ target: [3.6, 4.4, -1], az: 180, el: 7, r: 37 }) })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 1 })
    const st = world.boat.state, d = world.boat.dims
    const push = world.fx.arrow({ from: [0, 8, 0], dir: [1, 0, 0], len: 2, color: 0xd0683a, width: 0.22, label: 'WIND PUSHES HERE' })
    const weight = world.fx.arrow({ from: [0, -2, 0], dir: [0, -1, 0], len: 2, color: 0x1f63a0, width: 0.22, label: is('small') && !world.boat.has('keel') ? 'CREW WEIGHT' : 'KEEL WEIGHT' })
    const a = new THREE.Vector3(), b = new THREE.Vector3(), lee = new THREE.Vector3()
    // the wind is an arrow lying on the water off her windward bow: drag its head to make it blow harder
    const tail = () => world.boat.group.localToWorld(new THREE.Vector3(-13, 0.4, -d.loa * 0.6 - 3))
    const wdir = () => new THREE.Vector3(0, 0, 1) // from the north, blowing south
    const gust = world.fx.arrow({ from: [0, 0.4, 0], dir: [0, 0, 1], len: 4, color: 0x1f63a0, width: 0.5 })
    const wlen = () => 2 + (world.wind.kn - 8) * 0.32
    ctx.tick(() => gust.set({ from: tail(), dir: wdir(), len: wlen() }), 2)
    windStrengthGrip(world, ctx, { head: () => tail().addScaledVector(wdir(), wlen()), dir: wdir })
    ctx.ready(() => {
      world.boat.lineGlow('mainsheet')
      sheetGrip(world, ctx, 'main', { zone: null })
      if (!small) world.spots.set([{ id: 'reef', at: 'a_main_tack', label: 'Reef', sub: 'tap: make the mainsail smaller', side: 'l', state: 'pulse', onTap: () => act.current.reef?.() }])
    })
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
  const o2 = useLive((w) => ({ kn: Math.round(w.wind.kn) }))
  useEffect(() => { if (o2.kn >= 20 && o.heel > 26) setBlown(true) }, [o2.kn, o.heel])
  act.current.reef = () => { const v = (reef + 1) % 3; setReef(v); world.boat.set({ reef: v }, { dur: 1.4 }); world.audio?.play('flog'); world.spots.update?.('reef', { sub: v === 2 ? 'tap: shake the reefs out' : 'tap: another reef' }) }
  const helm = Math.max(0, Math.round((o.heel - 12) * 0.55))
  const line = o.heel > 27 ? `Over on her ear. She is slower like this, and it takes ${helm}° of rudder to hold her straight: a brake.`
    : o.heel >= 10 ? 'In the groove: leaning on the wind, driving, light on the helm.'
      : 'Bolt upright: easy, but there is power going spare.'
  return (
    <>
      <Goal title={`Make it blow, then stand her back up${small ? ' with the mainsheet' : ': mainsheet, or a reef'}`} hold={1.5} doneText="Standing up and driving again. Less sail, or less sheet: same cure." onDone={done}
        checks={[
          { label: 'A real blow (20 kn or more)', ok: blown || o2.kn >= 20, off: 'Drag the head of the WIND arrow to make it blow harder.' },
          { label: 'Felt her go over on her ear', ok: blown, off: 'Keep the sheet in and let her heel past 25°: feel the brake.' },
          { label: 'Back in the groove, 10° to 25°', ok: blown && o2.kn >= 20 && o.heel <= 25, off: `Over on her ear: drag the mainsheet to ease it${small ? '' : ', or tap REEF on the boom'}.` },
        ]} />
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row" style={{ alignItems: 'center' }}>
          <HeelGauge heel={o.heel} />
          <Readout label="Heel" value={o.heel} unit="°" tone={o.heel > 27 ? 'bad' : o.heel >= 10 ? 'good' : undefined} />
          <Readout label="Speed" value={o.speed} unit="kn" />
          <Readout label="Wind" value={o2.kn} unit="kn" />
        </div>
        <div className="w3d-note">{line}{reef ? ` ${reef} reef${reef > 1 ? 's' : ''} in.` : ''}</div>
      </Panel>
    </>
  )
}
