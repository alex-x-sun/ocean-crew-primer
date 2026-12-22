import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Btn, Seg, Hint, Goal } from '../../../world/ui.jsx'
import { useScene } from './_kit.jsx'
import { Explorer, closeView, grip, lower } from './aboard.jsx'

// Lesson `kit` · Kit Up. The life jacket is handled on the bench (the close-up model); clipping on and the
// habits are tried on the boat herself, heeled and sailing.
const V = () => new THREE.Vector3()
const _q = V()

/* LifeJacket: a crew mate on the bench. Tap the glowing point: over the head, belt pulled to a fist, crotch strap. */
const WEAR = {
  off: { at: 'collar', label: 'Put it on', hint: 'Tap the jacket: it goes on over the head.' },
  on: { at: 'belt', label: 'Do up the belt', hint: 'Now the waist belt. Tap the buckle.' },
  belt: { at: 'strap', label: 'Crotch strap', hint: 'A fist just fits between belt and chest. Last: the crotch strap.' },
  strap: { hint: 'Worn properly. Check a crew mate’s jacket the same way: belt, fist, crotch strap.' },
}
export function LifeJacket({ done }) {
  const [stage, setStage] = useState('off')
  const api = useRef({})
  useScene((world, s) => {
    world.reset({ place: 'studio' })
    const j = world.closeups.show('lifejacket', {})
    world.cam.reset(lower(j.view), {})
    const paint = () => {
      const st = j.state.stage, w = WEAR[st]
      world.spots.set(w?.at ? [{ id: w.at, at: (o) => o.copy(j.point(w.at)), label: w.label, state: 'pulse', onTap: next }] : [])
    }
    const next = () => {
      const st = j.state.stage
      if (!WEAR[st]?.at) return
      j.next(); world.audio?.play(st === 'off' ? 'whoosh' : 'click')
      if (st === 'off') world.cam.go(lower(j.viewChest), { dur: 1.4 }) // come in to chest height for the belt and the strap
      world.spots.set([])
      if (st === 'on') { s.later(() => j.fistCheck(), 700); s.later(() => world.spots.pin('fist', (o) => o.copy(j.point('belt')), 'a fist just fits', { side: 'l' }), 800); s.later(() => world.spots.unpin('fist'), 3800) }
      s.later(paint, 1100)
    }
    j.onChange((st) => setStage(st.stage))
    s.later(paint, 400)
    api.current = { again: () => { j.set('off'); world.cam.go(lower(j.view), { dur: 1.2 }); world.spots.unpin('fist'); s.later(paint, 700) }, fist: () => j.fistCheck() }
  })
  return (
    <>
      <Goal title="Put the life jacket on properly" hold={0.4} onDone={done} doneText="Worn properly. Check a crew mate’s the same way: belt, fist, crotch strap."
        checks={[
          { label: 'On, over the head', ok: stage !== 'off', off: 'tap the jacket' },
          { label: 'Belt done up: a fist just fits', ok: stage === 'belt' || stage === 'strap' || stage === 'inflated', off: 'tap the buckle' },
          { label: 'Crotch strap fastened', ok: stage === 'strap' || stage === 'inflated', off: 'tap the strap: without it the jacket rides up over your head' },
        ]} />
      {(stage === 'belt' || stage === 'strap') && <Panel at="br">
        <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
          <Btn onClick={() => api.current.fist?.()}>Fist check</Btn>
          {stage === 'strap' && <Btn onClick={() => api.current.again?.()}>Take it off, go again</Btn>}
        </div>
      </Panel>}
    </>
  )
}

/* Inflate: pull the toggle and the jacket pops open. Then try the light, the spray hood, the whistle and the oral tube,
   or see it at work in the water. */
