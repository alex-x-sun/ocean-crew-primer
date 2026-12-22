import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Slider, Btn, Seg, Hint } from '../../../world/ui.jsx'
import { has } from '../../../boats.js'
import { PART_NOTES, RIG_NOTES } from '../alongside.jsx'
import { useScene, Tray } from './_kit.jsx'

// Lesson `aboard` · Welcome Aboard. At the dock, morning, hardly any wind, sails stowed.
const DOCK = { place: 'dock', time: 'day', wind: { from: 300, kn: 4 }, boat: { heading: 0, sails: 'down' } }
const txt = (v) => (typeof v === 'function' ? v() : v)
const V = () => new THREE.Vector3()
const _q = V()
/** A point part of the way from one boat anchor to another, as a live `at`. */
const mix = (world, a, b, k, up = 0) => (out) => { const p = world.boat.anchor(a, out), q = world.boat.anchor(b, _q); return p && q ? p.lerp(q, k).setY(p.y + up) : false }
const wide = (world, k) => Math.max(1, k / (world.camera.aspect || 1.5))
/** A phone held upright: tags carry a name only, and the one line goes in the panel. */
const slim = (world) => (world.camera.aspect || 1.5) < 0.85

/** She lies alongside as she would be left: four lines, four fenders. */
export function moor(world) {
  const P = world.props
  if (!P) return
  for (let i = 1; i <= 4; i++) P.add('fender', { at: 'a_fender_p' + i })
  P.add('mooringLine', { from: 'a_cleat_bow_p', to: 'dock:0' })
  P.add('mooringLine', { from: 'a_cleat_stern_p', to: 'dock:3' })
  P.add('mooringLine', { from: 'a_cleat_bow_p', to: 'dock:2', slack: 0.02 })
  P.add('mooringLine', { from: 'a_cleat_stern_p', to: 'dock:1', slack: 0.02 })
}
/** A view that holds the whole hull (not the whole mast), stepping back on narrow screens. */
const hullView = (world, o = {}) => {
  const L = world.boat?.dims?.loa || 12.4
  return { target: [0, L * 0.12, L * 0.04], az: 138, el: 15, r: L * 1.42 * wide(world, 1.25), fov: 35, ...o }
}
/** A close view of a point given in the world: the camera comes in on the side the point is on. */
export function closeView(world, p, { az, el = 20, r } = {}) {
  const b = world.boat, L = b.dims?.loa || 12.4
  const l = b.group.worldToLocal(p.clone())
  const side = l.x > 0.25 ? 1 : l.x < -0.25 ? -1 : 0
  if (az == null) az = l.z < -L * 0.3 ? 50 : side > 0 ? 118 : side < 0 ? 242 : 152
  return { target: [l.x, l.y, l.z], az, el, r: (r ?? L * 0.58) * wide(world, 1.05), fov: 35 }
}

/* Arrive: the boat at the pontoon in the morning; the camera glides in from far off and a crew mate waves. Drag to walk round. */
export function Arrive({ done }) {
  const [dragged, setDragged] = useState(false)
  useScene((world, s) => {
    world.reset({ ...DOCK, cam: 'far' })
    world.fx.windStreaks?.(true, { density: 0.35 })
    let went = false
    s.ready(() => {
      moor(world)
      const mate = world.crew?.add({ id: 'mate', at: 'a_seat_s1', pose: 'sit', look: 90, color: 0x2f86ce })
      const L = world.boat.dims?.loa || 12.4
      world.cam.go({ target: [0.3, L * 0.1, L * 0.14], az: 146, el: 13, r: L * 1.12 * wide(world, 1.3), fov: 35 }, { dur: 5.2 }).then(() => { went = true })
      s.later(() => world.audio?.play('creak'), 2400)
      s.later(() => { mate?.pose('wave'); mate?.say?.('Morning! Come aboard.', { secs: 3.5 }) }, 4300)
      s.later(() => mate?.pose('sit'), 7200)
      s.later(() => world.audio?.play('creak'), 8200)
      done?.()
    })
    s.tick(() => { if (went && world.cam.dragged) { went = false; setDragged(true) } })
  })
  return dragged ? null : <Hint>Drag to walk round her. Pinch or scroll to come closer.</Hint>
}

/** The collecting mechanic shared by the deck and the rig: glowing points; tap one (or the part itself) and the camera
 *  goes there, the part glows and its name and one line are pinned to it. Tap the sea to step back. Nothing is asked. */
