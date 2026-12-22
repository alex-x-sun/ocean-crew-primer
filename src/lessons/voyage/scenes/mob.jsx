import { useRef, useState } from 'react'
import { useScene } from './_kit.jsx'
import { Panel, Btn, Hint, Seg, Call, Readout, Goal, Helm } from '../../../world/ui.jsx'
import { Note, RAIN_CSS } from './lookout.jsx'
import { Rope } from '../../../world/rope.js'
import { KN, V, bearing, clamp, damp, dirOf, flash, onBoat, trail, watchBoth, wrap180 } from './_trouble.jsx'

// Lesson `mob` · Man Overboard. Open sea, wind from the north (the top of the picture in the views from above).
// Handbook order of immediate actions: shout · stop the boat · point · lifebuoy · MOB button · engine · furl the headsail · Mayday (when the skipper says so).

const WIND = { from: 0, kn: 14 }
const RUST = 0xd0683a, INK = 0x14213d, YELLOW = 0xe2a51c, BLUE = 0x2f5d8a, GREEN = 0x3d7a5a
const narrow = (world) => (world.camera.aspect || 1.5) < 1
/** Nearest distance from a point on the water to the boat's centreline (bow to stern). */
function nearHull(world, p) {
  const b = world.boat.state, [fx, fz] = dirOf(b.heading), L = world.boat.dims.loa
  const along = clamp((p.x - b.x) * fx + (p.z - b.z) * fz, -L * 0.5, L * 0.45)
  return Math.hypot(p.x - (b.x + fx * along), p.z - (b.z + fz * along))
}
const tryAt = (world, at, fallback) => (world.spots.locate(at, V()) ? at : fallback)

/* MobFirst — DO. The first seconds, live: a crew mate goes over the leeward side, the range climbs, and six things on the boat
   can be tapped in any order (shout, point, lifebuoy, MOB button, stop the boat, headsail and engine). Done when the boat is stopped. */