const BITS = {
  whistle: ['Whistle', 'Carries further than a shout, and costs less breath.'],
  light: ['Light', 'Comes on in the water. At night it is how you are found.'],
  head: ['Spray hood', 'Pull it over your face: it keeps breaking waves out of your mouth.'],
  collar: ['Oral tube', 'Blow in here if the gas does not fire, or to top it up.'],
}
export function Inflate({ done }) {
  const [where, setWhere] = useState('bench')
  const [up, setUp] = useState(false)
  const [bits, setBits] = useState(0)
  const api = useRef({})
  useScene((world, s) => {
    if (where === 'water') {
      world.reset({ place: 'sea', wind: { from: 250, kn: 14 }, boat: { x: 60, z: -220, heading: 70, sails: 'up' }, follow: false,
        cam: { pos: [3.4, 1.5, 4.2], target: [0, 0.25, 0], fov: 32, frame: 'world', abs: true, rMin: 2, rMax: 30 } })
      const m = world.props.add('mob', { x: 0, z: 0, look: 150 })
      m.figure?.light(true); m.figure?.hood(true)
      world.spots.pin('up', (o) => (m.figure ? m.figure.head(o).add(_q.set(0, 0.35, 0)) : o.set(0, 0.6, 0)), 'head held clear of the water, even out cold', { side: 't' })
      api.current = {}
      return
    }
    world.reset({ place: 'studio' })
    const j = world.closeups.show('lifejacket', {})
    j.set('strap')
    world.cam.reset(lower(j.view), {})
    world.cam.go(lower(j.viewChest), { dur: 2 })
    setUp(false); setBits(0)
    let cur = null, tv = 0, ungrip = null
    const seen = new Set()
    // the toggle is a thing you pull: drag it sharply down
    const arm = () => {
      tv = 0
      ungrip?.()
      ungrip = grip(world, { id: 'toggle', kind: 'pull', at: () => j.point('toggle'), axis: () => _q.set(0, -1, 0), travel: 0.16, min: 0, max: 1, spring: true,
        value: () => tv, set: (v) => { tv = v; if (v > 0.8 && j.state.stage !== 'inflated') pull() }, label: 'Toggle', verbs: ['', 'pull down, hard'], zone: () => [0.8, 1] },
      () => { world.spots.set([{ id: 'toggle', at: (o) => o.copy(j.point('toggle')), label: 'Pull the toggle', state: 'pulse', side: 'l', onTap: pull }]); return () => {} })
    }
    s.off(() => ungrip?.())
    const paint = () => {
      if (j.state.stage !== 'inflated') return arm()
      world.spots.set(Object.entries(BITS).map(([id, [label, sub]], i) => ({ id, at: (o) => { o.copy(j.point(id)); if (id === 'collar') o.y -= 0.14; return o }, label: cur === id ? label : undefined, sub: cur === id ? sub : undefined,
        state: cur === id ? 'on' : 'pulse', side: i % 2 ? 'l' : 'r', onTap: () => bit(id) })))
    }
    const pull = () => { ungrip?.(); ungrip = null; world.spots.set([]); j.set('inflated'); world.audio?.play('pop'); setUp(true); s.later(paint, 900) }
    const bit = (id) => {
      cur = cur === id ? null : id
      seen.add(id); setBits(seen.size)
      if (id === 'light') j.light(cur === id)
      if (id === 'head') j.hood(cur === id)
      if (id === 'whistle' && cur === id) world.audio?.play('bell')
      paint()
    }
    s.later(paint, 500)
    api.current = { pack: () => { cur = null; j.light(false); j.hood(false); j.set('strap'); setUp(false); world.spots.set([]); s.later(paint, 700) } }
  }, [where])
  return (
    <>
      {where === 'water' ? <Hint>This is what it is for: your face out of the water, whatever state you are in.</Hint>
        : <Goal title="Pull the toggle, then try everything on the jacket" hold={0.4} onDone={done} doneText="Gas, light, hood, whistle, tube. Now you know your jacket."
          checks={[
            { label: 'Toggle pulled: jacket inflated', ok: up, off: 'drag the toggle sharply down' },
            { label: `${bits} of 4 tried: light, hood, whistle, tube`, ok: bits >= 4, off: 'tap the glowing points on the jacket' },
          ]} />}
      <Panel at="br">
        <Seg options={[{ id: 'bench', label: 'On the bench' }, { id: 'water', label: 'In the water' }]} value={where} onChange={setWhere} />
        {where === 'bench' && up && <Btn onClick={() => api.current.pack?.()}>Pack it again</Btn>}
      </Panel>
    </>
  )
}