export function Explorer({ spec, build, overview, hint, closing, extra, done, prep = moor }) {
  const [found, setFound] = useState(() => new Set())
  const [total, setTotal] = useState(0)
  const [sel, setSel] = useState(null)
  const api = useRef({})
  const world = useScene((world, s) => {
    world.reset({ ...spec, cam: 'far' })
    const seen = new Set()
    let items = [], cur = null
    const paint = () => world.spots.set(items.map((it) => ({
      id: it.id, at: it.at, side: it.side,
      label: it.id === cur ? txt(it.label) : undefined, sub: it.id === cur && !slim(world) ? txt(it.note) : undefined,
      state: it.id === cur ? 'on' : seen.has(it.id) ? 'done' : 'pulse',
      onTap: () => pick(it.id),
    })))
    const back = (dur = 1.1) => { cur = null; setSel(null); world.spots.highlight(null); paint(); world.cam.go(overview(world), { dur }) }
    const pick = (id) => {
      const it = items.find((x) => x.id === id)
      if (!it) return
      if (cur === id) return back()
      cur = id; seen.add(id); setSel(slim(world) ? { t: txt(it.label), s: txt(it.note) } : id); setFound(new Set(seen))
      world.audio?.play('click')
      const parts = it.parts?.filter((p) => world.boat.has(p))
      world.spots.highlight(parts?.length ? parts : null)
      paint()
      const p = world.spots.locate(it.at, V())
      if (p) world.cam.go(it.view ? it.view(world, p) : closeView(world, p, it.cam), { dur: 1.15 })
      it.onPick?.(world, s)
      if (seen.size === items.length) done?.()
    }
    api.current = { back, pick }
    // from far off the points are small and still; come closer (or pick one) and they wake up
    let farNow = null
    s.tick(() => { const L = world.boat?.dims?.loa || 12.4, far = !cur && world.cam.distance > L * 1.05 && items.length > 12; if (far !== farNow) { farNow = far; world.host?.classList.toggle('w3d-far', far) } })
    s.off(() => world.host?.classList.remove('w3d-far'))
    s.ready(() => {
      prep?.(world, s)
      items = build(world, s).filter(Boolean)
      setTotal(items.length)
      paint()
      world.cam.go(overview(world), { dur: 2.2 })
      // a tap on the boat itself finds the thing that part belongs to; a tap on the sea steps back
      world.spots.onPart((name) => { const it = items.find((x) => x.at === 'part:' + name) || items.find((x) => x.parts?.includes(name)); if (it && it.id !== cur) pick(it.id) })
      world.spots.onMiss(() => { if (cur) back() })
    })
  })
  const all = total > 0 && found.size === total
  return (
    <>
      {!found.size && <Hint>{hint}</Hint>}
      <Panel at="br" className="w3d-fade">
        {sel?.t && <div className="w3d-name"><div className="w3d-name-t">{sel.t}</div><div className="w3d-name-s">{sel.s}</div></div>}
        <Tray found={found.size} total={total || 1}>{all ? closing : found.size ? `${found.size} of ${total || '…'} found` : `${total || '…'} things to find`}</Tray>
        {(sel || extra) && <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
          {sel && <Btn onClick={() => api.current.back?.()}>← Step back</Btn>}
          {extra?.(world)}
        </div>}
      </Panel>
    </>
  )
}

