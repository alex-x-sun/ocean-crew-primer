import { useEffect, useRef, useState } from 'react'
import { Panel, Btn, Readout, Goal } from '../../../world/ui.jsx'
import { useScene, pv, useLive, wrap360, kn, Helm, sheetGrip, travellerGrip, carGrip, grip, boatDir } from './_sailing.jsx'
import * as THREE from 'three'
import { Bt } from '../../../boats.js'

// Lesson `trim` · Trim. Open sea, wind from the north at 12 kn, port tack. The autopilot holds the course; the sheets are the learner's.

/** Views in the boat's frame, sized to the boat. Port tack: the crew sit to port (windward), the headsail sets to starboard. */
function views(world) {
  const b = world.boat, L = b.dims.loa / 12.4
  const tack = b.local('a_jib_tack') || { x: 0, y: 1.4, z: -5.5 * L }, head = b.local('a_jib_head') || { x: 0, y: 15 * L, z: -1.5 * L }
  const at = (k) => [tack.x + (head.x - tack.x) * k + 0.5 * L, tack.y + (head.y - tack.y) * k, tack.z + (head.z - tack.z) * k + 0.6 * L]
  return {
    trimmer: { target: ((p) => [p[0] + 1.9 * L, p[1] - 2.7 * L, p[2] + 1.2 * L])(at(0.34)), az: 212, el: 13, r: 15 * L, fov: 46 }, // sail in the free stage, clear of the panel
    luff: { target: at(0.4), az: 238, el: 6, r: 6.6 * L, fov: 40 },
    luffLee: { target: at(0.4), az: 126, el: 6, r: 7 * L, fov: 40 },
    leeward: { target: [1.1 * L, 4.6 * L, -1.6 * L], az: 122, el: 11, r: 16 * L, fov: 44 },
    leech: { target: [3.1 * L, 6.2 * L, 3.4 * L], az: 199, el: 3, r: 18 * L, fov: 42 },
  }
}
/* TrimSheet: from the trimmer's seat, the headsail sheet glowing from clew to winch. The sheet itself is the control:
   drag it. Hard in she heels and crawls, eased she picks up, eased too far the sail shakes. Draught stripes show the curve. */
export function TrimSheet({ done }) {
  const seen = useRef({}), [felt, setFelt] = useState({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 13 }, boat: { heading: 78, sails: 'up', jibsheet: 0.98 }, sim: { autoTrim: false, autoHelm: 78 }, cam: 'cockpit' })
    world.boat.moving = true
    const st = world.boat.state
    ctx.tick(() => { st.mainsheet = world.sim.bestSheet(world.sim.out.twa) })
    ctx.ready(() => { world.cam.reset(pv(views(world).trimmer), {}); world.boat.lineGlow('jibsheet_s'); world.boat.sailStripes(true); sheetGrip(world, ctx, 'jib', { label: Bt('headsailSheet') }) })
  })
  const o = useLive((w) => { const s = w.sim.out; return { speed: kn(s.speed), heel: Math.round(Math.abs(s.heel)), state: s.jibTrim > 0.3 ? 'tight' : s.jibTrim < -0.3 ? 'flap' : 'good' } })
  useEffect(() => {
    if (!o.state || seen.current[o.state]) return
    seen.current[o.state] = 1; setFelt({ ...seen.current })
    if (o.state === 'flap') world.audio?.play('flog')
  }, [o.state])
  return (
    <>
      <Goal title="Drag the sheet until the sail is full and she is fast" hold={1.5} doneText="That is the place: full, quiet, just before the luff trembles." onDone={done}
        checks={[
          { label: 'Not strangled', ok: o.state !== 'tight', off: 'Sheeted too hard: she heels and crawls. Ease the sheet.' },
          { label: 'Not flapping', ok: o.state !== 'flap', off: 'Too far: the sail is shaking the wind out. Pull in until it just stops.' },
        ]} />
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Readout label="Speed" value={o.speed} unit="kn" tone={o.state === 'good' ? 'good' : undefined} />
          <Readout label="Heel" value={o.heel} unit="°" tone={o.state === 'tight' ? 'bad' : undefined} />
        </div>
        <div className="w3d-note" style={{ opacity: 0.8 }}>
          {felt.good && felt.tight && <div>· <b>If in doubt, let it out.</b></div>}
          {felt.flap && <div>· <b>A flappy sail is an unhappy sail.</b></div>}
        </div>
      </Panel>
    </>
  )
}

/* TellTales: close on the headsail luff. The learner answers the tell tales with the sheet (drag it) or the helm;
   "Wind shift" gives a new puzzle as often as they like. */