/* ClipOn: on deck, heeled and sailing. Tap any fitting and the crew mate goes and clips to it. Jackstays and fixed eyes hold;
   everything else shows why it is not a strong point (it gives, slides away or steers the boat). Nothing is counted. */
const HOLD = 'Holds. Tug it, every time.'
const CLIP = [
  { id: 'jackstay_w', good: 1, name: 'Windward jackstay', why: 'Holds, and on the high side: slip, and you land in the boat, not out of it.' },
  { id: 'jackstay_l', good: 1, name: 'Leeward jackstay', why: 'Holds. But the windward one is better: this side is the way overboard.' },
  { id: 'dring_1', good: 1, name: 'Fixed eye', why: 'Holds. Clip here before you come up the companionway.' },
  { id: 'dring_3', good: 1, name: 'Fixed eye by the helm', why: HOLD },
  { id: 'guardwires', name: 'Guard wire', why: 'It gives. Guard wires and stanchions mark the edge; they will not stop a falling adult.' },
  { id: 'stanchions', name: 'Stanchion', why: 'It bends outboard. Not a strong point.' },
  { id: 'pushpit', name: 'Pushpit', why: 'Made to lean on, not to take a fall. And it is at the very edge.' },
  { id: 'pulpit', name: 'Pulpit', why: 'Made to lean on, not to take a fall.' },
  { id: 'helm', name: 'Steering pedestal', why: 'Your weight just steered the boat. Never clip to the helm.' },
  { id: 'shrouds', name: 'Shroud', why: 'The hook slides up the wire, out of reach. Standing rigging is not for tethers.' },
]
export function ClipOn({ done }) {
  const [tried, setTried] = useState({})
  const [last, setLast] = useState(null)
  useScene((world, s) => {
    world.reset({ place: 'sea', wind: { from: 270, kn: 16 }, boat: { heading: 0, sails: 'up' }, sim: { autoTrim: true }, cam: 'far' })
    const b = world.boat
    b.moving = true
    const slim = (world.camera.aspect || 1.5) < 0.85
    const view = () => { const L = b.dims?.loa || 12.4; return { target: [0, 1.5, -L * 0.04], az: 200, el: 34, r: Math.max(L, 9) * 1.85 * Math.max(1, 1.2 / (world.camera.aspect || 1.5)) } }
    s.ready(() => {
      const mate = world.crew.add({ id: 'mate', at: 'a_companionway', pose: 'stand', color: 0x2f86ce })
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0xd9482b })
      const mid = (a, c, k, up = 0) => (o) => { const p = b.anchor(a, o), q = b.anchor(c, _q); return p && q ? p.lerp(q, k).add(_q.set(0, up, 0)) : false }
      const helmPart = ['pedestal', 'wheel', 'wheel_s', 'tiller'].find((p) => b.has(p))
      const where = {
        jackstay_w: [mid('a_jackstay_p0', 'a_jackstay_p1', 0.42), 'a_sidedeck_p', ['jackstay_p']],
        jackstay_l: [mid('a_jackstay_s0', 'a_jackstay_s1', 0.42), 'a_sidedeck_s', ['jackstay_s']],
        dring_1: ['a_dring_1', 'a_companionway', ['dring_1', 'dring_2']],
        dring_3: [b.has('dring_3') && 'a_dring_3', 'a_helm', ['dring_3', 'dring_4']],
        guardwires: [b.has('guardwires') && mid('a_fender_p2', 'a_fender_p3', 0.6, -0.05), 'a_sidedeck_p', ['guardwires']],
        stanchions: [b.has('stanchions') && mid('a_fender_p1', 'a_fender_p2', 0.02, -0.3), 'a_sidedeck_p', ['stanchions']],
        pushpit: [b.has('pushpit') && 'part:pushpit', 'a_helm', ['pushpit']],
        pulpit: [b.has('pulpit') && 'part:pulpit', 'a_foredeck', ['pulpit']],
        helm: [helmPart && 'part:' + helmPart, 'a_helm', ['pedestal', 'wheel', 'tiller']],
        shrouds: [b.has('shrouds') && mid('a_shroud_p', 'a_spreader_p', 0.14), 'a_sidedeck_p', ['shrouds']],
      }
      const items = CLIP.filter((c) => where[c.id]?.[0])
      const seen = {}
      let run = 0, cur = null, undo = null
      const hook = V()
      const paint = () => world.spots.set(items.map((c) => ({ id: c.id, at: where[c.id][0], label: cur === c.id ? c.name : undefined, sub: cur === c.id && !slim ? c.why : undefined,
        state: cur === c.id ? 'on' : seen[c.id] ? (c.good ? 'done' : 'ghost') : 'pulse', onTap: () => go(c) })))
      const pause = (ms) => new Promise((r) => s.later(r, ms))
      // a new tap always wins: whatever she was showing is dropped and she goes to the new fitting
      const go = async (c) => {
        const my = ++run, mine = () => s.live() && my === run
        undo?.(); undo = null
        const [at, stand, parts] = where[c.id]
        cur = c.id; paint(); setLast(c)
        world.spots.highlight(parts.filter((p) => b.has(p)))
        const p = world.spots.locate(at, V())
        if (p) world.cam.go(closeView(world, p, c.id === 'jackstay_l' ? { az: 150, el: 48, r: (b.dims?.loa || 12) * 0.8 } : { az: 205, el: 38, r: (b.dims?.loa || 12) * 0.8 }), { dur: 1.2 })
        mate.clip(null); mate.pose('stand')
        await mate.to(stand, { dur: 1.1 })
        if (!mine()) return
        mate.pose('clipOn')
        // the hook's point is live: it follows the boat, and the consequences move it
        const off = V(); let t = 0
        const stop = s.tick((dt) => {
          t += dt
          const q = world.spots.locate(at, hook); if (!q) return
          if (c.good) return
          const k = Math.min(1, Math.max(0, (t - 0.9) / 0.9))
          if (c.id === 'shrouds') off.set(0.25 * k, 3.2 * k * k, 0)
          else if (c.id !== 'helm') off.set(c.id === 'pushpit' || c.id === 'pulpit' ? 0 : -0.55 * k, -0.3 * k, c.id === 'pushpit' ? 0.5 * k : c.id === 'pulpit' ? -0.5 * k : 0).applyAxisAngle(_q.set(0, 1, 0), -(b.state.heading || 0) * Math.PI / 180)
          hook.add(off)
        })
        undo = () => { stop(); mate.clip(null); mate.pose('stand') }
        mate.clip(hook)
        world.audio?.play('click')
        seen[c.id] = 1; setTried({ ...seen })
        await pause(900)
        if (!mine()) return
        if (c.good) { mate.pose('stand'); world.fx.flash?.(hook, 'good') }
        else {
          mate.pose(c.id === 'shrouds' ? 'stand' : 'fall'); world.audio?.play(c.id === 'helm' ? 'creak' : 'thunk'); world.fx.flash?.(hook, 'off')
          if (c.id === 'helm') { b.set({ rudder: 28 }, { dur: 0.5 }); s.later(() => b.set({ rudder: -14 }, { dur: 0.8 }), 1100); s.later(() => b.set({ rudder: 0 }, { dur: 0.6 }), 2400) }
        }
        await pause(c.good ? 2200 : 2800)
        if (!mine()) return
        if (!c.good) { undo(); undo = null }
        cur = null; paint()
        world.spots.highlight(null)
        world.cam.go(view(), { dur: 1.3 })
      }
      world.spots.onMiss(() => { if (cur) { run++; undo?.(); undo = null; cur = null; paint(); world.spots.highlight(null); world.cam.go(view(), { dur: 1.1 }) } })
      paint()
      world.cam.go(view(), { dur: 2.4 })
    })
  })
  const n = Object.keys(tried).length
  return (
    <>
      <Goal title="Find what will hold a fall. Try the hook on anything." hold={2.2} onDone={done} doneText="Jackstays and fixed eyes. Nothing else."
        checks={[
          { label: 'A jackstay', ok: !!(tried.jackstay_w || tried.jackstay_l), off: n ? 'the orange webbing along the side deck' : 'tap any glowing fitting: she goes and clips to it' },
          { label: 'A fixed eye', ok: !!(tried.dring_1 || tried.dring_3), off: 'the steel eyes in the cockpit' },
          { label: 'One that does not hold', ok: CLIP.some((c) => !c.good && tried[c.id]), off: 'try a guard wire, a shroud, the pushpit…' },
        ]} />
      <Panel at="br" className="w3d-fade">
        {last ? <div className="w3d-name"><div className="w3d-name-t">{last.name}</div><div className="w3d-name-s">{last.why}</div></div>
          : <div className="w3d-name-s">The orange webbing along each side deck is a <b>jackstay</b>. Start there, then try the rest.</div>}
        <div className="w3d-chips">{CLIP.filter((c) => tried[c.id]).map((c) => <span key={c.id} className={c.good ? 'ok' : 'no'}>{c.name}</span>)}</div>
      </Panel>
    </>
  )
}

