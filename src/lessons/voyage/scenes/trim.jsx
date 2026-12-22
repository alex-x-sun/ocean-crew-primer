import { useEffect, useRef, useState } from 'react'
import { Panel, Slider, Btn, Readout, Hint } from '../../../world/ui.jsx'
import { useScene, pv, useLive, wrap360, kn } from './_sailing.jsx'
import { Bt } from '../../../boats.js'

// Lesson `trim` · Trim. Open sea, wind from the north at 12 kn, port tack. The autopilot holds the course; the sheets are the learner's.

/** Views in the boat's frame, sized to the boat. Port tack: the crew sit to port (windward), the headsail sets to starboard. */
function views(world) {
  const b = world.boat, L = b.dims.loa / 12.4
  const tack = b.local('a_jib_tack') || { x: 0, y: 1.4, z: -5.5 * L }, head = b.local('a_jib_head') || { x: 0, y: 15 * L, z: -1.5 * L }
  const at = (k) => [tack.x + (head.x - tack.x) * k + 0.5 * L, tack.y + (head.y - tack.y) * k, tack.z + (head.z - tack.z) * k + 0.6 * L]
  return {
    trimmer: { target: ((p) => [p[0] + 1.9 * L, p[1] - 1.3 * L, p[2] + 1.2 * L])(at(0.34)), az: 212, el: 13, r: 15 * L, fov: 46 }, // sail in the free stage, clear of the panel
    luff: { target: at(0.4), az: 238, el: 6, r: 6.6 * L, fov: 40 },
    luffLee: { target: at(0.4), az: 126, el: 6, r: 7 * L, fov: 40 },
    leeward: { target: [1.1 * L, 4.6 * L, -1.6 * L], az: 122, el: 11, r: 16 * L, fov: 44 },
    leech: { target: [3.1 * L, 6.2 * L, 3.4 * L], az: 199, el: 3, r: 18 * L, fov: 42 },
  }
}
const SHEET = { left: 'ease', right: 'pull in', format: () => '' }

/* TrimSheet: from the trimmer's seat, the headsail sheet glowing from clew to winch. One slider is the sheet: hard in
   she heels and crawls, eased she picks up, eased too far the sail shakes. Draught stripes show the curve. */
export function TrimSheet({ done }) {
  const [sheet, setSheet] = useState(0.98)
  const seen = useRef({}), [felt, setFelt] = useState({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 13 }, boat: { heading: 58, sails: 'up', jibsheet: 0.98 }, sim: { autoTrim: false, autoHelm: 58 }, cam: 'cockpit' })
    world.boat.moving = true
    const st = world.boat.state
    ctx.tick(() => { st.mainsheet = world.sim.bestSheet(world.sim.out.twa) })
    ctx.ready(() => { world.cam.reset(pv(views(world).trimmer), {}); world.boat.lineGlow('jibsheet_s'); world.boat.sailStripes(true) })
  })
  const o = useLive((w) => { const s = w.sim.out; return { speed: kn(s.speed), heel: Math.round(Math.abs(s.heel)), state: s.jibTrim > 0.3 ? 'tight' : s.jibTrim < -0.3 ? 'flap' : 'good' } })
  useEffect(() => {
    if (!o.state || seen.current[o.state]) return
    seen.current[o.state] = 1; setFelt({ ...seen.current })
    if (o.state === 'flap') world.audio?.play('flog')
    if (seen.current.tight && seen.current.flap && seen.current.good) done?.()
  }, [o.state])
  const line = { tight: 'Looks neat. Feels slow: she is heeling hard and going nowhere. Let some out.', good: 'That is the place: full, quiet, just before the luff starts to tremble.', flap: 'Too far: the sail is shaking the wind out. Pull in until it just stops.' }[o.state]
  return (
    <>
      <Hint>She is sheeted in too hard. Ease the sheet and watch the speed.</Hint>
      <Panel at="br" className="w3d-sail">
        <Slider label={Bt('headsailSheet')} value={sheet} onChange={(v) => { setSheet(v); world.boat.set({ jibsheet: v }) }} {...SHEET} />
        <div className="w3d-row">
          <Readout label="Speed" value={o.speed} unit="kn" tone={o.state === 'good' ? 'good' : undefined} />
          <Readout label="Heel" value={o.heel} unit="°" />
        </div>
        <div className="w3d-note">{line}</div>
        <div className="w3d-note" style={{ opacity: 0.8 }}>
          {felt.good && felt.tight && <div>· <b>If in doubt, let it out.</b></div>}
          {felt.flap && <div>· <b>A flappy sail is an unhappy sail.</b></div>}
        </div>
      </Panel>
    </>
  )
}

