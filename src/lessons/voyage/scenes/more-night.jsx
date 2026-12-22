/* More to explore, after dark and in fog: your own lights, reading another vessel's lights, and sound signals.
   Nothing here is marked. Turn things and the world shows what the rule means. */
import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Btn, Seg, Hint, Goal } from '../../../world/ui.jsx'
import { useScene, useLive, wrap180, pv, grip } from './_sailing.jsx'

const D2R = Math.PI / 180
const RED = 0xff2a1a, GREEN = 0x22ff66, WHITE = 0xffffff

let glow = null
function lamp(color) {
  if (!glow) {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.85)'); r.addColorStop(0.5, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r; g.fillRect(0, 0, 64, 64)
    glow = new THREE.CanvasTexture(c)
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, depthWrite: false, depthTest: false, transparent: true, fog: false, toneMapped: false }))
}

/** Slide the whole picture sideways on a wide screen so the subject clears the panel. `k` is a fraction of the width; > 0 moves her left. */
function slide(world, ctx, k) {
  const cam = world.camera
  ctx.tick(() => {
    const c = world.renderer.domElement, w = c.width, h = c.height
    if (!w || !h) return
    const dx = innerWidth > 640 ? Math.round(w * k) : 0
    if (cam.view?.enabled && cam.view.fullWidth === w && cam.view.fullHeight === h && cam.view.offsetX === dx) return
    if (dx) cam.setViewOffset(w, h, dx, 0, w, h); else if (cam.view?.enabled) cam.clearViewOffset()
  }, 97)
  ctx.off(() => cam.clearViewOffset())
}

/** A proper dark night: the engine's night is moonlit, so the exposure comes down until lamps are what you see. `level()` → exposure. */
function darkness(world, ctx, level) {
  const r = world.renderer, back = 1.25
  let cur = r.toneMappingExposure
  ctx.tick((dt) => { cur += (level() - cur) * Math.min(1, dt * 2.5); r.toneMappingExposure = cur }, 96)
  ctx.off(() => { r.toneMappingExposure = back })
}

/** The learner's own navigation lights. `mode()` → 'sail' | 'tri' | 'motor' | 'anchor'. Each lamp shows only inside its arc,
 *  judged from where the camera is. Returns { seen(), rel() }. */
function ownLights(world, ctx, mode) {
  const b = world.boat, grp = new THREE.Group(); grp.name = 'own-lights'
  world.scene.add(grp)
  ctx.off(() => { grp.removeFromParent(); grp.traverse((o) => o.material?.dispose?.()) })
  const side = (r) => r >= -112.5 && r <= 112.5
  const defs = [
    { name: 'red', color: RED, a: 'a_light_port', fb: (d) => [-d.beam * 0.12, d.freeboard + 0.7, -d.loa * 0.47], arc: (r) => r <= 1.5 && r >= -112.5, on: ['sail', 'motor'] },
    { name: 'green', color: GREEN, a: 'a_light_stbd', fb: (d) => [d.beam * 0.12, d.freeboard + 0.7, -d.loa * 0.47], arc: (r) => r >= -1.5 && r <= 112.5, on: ['sail', 'motor'] },
    { name: 'stern', color: WHITE, a: 'a_light_stern', fb: (d) => [0, d.freeboard + 0.8, d.loa * 0.49], arc: (r) => Math.abs(r) >= 112.5, on: ['sail', 'motor'] },
    { name: 'steaming', color: WHITE, a: 'a_light_steaming', fb: (d) => [0, (d.mast || d.loa * 1.3) * 0.6, -d.loa * 0.12], arc: side, on: ['motor'], k: 1.15 },
    { name: 'anchor', color: WHITE, a: 'a_light_masthead', fb: (d) => [0, (d.mast || d.loa * 1.4) + 1, -d.loa * 0.1], arc: () => true, on: ['anchor'], k: 1.2 },
    { name: 'tri-red', color: RED, a: 'a_light_masthead', arc: (r) => r <= 1.5 && r >= -112.5, on: ['tri'], k: 1.15 },
    { name: 'tri-green', color: GREEN, a: 'a_light_masthead', arc: (r) => r >= -1.5 && r <= 112.5, on: ['tri'], k: 1.15 },
    { name: 'tri-white', color: WHITE, a: 'a_light_masthead', arc: (r) => Math.abs(r) >= 112.5, on: ['tri'], k: 1.15 },
  ]
  for (const d of defs) { d.s = lamp(d.color); d.s.visible = false; grp.add(d.s) }
  const v = new THREE.Vector3()
  let rel = 0, seen = []
  ctx.tick(() => {
    if (!b.part?.('hull')) return
    const cam = world.camera.position, p = b.group.position, m = mode(), dims = b.dims || { loa: 12, beam: 4, freeboard: 1.2 }
    rel = wrap180(Math.atan2(cam.x - p.x, -(cam.z - p.z)) / D2R - b.state.heading)
    const out = []
    for (const d of defs) {
      const src = defs.find((x) => x.a === d.a && x.fb) || d
      const at = b.anchor(d.a, v) || (src.fb ? b.group.localToWorld(v.set(...src.fb(dims))) : null)
      const show = !!at && d.on.includes(m) && d.arc(rel)
      d.s.visible = show
      if (!show) continue
      d.s.position.copy(at)
      d.s.scale.setScalar(THREE.MathUtils.clamp(cam.distanceTo(at) * 0.075, 0.9, 8) * (d.k || 1))
      out.push(d.name)
    }
    seen = out
  }, 60)
  return { seen: () => seen, rel: () => rel }
}