/* NameParts: the deck and hull as a collection of glowing points. Tap a point or the part itself: the camera goes there and names it. */
export function NameParts({ done }) {
  const build = (world) => {
    const b = world.boat, d = b.dims || {}, N = PART_NOTES, L = d.loa || 12.4
    const it = (id, at, parts, o = {}) => (N[id] && (!parts || parts.some((p) => b.has(p))) ? { id, at, parts, label: N[id][0], note: N[id][1], ...o } : null)
    const wheel = ['wheel', 'wheel_s', 'tiller'].find((p) => b.has(p))
    return [
      it('bow', 'a_bow', null, { cam: { az: 40, r: L * 0.6 } }),
      it('stern', 'a_stern', null, { cam: { az: 165, r: L * 0.62 } }),
      it('hull', { boat: [d.beam * 0.47, (d.freeboard || 1.2) * 0.5, L * 0.08] }, ['hull'], { cam: { az: 95, el: 8, r: L * 0.95 } }),
      it('foredeck', 'a_foredeck', null, { cam: { az: 35, el: 32, r: L * 0.6 } }),
      it('cockpit', (o) => b.anchor('a_helm', o)?.add(_q.set(0, 0.9, -1.3)), null, { cam: { az: 165, el: 40, r: L * 0.62 } }),
      it('companionway', 'part:companionway', ['companionway'], { cam: { az: 170, el: 30 } }),
      wheel && it(wheel === 'tiller' ? 'tiller' : 'wheel', 'part:' + wheel, ['wheel', 'wheel_p', 'wheel_s', 'tiller', 'pedestal'], { cam: { az: 200, el: 24, r: L * 0.42 } }),
      it('pulpit', 'part:pulpit', ['pulpit'], { cam: { az: 55, r: L * 0.45 } }),
      it('pushpit', 'part:pushpit', ['pushpit'], { cam: { az: 160, r: L * 0.5 } }),
      it('guardwires', mix(world, 'a_fender_s2', 'a_fender_s3', 0.5, -0.05), ['guardwires'], { cam: { az: 105, el: 14 } }),
      it('stanchions', (o) => b.anchor('a_fender_s3', o)?.add(_q.set(0, -0.3, 0)), ['stanchions'], { cam: { az: 100, el: 12, r: L * 0.4 } }),
      it('jackstay_s', 'a_sidedeck_s', ['jackstay_s', 'jackstay_p'], { cam: { az: 130, el: 34, r: L * 0.5 } }),
      it('hatch_fore', 'part:hatch_fore', ['hatch_fore'], { cam: { az: 60, el: 36, r: L * 0.42 } }),
      it('sprayhood', 'part:sprayhood', ['sprayhood'], { cam: { az: 150, el: 22, r: L * 0.5 } }),
      it('winch_primary_s', 'a_winch_primary_s', ['winch_primary_s', 'winch_primary_p'], { cam: { az: 150, el: 30, r: L * 0.4 } }),
      it('cleat_bow_p', 'a_cleat_stern_s', ['cleat_bow_p', 'cleat_bow_s', 'cleat_mid_p', 'cleat_mid_s', 'cleat_stern_p', 'cleat_stern_s'], { cam: { az: 140, el: 30, r: L * 0.3 } }),
      it('lifebuoy', 'a_lifebuoy', ['lifebuoy'], { cam: { az: 150, el: 18, r: L * 0.32 } }),
      it('liferaft', 'a_liferaft', ['liferaft'], { cam: { az: 195, el: 28, r: L * 0.36 } }),
      it('swim_platform', 'a_platform', ['swim_platform'], { cam: { az: 175, el: 16, r: L * 0.5 } }),
      it('anchor', 'a_anchor', ['anchor'], { cam: { az: 50, el: 14, r: L * 0.36 } }),
    ]
  }
  return <Explorer spec={DOCK} build={build} overview={(w) => hullView(w)} done={done}
    hint="Tap a glowing point, or any part of the boat, to hear what it is called."
    closing="That is the whole deck. You will hear these names all day." />
}

/* PortStarboard: seen from astern, her port half glows red and her starboard half green. Turn round: the colours stay with
   the boat. Give her some wind from either side and WINDWARD / LEEWARD swap. */
