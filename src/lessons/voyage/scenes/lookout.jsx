import { useRef, useState } from 'react'
import { useScene } from './_kit.jsx'
import { Panel, Btn, Call, Hint, Readout, Seg, Goal } from '../../../world/ui.jsx'
import { D2R, KN, bearing, clamp, damp, dirOf, noFog, pad3, wrap180 } from './_trouble.jsx'
import { bt } from '../../../boats.js'

// Lesson `lookout` · Keeping a Look-out (Rules 5 and 7). Open sea, wind from the north, own boat close-hauled on
// port tack. Both scenes are seen through the learner's own eyes.

const SEA = { place: 'sea', wind: { from: 0, kn: 14 }, boat: { heading: 45, sails: 'up', speed: 5.6 } }
// Where the eyes are, in the boat's level frame (x to starboard, y up, z aft), as fractions that suit any boat.
const gaze = (p, az, el, fov) => ({ pos: p, target: [p[0] + Math.sin(az * D2R), p[1] + Math.sin(el * D2R), p[2] - Math.cos(az * D2R)], look: true, fov })

/* BlindSpot: standing at the wheel on the high side, the headsail covers the leeward bow. A ship is closing behind it
   on a steady bearing. Turn your head (drag) and you see sea; duck under the foot of the sail and there she is.
   Then: report it, and the second blind spot (to windward when it blows and rains). */
export function BlindSpot({ done }) {
  const [duck, setDuck] = useState(false)
  const [found, setFound] = useState(false)
  const [said, setSaid] = useState(0) // 0 nothing, 1 you call, 2 skipper answers
  const [blow, setBlow] = useState(false)
  const api = useRef({})
  const rain = useRef()
  useScene((world, s) => {
    world.reset({ ...SEA, sim: { autoTrim: true, autoHelm: true, heel: 0.75 }, cam: 'helm' })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.6 })
    let ship = null, ducked = false, seen = 0
    const t0 = world.time
    s.ready(() => {
      const d = world.boat.dims
      const up = [-d.beam * 0.23, (d.cockpitSoleY ?? 0.6) + 1.74, d.loa * 0.42], down = [d.beam * 0.34, (d.cockpitSoleY ?? 0.6) + 1.3, d.loa * 0.33]
      world.cam.reset(gaze(up, 14, -3, 64), { orbit: true })
      ship = noFog(world.props.add('ship', { id: 'ship', x: 900, z: -900, heading: 262, speed: 0 }))
      noFog(world.props.add('fishing', { id: 'fish', x: -260, z: 120, heading: 30, speed: 3 }))
      api.current.duck = (on) => {
        ducked = on
        world.cam.go(gaze(on ? down : up, on ? 24 : world.cam.v.az, on ? 1 : -3, 64), { dur: 0.55 })
        world.audio?.play(on ? 'creak' : 'click')
      }
      api.current.wind = (on) => { world.wind.kn = on ? 28 : 14 }
    })
    s.tick((dt) => {
      if (!ship) return
      // she closes on a steady bearing, a little forward of the leeward beam: hidden by the sail all the way in
      const b = world.boat.state, t = world.time - t0
      const range = Math.max(330, 1150 - t * 11)
      const [dx, dz] = dirOf(b.heading + 23)
      ship.state.x = b.x + dx * range; ship.state.z = b.z + dz * range
      if (ducked && seen < 1) { seen += dt; if (seen >= 1) setFound(true) }
      // rain and spray in the face when looking to windward in a blow
      const az = wrap180(world.cam.v.az), k = world.wind.kn > 20 ? clamp(1 - Math.abs(az + 70) / 80, 0, 1) : 0
      if (rain.current) rain.current.style.opacity = String(damp(parseFloat(rain.current.style.opacity || '0'), k, 4, dt || 0.016))
    })
  })
  const toggle = () => { const on = !duck; setDuck(on); api.current.duck?.(on) }
  const report = () => { setSaid(1); setTimeout(() => setSaid(2), 2200); done?.() }
  return (
    <>
      <div ref={rain} className="w3d-rain" aria-hidden="true" style={{ opacity: 0 }} />
      <style>{RAIN_CSS}</style>
      {said === 1 && <Call who="You" text="Ship! To leeward, forward of the beam!" tone="alarm" />}
      {said === 2 && !blow && <Call who="Skipper" text="Seen. Thank you." tone="reply" />}
      {!blow && <Goal title="Find what the sail is hiding, and tell the skipper" doneText="Seen and reported. That is a look-out."
        checks={[{ label: 'Looked under the sail', ok: found, off: duck ? 'keep looking… there' : 'drag to look round. Nothing? Go down to leeward' },
          { label: 'Called it out', ok: said > 0, off: 'she was there all along: call it out' }]} onDone={done} />}
      {blow && <Hint>Turn and look to windward, over your left shoulder.</Hint>}
      <Panel at="br" className="trb-ctl">
        <div className="flex flex-col gap-1.5 items-stretch">
          <Btn on={duck} tone={found ? undefined : 'pop'} onClick={toggle}>{duck ? 'Back up to the high side' : `Go down to leeward and look under the ${bt('headsail')}`}</Btn>
          {found && !said && <Btn tone="pop" onClick={report}>Call it out</Btn>}
          {said > 0 && <Btn on={blow} onClick={() => { const on = !blow; setBlow(on); api.current.wind?.(on); if (on && duck) toggle() }}>{blow ? 'Back to 14 knots' : 'Now make it blow 28 knots'}</Btn>}
        </div>
      </Panel>
      {(found || blow) && (
        <Note>
          {blow
            ? <>The other blind spot: <b>to windward, in rain and spray</b>. Nobody wants to face it. Somebody has to, every few minutes.</>
            : said ? <>Say what you see and where it is, at once. <b>Never assume the skipper has seen it.</b></>
            : <>Blind spot one: <b>to leeward, under the headsail</b>. From the high side the sail hides a whole ship. Go and look, every few minutes.</>}
        </Note>
      )}
    </>
  )
}
export const Note = ({ at = 'bl', children }) => <Panel at={at} className="w3d-note"><div>{children}</div></Panel>
export const RAIN_CSS = `
.w3d-rain { position: absolute; inset: 0; pointer-events: none !important; transition: opacity .2s;
  background: repeating-linear-gradient(104deg, transparent 0 11px, rgba(244,248,252,.62) 11px 12.5px, transparent 12.5px 27px), repeating-linear-gradient(101deg, transparent 0 37px, rgba(225,233,240,.4) 37px 39px, transparent 39px 71px), linear-gradient(rgba(96,108,120,.62), rgba(120,132,142,.42));
  background-size: 220px 220px, 300px 300px, auto; animation: w3d-rain .26s linear infinite; }
@keyframes w3d-rain { to { background-position: 55px 220px, 58px 300px, 0 0; } }
.w3d-note { max-width: 19rem; line-height: 1.4; }
@media (max-width: 640px) { .w3d-note { max-width: 46%; font-size: .68rem; line-height: 1.3; padding: 6px 8px; } .trb-ctl { transform: scale(.72); transform-origin: 100% 100%; } }
@media (prefers-reduced-motion: reduce) { .w3d-rain { animation: none; } }
`