const OWN = {
  sail: ['Sailing', 'Red to port, green to starboard, white astern. No white light forward: that is how others know you are under sail.'],
  tri: ['Tricolour', 'A yacht under 20 m may show the same three colours from one lantern at the masthead. Seen further, and one bulb instead of three. Never together with the deck-level set.'],
  motor: ['Motoring', 'Engine on, even with sails up: add the white steaming light on the mast, shining ahead. You are now a power vessel to everyone else.'],
  anchor: ['Anchored', 'One white light that shows all round. No red, no green: you are not going anywhere.'],
}
const ownSay = (seen, rel) => {
  const has = (n) => seen.some((s) => s === n || s === 'tri-' + n)
  if (seen.includes('anchor')) return 'From anywhere: one steady white light.'
  const r = has('red'), g = has('green'), w = has('stern') || has('white')
  const mast = seen.includes('steaming') ? ', with the white steaming light above' : ''
  if (r && g) return 'Dead ahead of her you see red and green together' + mast + '.'
  if (r) return 'You are on her port side: you see her red' + mast + '.'
  if (g) return 'You are on her starboard side: you see her green' + mast + '.'
  if (w) return 'You are astern of her: only the white stern light. Red and green are both hidden.'
  return Math.abs(rel) > 112 ? 'Astern.' : 'Come round a little.'
}

/* OwnLights: your own boat at night, seen from outside. Walk round her: each light shows only in its arc. */
export function OwnLights({ done }) {
  const [mode, setMode] = useState('sail')
  const ref = useRef(mode); ref.current = mode
  const api = useRef(null), turned = useRef(0)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', time: 'night', wind: { from: 270, kn: 9 }, boat: { heading: 0, sails: 'up' }, cam: pv({ target: [0, 8.5, 0], az: 215, el: 7, r: 52 }, 0.12, 1.25), orbit: true })
    api.current = ownLights(world, ctx, () => ref.current)
    darkness(world, ctx, () => 0.3)
    slide(world, ctx, 0.13)
    ctx.ready(() => {
      // the three arcs, drawn faintly on the water round her
      const o = { radius: 15, inner: 7.5, opacity: 0.3, rel: 'boat' }
      world.fx.sector({ ...o, from: 0, to: 112.5, color: 0x22c55e })
      world.fx.sector({ ...o, from: 247.5, to: 360, color: 0xef4444 })
      world.fx.sector({ ...o, from: 112.5, to: 247.5, color: 0xf5f1e6 })
    })
    let last = null
    ctx.tick(() => { const r = api.current.rel(); if (last != null) turned.current += Math.abs(wrap180(r - last)); last = r; if (turned.current > 200) { turned.current = -1e9; done?.() } })
  })
  const live = useLive(() => ({ say: api.current ? ownSay(api.current.seen(), api.current.rel()) : '' }), 5)
  const pick = (m) => {
    setMode(m); world.audio?.play('click')
    world.boat.set(m === 'sail' || m === 'tri' ? { sails: 'up', engine: false } : { sails: 'down', engine: m === 'motor' }, { dur: 1.2 })
  }
  return (
    <>
      <Hint>Drag to walk round her in the dark. Watch which lights you can see from each side.</Hint>
      <Panel at="br" className="w3d-fade" style={{ maxWidth: 'min(26rem, 94vw)' }}>
        <Seg label="She is" value={mode} onChange={pick} options={Object.keys(OWN).map((id) => ({ id, label: OWN[id][0] }))} />
        <div className="w3d-name"><div className="w3d-name-t">{live.say}</div><div className="w3d-name-s">{OWN[mode][1]}</div></div>
      </Panel>
    </>
  )
}