/* TellTales: close on the headsail luff. The learner answers the tell tales with the sheet or by steering 5° at a
   time; "Wind shift" gives a new puzzle as often as they like; bearing away to a broad reach shows them go dead. */
export function TellTales({ done }) {
  const [sheet, setSheet] = useState(0.3)
  const [side, setSide] = useState('luff')
  const [broad, setBroad] = useState(false)
  const flown = useRef(0)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 52, sails: 'up', jibsheet: 0.3 }, sim: { autoTrim: false, autoHelm: 52 }, cam: 'cockpit' })
    world.boat.moving = true
    const st = world.boat.state
    ctx.tick(() => { st.mainsheet = world.sim.bestSheet(world.sim.out.twa) })
    ctx.ready(() => world.cam.reset(pv(views(world).luff), {}))
  })
  const o = useLive((w) => {
    const t = w.boat.telltales || [], s = w.sim.out
    const dead = Math.abs(s.awa) > 104
    return { speed: kn(s.speed), ww: !dead && t.some((x) => x.side === 'w' && x.flow !== 'stream'), lw: !dead && t.some((x) => x.side === 'l' && x.flow !== 'stream'), dead, wcol: s.twa < 0 ? 'red' : 'green' }
  })
  const flying = !o.ww && !o.lw && !o.dead
  useEffect(() => { if (flying && ++flown.current === 2) done?.() }, [flying])
  const steer = (up) => { const s = world.sim, k = s.out.twa >= 0 ? 1 : -1; s.course = wrap360(s.course + (up ? 5 : -5) * k) }
  const shift = () => { world.wind.from = wrap360(world.wind.from + (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 7)); world.audio?.play('whoosh') }
  const toBroad = () => {
    const b = !broad; setBroad(b)
    world.sim.course = wrap360(world.wind.from + (b ? 140 : 52))
    const v = b ? 0.25 : 0.6; setSheet(v); world.boat.set({ jibsheet: v }, { dur: 2 })
    const L = world.boat.dims.loa / 12.4, V = views(world) // step out to leeward and back so the eased sail stays in view
    world.cam.go(pv(b ? { ...V.luffLee, az: 150, el: 9, r: 10.5 * L } : V[side]), { dur: 1.8 })
  }
  const look = () => { const n = side === 'luff' ? 'luffLee' : 'luff'; setSide(n); world.cam.go(pv(views(world)[n]), { dur: 1.4 }) }
  const line = o.dead ? 'Wind aft of the beam: the tell tales hang. They have nothing to tell out here.'
    : o.ww ? `Windward one (${o.wcol}) is dancing: sheet in, or bear away.`
      : o.lw ? 'Leeward one is hanging: ease, or head up.'
        : 'Both flying. That is a happy sail.'
  return (
    <>
      <Hint>Keep both tell tales streaming. Sheet, or steer.</Hint>
      <Panel at="br" className="w3d-sail">
        <Slider label={Bt('headsailSheet')} value={sheet} onChange={(v) => { setSheet(v); world.boat.set({ jibsheet: v }) }} {...SHEET} />
        <div className="w3d-row">
          <Btn onClick={() => steer(true)}>Head up 5°</Btn>
          <Btn onClick={() => steer(false)}>Bear away 5°</Btn>
        </div>
        <div className="w3d-row">
          <Readout label="Speed" value={o.speed} unit="kn" tone={flying ? 'good' : undefined} />
          <div className="w3d-note" style={{ flex: 1, minWidth: '9rem' }}>{line}</div>
        </div>
        <div className="w3d-row">
          <Btn onClick={shift}>Wind shift</Btn>
          <Btn onClick={look}>{side === 'luff' ? 'See the other side' : 'Back to windward'}</Btn>
          <Btn on={broad} onClick={toBroad}>{broad ? 'Back upwind' : 'Bear away to a broad reach'}</Btn>
        </div>
      </Panel>
    </>
  )
}

/* CarTwist: from leeward, the sheet car glowing on its track, draught stripes on. Slide the car fore and aft and the
   leech opens or closes; "Luff up a touch" turns her 6° into the wind and reports which windward tell tale broke first. */