export function PortStarboard({ done }) {
  const [aft, setAft] = useState(false)
  const [wind, setWind] = useState(null)
  const api = useRef({})
  useScene((world, s) => {
    world.reset({ ...DOCK, wind: { from: 300, kn: 3 }, cam: 'far' })
    const view = (az) => ({ target: [0, 1.6, az ? -0.5 : 0.5], az, el: 24, r: (world.boat.dims?.loa || 12) * 1.55 * wide(world, 1.15) })
    const tag = (t, sub, c, cls = '') => <span className={'w3d-side-tag ' + cls} style={c ? { '--c': c } : undefined}><b>{t}</b>{sub && !slim(world) && <i>{sub}</i>}</span>
    s.ready(() => {
      moor(world)
      s.off(tintHalves(world))
      const half = (world.boat.dims?.beam || 4) * 0.5 + 0.2
      world.spots.pin('bow', 'a_bow', tag('Bow', 'forward'), { side: 't' })
      world.spots.pin('stern', 'a_stern', tag('Stern', 'aft'), { side: 't' })
      world.spots.pin('port', { boat: [-half, 1.6, 0.6] }, tag('Port', 'her left · red', '#c8102e'), { side: 'l' })
      world.spots.pin('stbd', { boat: [half, 1.6, 0.6] }, tag('Starboard', 'her right · green', '#2f8a43'), { side: 'r' })
      world.cam.go(view(180), { dur: 2.4 })
    })
    api.current = {
      turn: (toAft) => { world.cam.go(view(toAft ? 0 : 180), { dur: 2 }); world.audio?.play('whoosh'); done?.() },
      wind: (side) => {
        const half = (world.boat.dims?.beam || 4) * 0.5 + 0.2, w = side === 'port' ? -1 : 1
        world.wind.from = w < 0 ? 270 : 90
        world.wind.kn = 11
        world.fx.windStreaks(true, { density: 1.2 })
        world.boat.set({ heel: -w * 3.5 }, { dur: 1.2 })
        world.spots.pin('ww', { boat: [w * (half + 0.5), 1.6, -3.4] }, tag('Windward', 'the wind gets here first', null, 'w3d-side-tag-wind'), { side: w < 0 ? 'l' : 'r' })
        world.spots.pin('lw', { boat: [-w * (half + 0.5), 1.6, -3.4] }, tag('Leeward', 'the sheltered side', null, 'w3d-side-tag-wind'), { side: w < 0 ? 'r' : 'l' })
        world.audio?.play('whoosh')
        done?.()
      },
    }
  })
  return (
    <>
      <Hint>{aft ? 'Now you are looking aft. Her port side is still her port side.' : 'You are behind her, looking forward: port is on your left.'}</Hint>
      <Panel at="br">
        <Btn on onClick={() => { api.current.turn?.(!aft); setAft(!aft) }}>{aft ? 'Face forward again' : 'Turn round and face aft'}</Btn>
        <Seg label="Let the wind blow from" options={[{ id: 'port', label: 'Port' }, { id: 'starboard', label: 'Starboard' }]} value={wind} onChange={(v) => { setWind(v); api.current.wind?.(v) }} />
      </Panel>
    </>
  )
}
/** Tint the boat's port half red and her starboard half green (her navigation-light colours). → undo */
function tintHalves(world) {
  world.renderer.localClippingEnabled = true
  const made = []
  const mk = (color, nx) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.52, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    clippingPlanes: [new THREE.Plane(new THREE.Vector3(nx, 0, 0), 0)], fog: false, toneMapped: false })
  const mats = [mk(0xd3122c, -1), mk(0x1f9a48, 1)]
  for (const name of ['hull', 'deck', 'toerail', 'swim_platform']) {
    world.boat.part(name)?.traverse((m) => {
      if (!m.isMesh || m.userData._hl) return
      for (const mat of mats) { const g = new THREE.Mesh(m.geometry, mat); g.userData._hl = true; g.raycast = () => {}; g.renderOrder = 4; m.add(g); made.push(g) }
    })
  }
  return () => { for (const g of made) g.removeFromParent(); for (const m of mats) m.dispose() }
}

/* NameRig: the same collecting, for everything that stands up. Touch a sail and it goes up; a button stows them again. */
export function NameRig({ done }) {
  const sideView = (world) => {
    const d = world.boat.dims || {}, H = (d.deckY || 1.2) + (d.mastHeight || 17)
    return { target: [0, H * (slim(world) ? 0.47 : 0.36), 0], az: 112, el: 6, r: H * (slim(world) ? 1.85 : 2.25) * wide(world, 1.0), fov: 35 }
  }
  const build = (world) => {
    const b = world.boat, N = RIG_NOTES
    const tall = (w, p) => { const v = sideView(w), l = b.group.worldToLocal(p.clone()); return { ...v, target: [0, Math.max(l.y, 4), l.z * 0.5], r: v.r * 0.62, az: 118 } }
    const it = (id, at, parts, o = {}) => (!parts || parts.some((p) => b.has(p)) ? { id, at, parts, label: N[id][0], note: N[id][1], view: tall, ...o } : null)
    const hoist = (set) => (w) => { w.boat.set({ ...set, luff: 0.22 }, { dur: 3 }); w.audio?.play('ratchet') }
    return [
      it('mast', 'part:mast', ['mast']),
      it('masthead', 'a_masthead', null, { side: 't' }),
      it('boom', mix(world, 'a_main_tack', 'a_boom_end', 0.75), ['boom']),
      it('spreaders', 'a_spreader_s', ['spreaders']),
      it('shrouds', mix(world, 'a_shroud_s', 'a_spreader_s', 0.45), ['shrouds']),
      it('forestay', mix(world, 'a_forestay_bot', 'a_forestay_top', 0.45), ['forestay'], { side: 'l' }),
      it('backstay', mix(world, 'a_backstay_bot', 'a_masthead', 0.3), ['backstay']),
      it('mainsail', mix(world, 'a_main_tack', 'a_boom_end', 0.4, 0.5), null, { view: sideView, onPick: hoist({ main: 1 }) }),
      it('headsail', mix(world, 'a_jib_tack', 'a_jib_head', 0.36), null, { view: sideView, side: 'l', onPick: hoist({ jib: 1 }) }),
      it('innerforestay', 'part:innerforestay', ['innerforestay'], { side: 'l' }),
      it('runner_p', 'part:runner_s', ['runner_p', 'runner_s']),
      it('bowsprit', 'part:bowsprit', ['bowsprit']),
    ]
  }
  return <Explorer spec={DOCK} build={build} overview={sideView} done={done}
    hint="Tap the mast, the wires and the sails. Touch a sail and it goes up."
    closing="Mast, wires, sails: that is the rig."
    extra={(world) => <Btn onClick={() => world?.boat.set({ main: 0, jib: 0, staysail: 0, luff: 0 }, { dur: 2.5 })}>Stow the sails</Btn>} />
}