export function TellTales({ done }) {
  const [side, setSide] = useState('sheet')
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 52, sails: 'up', jibsheet: 0.3 }, sim: { autoTrim: false, autoHelm: 52 }, cam: 'cockpit' })
    world.boat.moving = true
    const st = world.boat.state
    ctx.tick(() => { st.mainsheet = world.sim.bestSheet(world.sim.out.twa) })
    ctx.ready(() => { const V = views(world).trimmer; world.cam.reset(pv({ ...V, r: V.r * 0.82 }), {}); world.boat.lineGlow('jibsheet_s'); sheetGrip(world, ctx, 'jib', { label: Bt('headsailSheet') }) })
  })
  const o = useLive((w) => {
    const t = w.boat.telltales || [], s = w.sim.out
    const dead = Math.abs(s.awa) > 104
    return { speed: kn(s.speed), ww: !dead && t.some((x) => x.side === 'w' && x.flow !== 'stream'), lw: !dead && t.some((x) => x.side === 'l' && x.flow !== 'stream'), dead, wcol: s.twa < 0 ? 'red' : 'green' }
  })
  const flying = !o.ww && !o.lw && !o.dead
  // the helm nudges the course the autopilot holds: steer, let go, and she stays on the new heading
  const steer = (r) => { const s = world.sim; s.course = wrap360(s.course + r * 0.8 * (world.realDt || 0.016)) }
  const shift = () => { world.wind.from = wrap360(world.wind.from + (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 7)); world.audio?.play('whoosh') }
  const look = () => { const n = side === 'sheet' ? 'luff' : side === 'luff' ? 'luffLee' : 'sheet', V = views(world); setSide(n); world.cam.go(pv(n === 'sheet' ? { ...V.trimmer, r: V.trimmer.r * 0.82 } : V[n]), { dur: 1.4 }) }
  return (
    <>
      <Goal title="Get both tell tales streaming: drag the sheet, or steer" hold={2} doneText="Both flying. That is a happy sail." onDone={done}
        checks={[
          { label: 'Windward', ok: !o.ww && !o.dead, off: o.dead ? 'Wind aft of the beam: the tell tales hang. Head up.' : `Windward one (${o.wcol}) is dancing: pull the sheet in, or bear away.` },
          { label: 'Leeward', ok: !o.lw && !o.dead, off: 'Leeward one is hanging: ease the sheet, or head up.' },
        ]} />
      <Helm onSteer={steer} grip={false} />
      <Panel at="br" className="w3d-sail">
        <Readout label="Speed" value={o.speed} unit="kn" tone={flying ? 'good' : undefined} />
        <div className="w3d-row" style={{ marginTop: '.4rem' }}>
          <Btn onClick={shift}>Wind shift</Btn>
          <Btn onClick={look}>{side === 'sheet' ? 'Look closer at the luff' : side === 'luff' ? 'See the leeward side' : 'Back to the sheet'}</Btn>
        </div>
      </Panel>
    </>
  )
}

/* CarTwist: from leeward, the sheet car glowing on its track, draught stripes on. Drag the car fore and aft and the
   leech opens or closes; "Luff up a touch" turns her 6° into the wind and reports which windward tell tale broke first. */
export function CarTwist({ done }) {
  const [car, setCar] = useState(-0.85)
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const run = useRef(null), count = useRef(0)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 48, sails: 'up', car: -0.85 }, sim: { autoTrim: true, autoHelm: 48 }, cam: 'side' })
    world.boat.moving = true
    ctx.ready(() => {
      world.cam.reset(pv(views(world).leeward), {}); world.boat.sailStripes(true); world.spots.highlight(['car_s', 'track_s'])
      carGrip(world, ctx, { onSet: (v) => { setCar(v); setRes(null) } })
    })
    ctx.tick(() => {
      const r = run.current; if (!r) return
      const lifted = (world.boat.telltales || []).filter((t) => t.side === 'w' && t.flow === 'lift').map((t) => t.level)
      if (lifted.length && !r.first) { r.first = lifted.length === 3 ? 'all' : lifted.includes(2) && !lifted.includes(0) ? 'top' : lifted.includes(0) && !lifted.includes(2) ? 'bottom' : 'all'; setRes(r.first); world.audio?.play('flog') }
    })
    run.current = null
    ctx.off(() => { run.current = null })
  })
  const luffUp = () => {
    if (busy) return
    setBusy(true); setRes(null); run.current = { first: null }
    world.sim.course = 40
    setTimeout(() => { if (run.current) { world.sim.course = 48; if (!run.current.first) { const c = world.boat.state.car; run.current.first = c < -0.3 ? 'top' : c > 0.3 ? 'bottom' : 'all'; setRes(run.current.first); world.audio?.play('flog') } } }, 4200)
    setTimeout(() => { run.current = null; setBusy(false); ++count.current }, 7000)
  }
  const where = car < -0.3 ? 'Car aft: the sheet pulls along the foot. Flat below, and the top of the leech falls open.'
    : car > 0.3 ? 'Car forward: the sheet pulls down the leech. Closed up top, and a full, baggy foot.'
      : 'Car in the middle: the sheet aims at about half way up the luff.'
  const off = res === 'top' ? 'The TOP one broke first: too much twist up there. Drag the car forward.'
    : res === 'bottom' ? 'The BOTTOM one broke first: too little twist. Drag the car aft.'
      : busy ? 'Turning up towards the wind… watch the windward tell tales.'
        : 'Drag the car along its track, then luff up a touch to test it.'
  return (
    <>
      <Goal title="Set the car so all three tell tales break together" hold={0.3} doneText="All three broke together. The twist is right: leave the car there." onDone={done}
        checks={[{ label: 'Top, middle and bottom break as one', ok: res === 'all', off }]} />
      <Panel at="br" className="w3d-sail">
        <Btn tone="pop" disabled={busy} onClick={luffUp}>Luff up a touch</Btn>
        <div className="w3d-note">{where}</div>
      </Panel>
    </>
  )
}

