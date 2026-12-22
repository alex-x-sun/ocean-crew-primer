import { useRef, useState } from 'react'
import { useScene } from './_kit.jsx'
import { Helm } from './_sailing.jsx'
import { Panel, Btn, Hint, Seg, Goal } from '../../../world/ui.jsx'
import { Note, RAIN_CSS } from './lookout.jsx'
import { KN, MAP_CSS, MiniMap, bearing, chase, clamp, dirOf, noFog, onBoat, trail, wrap180 } from './_trouble.jsx'

// Lesson `rules` · Who Gives Way (Rules 12, 16, 17 and who you will meet). Open sea, wind from the north (the top of the
// picture), seen from above and behind. The learner has the wheel; the other vessel is really coming.
// A meeting that gets too close ends with both boats stopped a length apart, and can be run again at once.

const WIND = { from: 0, kn: 12 }
const RUST = 0xd0683a, INK = 0x14213d

/** One meeting between the learner's boat and another vessel, on a collision course until somebody does something.
 *  run = { own: heading, other: { heading, tack, k = her speed / ours, kind }, role: 'give' | 'stand', tags: [own, other],
 *          T: seconds to the meeting point, auto(ctx): optional script that steers the learner's boat (replays), lines: { … } } */
function useMeeting(run, n, { setLine, done, el = 44, api, setG }) {
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: WIND, boat: { heading: run.own, sails: 'up', speed: 5.6 }, sim: { autoTrim: true, autoHelm: run.auto ? true : false, heel: 0.7 },
      cam: { target: [0, 1, 0], az: 180, el, r: 90, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    // the learner's own course, drawn on the water ahead: it swings as they steer
    if (!run.auto) world.fx.arrow({ flat: true, from: [0, -9], dir: 0, len: 46, width: 0.7, color: INK, rel: 'boat' })
    else world.fx.arrow({ flat: true, from: [-26, -34], dir: 180, len: 16, width: 2.2, color: INK, label: 'WIND', rel: 'boat' })
    setLine(null); setG?.({ phase: 'run', acted: false, early: false, wobbled: false })
    let other = null, phase = 'run', minRng = 1e9, actedAt = 0, wobbled = false, t = 0, aiOn = false, passed = false
    const h0 = run.own, o = run.other
    const myTrail = trail(world, INK, { gap: 4 }), herTrail = trail(world, RUST, { gap: 4 })
    const look = chase(world, () => other?.state, { topEl: Math.max(el, 56), start: run.auto ? 'top' : 'chase' })
    look(0)
    s.ready(() => {
      const b = world.boat.state, L = world.boat.dims.loa
      const v1 = (world.sim.out.speed || 5.6) * KN, v2 = v1 * (o.k || 1), T = run.T || 30
      const [ax, az] = dirOf(h0), [bx, bz] = dirOf(o.heading)
      const mx = b.x + ax * v1 * T, mz = b.z + az * v1 * T
      other = noFog(world.props.add(o.kind || 'yacht', { id: 'other', x: mx - bx * v2 * T, z: mz - bz * v2 * T, heading: o.heading, tack: o.tack, speed: v2 / KN, hull: 0x1c2f4f }))
      if (run.auto) world.spots.pin('me', onBoat(world, 0, 4, 0), run.tags[0], { side: 't', className: 'w3d-tag-me' })
      world.spots.pin('her', (v) => v.set(other.state.x, run.auto ? 4 : 17, other.state.z), run.tags[1], { side: 't', occlude: false })
      api.current.L = L
    })
    s.tick((dt) => {
      look(dt)
      api.current.map?.(world.boat.state, other?.state)
      if (!other) return
      const b = world.boat.state, p = other.state, L = api.current.L
      const rng = Math.hypot(p.x - b.x, p.z - b.z)
      myTrail(b.x, b.z); herTrail(p.x, p.z)
      if (phase !== 'run') return
      t += dt
      const dev = Math.abs(wrap180(b.heading - h0))
      if (!actedAt && dev > 14) { actedAt = rng; setG?.((g) => ({ ...g, acted: true, early: rng > 5 * L })) }
      run.auto?.({ world, rng, L, t, b, other, h0 })
      if (run.role === 'stand') {
        // she is the give-way boat: from nine lengths she steers for a point well astern of us, and holds that until clear
        if (rng < 9 * L) aiOn = true
        if (aiOn && !o.rude) {
          const [fx, fz] = dirOf(b.heading)
          // once she is abaft our stern she has done her part: back to her own course, and the gap opens
          if (!passed && (p.x - b.x) * fx + (p.z - b.z) * fz < -1.2 * L) passed = true
          let want = passed ? o.heading : bearing(p.x, p.z, b.x - fx * 3.4 * L, b.z - fz * 3.4 * L)
          const twa = wrap180(world.wind.from - want)
          if (Math.abs(twa) < 44) want = world.wind.from - Math.sign(twa || 1) * 44 // she cannot sail straight into the wind either
          p.heading += clamp(wrap180(want - p.heading), -22 * dt, 22 * dt)
          const tk = wrap180(world.wind.from - p.heading) >= 0 ? 'starboard' : 'port'
          if (tk !== p.tack) other.set({ tack: tk })
        }
        if (dev > 16 && !wobbled && rng > 1.5 * L && !run.auto) { wobbled = true; setLine(run.lines.turned); setG?.((g) => ({ ...g, wobbled: true })) }
      }
      if (rng < minRng) minRng = rng
      if (rng < 1.55 * L) {
        // too close: everybody lets fly and stops. Nothing touches.
        phase = 'close'; look.top(); setG?.((g) => ({ ...g, phase: 'close' }))
        other.set({ speed: 0 })
        world.sim.off(); world.boat.moving = false
        world.boat.set({ speed: 0, luff: 1, rudder: 0 }, { dur: 0.4 })
        world.audio?.play('flog')
        setLine(run.lines.close)
      } else if (t > 6 && rng > minRng + 2.2 * L) {
        phase = 'clear'; look.top(); setG?.((g) => ({ ...g, phase: 'clear' }))
        if (run.role === 'give') setLine(run.auto ? run.lines.clear : actedAt > 5 * L ? run.lines.early : run.lines.late)
        else setLine(wobbled ? run.lines.turned : run.lines.held)
        world.audio?.play('bell')
        done?.()
      }
    })
  }, [run.id, n])
}