const KINDS = {
  ship: { label: 'Ship', kind: 'ship', d: 430, opts: {}, note: 'Two white masthead lights, the after one higher: a power vessel over 50 m.' },
  motor: { label: 'Motor', kind: 'motor', d: 70, opts: { loa: 11 }, note: 'One white masthead light above the sidelights: a power vessel under 50 m. A yacht motoring looks like this too.' },
  sail: { label: 'Yacht', kind: 'yacht', d: 75, opts: { lights: 'tricolour' }, note: 'Colours only, in one lantern at the masthead, and no white light ahead: a yacht under sail.' },
  fishing: { label: 'Fishing', kind: 'fishing', d: 85, opts: {}, note: 'Red over white, fishing at night: gear out, but not a trawl. Keep well clear of her stern.' },
  trawl: { label: 'Trawler', kind: 'fishing', d: 85, opts: { trawling: true }, note: 'Green over white, trawling at night: a net dragging astern. Never pass close behind.' },
}
const readSay = (seen) => {
  const r = seen.includes('red'), g = seen.includes('green'), m = seen.includes('masthead'), m2 = seen.includes('masthead2')
  if (r && g) return ['Red and green together', 'She is pointing straight at you. Head on: each turns to starboard.']
  if (r) return ['Red', 'Her port side. She is crossing ahead of you from right to left' + (m2 ? ', and the lower masthead light leads the way.' : '.')]
  if (g) return ['Green', 'Her starboard side. She is crossing ahead of you from left to right' + (m2 ? ', and the lower masthead light leads the way.' : '.')]
  if (seen.includes('stern')) return ['Only white', 'Her stern light and nothing else: you are behind her, in the overtaking sector. If you are catching up, you keep clear.']
  return [m ? 'White' : '', '']
}