export function MobFirst({ done }) {
  const [n, setN] = useState(0)
  const [ui, setUi] = useState({ phase: 'wait', range: 0, secs: 0, call: null, line: null })
  const act = useRef({})
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 10 }, boat: { heading: 90, sails: 'up', speed: 6 }, sim: { autoTrim: true, autoHelm: 90, heel: 0.7 },
      cam: { target: [0, 1.6, 0], az: 58, el: 21, r: 17, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    setUi({ phase: 'wait', range: 0, secs: 0, call: null, line: null })
    const b = world.boat.state, v = world.cam.v, eye = V()
    let az = 58, phase = 'wait', mob = null, T = 0, acc = 0, stopped = false, crew = {}, items = []
    const did = {}
    const cockpit = onBoat(world, 0, 1.6, 3.2)
    const range = () => (mob ? Math.hypot(mob.state.x - b.x, mob.state.z - b.z) : 0)
    const paint = () => world.spots.set(phase === 'wait' ? [] : items.map((it) => ({ id: it.id, at: it.at, label: it.label, sub: did[it.id] != null ? it.sub : undefined,
      state: did[it.id] != null ? 'done' : 'pulse', side: it.side, onTap: () => tap(it) }))
      .concat([{ id: 'mayday', at: tryAt(world, 'a_companionway', onBoat(world, 0, 1.4, 2.4)), label: 'Mayday', sub: 'when the skipper says so', state: 'ghost', side: 'l' }]))
    const tap = (it) => {
      if (did[it.id] != null || phase === 'wait' || !mob) return
      did[it.id] = T; world.audio?.play('click'); it.go(); paint(); flash(world, it.at); setUi((u) => ({ ...u, did: { ...(u.did || {}), [it.id]: true } }))
    }
    s.ready(() => {
      const beam = world.boat.dims.beam, L = world.boat.dims.loa
      crew.helm = world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: BLUE })
      crew.p1 = world.crew.add({ id: 'p1', at: tryAt(world, 'a_seat_p1', 'a_helm'), pose: 'sit', look: 90, color: GREEN })
      crew.walker = world.crew.add({ id: 'walker', at: tryAt(world, 'a_sidedeck_s', 'a_shroud_s'), pose: 'walk', look: 0, color: YELLOW })
      const part = world.boat.part('lifebuoy')
      s.off(() => { if (part) part.visible = true })
      items = [
        { id: 'shout', at: onBoat(world, 0, 5.6, 3.4), label: '“MAN OVERBOARD!”', sub: 'Everyone knows. The skipper is on deck.', side: 't', go: () => {
          setUi((u) => ({ ...u, call: 'MAN OVERBOARD!' }))
          crew.skipper = world.crew.add({ id: 'skipper', at: tryAt(world, 'a_companionway', 'a_helm'), pose: 'stand', color: 0x3b3b3b })
        } },
        { id: 'point', at: (o) => crew.p1.head(o).setY(o.y + 0.45), label: 'Point at them', sub: 'One person. Nothing else. Never looks away.', side: 'l', go: () => { crew.p1.pose('stand'); crew.p1.point(mob.figure.object) } },
        { id: 'buoy', at: tryAt(world, 'a_lifebuoy', onBoat(world, beam * 0.4, 1.6, L * 0.44)), label: 'Throw the lifebuoy', sub: 'Something to hold, something to see', side: 'r', go: () => {
          if (part) part.visible = false
          const d = range(), k = Math.min(d * 0.85, 15) / Math.max(d, 1)
          const at = world.spots.locate('a_lifebuoy', V()) || V(b.x, 1.5, b.z)
          const tx = b.x + (mob.state.x - b.x) * k, tz = b.z + (mob.state.z - b.z) * k
          world.audio?.play('whoosh')
          world.props.add('lifebuoy', { at: at.clone() }).throwTo(V(tx, 0, tz), { secs: 1.2 })?.then?.(() => world.audio?.play('splash'))
          world.props.add('danbuoy', { at: at.clone() }).throwTo(V(tx + 1.6, 0, tz + 1.2), { secs: 1.4 })
        } },
        { id: 'button', at: tryAt(world, 'a_mob_button', onBoat(world, -0.5, 1.5, 2.3)), label: 'Press the MOB button', sub: 'It marks where the boat is now', side:'b', go: () => {
          world.fx.ring({ at: [b.x, b.z], radius: 3.5, color: RUST, width: 0.5, rel: 'world' })
          world.spots.pin('fix', [b.x, 1.5, b.z], 'MOB position', { side: 'b' })
        } },
        { id: 'stop', at: tryAt(world, 'a_helm', onBoat(world, 0, 1.6, 5)), label: 'Stop the boat', sub: 'Head to wind, sails shaking', side: 'b', go: () => { world.sim.course = 0; world.audio?.play('flog') } },
        { id: 'furl', at: onBoat(world, 0, 2.3, -L * 0.1), label: 'Headsail away, engine on', sub: 'Lines out of the water before the propeller turns', side: 't', go: () => { world.boat.set({ jib: 0 }, { dur: 2.5 }); world.audio?.play('ratchet') } },
      ]
      act.current.start = () => {
        if (phase !== 'wait') return
        phase = 'armed'; setUi((u) => ({ ...u, phase: 'armed' }))
        s.later(() => {
          crew.walker.pose('fall'); world.audio?.play('splash')
          s.later(() => {
            const p = onBoat(world, beam * 0.5 + 1.3, 0, 0.6)(V())
            crew.walker.remove()
            mob = world.props.add('mob', { x: p.x, z: p.z, color: YELLOW })
            world.spots.pin('cas', (o) => o.set(mob.state.x, 1.6, mob.state.z), <b>{'in the water'}</b>, { side: 't' })
            phase = 'mob'; T = 0; paint(); setUi((u) => ({ ...u, phase: 'mob' }))
          }, 600)
        }, 1500)
      }
    })
    s.tick((dt) => {
      cockpit(eye)
      // once she is turning head to wind the camera swings to her quarter, so the cockpit stays clear of the sails and the casualty stays in the picture beyond her
      az = az + ((did.stop != null ? 108 : 58) - az) * (1 - Math.exp(-0.7 * dt))
      v.frame = 'world'; v.look = false; v.tx = eye.x; v.ty = narrow(world) ? 1.6 : 3.6; v.tz = eye.z; v.az = az; v.el = narrow(world) ? 22 : 19; v.r = narrow(world) ? 25 : 19; v.fov = 42
      if (phase !== 'mob' || stopped) return
      T += dt; acc += dt
      if (did.stop != null && ((world.sim.out.speed || 0) < 0.9 || T - did.stop > 16)) {
        stopped = true
        world.sim.off(); world.boat.moving = false; world.boat.set({ speed: 0, luff: 1 })
        const all = items.every((it) => did[it.id] != null)
        const r = Math.round(range()), secs = Math.round(T)
        setUi((u) => ({ ...u, phase: 'stopped', range: r, secs, line: all ? `Stopped ${r} m away, ${secs} seconds after they went in, with a finger still pointing at them. Now the skipper can go back for them.`
          : `Stopped ${r} m away. Everything still glowing on the boat is still worth doing: it is how they are found again.` }))
        done?.()
        return
      }
      if (acc > 0.25) { acc = 0; setUi((u) => ({ ...u, range: Math.round(range()), secs: Math.round(T) })) }
    })
  }, [n])
  return (
    <>
      {(ui.phase === 'mob' || ui.phase === 'stopped') && <Goal key={'g' + n} title="Man overboard: do the six things, fast" doneText={`Boat stopped ${ui.range} m from them, all six done.`} hold={0.3}
        checks={[['shout', 'Shout'], ['point', 'Point'], ['buoy', 'Lifebuoy'], ['button', 'MOB button'], ['stop', 'Stop the boat'], ['furl', 'Headsail, engine']].map(([k, label]) => ({ label, ok: !!ui.did?.[k], off: 'tap what is still glowing on the boat: ' + label.toLowerCase() }))} onDone={done} />}
      {(ui.phase === 'wait' || ui.phase === 'armed') && <Hint>{ui.phase === 'wait' ? 'A quiet beam reach. One of the crew is walking forward, not clipped on.' : ui.phase === 'armed' ? 'Watch the side deck.' : ui.phase === 'mob' ? 'Tap what you would do. All of it matters; the order is yours.' : 'The boat is stopped.'}</Hint>}
      <Call who="All" text={ui.call} tone="alarm" at="tr" />
      {ui.phase === 'wait' && <Panel at="bc"><Btn tone="pop" onClick={() => act.current.start?.()}>Start</Btn></Panel>}
      {(ui.phase === 'mob' || ui.phase === 'stopped') && (
        <Panel at="br" className="trb-ctl">
          <Readout label="Range to them" value={ui.range} unit="m" />
          <Readout label="Time" value={ui.secs} unit="s" />
          {ui.phase === 'stopped' && <Btn onClick={() => setN((x) => x + 1)}>Again</Btn>}
        </Panel>
      )}
      {ui.line && <Note>{ui.line}</Note>}
      <style>{RAIN_CSS}</style>
    </>
  )
}

/* MobEngine — DO. Drive the recovery under engine with the wheel and a three-way throttle: down past them on the dashed track, round below,
   up into the wind to stop alongside. A trailing sheet fouls the propeller if it is not cleared; coming from upwind she will not stop. */