function Meeting({ runs, done, hint, el }) {
  const [id, setId] = useState(runs[0].id)
  const [n, setN] = useState(0)
  const [line, setLine] = useState(null)
  const run = runs.find((r) => r.id === id)
  const api = useRef({})
  const [g, setG] = useState({ phase: 'run' })
  useMeeting(run, n, { setLine, done, el, api, setG })
  const give = run.role === 'give', close = g.phase === 'close'
  return (
    <>
      {run.auto ? <Hint>{run.hint || hint}</Hint> : give
        ? <Goal key={'g' + id + n} title="You give way: turn early and keep well clear" doneText="Clear. She never had to wonder."
            checks={[{ label: 'Turned early, and plainly', ok: !!g.early, off: close ? 'too close: both boats stopped. Run it again' : g.acted ? 'that was late: next time turn sooner' : 'turn the wheel now, a big turn she can see' },
              { label: 'Passed clear', ok: g.phase === 'clear', off: close ? 'too close: both boats stopped. Run it again' : 'keep going until she is past' }]} onDone={done} />
        : <Goal key={'g' + id + n} title="You stand on: hold your course and speed" doneText="Held steady. She kept clear of you."
            checks={[{ label: 'Course held', ok: !g.wobbled && !close, off: close ? 'too close: both boats stopped. Run it again' : 'you turned: a stand-on boat must be predictable. Run it again' },
              { label: 'She has passed clear', ok: g.phase === 'clear', off: 'hands steady, and watch her alter' }]} onDone={done} />}
      <MiniMap key={id + n} api={api} you={run.tags[0].replace('YOU · ', '')} her={run.tags[1]} />
      <style>{MAP_CSS}</style>
      <Panel at="br" className="trb-ctl">
        <div className="flex flex-col gap-2 items-center">
          {!run.auto && <Helm />}
          <div className="flex gap-1.5 items-center flex-wrap justify-center">
            {runs.length > 1 && <Seg options={runs.map((r) => ({ id: r.id, label: r.label }))} value={id} onChange={(v) => { setId(v); setN(0) }} />}
            <Btn onClick={() => setN(n + 1)}>Again</Btn>
          </div>
        </div>
      </Panel>
      <Note>{line || run.lines.start}</Note>
      <style>{RAIN_CSS}</style>
    </>
  )
}

/* PortStarboard: close-hauled on port tack with a yacht coming on starboard, both making for the same patch of water.
   Steer early and she sails on; hold on and both boats end up stopped a length apart. "Swap" puts the learner on starboard:
   now holding course is the job, and she steers round. */