export function CarTwist({ done }) {
  const [car, setCar] = useState(-0.85)
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const run = useRef(null), count = useRef(0)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 48, sails: 'up', car: -0.85 }, sim: { autoTrim: true, autoHelm: 48 }, cam: 'side' })
    world.boat.moving = true
    ctx.ready(() => { world.cam.reset(pv(views(world).leeward), {}); world.boat.sailStripes(true); world.spots.highlight(['car_s', 'track_s']) })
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
    setTimeout(() => { if (run.current) { world.sim.course = 48; if (!run.current.first) setRes('none') } }, 4200)
    setTimeout(() => { run.current = null; setBusy(false); if (++count.current === 2) done?.() }, 7000)
  }
  const line = res === 'top' ? 'The TOP one broke first: too much twist up there. Car forward.'
    : res === 'bottom' ? 'The BOTTOM one broke first: too little twist. Car aft.'
      : res === 'all' ? 'All three broke together. The twist is right: leave the car where it is.'
        : busy ? 'Turning up towards the wind… watch the windward tell tales.'
          : car < -0.3 ? 'Car aft: the sheet pulls along the foot. Flat below, and the top of the leech falls open.'
            : car > 0.3 ? 'Car forward: the sheet pulls down the leech. Closed up top, and a full, baggy foot.'
              : 'Car in the middle: the sheet aims at about half way up the luff.'
  return (
    <>
      <Hint>Move the car, then luff up a touch and see which tell tale breaks first.</Hint>
      <Panel at="br" className="w3d-sail">
        <Slider label={`${Bt('headsail')} car`} value={car} min={-1} max={1} onChange={(v) => { setCar(v); setRes(null); world.boat.set({ car: v }) }} left="aft" right="forward" format={() => ''} />
        <Btn tone="pop" disabled={busy} onClick={luffUp}>Luff up a touch</Btn>
        <div className="w3d-note">{line}</div>
      </Panel>
    </>
  )
}

/* MainLeech: looking up the mainsail's leech from the windward quarter. Ease until the three ribbons fly, bring it
   in until the top one flies half the time; the traveller and the vang show what else shapes the leech. */
export function MainLeech({ done }) {
  const [sheet, setSheet] = useState(0.98)
  const [vang, setVang] = useState(0.5)
  const [trav, setTrav] = useState(0)
  const [off, setOff] = useState(false)
  const seen = useRef({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 75, sails: 'up', mainsheet: 0.98 }, sim: { autoTrim: false, autoHelm: 75 }, cam: 'stern' })
    world.boat.moving = true
    const st = world.boat.state
    ctx.tick(() => { st.jibsheet = world.sim.bestSheet(world.sim.out.twa, 'jib') })
    ctx.ready(() => { world.cam.reset(pv(views(world).leech, 0.3, 1.3), {}); world.boat.lineGlow('mainsheet') })
  })
  const o = useLive((w) => { const s = w.sim.out; return { speed: kn(s.speed), leech: s.mainTrim < -0.3 ? 'flap' : s.leech || 'stream' } })
  useEffect(() => { seen.current[o.leech] = 1; if (seen.current.stall && seen.current.stream && seen.current.half) done?.() }, [o.leech])
  const bear = () => {
    const b = !off; setOff(b)
    world.sim.course = wrap360(world.wind.from + (b ? 115 : 75))
    const v = world.sim.bestSheet(b ? 115 : 75); setSheet(v); world.boat.set({ mainsheet: v }, { dur: 2 })
  }
  const line = { stall: 'Too tight: the ribbons curl away behind the sail. The air has let go of the leech.', half: 'Top ribbon flicking in and out, the others streaming: that is the place.', stream: 'All three flying. Now bring it in until the top one flies about half the time.', flap: 'Too far: the front of the sail is shaking.' }[o.leech]
  return (
    <>
      <Hint>Ease the main until the leech ribbons fly. Stop when the top one flies half the time.</Hint>
      <Panel at="br" className="w3d-sail">
        <Slider label="Mainsheet" value={sheet} onChange={(v) => { setSheet(v); world.boat.set({ mainsheet: v }); world.boat.lineGlow('mainsheet') }} {...SHEET} />
        <div className="w3d-row">
          <Readout label="Speed" value={o.speed} unit="kn" tone={o.leech === 'half' ? 'good' : undefined} />
          <div className="w3d-note" style={{ flex: 1, minWidth: '9rem' }}>{line}</div>
        </div>
        <Slider label="Traveller" value={trav} min={-1} max={1} onChange={(v) => { setTrav(v); world.boat.set({ traveller: v }); world.boat.lineGlow('traveller_line') }} left="to port" right="to starboard" format={() => ''} />
        <Slider label="Vang" value={vang} onChange={(v) => { setVang(v); world.boat.set({ vang: v }); world.boat.lineGlow(world.boat.lines?.vang ? 'vang' : null) }} left="off" right="on hard" format={() => ''} />
        <div className="w3d-note" style={{ opacity: 0.8 }}>{off ? 'Off the wind the sheet no longer holds the boom down. The vang does: ease it and the top of the sail twists open.' : 'Upwind, the traveller moves the boom across without pulling it down: angle from the traveller, twist from the sheet.'}</div>
        <Btn on={off} onClick={bear}>{off ? 'Back onto the wind' : 'Bear away to a reach'}</Btn>
      </Panel>
    </>
  )
}