const ENGINE_TRACK = [[-28, -70], [-33, -40], [-30, -4], [-25, 15], [-15, 27], [-6, 25], [-3.2, 6]]
export function MobEngine({ done }) {
  const [n, setN] = useState(0)
  const g = useRef(0)
  const [line, setLine] = useState(null)
  const [r, setR] = useState({ rng: 0, kn: 0 })
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: WIND, boat: { heading: 0, sails: 'up', jib: 0, speed: 0, engine: true, x: -28, z: -70 },
      cam: { target: [-14, 1, -34], az: 180, el: 52, r: 120, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = false
    world.fx.windStreaks(true, { density: 0.8 })
    world.fx.arrow({ flat: true, from: [24, -62], dir: 180, len: 16, width: 2.2, color: INK, label: 'WIND', rel: 'world' })
    world.fx.path(ENGINE_TRACK, { color: RUST, width: 0.5, dashed: true, head: true, rel: 'world' })
    world.spots.pin('t1', [-33, 1, -40], '1 · down past them, well clear', { side: 'l' })
    world.spots.pin('t2', [-17, 1, 26], '2 · round below them', { side: 'l' })
    world.spots.pin('t3', [-3.6, 1, 14], '3 · up into the wind, slowly', { side: 'l' })
    setLine(null); g.current = 0; setR({ rng: 0, kn: 0 })
    const b = world.boat.state
    const mob = world.props.add('mob', { x: 0, z: 0, color: YELLOW })
    const look = watchBoth(world, () => mob.state, { el: 52, min: 56, k: 2.7, bias: [0.03, 0.01] })
    world.spots.pin('cas', [0, 1.4, 0], 'in the water', { side: 't' })
    const wake = trail(world, INK, { gap: 3 })
    // a sheet left trailing over the quarter: there to be seen (and tapped) before the engine goes into gear
    const loose = new Rope({ color: 0xc8102e, flecks: 0xf4f1ea, radius: 0.09 }); world.scene.add(loose.mesh)
    s.off(() => { loose.mesh.removeFromParent(); loose.dispose?.() })
    const hb = world.boat.dims.beam * 0.5, hl = world.boat.dims.loa * 0.5
    const lp = [onBoat(world, hb * 0.7, 1.1, hl * 0.45), onBoat(world, hb + 0.3, 0.25, hl * 0.6), onBoat(world, hb + 0.9, 0.06, hl * 0.95), onBoat(world, hb * 0.7, 0.08, hl + 4), onBoat(world, hb * 0.2, 0.08, hl + 8), onBoat(world, hb * 0.5, 0.08, hl + 12)]
    let v = 0, cleared = false, fouled = false, foulT = 0, over = false, saidUp = false, saidFast = false, saidGear = false, last = 1e9, acc = 0
    const paint = () => {
      const list = [{ id: 'prop', at: onBoat(world, world.boat.dims.beam * 0.5, 0.9, 2.2), label: cleared ? 'Sheets aboard, nothing trailing' : 'A sheet is trailing: get it aboard', state: cleared ? 'done' : 'pulse', side: 'r',
        onTap: () => { cleared = true; world.audio?.play('click'); flash(world, onBoat(world, world.boat.dims.beam * 0.5, 0.9, 2.2)); paint() } }]
      if (world.spots.locate('a_platform', V())) list.push({ id: 'plat', at: 'a_platform', label: b.platform > 0.5 ? 'Platform down' : 'Lower the platform', state: b.platform > 0.5 ? 'done' : 'idle', side: 'b',
        onTap: () => { world.boat.set({ platform: 1 }, { dur: 1.2 }); world.audio?.play('creak'); s.later(paint, 1300) } })
      world.spots.set(over ? [] : list)
    }
    s.ready(() => {
      world.boat.set({ mainsheet: 1 })
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: BLUE })
      world.crew.add({ id: 'p1', at: tryAt(world, 'a_seat_p1', 'a_helm'), pose: 'stand', color: GREEN }).point(mob.figure.object)
      paint()
      // the throttle: push her ahead along her own length, pull her astern. Let go near the middle and she is in neutral.
      const end = (k) => (o) => { const [fx, fz] = dirOf(b.heading); const m = Math.max(9, world.cam.v.r * 0.13), q = Math.max(4.5, m * 0.42); return o.set(b.x + fx * m * k + fz * q, 1.2, b.z + fz * m * k - fx * q) } // the track runs along her port side, clear of the things to tap on board
      world.grab?.add({ id: 'throttle', kind: 'slide', at: (o) => end(g.current)(o), a: end(-1), b: end(1), min: -1, max: 1, value: () => g.current, label: 'Throttle', verbs: ['astern', 'ahead'],
        set: (x) => { g.current = Math.abs(x) < 0.18 ? 0 : x }, zone: () => (nearNow < 9 ? [-0.18, 0.18] : null), enabled: () => !over && !fouled,
        onEnd: () => { if (Math.abs(g.current) < 0.3) g.current = 0 } })
    })
    let nearNow = 99
    s.tick((dt) => {
      // first a close look at the boat, where the trailing sheet can be seen; the wide view comes once it is dealt with or she is in gear
      if (!cleared && !g.current && !fouled && !over) { const c = world.cam.v, nw = narrow(world); c.frame = 'world'; c.look = false; c.tx = b.x + (nw ? 0 : 5); c.ty = 1; c.tz = b.z + 5; c.az = 150; c.el = 36; c.r = nw ? 52 : 36; c.fov = 35 }
      else look(dt)
      loose.mesh.visible = !cleared
      if (!cleared) loose.setPath(lp.map((f) => f(V()).clone()))
      if (over) return
      const gr = fouled ? 0 : g.current
      const off = wrap180(b.heading - world.wind.from), twa = Math.abs(off)
      // the mainsail is still up: wind from astern drives her on, wind on the nose is a brake
      let target = gr > 0 ? 4.6 * gr : gr < 0 ? 2.2 * gr : 0
      if (twa > 95) target += gr < 0 ? 0.8 : 1.7
      v = damp(v, target, gr ? 0.55 : twa < 60 ? 0.27 : 0.15, dt)
      b.speed = v; b.engine = !fouled
      b.heading += (b.rudder / 30) * 10 * clamp(v / 2.2, -0.7, 1.3) * dt
      const [fx, fz] = dirOf(b.heading)
      b.x += fx * v * KN * dt; b.z += fz * v * KN * dt + (Math.abs(v) < 1 ? 0.1 * dt : 0)
      b.luff = twa < 38 ? 1 : 0; b.boom = Math.sign(off || 1) * clamp((twa - 25) * 0.6, 0, 70)
      wake(b.x, b.z)
      const rng = Math.hypot(b.x - mob.state.x, b.z - mob.state.z), near = nearHull(world, mob.state)
      nearNow = near
      if (!cleared && gr && !fouled) { foulT += dt; if (foulT > 2.4) { fouled = true; world.audio?.play('thunk'); setLine(<>The engine stops dead. A sheet was trailing over the side and is now <b>round the propeller</b>. Look for lines in the water before she goes into gear. Run it again.</>) } }
      if (!saidUp && rng < 34 && rng < last && twa > 100 && b.z < mob.state.z) { saidUp = true; setLine(<>From upwind the wind pushes you down on to them and the mainsail keeps driving: she will not stop. <b>Come at them from downwind: the wind is your brake.</b></>) }
      if (!saidFast && near < 6 && Math.abs(v) > 2.3) { saidFast = true; setLine(<>Too fast to stop beside them. Go round again, and take the way off early: neutral, and let the wind slow her.</>) }
      if (rng > 30) { saidFast = false; saidGear = false }
      if (near < 4.3 && Math.abs(v) < 1.15) {
        if (gr !== 0) { if (!saidGear) { saidGear = true; setLine(<>Alongside. <b>Neutral now</b>: no turning propeller near a person in the water.</>) } }
        else {
          over = true; b.speed = 0; setR({ rng: Math.round(rng), kn: '0.0', cleared: true, up: true, slow: true, beside: true, neutral: true, over: true })
          mob.remove(); world.spots.unpin('cas'); world.spots.unpin('t1'); world.spots.unpin('t2'); world.spots.unpin('t3'); paint()
          world.boat.set({ platform: 1 }, { dur: 1 })
          world.crew.add({ id: 'cas', at: tryAt(world, 'a_platform', 'a_stern'), pose: 'sit', look: 180, color: YELLOW, jacket: 'inflated' })
          world.crew.add({ id: 'p2', at: tryAt(world, 'a_stern', 'a_helm'), pose: 'crouch', look: 180, color: 0x3b3b3b })
          world.audio?.play('splash')
          setLine(<>Stopped head to wind beside them, engine in neutral. Two of the crew bring them in over the stern.</>)
          done?.()
        }
      }
      last = rng
      acc += dt; if (acc > 0.3) { acc = 0; setR({ rng: Math.round(rng), kn: Math.abs(v).toFixed(1), cleared, fouled, up: twa < 50 && rng < 45, slow: Math.abs(v) < 1.15, beside: near < 4.3, neutral: gr === 0, gear: gr }) }
    })
  }, [n])
  return (
    <>
      <Goal key={'g' + n} title="Stop beside them: head to wind, engine in neutral" doneText="Stopped beside them, propeller still. They are coming aboard."
        checks={[{ label: 'No lines in the water', ok: !!r.cleared, off: r.fouled ? 'a sheet is round the propeller: run it again' : 'a sheet is trailing: tap it before the engine goes in gear' },
          { label: 'Coming up into the wind', ok: !!r.up, off: r.gear ? 'go down past them, turn below them, then come up into the wind' : 'push the throttle grip ahead, and steer' },
          { label: 'Beside them', ok: !!r.beside, off: `${r.rng} m to go: bring her alongside them` },
          { label: 'Under 1 knot', ok: !!r.slow && !!r.beside, off: `${r.kn} kn: ease the throttle back, let the wind slow her` },
          { label: 'Neutral', ok: !!r.neutral && !!r.beside && !!r.slow, off: 'throttle to the middle: no turning propeller near a swimmer' }]} onDone={done} />
      <Panel at="br" className="trb-ctl">
        <Helm />
        <Readout label="Speed" value={r.kn} unit="kn" /><Readout label="Range" value={r.rng} unit="m" />
        <Btn onClick={() => setN((x) => x + 1)}>Again</Btn>
      </Panel>
      {line && <Note>{line}</Note>}
      <style>{RAIN_CSS}</style>
    </>
  )
}