const PS = [
  { id: 'port', label: 'You on port', own: 45, other: { heading: 315, tack: 'starboard' }, role: 'give', tags: ['YOU · PORT TACK', 'STARBOARD TACK'],
    hint: 'A yacht is coming on the other tack. You have the wheel.',
    lines: {
      start: <>The wind is over your <b>port</b> side, and over her starboard side. <b>Port tack keeps clear.</b> Turn early: bear away and pass behind her, or tack.</>,
      early: <>Early, and big enough to be seen. She never had to wonder what you meant. <b>Port tack keeps clear.</b></>,
      late: <>You got round her, but late: until the last moment she could not tell what you were going to do. Give way <b>early</b>.</>,
      close: <>Both boats have let everything fly and stopped, a length apart. You were the give-way boat: <b>the wind is on your port side</b>. Run it again and move early.</>,
    } },
  { id: 'starboard', label: 'You on starboard', own: 315, other: { heading: 45, tack: 'port' }, role: 'stand', tags: ['YOU · STARBOARD TACK', 'PORT TACK'],
    hint: 'Now the wind is over your starboard side. You still have the wheel.',
    lines: {
      start: <>This time she is on port, so she keeps clear of you. Your job is harder than it sounds: <b>hold your course and speed</b>, so she can plan round you.</>,
      held: <>You held your course, and she bore away under your stern. <b>Stand on means stand on.</b></>,
      turned: <>You turned, and she had to guess again: she was already steering for where you were going to be. <b>Stand on means stand on.</b></>,
      close: <>Too close: both boats have stopped. She was keeping clear of you until you turned into her path. Hold your course next time.</>,
    } },
]
export function PortStarboard({ done }) { return <Meeting runs={PS} done={done} /> }

/* WindwardLeeward: both boats on port tack and converging. The learner reaches down on a boat sailing close-hauled to
   leeward (keep clear); then is the leeward boat (hold on); then meets a boat to windward whose tack cannot be made out. */
const WL = [
  { id: 'windward', label: 'You to windward', own: 100, other: { heading: 52, tack: 'port', k: 0.82 }, role: 'give', tags: ['YOU · WINDWARD BOAT', 'LEEWARD BOAT'],
    hint: 'Same tack, converging. You are the boat nearer the wind.',
    lines: {
      start: <>Both booms are out to starboard: both boats have the wind on the port side. You are upwind of her, so you are the <b>windward boat</b>, and you keep clear.</>,
      early: <>You went behind her in good time. <b>Windward boat keeps clear.</b></>,
      late: <>Clear, but late. She was holding her course and hoping. Move while there is still plenty of water between you.</>,
      close: <>Both boats have stopped, a length apart. On the same tack, <b>the windward boat keeps clear</b>, and that was you.</>,
    } },
  { id: 'leeward', label: 'You to leeward', own: 52, other: { heading: 100, tack: 'port', k: 1.2 }, role: 'stand', tags: ['YOU · LEEWARD BOAT', 'WINDWARD BOAT'],
    hint: 'Same tack again, and this time she is upwind of you.',
    lines: {
      start: <>Now she is the windward boat. She keeps clear; you <b>hold your course and speed</b>.</>,
      held: <>You held on, and she came down under your stern. Windward side? <b>The side opposite the boom.</b></>,
      turned: <>You turned, and she had to work out your plan all over again. As the leeward boat, hold your course.</>,
      close: <>Too close: both boats have stopped. She was steering round you until you moved.</>,
    } },
  { id: 'unsure', label: 'Cannot tell', own: 45, other: { heading: 178, tack: 'starboard', k: 0.9 }, role: 'give', tags: ['YOU · PORT TACK', 'WHICH TACK IS SHE ON?'],
    hint: 'You are on port tack. A boat is coming down from windward and you cannot make out her boom.',
    lines: {
      start: <>She is upwind of you, running, sails end-on. Is her boom to port or to starboard? From here you cannot tell. <b>On port tack and not sure: keep clear.</b></>,
      early: <>You kept clear without waiting to find out. That is the rule: <b>on port and in doubt, keep out of the way.</b></>,
      late: <>Clear in the end. Do not wait to be sure: on port tack, with a boat to windward you cannot read, move early.</>,
      close: <>Both boats have stopped. You never did see her boom, and on port tack you do not need to: <b>keep clear</b>.</>,
    } },
]
export function WindwardLeeward({ done }) { return <Meeting runs={WL} done={done} /> }

/* GiveWayStandOn: the first meeting again, replayed from higher up with the tracks drawn. Three ways of giving way
   (early and bold, late, a string of nibbles) and what the stand-on boat does when the other never moves. */