/* MainLeech: looking up the mainsail's leech from the windward quarter. Drag the mainsheet until the three ribbons fly,
   bring it in until the top one flies half the time; the traveller and the vang (grips too) show what else shapes the leech. */
export function MainLeech({ done }) {
  const [off, setOff] = useState(false)
  const [met, setMet] = useState(false)
  const more = useRef({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 75, sails: 'up', mainsheet: 0.98 }, sim: { autoTrim: false, autoHelm: 75 }, cam: 'stern' })
    world.boat.moving = true
    const b = world.boat, st = b.state
    ctx.tick(() => { st.jibsheet = world.sim.bestSheet(world.sim.out.twa, 'jib') })
    ctx.ready(() => {
      world.cam.reset(pv(views(world).leech, 0.3, 1.3), {}); b.lineGlow('mainsheet')
      sheetGrip(world, ctx, 'main', { onSet: () => b.lineGlow('mainsheet'), zone: null, at: () => b.anchor('a_boom_end', new THREE.Vector3()) || new THREE.Vector3() })
      // one thing in the hand at a time: the traveller comes once the sheet is right, the vang once she is off the wind
      more.current.trav = () => { more.current.trav = null; travellerGrip(world, ctx, { onSet: () => b.lineGlow('traveller_line'), spec: { at: () => { const p = b.local('a_mainsheet_deck', new THREE.Vector3()); p.x += st.traveller * 0.55 - 1.25; b.inner.updateWorldMatrix(true, false); return p.applyMatrix4(b.inner.matrixWorld) } } })?.pulse?.() }
      const mid = () => { const a = b.anchor('a_vang_mast', new THREE.Vector3()), c = b.anchor('a_vang_boom', new THREE.Vector3()); return a && c ? a.lerp(c, 0.6) : new THREE.Vector3() }
      more.current.vang = () => { more.current.vang = null; grip(world, ctx, { id: 'vang', kind: 'pull', at: mid, axis: () => boatDir(world, 0, -1, -0.6), travel: 0.9, value: () => st.vang, set: (v) => { b.set({ vang: v }); b.lineGlow(b.lines?.vang ? 'vang' : null) }, min: 0, max: 1, label: 'Vang', verbs: ['off', 'on hard'] })?.pulse?.() }
    })
  })
  const o = useLive((w) => { const s = w.sim.out; return { speed: kn(s.speed), leech: s.mainTrim < -0.3 ? 'flap' : s.leech || 'stream' } })
  const bear = () => {
    const b = !off; setOff(b)
    if (b) more.current.vang?.()
    world.sim.course = wrap360(world.wind.from + (b ? 115 : 75))
    world.boat.set({ mainsheet: world.sim.bestSheet(b ? 115 : 75) }, { dur: 2 })
  }
  const why = { stall: 'Too tight: the ribbons curl away behind the sail. Ease the mainsheet.', stream: 'All three flying. Now bring it in until the top one starts to flick.', flap: 'Too far: the front of the sail is shaking. Pull in.' }[o.leech]
  return (
    <>
      <Goal title="Drag the mainsheet until the top ribbon flies half the time" hold={1.5} doneText="Top ribbon flicking, the others streaming: that is the place." onDone={() => { setMet(true); more.current.trav?.(); done?.() }}
        checks={[{ label: 'Top ribbon in and out, lower two streaming', ok: o.leech === 'half', off: why }]} />
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <Readout label="Speed" value={o.speed} unit="kn" tone={o.leech === 'half' ? 'good' : undefined} />
          {met && <Btn on={off} onClick={bear}>{off ? 'Back onto the wind' : 'Bear away to a reach'}</Btn>}
        </div>
        {met && <div className="w3d-note" style={{ opacity: 0.8 }}>{off ? 'Off the wind the sheet no longer holds the boom down. The vang does: drag it off and the top of the sail twists open.' : 'Now try the traveller: it moves the boom across without pulling it down. Angle from the traveller, twist from the sheet.'}</div>}
      </Panel>
    </>
  )
}