/* MobSail — DO. The same recovery with no engine, mainsail only: "Show me" sails the handbook pattern, "I'll steer" gives the wheel
   and the mainsheet (Fill / Spill). On the close reach spilling stops her; on a run the main cannot be emptied and she charges past. */
const AIM = [2.6, 1.6] // the boat aims just to windward of the casualty, who then comes down the leeward side
const SAIL_TRACK = [[18, -2], [72, -2], [80, -8], [74, -14], [38, 26], AIM]
export function MobSail({ done }) {
  const [n, setN] = useState(0)
  const [mode, setMode] = useState('Show me')
  const sh = useRef(0)
  const [r, setR] = useState({})
  const [line, setLine] = useState(null)
  const show = mode === 'Show me'
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: WIND, boat: { heading: 90, sails: 'up', jib: 0, speed: 5, x: 18, z: -2 }, sim: { autoTrim: true, autoHelm: show ? 90 : false, heel: 0.6 },
      cam: { target: [20, 1, 6], az: 180, el: 52, r: 110, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    world.fx.arrow({ flat: true, from: [-26, -30], dir: 180, len: 16, width: 2.2, color: INK, label: 'WIND', rel: 'world' })
    world.fx.path(SAIL_TRACK, { color: RUST, width: 0.5, dashed: true, head: true, rel: 'world' })
    world.spots.pin('l1', [12, 1, -2], '1 · crash stop, headsail away', { side: 't' })
    world.spots.pin('l2', [54, 1, -2], '2 · beam reach away', { side: 't' })
    world.spots.pin('l3', [80, 1, -8], '3 · tack', { side: 'r' })
    world.spots.pin('l4', [58, 1, 5], '4 · broad reach, to get below them', { side: 'r' })
    world.spots.pin('l5', [30, 1, 21], '5 · close reach: the mainsheet is the throttle', { side: 'b' })
    setLine(null); sh.current = 0; setR({})
    const b = world.boat.state
    const mob = world.props.add('mob', { x: 0, z: 0, color: YELLOW })
    const look = watchBoth(world, () => mob.state, { el: 52, min: 56, k: 2.15, bias: [0.03, 0.01] })
    world.spots.pin('cas', [0, 1.4, 0], 'in the water', { side: 'l' })
    const wake = trail(world, INK, { gap: 3 })
    let leg = 2, over = false, said = false, autoSpill = false, stuck = 0
    s.ready(() => {
      world.boat.set({ jib: 0 })
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: BLUE })
      world.crew.add({ id: 'p1', at: tryAt(world, 'a_seat_p1', 'a_helm'), pose: 'stand', color: GREEN }).point(mob.figure.object)
      // the mainsheet: drag the boom end out to leeward to spill the sail, haul it back in to fill it
      const boomEnd = (k) => (o) => { const [fx, fz] = dirOf(b.heading); const lee = wrap180(b.heading - world.wind.from) >= 0 ? 1 : -1; const m = Math.max(6, world.cam.v.r * 0.07)
        return o.set(b.x - fx * m * 0.6 + -fz * lee * m * k, 1.5, b.z - fz * m * 0.6 + fx * lee * m * k) }
      if (!show) world.grab?.add({ id: 'mainsheet', kind: 'slide', at: (o) => boomEnd(0.5 + 1.7 * sh.current)(o), a: boomEnd(0.5), b: boomEnd(2.2), min: 0, max: 1, value: () => sh.current, set: (x) => { sh.current = x }, label: 'Mainsheet', verbs: ['fill', 'spill'],
        enabled: () => !over })
    })
    let acc = 0
    s.tick((dt) => {
      look(dt)
      if (over) return
      wake(b.x, b.z)
      const sp = world.sim.out.speed || 0, twa = Math.abs(world.sim.out.twa ?? wrap180(b.heading - world.wind.from))
      const rng = Math.hypot(b.x - mob.state.x, b.z - mob.state.z), near = nearHull(world, mob.state)
      if (show) {
        if (leg === 2 && b.x > 68) { leg = 3; world.sim.course = 325 }
        else if (leg === 3) {
          stuck += dt
          if (Math.abs(wrap180(b.heading - 325)) < 10 || stuck > 14) { leg = 4; world.sim.course = 235 }
        } else if (leg === 4 && wrap180(bearing(b.x, b.z, AIM[0], AIM[1]) - 305) >= 0) leg = 5
        else if (leg === 5) {
          world.sim.course = bearing(b.x, b.z, AIM[0], AIM[1])
          autoSpill = rng < 30 && sp > (rng < 11 ? 0.5 : 2.4)
        }
      }
      const spill = show ? autoSpill : sh.current > 0.45
      acc += dt; if (acc > 0.3 && !show) { acc = 0; setR({ rng: Math.round(rng), kn: sp.toFixed(1), reach: twa > 38 && twa < 80 && rng < 45, slow: sp < 1.4, beside: near < 4.6, run: twa > 105 }) }
      world.sim.opts.autoTrim = !spill
      if (spill) b.mainsheet = damp(b.mainsheet, 0, 3, dt)
      if (!said && near < 7 && sp > 2.6 && !show) {
        said = true
        setLine(twa > 105 ? <>With the wind behind her the mainsail <b>cannot be emptied</b>: ease it all the way and it still fills. She charges past. Get below them and come up on a close reach.</>
          : <>Too fast to stop. On this close reach, <b>spill the mainsail</b> early and she slows; fill it for a moment when she needs to move again.</>)
      }
      if (rng > 32) said = false
      if (near < 4.6 && sp < 1.4 && (show ? leg === 5 : true)) {
        over = true
        world.sim.off(); world.boat.moving = false; world.boat.set({ speed: 0, luff: 1 })
        mob.remove(); world.spots.unpin('cas')
        world.boat.set({ platform: 1 }, { dur: 1 })
        world.crew.add({ id: 'cas', at: tryAt(world, 'a_platform', 'a_stern'), pose: 'sit', look: 180, color: YELLOW, jacket: 'inflated' })
        world.crew.add({ id: 'p2', at: tryAt(world, 'a_stern', 'a_helm'), pose: 'crouch', look: 180, color: 0x3b3b3b })
        setR({ rng: 0, kn: '0.0', reach: true, slow: true, beside: true })
        setLine(<>Stopped beside them on a close reach with the mainsail shaking. A throttle made of sail: <b>fill to move, spill to stop.</b></>)
        done?.()
      }
    })
    if (show) done?.()
  }, [n, mode])
  return (
    <>
      {show ? <Hint>Five legs, mainsail only. Watch the last one: the sail empties and she stops.</Hint>
        : <Goal key={'g' + n} title="Stop beside them under sail: the mainsheet is your throttle" doneText="Stopped beside them, sail shaking. Fill to move, spill to stop."
            checks={[{ label: 'On a close reach to them', ok: !!r.reach, off: r.run ? 'wind behind you: the sail cannot be emptied. Get below them first' : 'get downwind of them, then steer up towards them' },
              { label: 'Beside them', ok: !!r.beside, off: `${r.rng ?? '…'} m to go` },
              { label: 'Under 1.5 knots', ok: !!r.slow && !!r.beside, off: `${r.kn ?? '…'} kn: drag the mainsheet grip out to spill the sail` }]} onDone={done} />}
      <Panel at="br" className="trb-ctl">
        <Seg options={['Show me', 'I’ll steer']} value={mode} onChange={(m) => setMode(m)} />
        {!show && <Helm />}
        <Btn onClick={() => setN((x) => x + 1)}>Again</Btn>
      </Panel>
      {line && <Note>{line}</Note>}
      <style>{RAIN_CSS}</style>
    </>
  )
}