const giveWay = (steps) => ({ world, rng, L, h0 }) => { let c = h0; for (const [at, by] of steps) if (rng < at * L) c = h0 + by; world.sim.course = c }
const GS = [
  { id: 'bold', label: 'Early and bold', own: 45, other: { heading: 315, tack: 'starboard' }, role: 'give', tags: ['GIVE-WAY BOAT', 'STAND-ON BOAT'], T: 34, auto: giveWay([[12, 38]]),
    hint: 'Watch the two tracks. Then try the others.',
    lines: { start: <>One big turn, twelve lengths off. From the other cockpit there is no doubt what this boat is doing. <b>Early and substantial.</b></>,
      clear: <>Passed well astern, and the stand-on boat never had to think about it. This is what giving way looks like.</>, close: <>Too close.</> } },
  { id: 'late', label: 'Late', own: 45, other: { heading: 315, tack: 'starboard' }, role: 'give', tags: ['GIVE-WAY BOAT', 'STAND-ON BOAT'], T: 34, auto: giveWay([[3.6, 55]]),
    lines: { start: <>Same boats. This time the give-way boat holds on until three or four lengths.</>,
      clear: <>She missed. But for half a minute the stand-on skipper had no idea whether she had even been seen.</>, close: <>Left too late: both boats have had to stop.</> } },
  { id: 'nibble', label: 'A nibble', own: 45, other: { heading: 315, tack: 'starboard' }, role: 'give', tags: ['GIVE-WAY BOAT', 'STAND-ON BOAT'], T: 34, auto: giveWay([[11, 6], [8, 12], [5, 18], [2.6, 50]]),
    lines: { start: <>A few degrees, then a few more. From the other boat none of these turns can be seen at all.</>,
      clear: <>Small changes look like no change. In the end she needed the big turn anyway, only later.</>, close: <>The nibbles were never enough: both boats have had to stop.</> } },
  { id: 'rude', label: 'She never moves', own: 315, other: { heading: 45, tack: 'port', rude: true }, role: 'stand', tags: ['STAND-ON BOAT', 'GIVE-WAY BOAT (NOT MOVING)'], T: 34,
    auto: ({ world, rng, L, h0 }) => { world.sim.course = rng < 3.8 * L || world.sim.course !== h0 ? 45 : h0 },
    lines: { start: <>Now you are watching the <b>stand-on</b> boat. She holds her course and speed… and the other boat is not giving way.</>,
      held: <>She held on until it was plain the other boat was not going to move, then <b>acted herself</b>: a tack away. That is the whole of the stand-on duty.</>,
      turned: <>She held on until it was plain the other boat was not going to move, then <b>acted herself</b>.</>, close: <>Too close.</> } },
]
export function GiveWayStandOn({ done }) { return <Meeting runs={GS} done={done} el={62} /> }