/* ReadLights: another vessel ahead in the dark. Turn her and read what her lights say; lift the dark to check. */
export function ReadLights({ done }) {
  const [kind, setKind] = useState('ship')
  const [hdg, setHdg] = useState(232)
  const [lit, setLit] = useState(false)
  const h = useRef(null), seenSet = useRef(new Set())
  const BRG = 24 // she lies this far off your starboard bow
  const spot = (K) => [K.d * Math.sin(BRG * D2R), -K.d * Math.cos(BRG * D2R)]
  const view = (K) => {
    // the eye stays put, just off your own quarter, so her aspect is the one you would see from the cockpit; only the aim shifts to clear the panel
    const [x, z] = spot(K), sb = Math.sin(BRG * D2R), cb = Math.cos(BRG * D2R), off = innerWidth > 640 ? K.d * 0.07 : 0
    const px = -1.2, pz = 15.5, tx = x + cb * off, tz = z + sb * off
    return pv({ target: [tx, 4.6, tz], az: Math.atan2(px - tx, -(pz - tz)) / D2R, el: 0, r: Math.hypot(px - tx, pz - tz), fov: K.d > 200 ? 22 : 30 }, 0.05, 1.05)
  }
  const mk = (world, k, heading) => {
    h.current?.remove()
    const K = KINDS[k], [x, z] = spot(K)
    h.current = world.props.add(K.kind, { x, z, heading, speed: 0, lights: true, ...K.opts })
    world.cam.go(view(K), { dur: 1.2 })
  }
  const litRef = useRef(false)
  const hdgRef = useRef(232), kindRef = useRef('ship'), turnRef = useRef(null)
  const [asp, setAsp] = useState({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', time: 'night', wind: { from: 250, kn: 7 }, boat: { heading: 0, sails: 'down', engine: true }, cam: view(KINDS.ship), orbit: false })
    ownLights(world, ctx, () => 'motor')
    darkness(world, ctx, () => (litRef.current ? 1.25 : 0.13))
    ctx.ready(() => mk(world, 'ship', 232))
    // take her by the bow and swing her round: the grip rides ahead of her stem
    const R = () => (KINDS[kindRef.current].d > 200 ? 46 : 12)
    grip(world, ctx, { id: 'her-heading', kind: 'turn', near: 5000, gauge: false,
      centre: (o) => { const [x, z] = spot(KINDS[kindRef.current]); return (o || new THREE.Vector3()).set(x, 4, z) },
      normal: () => new THREE.Vector3(0, 1, 0),
      at: (o) => { const [x, z] = spot(KINDS[kindRef.current]), a = hdgRef.current * D2R; return (o || new THREE.Vector3()).set(x + Math.sin(a) * R(), 4, z - Math.cos(a) * R()) },
      value: () => hdgRef.current / 360, set: (v) => turnRef.current?.(((Math.round(v * 360) % 360) + 360) % 360),
      label: 'Her bow', verbs: ['turn her to port', 'turn her to starboard'], sound: 'click' })
    ctx.off(() => { h.current = null })
  })
  const live = useLive(() => {
    const s = h.current?.seen?.() || []
    const [t, n] = readSay(s)
    if (t) seenSet.current.add(t)
    return { t, n }
  }, 5)
  const turn = (v) => {
    setHdg(v); hdgRef.current = v; h.current?.set({ heading: v })
    const [x, z] = spot(KINDS[kindRef.current]), a = wrap180(Math.atan2(-x, z) / D2R - v) // where we lie, seen from her: 0 = dead ahead of her
    const k = Math.abs(a) < 12 ? 'ahead' : Math.abs(a) > 140 ? 'astern' : a > 25 && a < 110 ? 'green' : a < -25 && a > -110 ? 'red' : null
    if (k) setAsp((s) => (s[k] ? s : { ...s, [k]: true }))
  }
  turnRef.current = turn
  const pick = (k) => { setKind(k); kindRef.current = k; world.audio?.play('click'); mk(world, k, hdg) }
  const dark = () => { const n = !lit; setLit(n); litRef.current = n }
  return (
    <>
      <Goal title="Swing her round by the bow and read her lights from every side" hold={0.6} doneText="Red, green, both, or only white: her lights tell you which way she is going." onDone={done}
        checks={[
          { label: 'Coming at you', ok: !!asp.ahead, off: 'Drag her bow round until she points straight at you: red and green together.' },
          { label: 'Her red side', ok: !!asp.red, off: 'Turn her until you see only her port (red) light.' },
          { label: 'Her green side', ok: !!asp.green, off: 'Turn her until you see only her starboard (green) light.' },
          { label: 'Going away', ok: !!asp.astern, off: 'Turn her stern to you: one white light.' },
        ]} />
      <Panel at="br" className="w3d-fade" style={{ maxWidth: 'min(27rem, 94vw)' }}>
        <Seg label="Out there" value={kind} onChange={pick} options={Object.keys(KINDS).map((id) => ({ id, label: KINDS[id].label }))} />
        <div className="w3d-name"><div className="w3d-name-t">{live.t || '…'}</div><div className="w3d-name-s">{live.n} {KINDS[kind].note}</div></div>
        <Btn on={lit} onClick={dark}>{lit ? 'Back to night' : 'Lift the dark'}</Btn>
      </Panel>
    </>
  )
}

const SIG = [
  { id: 's1', blasts: 's', label: '1 short', means: 'I am turning to starboard.', act: (h) => h.set({ heading: h.state.heading + 42 }, { dur: 7 }) },
  { id: 's2', blasts: 'ss', label: '2 short', means: 'I am turning to port.', act: (h) => h.set({ heading: h.state.heading - 42 }, { dur: 7 }) },
  { id: 's3', blasts: 'sss', label: '3 short', means: 'My engines are going astern.', act: (h) => h.set({ speed: -7 }, { dur: 6 }) },
  { id: 's5', blasts: 'sssss', label: '5 short', means: 'I do not understand what you are doing. Or: you are not doing enough to keep clear.', act: null },
  { id: 'l1', blasts: 'l', label: '1 long', means: 'Here I am: coming to a blind bend, or leaving a berth.', act: null },
]
const FOG = [
  { id: 'f1', blasts: 'l', label: '1 long', means: 'A power vessel making way. Every two minutes.', act: null },
  { id: 'f2', blasts: 'll', label: '2 long', means: 'A power vessel stopped, not moving through the water. Every two minutes.', act: (h) => h.set({ speed: 0 }, { dur: 4 }) },
  { id: 'f3', blasts: 'lss', label: '1 long, 2 short', means: 'A vessel that cannot easily get out of your way: sailing, fishing, towing. That is your signal under sail.', act: null, own: true },
]
const Dots = ({ blasts }) => <span className="w3d-blasts" aria-hidden="true" style={{ display: 'inline-flex', gap: 3, alignItems: 'center', marginRight: 6 }}>{[...blasts].map((c, i) => <i key={i} style={{ display: 'inline-block', height: 6, width: c === 'l' ? 22 : 7, borderRadius: 3, background: 'currentColor' }} />)}</span>

