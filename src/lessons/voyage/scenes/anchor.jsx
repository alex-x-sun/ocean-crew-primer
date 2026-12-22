import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useWorld } from '../../../world/Stage3D.jsx'
import { Panel, Btn, Readout, Hint, Goal } from '../../../world/ui.jsx'
import { getBoat } from '../../../boats.js'

// Lesson `anchor` · Anchoring, in the bay. Wind from the north at 8 kn, off the beach.
// Handbook: good shelter and bottom, 4–10 m deep, head to wind, stop, let go, go astern paying out, 4–5× the depth, room to swing.

const SCOPE = 5 // the circle is drawn for five times the depth
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const ease = (t) => t * t * (3 - 2 * t)

/** How far the bow lies back from the anchor for `len` metres of chain (the same model as the anchor prop's chain). */
export function lieBack(len, depth, bowY, pull = 0) {
  const H = depth + bowY, L = Math.max(H * 1.001, len)
  const hang = Math.min(L, H * (1.9 + pull * 2.6)), lying = L - hang
  return { dist: Math.sqrt(Math.max(0, hang * hang - H * H)) * 0.92 + lying, lying, H }
}
/** Small tweens on the world's clock; everything stops when the scene goes. */
/** Frame a view for this boat and this stage: distances were set for the 12 m cruiser (`size: false` keeps them), and a tall,
    narrow stage steps back (`w` is the narrowest aspect the view was framed for). */
const LOA = { cruiser: 12.4, ocean: 21.3, keelboat: 6.7 }
export const fit = (world, v, w = 0.9, size = true) => {
  let k = size ? (LOA[getBoat()] || 12.4) / 12.4 : 1
  if (size === 'r') k = Math.max(1, k) // a view of a fixed place: only step back for a bigger boat
  return { ...v, target: size === 'r' ? v.target : v.target.map((x) => x * k), r: v.r * k * Math.max(1, w / (world?.camera?.aspect || 1.5)) }
}
/** Free a thing a scene built itself (kept here so scenes never pull the engine into the page's first chunk). */
export function dispose(obj) {
  obj?.traverse?.((o) => {
    o.geometry?.dispose?.()
    for (const m of [].concat(o.material || [])) m.dispose?.()
  })
  obj?.removeFromParent?.()
}
/** A phone-width page: panels go to the bottom, away from the hint. */
export const narrow = () => typeof window !== 'undefined' && window.innerWidth < 640
export function useTweens(world) {
  const list = useRef([])
  useEffect(() => {
    if (!world) return
    const off = world.onTick((dt) => {
      for (const tw of [...list.current]) {
        tw.t = Math.min(1, tw.t + dt / tw.dur)
        tw.fn(ease(tw.t), tw.t)
        if (tw.t >= 1) { list.current.splice(list.current.indexOf(tw), 1); tw.res() }
      }
    })
    return () => { off(); list.current.length = 0 }
  }, [world])
  return (dur, fn = () => {}) => new Promise((res) => list.current.push({ t: 0, dur, fn, res }))
}

/* AnchorSpot — choose where. The learner moves a mark about the bay (drag on the water, or tap a sounding); the depth and the
   circle she would swing in follow it, amber where the circle meets the shallows or a neighbour. "Let go here" anchors there
   and then takes the wind round through a night, so the boat sweeps her circle and finds out what was missed. */
const NEIGHBOURS = [{ x: -34, z: 30, hull: 0x2f5f8a, r: 37 }, { x: 44, z: 62, hull: 0xf4f1ea, r: 37 }]
const SOUNDINGS = [[0, -22], [-20, 4], [18, 16], [0, 34], [-6, 66], [30, 96]]

function judge(world, x, z, loa) {
  const depth = -world.env.seabedY(x, z)
  const r = lieBack(SCOPE * Math.max(depth, 1), Math.max(depth, 1), 1.3).dist + loa
  let shallow = false, boat = false
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2
    if (-world.env.seabedY(x + Math.sin(a) * r, z - Math.cos(a) * r) < 2.6) shallow = true
  }
  for (const n of NEIGHBOURS) if (Math.hypot(n.x - x, n.z - 26 - z) < r + n.r) boat = true // their circle's centre is their anchor, up-wind of them
  return { depth, r, shallow, boat, deep: depth > 10, thin: depth < 4 }
}