/* MobYou — DO. You are the one in the water at dusk, at eye level with the swell, the yacht sailing away. Whistle, light, hood, HELP position,
   back to the waves: each helps you last or be seen, and the boat comes back from downwind. Swimming after her only costs warmth. */
const BARS_CSS = `.mob-bar{display:flex;align-items:center;gap:8px;font:11px/1.2 var(--mono,monospace);letter-spacing:.08em;text-transform:uppercase;margin:3px 0}
.mob-bar i{display:block;flex:1;height:6px;min-width:90px;background:rgba(20,33,61,.14);position:relative}
.mob-bar i b{position:absolute;left:0;top:0;bottom:0;background:#14213d;transition:width .4s}
.mob-calm{font:600 22px/1.2 var(--mono,monospace);letter-spacing:.2em;margin-top:6px}`
export function MobYou({ done }) {
  const [n, setN] = useState(0)
  const [ui, setUi] = useState({ warm: 1, seen: 0.1, line: null, home: false })
  const act = useRef({})
  useScene((world, s) => {
    world.reset({ place: 'sea', time: 'dusk', wind: WIND, boat: { heading: 90, sails: 'up', speed: 6, x: 10, z: -6 }, sim: { autoTrim: true, autoHelm: 90, heel: 0.7 },
      cam: { target: [0, 0.4, 0], az: 262, el: 5, r: 4.6, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.6 })
    setUi({ warm: 1, seen: 0.1, line: null, home: false })
    const b = world.boat.state, v = world.cam.v
    const mob = world.props.add('mob', { x: 0, z: 0, color: YELLOW, look: 0, jacket: true })
    const f = mob.figure
    const did = {}
    let t = 0, warm = 1, seen = 0.1, phase = 'away', thrash = 0, acc = 0, wp = 0, pointer = null, path = [], lift = 0, sink = 0.28, wide = 0
    const ITEMS = [
      { id: 'inflate', off: [0, 1.25, 0], side: 't', label: 'Pull the toggle: inflate', sub: 'Your head rides clear of the water', go: () => { f.lifejacket?.('inflated'); world.audio?.play('whoosh', { gain: 0.5 }); lift = 1 } },
      { id: 'light', off: [0, 0.4, -1.0], side: 'l', label: 'Switch on the light', sub: 'Seen from a long way off', go: () => { f.light?.(true); seen += 0.35 } },
      { id: 'whistle', off: [0, 0.85, -0.8], side: 'l', label: 'Blow the whistle', sub: 'Heads turn on deck', go: () => { f.say?.('PHEEEEP!', { secs: 2 }); seen += 0.25; pointer?.pose('stand'); pointer?.point(f.object) } },
      { id: 'hood', off: [0, 0.85, 0.8], side: 'r', label: 'Spray hood up, cuffs tight', sub: 'You can breathe without swallowing spray', go: () => { f.hood?.(true) } },
      { id: 'help', off: [0, -0.1, -1.05], side: 'l', label: 'Knees up, arms in', sub: 'HELP position: the warmth stays in', go: () => { f.pose?.('help') } },
      { id: 'back', off: [0, 0.4, 1.0], side: 'r', label: 'Turn your back to the waves', sub: 'The spray hits the hood, not your face', go: () => { f.look?.(180) } },
    ]
    const p = V()
    const paint = () => world.spots.set(phase === 'home' ? [] : ITEMS.map((it) => ({ id: it.id, at: (o) => o.set(mob.state.x + it.off[0], 0.45 + it.off[1], mob.state.z + it.off[2]), label: it.label,
      sub: did[it.id] ? it.sub : undefined, state: did[it.id] ? 'done' : 'pulse', side: it.side, onTap: () => { if (did[it.id]) return; did[it.id] = true; world.audio?.play('click'); it.go(); paint(); setUi((u) => ({ ...u, did: { ...(u.did || {}), [it.id]: true } })) } })))
    paint()
    act.current.swim = () => {
      if (thrash > 0 || phase === 'home') return
      thrash = 5; warm = Math.max(0.08, warm - 0.33)
      setUi((u) => ({ ...u, line: <>She is doing six knots; you cannot do one. Swimming after her only pumps the warmth out of you. <b>Stay still, stay warm, be seen. Let the boat come to you.</b></> }))
    }
    s.ready(() => {
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: BLUE })
      pointer = world.crew.add({ id: 'p1', at: tryAt(world, 'a_seat_p1', 'a_helm'), pose: 'sit', look: 90, color: GREEN })
    })
    s.tick((dt) => {
      t += dt; acc += dt
      const nw = narrow(world)
      // low over the water while you are alone; as she comes back the view draws out so the whole boat is in it
      wide = damp(wide, phase === 'home' ? 1 : phase === 'back' && wp >= 3 ? 0.75 : 0, 0.7, dt)
      v.frame = 'world'; v.look = false; v.tx = wide * 1.2; v.tz = wide * 2.2; v.ty = (narrow(world) ? 0.42 : 0.95) + Math.sin(t * 1.05) * 0.14 * (1 - wide) + wide * 1.3; v.az = 262 - wide * 22; v.el = 5 + Math.sin(t * 0.7) * 1.2 + wide * 7; v.r = (nw ? 6.4 : 4.6) + wide * (nw ? 11 : 6.5); v.fov = 50
      if (thrash > 0) { thrash -= dt; f.look?.((did.back ? 180 : 0) + Math.sin(t * 9) * 55); if (thrash <= 0) f.look?.(did.back ? 180 : 0) }
      if (phase !== 'home') {
        const loss = 0.011 * (did.inflate ? 1 : 1.5) * (did.help ? 0.3 : 1) * (did.hood ? 0.8 : 1) * (did.back ? 0.8 : 1)
        warm = Math.max(0.05, warm - loss * dt)
      }
      if (phase === 'away' && ((t > 12 && seen > 0.5) || t > 30)) {
        phase = 'back'
        world.sim.off(); world.boat.moving = false; world.boat.set({ jib: 0 }, { dur: 3 })
        path = [[b.x + 14, 12], [b.x, 30], [16, 34], [3.4, 26], [3.4, 3.5]]
        pointer?.pose('stand'); pointer?.point(f.object)
        setUi((u) => ({ ...u, line: seen > 0.5 ? <>They have you. She is turning to come back, from downwind, slowly.</> : <>She is turning back at last. A light and a whistle would have brought her round sooner.</> }))
      }
      if (phase === 'back') {
        const [wx, wz] = path[wp], d = Math.hypot(wx - b.x, wz - b.z), lastLeg = wp === path.length - 1
        const want = bearing(b.x, b.z, wx, wz)
        b.heading += clamp(wrap180(want - b.heading), -16 * dt, 16 * dt)
        const sp = lastLeg ? clamp(d * 0.3, 0.25, 5) : wp === path.length - 2 ? 4 : 5.5
        b.speed = damp(b.speed, sp, 1, dt); b.heel = damp(b.heel || 0, 0, 1, dt); b.luff = lastLeg ? 1 : 0
        const [fx, fz] = dirOf(b.heading)
        b.x += fx * b.speed * KN * dt; b.z += fz * b.speed * KN * dt
        if (d < (lastLeg ? 1.2 : 7)) {
          if (!lastLeg) wp++
          else {
            phase = 'home'; b.speed = 0; paint()
            world.boat.set({ platform: 1 }, { dur: 1 })
            world.crew.add({ id: 'p2', at: tryAt(world, 'a_sidedeck_p', 'a_seat_p1'), pose: 'crouch', look: 270, color: 0x3b3b3b })
            setUi((u) => ({ ...u, home: true, line: <>Head to wind beside you, stopped, hands reaching down. You stayed afloat, kept warm and made yourself seen: that was your whole job.</> }))
            done?.()
          }
        }
      }
      if (acc > 0.4) { acc = 0; setUi((u) => (Math.abs(u.warm - warm) > 0.01 || Math.abs(u.seen - seen) > 0.01 ? { ...u, warm, seen: Math.min(1, seen) } : u)) }
    })
  }, [n])
  return (
    <>
      <Goal key={'g' + n} title="In the water: stay afloat, stay warm, be seen" doneText="The boat came to you. That was your whole job." hold={0.3}
        checks={[...[['inflate', 'Inflate'], ['light', 'Light'], ['whistle', 'Whistle'], ['hood', 'Hood'], ['help', 'Knees up'], ['back', 'Back to waves']].map(([k, label]) => ({ label, ok: !!ui.did?.[k], off: 'tap the glowing points on yourself: ' + label.toLowerCase() })),
          { label: 'Picked up', ok: !!ui.home, off: 'now keep still and let her come back for you' }]} onDone={done} />
      <Panel at="br" className="trb-ctl">
        <div className="mob-bar">Warmth<i><b style={{ width: ui.warm * 100 + '%' }} /></i></div>
        <div className="mob-bar">Seen<i><b style={{ width: ui.seen * 100 + '%' }} /></i></div>
        {!ui.home && <Btn onClick={() => act.current.swim?.()}>Swim for the boat</Btn>}
        {ui.home && <div className="mob-calm">DON’T PANIC</div>}
        {ui.home && <Btn onClick={() => setN((x) => x + 1)}>Again</Btn>}
      </Panel>
      {ui.line && <Note>{ui.line}</Note>}
      <style>{RAIN_CSS + BARS_CSS}</style>
    </>
  )
}