/* UnderWater: the sea turns to glass and the keel and rudder appear. Turn the wheel (or push the tiller): the rudder
   answers, an arrow shows the stern being pushed and a track shows where the bow will go. */
export function UnderWater({ done }) {
  const [x, setX] = useState(0)
  const [r, setR] = useState(0)
  const tiller = has('tiller')
  const api = useRef({})
  const world = useScene((world, s) => {
    world.reset({ ...DOCK, cam: 'far' })
    let arrow = null, path = null, last = 0
    const view = () => { const L = world.boat.dims?.loa || 12.4; return { target: [0, -0.2, -L * (slim(world) ? 0.03 : 0.2)], az: 124, el: 11, r: L * 2.15 * wide(world, 1.2), elMin: -25, fov: 35 } }
    s.ready(() => {
      const b = world.boat, d = b.dims || {}
      world.cam.go(view(), { dur: 2.2 })
      s.later(() => { setX(0.85); world.env.set({ xray: 0.85 }) }, 900)
      s.later(() => {
        const N = RIG_NOTES
        const keel = ['keel', 'centreboard'].find((p) => b.has(p)), rud = ['rudder', 'rudder_s'].find((p) => b.has(p))
        const sp = []
        if (keel) sp.push({ id: 'keel', at: 'part:' + keel, label: N.keel[0], sub: slim(world) ? undefined : N.keel[1], side: 'r' })
        if (rud) sp.push({ id: 'rudder', at: 'part:' + rud, label: N.rudder[0], sub: slim(world) ? undefined : N.rudder[1], side: 'l' })
        world.spots.set(sp)
        if (d.draft && !slim(world)) world.spots.pin('draft', { boat: [0, -d.draft - 0.15, -(d.loa || 12) * 0.03] }, `${d.draft.toFixed(1)} m ${slim(world) ? 'deep' : 'under the surface'}`, { side: 'b' })
      }, 2600)
    })
    // `deg` > 0: the bow will go to starboard (wheel turned to starboard, or tiller pushed to port)
    api.current.rudder = (deg) => {
      world.boat.set({ rudder: deg }, { dur: 0.25 })
      const q = Math.round(deg / 5)
      if (q === last) return
      last = q
      arrow?.remove(); path?.remove(); arrow = path = null
      if (!q) return
      const L = world.boat.dims?.loa || 12.4, sgn = Math.sign(deg), k = Math.abs(deg) / 35
      arrow = world.fx.arrow({ from: [-sgn * 0.35, -0.06 * L, L * 0.455], dir: [-sgn, 0, 0], len: (1 + 2.4 * k) * L / 12.4, color: 0xd0683a, width: 0.22 * Math.max(0.6, L / 12.4), label: slim(world) ? 'stern pushed' : 'the stern is pushed this way', frame: 'boat' })
      const R = L * (2.6 - 1.7 * k), pts = []
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * (0.5 + 0.5 * k); pts.push([sgn * R * (1 - Math.cos(a)), -L * 0.52 - R * Math.sin(a)]) }
      path = world.fx.path(pts, { color: 0x1f63a0, width: 0.3, dashed: true, head: true, label: slim(world) ? undefined : 'so the bow goes here' })
      done?.()
    }
  })
  return (
    <>
      <Hint>Slide the sea away. Then turn the {tiller ? 'tiller' : 'wheel'} and watch the rudder.</Hint>
      <Panel at="br">
        <Slider label="See through the sea" value={x} onChange={(v) => { setX(v); world?.env.set({ xray: v }) }} min={0} max={1} format={(v) => Math.round(v * 100) + '%'} />
        <Slider label={tiller ? 'Tiller' : 'Wheel'} value={r} min={-35} max={35} step={1} left={tiller ? 'push to starboard' : 'to port'} right={tiller ? 'push to port' : 'to starboard'}
          format={(v) => (v === 0 ? 'amidships' : Math.abs(v) + '°')} onChange={(v) => { setR(v); api.current.rudder?.(v) }} />
      </Panel>
    </>
  )
}