export function AnchorSpot({ done }) {
  const world = useWorld()
  const tween = useTweens(world)
  const [info, setInfo] = useState(null)
  const [phase, setPhase] = useState('pick') // pick → going → night → morning
  const [end, setEnd] = useState(null)
  const S = useRef({ x: 4, z: 44 })
  const draw = useRef(() => {})
  const neighbours = () => { for (const n of NEIGHBOURS) world.props.add('yacht', { x: n.x, z: n.z, heading: 0, sails: false, heel: 0, hull: n.hull, speed: 0 }) }

  useEffect(() => {
    let live = true
    world.reset({ place: 'bay', wind: { from: 0, kn: 8 }, xray: 0.45, boat: { heading: 0, x: 10, z: 120, sails: 'down', engine: true }, cam: fit(world, { target: [0, 0, 34], az: 180, el: 52, r: 150, frame: 'world' }, 0.95, false), follow: false, orbit: false })
    const loa = () => world.boat.dims?.loa || 12.4
    neighbours()
    for (const n of NEIGHBOURS) world.fx.ring({ at: [n.x, n.z - 26], radius: n.r, color: 0x34302b, width: 0.25, dashed: true, rel: 'world' })
    world.spots.pin('nb', [NEIGHBOURS[0].x, 3, NEIGHBOURS[0].z], 'A neighbour and her circle', { side: 't' })
    let ring = null, mark = null
    draw.current = (x, z) => {
      Object.assign(S.current, { x, z })
      const j = judge(world, x, z, loa())
      const bad = j.shallow || j.boat || j.thin || j.deep
      ring?.remove(); mark?.remove()
      ring = world.fx.ring({ at: [x, z], radius: j.r, color: bad ? 0xd0683a : 0x2f8a43, width: 0.7, rel: 'world' })
      mark = world.fx.ring({ at: [x, z], radius: 1.6, color: 0x1d1b18, width: 1.2, rel: 'world' })
      world.spots.pin('mark', [x, 1.5, z], j.depth < 0.3 ? 'dry land' : j.depth.toFixed(1) + ' m', { side: 't' })
      setInfo(j)
    }
    world.spots.set(SOUNDINGS.map(([x, z], i) => ({ id: 's' + i, at: [x, 0.3, z], label: Math.max(0, -world.env.seabedY(x, z)).toFixed(0) + ' m', state: 'idle', side: 'r', onTap: () => !S.current.locked && draw.current(x, z) })))
    draw.current(S.current.x, S.current.z)

    // drag the mark over the water
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), nd = new THREE.Vector2()
    const cv = world.canvas
    let down = false
    const at = (e) => {
      const b = cv.getBoundingClientRect()
      nd.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1)
      ray.setFromCamera(nd, world.camera)
      if (ray.ray.intersectPlane(plane, hit)) draw.current(clamp(hit.x, -110, 110), clamp(hit.z, -70, 130))
    }
    const pd = (e) => { if (S.current.locked) return; down = true; cv.setPointerCapture?.(e.pointerId); at(e) }
    const pm = (e) => { if (down && !S.current.locked) at(e) }
    const pu = () => { down = false }
    cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm); cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu)
    world.boat.ready.then(() => { if (live) world.boat.set({ z: 100 }, { dur: 4 }) })
    return () => { live = false; cv.removeEventListener('pointerdown', pd); cv.removeEventListener('pointermove', pm); cv.removeEventListener('pointerup', pu); cv.removeEventListener('pointercancel', pu) }
  }, [world])

  const anchorHere = async () => {
    const n = world.scenes, s = S.current, boat = world.boat
    const loa = boat.dims?.loa || 12.4
    const j = judge(world, s.x, s.z, loa)
    if (j.depth < 1.5) { setEnd('There is no water there to float her. Move the mark off the beach.'); return }
    s.locked = true; setPhase('going'); setEnd(null)
    const bowOff = loa / 2, lie = j.r - loa
    // motor up to the mark, head to wind, stop, let go, drop back
    await boat.set({ x: s.x, z: s.z + bowOff, heading: 0 }, { dur: 3.2 })
    if (world.scenes !== n) return
    world.audio?.play('splash')
    const anc = world.props.add('anchor', { depth: Math.max(1, j.depth), scope: 1.3, ax: s.x, az: s.z, seabed: false })
    anc.set({ scope: SCOPE }, { dur: 2.6 })
    await boat.set({ z: s.z + bowOff + lie }, { dur: 2.6 })
    if (world.scenes !== n) return
    setPhase('night')
    world.fx.windStreaks(true)
    // the wind goes round through the night: she swings on her anchor, bow always to it
    const R = lie + bowOff
    let why = null
    const test = (deg) => {
      const a = deg * Math.PI / 180, bx = s.x - Math.sin(a) * (j.r - 1), bz = s.z + Math.cos(a) * (j.r - 1) // her stern
      if (-world.env.seabedY(bx, bz) < 2.1) return 'shallow'
      for (const nb of NEIGHBOURS) if (Math.hypot(nb.x - bx, nb.z - bz) < 9) return 'boat'
      return null
    }
    for (const [a0, a1] of [[0, 130], [130, -120]]) {
      await tween(7, (k) => {
        if (why) return
        const deg = a0 + (a1 - a0) * k
        why = test(deg)
        if (why) { world.audio?.play('thunk'); return }
        const a = deg * Math.PI / 180
        world.wind.from = ((deg % 360) + 360) % 360
        boat.set({ x: s.x - Math.sin(a) * R, z: s.z + Math.cos(a) * R, heading: deg })
      })
      if (world.scenes !== n) return
      if (why) break
    }
    setPhase('morning')
    if (why === 'shallow') setEnd('The wind went round in the night and she swung onto the shallows. The circle has to be clear all the way round, not just where she lies now.')
    else if (why === 'boat') setEnd('The wind went round and she swung into the neighbour. Her circle and yours must not overlap.')
    else if (j.deep) setEnd(`She lay clear all night, but in ${j.depth.toFixed(0)} m she needed ${(j.depth * SCOPE).toFixed(0)} m of chain. Between 4 and 10 m is kinder.`)
    else { setEnd('The wind went right round in the night and she swung clear of everything. A quiet night.'); done?.() }
  }
  const again = () => {
    world.props.clear(); neighbours()
    world.fx.windStreaks(false)
    world.wind.from = 0
    world.boat.set({ x: 10, z: 100, heading: 0 }, { dur: 2 })
    S.current.locked = false; setPhase('pick'); setEnd(null)
  }

  const j = info
  const warn = j && (j.depth < 0.3 ? 'That is the beach.' : j.thin ? 'Under 4 m: too little water to swing in.' : j.shallow ? 'Her circle runs onto the shallows.' : j.boat ? 'Her circle overlaps the neighbour’s.' : j.deep ? 'Over 10 m: a great deal of chain.' : null)
  return (
    <>
      {j && <Goal title="Pick a spot where she can lie all night" doneText="A quiet night: she swung clear of everything."
        checks={[{ label: 'Depth 4 to 10 m', ok: !j.thin && !j.deep && j.depth >= 0.3, off: j.depth < 0.3 ? 'that is the beach: drag the mark out over the water' : j.thin ? 'too shallow to swing in: drag the mark further out' : 'deep: she would need a lot of chain. Try nearer the shore' },
          { label: 'Circle clear of shallows', ok: !j.shallow && j.depth >= 0.3, off: 'her swinging circle runs onto the shallows' },
          { label: 'Clear of the neighbours', ok: !j.boat, off: 'her circle overlaps another boat’s' },
          { label: 'Lay clear all night', ok: phase === 'morning' && /quiet night/.test(end || ''), off: phase === 'pick' ? 'looks good: now “Let go here” and see the night through' : phase === 'morning' ? 'not this time: weigh anchor and try another spot' : 'the wind is going round…' }]} onDone={done} />}
      <Panel at="br" title={phase === 'pick' ? 'Anchor here?' : null}>
        {phase === 'pick' && j && <>
          <div style={{ display: 'flex', gap: '1rem' }}>
            <Readout label="Depth" value={j.depth < 0.3 ? '–' : j.depth.toFixed(1)} unit=" m" tone={j.thin || j.deep ? 'bad' : 'good'} />
            <Readout label="Swinging circle" value={Math.round(j.r)} unit=" m" tone={j.shallow || j.boat ? 'bad' : 'good'} />
          </div>
          <div style={{ minHeight: '2.6em', margin: '.3rem 0', maxWidth: '17rem' }}>{warn || 'Good depth and a clear circle: she should lie quietly here.'}</div>
          <Btn tone="pop" onClick={anchorHere}>Let go here</Btn>
        </>}
        {phase === 'going' && <div>Head to wind. Stop. Let go, and drop back.</div>}
        {phase === 'night' && <div>She swings round her anchor as the wind shifts.</div>}
        {end && <div style={{ maxWidth: '19rem' }}>{end}</div>}
        {phase === 'morning' && <Btn onClick={again} style={{ marginTop: '.4rem' }}>Weigh anchor, try another spot</Btn>}
      </Panel>
    </>
  )
}