/* SteadyBearing: from the high side of the cockpit, a ship on the port bow sits against a stanchion. Take bearings as she comes: on the
   steady run they do not change and she only grows; bear away early and the bearing opens. Two other runs show her
   passing ahead and astern. */
const RUNS = [
  { id: 'steady', label: 'This ship', k: 1 },
  { id: 'ahead', label: 'A faster one', k: 1.45 },
  { id: 'astern', label: 'A slower one', k: 0.62 },
]
export function SteadyBearing({ done }) {
  const [run, setRun] = useState('steady')
  const [n, setN] = useState(0) // bumps to replay
  const [log, setLog] = useState([])
  const [live, setLive] = useState({ brg: 0, rng: 0, phase: 'run' })
  const api = useRef({})
  useScene((world, s) => {
    world.reset({ ...SEA, sim: { autoTrim: true, autoHelm: true, heel: 0.45 }, cam: 'helm' })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.5 })
    const spec = RUNS.find((r) => r.id === run)
    let ship = null, phase = 'run', acc = 0, altered = false, rel0 = 0, eye = null, pan = 0
    setLog([]); setLive({ brg: 0, rng: 0, phase: 'run' })
    s.ready(() => {
      const d = world.boat.dims
      const seat = world.boat.local('a_seat_p2') || { x: -d.beam * 0.21, y: 1.04, z: d.loa * 0.31 }
      const e = [seat.x + 0.3, seat.y + 1.08, seat.z + 0.6]
      eye = e
      const rel = -40
      rel0 = rel
      world.cam.reset(gaze(e, rel, -1, 44), { orbit: true })
      // a collision course: both arrive at the same point after T seconds (k scales her speed for the other runs)
      const b = world.boat.state, v1 = (world.sim.out.speed || b.speed || 5.6) * KN, T = 75, R = 760
      const [hx, hz] = dirOf(b.heading), [bx, bz] = dirOf(b.heading + rel)
      const sx = b.x + bx * R, sz = b.z + bz * R
      const vx = (b.x + hx * v1 * T - sx) / T * spec.k, vz = (b.z + hz * v1 * T - sz) / T * spec.k
      ship = noFog(world.props.add('ship', { id: 'ship', x: sx, z: sz, heading: bearing(0, 0, vx, vz), speed: Math.hypot(vx, vz) / KN }))
      world.spots.set([{ id: 'ship', at: (v) => v.set(ship.state.x, 16, ship.state.z), label: 'Tap her to take a bearing', state: 'pulse', side: 't', occlude: false, onTap: () => { api.current.take?.(); world.fx.flash?.(ship.object || [ship.state.x, 10, ship.state.z], 'good'); world.audio?.play('click') } }])
      api.current.alter = () => { altered = true; world.sim.course = b.heading + 55; world.audio?.play('creak') }
    })
    s.tick((dt) => {
      if (!ship) return
      const b = world.boat.state, sp = ship.state
      const rng = Math.hypot(sp.x - b.x, sp.z - b.z), brg = bearing(b.x, b.z, sp.x, sp.z)
      const rel = wrap180(brg - b.heading)
      if (phase === 'run' && run === 'steady' && !altered && rng < 230) { phase = 'close'; ship.set({ speed: 0 }); world.sim.course = b.heading + 60; world.audio?.play('horn') }
      if (phase === 'run' && Math.abs(rel - rel0) > 30 && rng < 600) { phase = 'past'; done?.() }
      // once the boat has turned, the head turns to keep her in sight: she is seen to move along the rail
      if (eye && (altered || phase === 'close')) { pan += dt; if (pan > 0.7) { pan = 0; world.cam.go(gaze(eye, Math.max(-150, Math.min(60, rel)), -1, 44), { dur: 0.7 }) } }
      acc += dt
      if (acc > 0.2) { acc = 0; setLive({ brg, rng, phase, altered }) }
      api.current.now = { brg, rng }
    })
  }, [run, n])
  const take = () => { const v = api.current.now; if (v) setLog((l) => [...l.slice(-5), v]) }
  api.current.take = take
  const steady = log.length >= 3 && Math.max(...log.map((l) => l.brg)) - Math.min(...log.map((l) => l.brg)) < 4
  const line = live.phase === 'close' ? <>Bearing steady, range closing: <b>that was a collision course</b>. You have turned away hard, and late. Run it again and act while she is still small.</>
    : live.altered ? <>You bore away early and boldly. Watch her slide forward along the rail: <b>the bearing is opening</b>, and she will pass clear ahead.</>
    : live.phase === 'past' ? (run === 'ahead' ? <>She drew <b>forward</b> along the rail and crossed ahead of you.</> : run === 'astern' ? <>She dropped <b>aft</b> along the rail and will pass astern.</> : <>She is past and clear.</>)
    : log.length < 2 ? <>Watch her against a <b>stanchion</b>. Take a bearing every so often.</>
    : steady ? <>She has not moved along the rail, and she is bigger. <b>Steady bearing, closing: risk of collision.</b> Do something early.</>
    : <>The bearing is changing: she is sliding along the rail and will pass clear. If in doubt, assume she will not.</>
  return (
    <>
      <Goal key={run + n} title="Will she hit us? Take three bearings, then decide" doneText={run === 'steady' ? 'Steady bearing spotted, and you acted early.' : 'Bearing changing: she passes clear.'}
        checks={[{ label: 'Three bearings', ok: log.length >= 3, off: `tap the ship to take a bearing (${log.length} of 3)` },
          run === 'steady' ? { label: 'Bore away early', ok: !!live.altered && live.phase !== 'close', off: live.phase === 'close' ? 'too late that time: run it again' : 'the bearing is not changing: bear away now' }
            : { label: 'Watched her pass clear', ok: live.phase === 'past', off: 'the bearing is changing: hold on and watch' }]} onDone={done} />
      <Panel at="br" className="trb-ctl">
        <div className="flex flex-col gap-2">
          <div className="flex gap-4 items-end">
            <Readout label="Bearing" value={pad3(live.brg) + '°'} />
            <Readout label="Range" value={live.rng > 950 ? (live.rng / 1852).toFixed(1) : Math.round(live.rng / 10) * 10} unit={live.rng > 950 ? 'nm' : 'm'} tone={live.rng < 320 ? 'bad' : undefined} />
          </div>
          {log.length > 0 && <div className="w3d-lbl" style={{ letterSpacing: '.04em' }}>{log.map((l, i) => <span key={i} style={{ marginRight: '.5rem', opacity: 0.5 + (0.5 * (i + 1)) / log.length }}>{pad3(l.brg)}°</span>)}</div>}
          <div className="flex gap-1.5 flex-wrap">
            {run === 'steady' && live.phase === 'run' && !live.altered && <Btn tone={steady ? 'pop' : undefined} onClick={() => { api.current.alter?.(); done?.() }}>Bear away now</Btn>}
            {(live.phase !== 'run' || live.altered) && <Btn onClick={() => setN(n + 1)}>Again</Btn>}
          </div>
          <Seg options={RUNS} value={run} onChange={setRun} />
        </div>
      </Panel>
      <Note>{line}</Note>
      <style>{RAIN_CSS}</style>
    </>
  )
}