/* OneHand: the boat sailing with her crew doing it right. Tap each glowing point to hear the habit behind it. */
export function OneHand({ done }) {
  const spec = { place: 'sea', wind: { from: 270, kn: 15 }, boat: { heading: 10, sails: 'up' }, sim: { autoTrim: true } }
  const view = (world) => { const L = world.boat.dims?.loa || 12.4; return { target: [0, L * 0.16, 0], az: 205, el: 22, r: L * 1.5 * Math.max(1, 1.25 / (world.camera.aspect || 1.5)) } }
  const prep = (world, s) => {
    world.boat.moving = true
    world.fx.windStreaks?.(true, { density: 0.8 })
    const C = world.crew
    C.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0xd9482b })
    C.add({ id: 'sit', at: 'a_seat_p1', pose: 'sit', look: 90, color: 0xf2c230 })
    const w = C.add({ id: 'walk', at: 'a_sidedeck_p', pose: 'stand', look: 0, color: 0x2f86ce })
    w.clip?.('jackstay_p')
    const loop = async () => { while (s.live()) { await w.to('a_mastfoot_p', { dur: 4 }); if (!s.live()) break; await new Promise((r) => s.later(r, 1500)); await w.to('a_sidedeck_p', { dur: 4 }); await new Promise((r) => s.later(r, 1500)) } }
    loop()
  }
  const build = (world) => {
    const b = world.boat, C = world.crew, L = b.dims?.loa || 12.4
    const cam = { az: 215, el: 26, r: L * 0.62 }
    const it = (id, at, label, note, o = {}) => ({ id, at, label, note, cam, ...o })
    return [
      it('hand', (o) => C.get('walk')?.chest(o) || false, 'One hand for you', 'One hand holds on, the other does the job. Both hands on the job is how people go over the side.'),
      it('high', 'a_sidedeck_p', 'The high side', 'Go forward along the windward side. Slip there and you fall into the boat.', { parts: ['jackstay_p'], side: 'l' }),
      it('sit', (o) => C.get('sit')?.head(o) || false, 'Sit upwind', 'Sit to windward of sails and rigging, most of all when a sail is coming down.', { side: 'l' }),
      it('boom', (o) => b.anchor('a_boom_end', o), 'Know the boom', 'It sweeps the cockpit when she tacks or gybes. Always know which side it is on.', { parts: ['boom'], cam: { az: 200, el: 20, r: L * 0.8 } }),
      it('helm', (o) => C.get('helm')?.head(o) || false, 'Look out for each other', 'See something, say something. Watch your mates in a manoeuvre and on the foredeck.'),
      it('knife', (o) => C.get('helm')?.chest(o)?.add(_q.set(0, -0.35, 0)) || false, 'Knife and torch', 'A knife on you, always. A torch on you at night. And nobody runs, on board or on the pontoon.', { side: 'l' }),
    ]
  }
  return <Explorer spec={spec} prep={prep} build={build} overview={view} done={done}
    hint="Tap the glowing points to see the habits that keep this crew aboard."
    closing="Small habits. They are why sailors stay on boats." />
}