/* MobTethered — LOOK. Over the leeward side but still clipped on, dragged at six knots. Four steps with Next / Back:
   stop the boat, head and shoulders clear, a halyard to a winch, then aboard and watched. */
const TETHER_STEPS = [
  { t: 'Over the side, still clipped on. At six knots the water drags them under the bow wave: the tether has kept them with the boat, and now the boat must stop.' },
  { t: <><b>“MAN OVERBOARD!”</b> and the boat is stopped at once, head to wind. The water stops dragging them down.</>, call: 'MAN OVERBOARD!' },
  { t: <>Two of the crew, clipped on themselves, get the <b>head and shoulders clear</b> of the water and hold them there.</> },
  { t: <>A spare <b>halyard</b> is clipped to the harness and taken to a winch. They are winched up and in over the guard wires. Nobody lifts a wet adult by hand.</> },
  { t: <>Aboard. Airway, breathing, circulation. Dry and warm. Then <b>watched for 24 hours</b>: shock, cold and water in the lungs can all show up later.</> },
]
export function MobTethered({ done }) {
  const [step, setStep] = useState(0)
  const st = useRef(0)
  const api = useRef({})
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: WIND, boat: { heading: 60, sails: 'up', speed: 6 }, sim: { autoTrim: true, autoHelm: 60, heel: 0.8 },
      cam: { target: [0, 1, 0], az: 160, el: 10, r: 11, frame: 'world' }, orbit: false, follow: false })
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 0.8 })
    const b = world.boat.state, v = world.cam.v, eye = V()
    let cas = null, base = null, c1 = null, c2 = null, az = 160
    const hal = new Rope({ color: 0xf4f1ea, flecks: 0xc8102e, radius: 0.014 }); hal.mesh.visible = false; world.scene.add(hal.mesh)
    s.off(() => { hal.mesh.removeFromParent(); hal.dispose?.() })
    const top = V(), chest = V(), foot = V()
    const want = V()
    const apply = (k) => {
      if (!cas) return
      world.sim.course = k >= 1 ? 0 : 60
      if (k >= 1 && k < 4) world.boat.set({ jib: k >= 2 ? 0 : 1 }, { dur: 2 })
      const out = world.boat.dims.beam * 0.5 - Math.abs(base.x) + 0.55
      const side = Math.sign(base.x || 1)
      if (k <= 1) want.set(base.x + side * out, base.y - (k ? 1.05 : 0.8), base.z + (k ? 0 : 0.5))
      else if (k === 2) want.set(base.x + side * out, base.y - 0.6, base.z)
      else if (k === 3) want.set(base.x + side * 0.1, base.y + 0.15, base.z)
      else want.copy(base)
      cas.pose(k === 4 ? 'sit' : k === 3 ? 'stand' : 'fall')
      cas.clip(k === 3 ? 'a_masthead' : k === 4 ? null : tryAt(world, 'a_sidedeck_s', 'a_shroud_s'))
      c1.object.visible = c2.object.visible = k >= 2
      c1.pose(k === 3 ? 'grind' : 'crouch'); c2.pose('crouch')
      if (k === 3) world.audio?.play('ratchet')
      if (k === 1) world.audio?.play('flog')
      if (k === 4) done?.()
    }
    api.current.apply = apply
    s.ready(() => {
      const at = tryAt(world, 'a_sidedeck_s', 'a_shroud_s')
      cas = world.crew.add({ id: 'cas', at, pose: 'fall', look: 270, color: YELLOW, jacket: 'inflated' })
      base = cas.object.position.clone()
      c1 = world.crew.add({ id: 'c1', at, pose: 'crouch', look: 90, color: BLUE }); c1.object.position.z -= 0.9
      c2 = world.crew.add({ id: 'c2', at, pose: 'crouch', look: 90, color: GREEN }); c2.object.position.z += 0.9
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0x3b3b3b })
      apply(st.current); cas.object.position.copy(want)
    })
    s.tick((dt) => {
      onBoat(world, world.boat.dims.beam * 0.42, 0.9, 0.6)(eye)
      az = damp(az, b.heading + 100, 1.2, dt)
      v.frame = 'world'; v.look = false; v.tx = eye.x; v.ty = 0.9; v.tz = eye.z; v.az = az; v.el = 11; v.r = narrow(world) ? 15 : 10.5; v.fov = 40
      if (cas) cas.object.position.lerp(want, 1 - Math.exp(-(st.current === 3 ? 0.9 : 2.2) * dt))
      // the spare halyard: from the winch up the mast, over the masthead and down to the harness
      const on = st.current === 3 && cas && world.boat.anchor('a_masthead', top)
      hal.mesh.visible = !!on
      if (on) {
        cas.object.getWorldPosition(chest); chest.y += 1.2
        const path = [chest, top.clone()]
        if (world.boat.anchor('a_mast_base', foot)) path.push(foot.clone().setY(foot.y + 0.5))
        hal.setPath(path)
      }
    })
  }, [])
  const go = (k) => { const x = clamp(k, 0, TETHER_STEPS.length - 1); st.current = x; setStep(x); api.current.apply?.(x) }
  const cur = TETHER_STEPS[step]
  return (
    <>
      <Hint>Over the side but still attached. Step through getting them back on deck.</Hint>
      <Call who="All" text={cur.call} tone="alarm" at="tr" />
      <Note>{cur.t}</Note>
      <Panel at="br" className="trb-ctl">
        <Readout label="Step" value={`${step} / ${TETHER_STEPS.length - 1}`} />
        <div style={{ display: 'flex', gap: 6 }}>
          <Btn onClick={() => go(step - 1)} disabled={step === 0}>Back</Btn>
          <Btn tone="pop" onClick={() => go(step + 1)} disabled={step === TETHER_STEPS.length - 1}>Next</Btn>
        </div>
      </Panel>
      <style>{RAIN_CSS}</style>
    </>
  )
}