/* AnchorScope — let go, and how much chain. A cut through the clear water: she comes up head to wind and stops; tap the anchor
   to let go; a hand on the "Chain out" slider drops her back while the chain lays itself on the bottom. "Wind gets up" shows why
   the length matters: short scope and the anchor is plucked out and she drags; 4–5× the depth and the chain only straightens. */
export function AnchorScope({ done }) {
  const world = useWorld()
  const tween = useTweens(world)
  const [phase, setPhase] = useState('in') // in → ready → down
  const [len, setLen] = useState(8)
  const [depth, setDepth] = useState(6)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dragged, setDragged] = useState(false)
  const [held, setHeld] = useState(false)
  const S = useRef({ len: 8, pull: 0 })

  useEffect(() => {
    let live = true
    const s = S.current
    world.reset({ place: 'bay', wind: { from: 0, kn: 8 }, xray: 1, boat: { heading: 0, z: 46, sails: 'down', engine: true }, cam: fit(world, { target: [0, -2.2, 40], az: 96, el: -3, r: 40, frame: 'world', elMin: -9, elMax: 35, rMin: 14, rMax: 110 }, 0.95, 'r'), follow: false, orbit: true })
    world.boat.ready.then(async () => {
      if (!live) return
      await world.boat.set({ z: 2 }, { dur: 5 })
      if (!live) return
      const bow = world.boat.anchor('a_chain_exit')
      s.bowOff = world.boat.state.z - bow.z; s.bowY = bow.y; s.ax = bow.x; s.az = s.az0 = bow.z
      s.depth = -world.env.seabedY(bow.x, bow.z)
      setDepth(s.depth)
      setPhase('ready')
      world.spots.set([{ id: 'anchor', at: 'a_chain_exit', label: 'Let go the anchor', state: 'pulse', side: 't', onTap: () => s.letGo?.() }])
    })
    world.fx.windStreaks(true, { density: 1.5 })
    const off = world.onTick(() => {
      if (!s.anc) { const v = world.cam.v, to = world.boat.state.z - 5; v.tz = s.seen ? v.tz + (to - v.tz) * 0.12 : to; s.seen = true; return } // the boat is in the picture from the first frame
      const l = lieBack(s.len, s.depth, s.bowY, s.pull)
      world.boat.state.z = s.az + l.dist + s.bowOff
      s.anc.state.scope = s.len / s.depth; s.anc.state.pull = s.pull; s.anc.state.az = s.az
      // keep anchor and boat both in the picture
      const v = world.cam.v, mid = s.az + (l.dist + s.bowOff) * 0.55
      v.tz += (mid - v.tz) * 0.06
      if (!world.cam.dragged) v.r += (Math.max(30, 22 + l.dist * 1.05) - v.r) * 0.04
    }, -1)
    return () => { live = false; off() }
  }, [world])

  S.current.letGo = async () => {
    const s = S.current
    if (s.anc) return
    world.audio?.play('ratchet'); world.audio?.play('splash')
    world.spots.clear()
    const start = s.bowY + 0.4, to = s.depth + s.bowY + 1.5
    s.len = start
    s.anc = world.props.add('anchor', { depth: s.depth, scope: start / s.depth, ax: s.ax, az: s.az, seabed: false })
    setPhase('down')
    world.spots.pin('depth', [0, -s.depth / 2, s.az - 7], `${s.depth.toFixed(1)} m deep`, { side: 'l' })
    await tween(1.6, (k) => { s.len = start + (to - start) * k; setLen(s.len) })
    setMsg('She is on the bottom. Now drag her bow back to pay out chain.')
    // the chain: take hold of the bow and walk her back. A metre of drag is a metre of chain.
    const lo = Math.ceil(s.depth + 1.5)
    s.grip = world.grab?.add({ id: 'chain', kind: 'pull', at: (o) => o.set(s.ax, s.bowY + 0.3, world.boat.state.z - s.bowOff), axis: (o) => o.set(0, 0, 1), travel: (42 - lo) * 0.25, min: lo, max: 42,
      value: () => s.len, set: (v) => S.current.onChain?.(v), label: 'Anchor chain', verbs: ['haul in', 'pay out'], zone: () => [3.9 * s.depth, Math.min(42, 5.6 * s.depth)], enabled: () => !S.current.busy })
  }
  S.current.busy = busy
  const onChain = S.current.onChain = (v) => { const s = S.current; if (s.busy) return; setHeld(false); if (Math.abs(v - (s.tick || 0)) >= 2) { s.tick = v; world.audio?.play('ratchet') } s.len = v; setLen(v); setMsg(null) }
  const gust = async () => {
    const s = S.current, n = world.scenes, x = s.len / s.depth, short = x < 3.9
    setBusy(true); setMsg(null)
    world.fx.windStreaks(true, { density: 2.6 })
    world.audio?.play('whoosh')
    await tween(1.2, (k) => { world.wind.kn = 8 + 18 * k; s.pull = k * (short ? 1 : 0.7) })
    if (world.scenes !== n) return
    if (short) {
      setMsg(`${x.toFixed(1)}× the depth: the chain pulls UP on the anchor. It trips, and she drags.`)
      const z0 = s.az
      world.audio?.play('creak')
      await tween(4.2, (k, t) => { s.az = z0 + 20 * t + Math.sin(t * 40) * 0.12 })
      setDragged(true)
    } else {
      setMsg(`${x.toFixed(1)}× the depth: the chain lifts and straightens, the last of it still lies flat, and the anchor digs in. She holds.`)
      await tween(2.6)
      setHeld(true); done?.()
    }
    if (world.scenes !== n) return
    await tween(1.4, (k) => { world.wind.kn = 26 - 18 * k; s.pull = (short ? 1 : 0.7) * (1 - k) })
    world.fx.windStreaks(false)
    setBusy(false)
  }
  const again = () => { const s = S.current; s.az = s.az0; s.len = s.depth + s.bowY + 1.5; setLen(s.len); setDragged(false); setMsg('Anchor up, back to the spot, and let go again.') }

  const x = len / depth
  const lying = phase === 'down' ? lieBack(len, depth, S.current.bowY || 1.3).lying : 0
  return (
    <>
      {phase === 'in' && <Hint at={narrow() ? 'tc' : 'bc'}>Slowly up into the wind, until she stops…</Hint>}
      {phase === 'ready' && <Hint at={narrow() ? 'tc' : 'bc'}>She has stopped, head to wind. Tap the anchor to let go.</Hint>}
      {phase === 'down' && <Goal title="Pay out enough chain to hold her when it blows" doneText="She held. Chain on the bottom is what holds a boat."
        checks={[{ label: 'Chain 4 to 5½ × the depth', ok: x >= 3.9 && x <= 5.6, off: x < 3.9 ? `${x.toFixed(1)}×: too short. Drag her bow back to pay out more` : `${x.toFixed(1)}×: more than she needs here. Haul some in` },
          { label: 'Held in a gust', ok: held, off: dragged ? 'she dragged: re-anchor and give her more chain' : 'now try her: “Wind gets up”' }]} onDone={done} />}
      {phase === 'down' && (
        <Panel at="br">
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'end' }}>
            <Readout label="Chain out" value={len.toFixed(0)} unit=" m" />
            <Readout label="Chain ÷ depth" value={x.toFixed(1)} unit="×" tone={x >= 3.9 && x <= 5.6 ? 'good' : x < 3.9 ? 'bad' : undefined} />
            <Readout label="Lying on the bottom" value={lying.toFixed(0)} unit=" m" />
          </div>
          {msg && <div style={{ maxWidth: '19rem', marginTop: '.3rem' }}>{msg}</div>}
          <div style={{ display: 'flex', gap: '.4rem', marginTop: '.4rem' }}>
            <Btn tone="pop" disabled={busy} onClick={gust}>Wind gets up</Btn>
            {dragged && !busy && <Btn onClick={again}>Re-anchor</Btn>}
          </div>
        </Panel>
      )}
    </>
  )
}