/* WhoYouMeet: four strangers. Pick one and she arrives; the learner has the wheel and sails past her. */
const WHO = [
  { id: 'ship', label: 'Ship', kind: 'ship', at: [330, -210], heading: 243, speed: 14, opts: { dayshape: 'cylinder' }, tag: 'MERCHANT SHIP',
    line: <>A power-driven vessel, so in open water she keeps clear of sail. But in a narrow channel, or showing a <b>black cylinder</b> like this one (held to the deep water by her draught), you must not get in her way. Her bridge is far aft and the watch is small. <b>Never assume she has seen you.</b> Keep well clear, early.</> },
  { id: 'fishing', label: 'Fishing boat', kind: 'fishing', at: [150, -60], heading: 262, speed: 3.2, opts: { fishing: true }, tag: 'FISHING · TWO CONES', net: true,
    line: <>Two black cones, point to point: <b>she is fishing</b> (though some never take them down). The rust line is her gear, towed far astern. Give her a wide berth, and <b>do not cut close across her stern</b>.</> },
  { id: 'motor', label: 'Motor boat', kind: 'motor', at: [352, -205], heading: 232, speed: 30, opts: { loa: 12.5 }, tag: 'MOTOR BOAT · 30 KNOTS',
    line: <>A dot a moment ago, and here already. <b>Small does not mean slow.</b> She should keep clear of you, and not every driver knows it.</> },
  { id: 'yacht', label: 'Another yacht', kind: 'yacht', at: [210, -40], heading: 282, speed: 5.5, opts: { tack: 'starboard', hull: 0x1c2f4f }, tag: 'ANOTHER YACHT', wander: true,
    line: <>From old gaffers to racing boats, and <b>not every skipper is experienced</b>. This one wanders, and tacks when it suits her. Leave room for a surprise.</> },
]
export function WhoYouMeet({ done }) {
  const [id, setId] = useState('ship')
  const [n, setN] = useState(0)
  const [over, setOver] = useState(false)
  const [pass, setPass] = useState({})
  const api = useRef({})
  const who = WHO.find((w) => w.id === id)
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: WIND, boat: { heading: 90, sails: 'up', speed: 6.5 }, sim: { autoTrim: true, heel: 0.7 },
      cam: { target: [0, 1, 0], az: 180, el: 36, r: 90, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    world.fx.arrow({ flat: true, from: [0, -9], dir: 0, len: 46, width: 0.7, color: INK, rel: 'boat' })
    setOver(false); setPass({})
    let v = null, saidNear = false, t = 0, tacked = false, topped = false, minRng = 1e9
    const net = who.net ? trail(world, RUST, { gap: 6, max: 60, dashed: true, width: 0.7 }) : null
    const gear = []
    // over the learner's shoulder, turned towards the visitor, so she grows from a dot on the horizon into what she is
    const look = chase(world, () => v?.state, { r: who.kind === 'ship' ? 46 : who.kind === 'motor' ? 31 : 40, el: who.kind === 'ship' ? 11 : who.kind === 'motor' ? 13 : 15, topMin: 90 })
    look(0)
    s.ready(() => {
      v = noFog(world.props.add(who.kind, { id: 'v', x: who.at[0], z: who.at[1], heading: who.heading, speed: who.speed, ...(who.opts || {}) }))
      // the gear is already out astern of her when she arrives
      if (net) { const [dx, dz] = dirOf(who.heading); for (let i = 60; i >= 0; i--) { net(who.at[0] - dx * i * 6, who.at[1] - dz * i * 6); gear.push([who.at[0] - dx * i * 6, who.at[1] - dz * i * 6]) } }
      world.spots.pin('her', (p) => p.set(v.state.x, who.kind === 'ship' ? 46 : who.kind === 'yacht' ? 17 : 9, v.state.z), who.tag, { side: 't', occlude: false })
      if (who.kind === 'motor') world.audio?.play('whoosh')
      if (who.kind === 'ship') s.later(() => world.audio?.horn?.('long'), 2500)
    })
    s.tick((dt) => {
      look(dt)
      api.current.map?.(world.boat.state, v?.state)
      if (!v) return
      t += dt
      const b = world.boat.state, p = v.state
      const rng = Math.hypot(p.x - b.x, p.z - b.z)
      if (rng < minRng) minRng = rng
      if (!saidNear && rng < (who.kind === 'ship' ? 60 : 22)) { saidNear = true; setPass((q) => ({ ...q, near: true })) }
      if (net) {
        net(p.x, p.z); gear.push([p.x, p.z]); if (gear.length > 70) gear.shift()
        if (gear.slice(0, -8).some(([x, z]) => Math.hypot(x - b.x, z - b.z) < 7)) setOver(true)
      }
      if (who.wander) {
        p.heading = (tacked ? 12 : who.heading) + Math.sin(t * 0.7) * 9
        if (!tacked && rng < 75) { tacked = true; v.set({ tack: 'port' }); world.audio?.play('flog') }
      }
      // once she has gone by, pull up and show both tracks
      if (!topped && t > 8 && rng > minRng + 45) { topped = true; look.top(); world.audio?.play('bell'); setPass((q) => ({ ...q, clear: !q.near })); done?.() }
    })
  }, [id, n])
  return (
    <>
      <Goal key={'g' + id + n} title={`Pass the ${who.label.toLowerCase()} safely`} doneText="Past and clear."
        checks={[{ label: 'Kept well clear', ok: !over && !!pass.clear, off: over ? 'you crossed her gear: run it again and go wide' : pass.near ? 'too close for comfort: give her more room' : 'steer to pass well clear of her' }]} onDone={done} />
      <MiniMap key={id + n} api={api} you="YOU" her={who.label.toUpperCase()} />
      <style>{MAP_CSS}</style>
      <Panel at="br" className="trb-ctl">
        <div className="flex flex-col gap-2 items-center">
          <Helm />
          <Seg options={WHO.map((w) => ({ id: w.id, label: w.label }))} value={id} onChange={(x) => { setId(x); setN(0) }} />
          <Btn onClick={() => setN(n + 1)}>Again</Btn>
        </div>
      </Panel>
      <Note>{over ? <>Your keel has just crossed her gear. Round a fishing boat, go <b>wide</b>, and not close astern.</> : who.line}</Note>
      <style>{RAIN_CSS}</style>
    </>
  )
}