/* Signals: a ship ahead. Ask for a signal: she sounds it, then does what it says. Fog hides her and the horn is all you have. */
export function Signals({ done }) {
  const [fog, setFog] = useState(false)
  const [cur, setCur] = useState(null)
  const [busy, setBusy] = useState(false)
  const st = useRef({ fog: false, h: null, heard: new Set(), run: 0, k: 0 })
  const START = { x: 70, z: -430, heading: 187, speed: 9 }
  const api = useRef({})
  const world = useScene((world, ctx) => {
    const brg = Math.atan2(START.x, -START.z) / D2R, dist = Math.hypot(START.x, START.z)
    world.reset({ place: 'sea', time: 'day', wind: { from: 80, kn: 8 }, boat: { heading: 0, sails: 'up' },
      cam: pv({ target: [START.x + 30, 5.5, START.z], az: 180 + brg - Math.atan(9 / dist) / D2R, el: 0, r: dist + 17, fov: 20 }, 0.05, 1.1), orbit: false })
    const S = st.current
    ctx.ready(() => { S.h = world.props.add('ship', { ...START }) })
    // fog: a veil a few boat lengths off. Your own boat stays; everything beyond is a shadow at best
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ color: 0xe6e2d8, transparent: true, opacity: 0, depthWrite: false, fog: false }))
    veil.renderOrder = 50; veil.visible = false
    world.scene.add(veil)
    ctx.off(() => { veil.removeFromParent(); veil.geometry.dispose(); veil.material.dispose() })
    const fwd = new THREE.Vector3()
    ctx.tick((dt) => {
      S.k += ((S.fog ? 1 : 0) - S.k) * Math.min(1, dt * 1.4)
      veil.visible = S.k > 0.01
      if (veil.visible) {
        const c = world.camera
        veil.position.copy(c.position).addScaledVector(c.getWorldDirection(fwd), 48); veil.quaternion.copy(c.quaternion)
        veil.material.opacity = S.k * 0.93
      }
      if (S.h && S.h.state.z > -300 && S.h.state.speed > 0 && !S.run) S.h.set({ ...START }) // she never arrives: start the approach again
    }, 95)
    api.current.sound = (sig) => {
      const h = S.h; if (!h) return
      const run = ++S.run
      setBusy(true); setCur(sig)
      h.set({ ...START, z: START.z + 20 })
      let t = 300
      for (const c of sig.blasts) { ctx.later(t, () => run === S.run && world.audio?.horn(c === 'l' ? 'long' : 'short')); t += c === 'l' ? 5400 : 1500 }
      const finish = () => { if (run !== S.run) return; S.run = 0; setBusy(false); h.set({ ...START }); S.heard.add(sig.id); if (S.heard.size >= 3) done?.() }
      // she acts once the last blast has died away, and the approach starts again only when she has finished
      ctx.later(t, () => { if (run === S.run) Promise.resolve(sig.act?.(h)).then(() => ctx.later(sig.act ? 1800 : 2200, finish)) })
    }
    ctx.off(() => { S.h = null; S.run = 0 })
  })
  const flip = (v) => { const on = v === 'fog'; setFog(on); st.current.fog = on; setCur(null) }
  const list = fog ? FOG : SIG
  return (
    <>
      <Hint>{fog ? 'In fog you hear a vessel long before you see her. Ask what each signal means.' : 'Pick a signal. The ship sounds it, then does what it says.'}</Hint>
      <Panel at="br" className="w3d-fade">
        <Seg value={fog ? 'fog' : 'clear'} onChange={flip} options={[{ id: 'clear', label: 'In sight' }, { id: 'fog', label: 'In fog' }]} />
        <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', maxWidth: '19rem' }}>
          {list.map((s) => <Btn key={s.id} on={cur?.id === s.id} disabled={busy} onClick={() => api.current.sound?.(s)}><Dots blasts={s.blasts} />{s.label}</Btn>)}
        </div>
        <div className="w3d-name"><div className="w3d-name-t">{cur ? <><Dots blasts={cur.blasts} />{cur.label}</> : 'Short is one second. Long is four to six.'}</div>
          <div className="w3d-name-s">{cur ? cur.means : fog ? 'Fog signals say what a vessel is, not what she is about to do.' : 'These are only for vessels in sight of each other, and only power vessels turn on them.'}</div></div>
      </Panel>
    </>
  )
}
