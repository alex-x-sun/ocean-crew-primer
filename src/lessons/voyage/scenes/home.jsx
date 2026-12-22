import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useWorld } from '../../../world/Stage3D.jsx'
import { Panel, Btn, Seg, Hint, Goal } from '../../../world/ui.jsx'
import { Rope, sagPath } from '../../../world/rope.js'
import { bt, is } from '../../../boats.js'
import { useTweens, fit, narrow, dispose } from './anchor.jsx'

// Lesson `home` · Back Alongside. Evening light; the pontoon is on her port side, as it was this morning.

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const FENDERS = ['a_fender_p1', 'a_fender_p2', 'a_fender_p3', 'a_fender_p4']
// the four lines: boat cleat → pontoon cleat (dock:0 is the forward one), and what each one stops
const LINES = [
  { id: 'bow', name: 'Bow line', from: 'a_cleat_bow_p', to: 'dock:0', stops: 'holds the bow in' },
  { id: 'stern', name: 'Stern line', from: 'a_cleat_stern_p', to: 'dock:3', stops: 'holds the stern in' },
  { id: 'bspring', name: 'Bow spring', from: 'a_cleat_bow_p', to: 'dock:2', stops: 'stops her surging forward' },
  { id: 'sspring', name: 'Stern spring', from: 'a_cleat_stern_p', to: 'dock:1', stops: 'stops her surging back' },
]

const clamp01 = (x) => Math.max(0, Math.min(1, x))

/* ComeAlongside — rig her off the berth (tap the rail to hang fenders, tap the cleats to make the lines ready), bring her in,
   then run the four lines by tapping where each goes. She never stops moving: a wash rolls through and the breeze blows off the
   pontoon, so a missing line shows in how she lies (bow or stern swinging out, surging fore and aft) until it is on. */
export function ComeAlongside({ done }) {
  const world = useWorld()
  const tween = useTweens(world)
  const [phase, setPhase] = useState('rig') // rig → coming → lines → fast
  const [n, setN] = useState({ fenders: 0, ready: 0, lines: 0 })
  const [note, setNote] = useState(null)
  const [thump, setThump] = useState(0)
  const S = useRef({ fenders: new Set(), ready: {}, lines: {}, off: 9 })

  useEffect(() => {
    let live = true
    const s = S.current
    world.reset({ place: 'dock', time: 'dusk', wind: { from: 250, kn: 7 }, boat: { heading: 0, x: s.off, sails: 'down', engine: true }, cam: fit(world, { target: [2.5, 6, 0], az: 248, el: 44, r: 38, frame: 'world' }, 0.85, 'r'), follow: false })
    const count = () => setN({ fenders: s.fenders.size, ready: Object.keys(s.ready).length, lines: Object.keys(s.lines).length })
    world.boat.ready.then(() => {
      if (!live) return
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0x2f5f8a })
      s.mate = world.crew.add({ id: 'mate', at: 'a_sidedeck_p', pose: 'stand', look: 270 })
      world.spots.set([
        ...FENDERS.map((a, i) => ({ id: a, at: a, label: i === 1 ? 'Hang a fender' : '', state: 'pulse', side: 'l', onTap: () => {
          if (s.fenders.has(a)) return
          s.fenders.add(a); world.props.add('fender', { at: a, id: a }); world.audio?.play('thunk')
          world.spots.update(a, { state: 'done', label: '' }); count()
        } })),
        ...['bow', 'stern'].map((w) => ({ id: 'rdy' + w, at: 'a_cleat_' + w + '_p', label: (w === 'bow' ? 'Bow' : 'Stern') + ' line: make ready', state: 'pulse', side: 't', onTap: () => {
          if (s.ready[w]) return
          // made fast on its cleat and led outside the guard wires, ready to be passed ashore
          s.ready[w] = world.props.add('mooringLine', { from: 'a_cleat_' + w + '_p', to: w === 'bow' ? 'a_fender_p4' : 'a_fender_p1', slack: 0.35 })
          world.audio?.play('click'); world.spots.update('rdy' + w, { state: 'done', label: (w === 'bow' ? 'Bow' : 'Stern') + ' line ready' }); count()
        } })),
      ])
      // take hold of her and bring her in sideways to the pontoon: as slowly as you like, never faster than you would care to hit it
      const st = world.boat.state
      world.grab?.add({ id: 'bring', kind: 'slide', at: (o) => o.set(st.x + 1.2, 3.4, st.z - 2.5), a: (o) => o.set(s.off, 1.4, 0), b: (o) => o.set(0.9, 1.4, 0), min: 0, max: 1, label: 'Bring her in', verbs: ['off', 'alongside'],
        value: () => clamp01((s.off - st.x) / (s.off - 0.9)), enabled: () => (s.phase || 'rig') === 'rig' && !s.landing,
        set: (v) => { const now = performance.now(), x = s.off - v * (s.off - 0.9), dt = Math.max(0.016, (now - (s.t0 || now - 16)) / 1000)
          s.vx = 0.7 * (s.vx || 0) + 0.3 * Math.abs(x - st.x) / dt; s.t0 = now; st.x = x
          if (v >= 0.985 && !s.landing) { s.landing = true; S.current.land?.(s.vx) } },
        onStart: () => { s.vx = 0; s.t0 = 0 },
        zone: () => [0.9, 1] })
    })
    // she is never quite still: a wash, the breeze off the pontoon, and whatever lines there are to hold her
    const off = world.onTick((dt, t) => {
      const st = world.boat.state, L = s.lines
      if (s.phase !== 'lines' && s.phase !== 'fast') return
      const springs = (L.bspring ? 1 : 0) + (L.sspring ? 1 : 0)
      const surge = (L.bow || L.stern ? 0.75 : 1.5) * (1 - 0.46 * springs)
      const yawTo = (L.bow ? 0 : 7) - (L.stern ? 0 : 7), outTo = L.bow || L.stern ? (L.bow && L.stern ? 0 : 0.5) : 2.4
      s.yaw = (s.yaw || 0) + (yawTo - (s.yaw || 0)) * Math.min(1, dt * 0.8)
      s.out = (s.out ?? 0) + (outTo - (s.out ?? 0)) * Math.min(1, dt * 0.6)
      st.z = Math.sin(t * 0.9) * surge + Math.sin(t * 0.37) * surge * 0.4
      st.x = s.out + 0.04 * Math.sin(t * 1.3)
      st.heading = s.yaw + Math.sin(t * 0.5) * 0.4
    }, -1)
    s.count = count
    return () => { live = false; off() }
  }, [world])

  const bringIn = S.current.land = async (vx = 0) => {
    const s = S.current, id = world.scenes
    // the speed of the hand, metres a second sideways. Yanked in (the whole way in under about three seconds) she hits the pontoon and bounces off: nothing is broken, bring her in again
    if (vx > 3.2) {
      world.audio?.play('thunk'); world.fx.flash?.(V(0.2, 1, 0), 'off')
      await world.boat.set({ x: 0.3, heel: 3 }, { dur: 0.25 })
      if (world.scenes !== id) return
      setThump((k) => k + 1)
      setNote('Too fast: she thumped the pontoon and bounced off. Bring her in again, slower than you think: you should be able to step off, not jump.')
      await world.boat.set({ x: 4.2, heel: 0 }, { dur: 1.4 })
      s.vx = 0; s.landing = false
      return
    }
    setPhase('coming'); s.phase = 'coming'; setNote(null)
    world.spots.clear(); world.grab?.clear?.()
    const fastIn = false
    world.cam.go(fit(world, { target: [-1.6, 0.5, 0], az: 250, el: 46, r: 30, frame: 'world' }, 0.85, 'r'), { dur: 2.5 })
    await world.boat.set({ x: 0.9 }, { dur: 0.4 })
    if (world.scenes !== id) return
    if (fastIn) { world.audio?.play('thunk'); await world.boat.set({ x: 0.3, heel: 2.5 }, { dur: 0.3 }); world.boat.set({ heel: 0 }, { dur: 0.8 }); setNote('That was a thump: she came in at walking pace. Next time, slower than you think: you should be able to step off, not jump.') }
    const bare = FENDERS.filter((a) => !s.fenders.has(a))
    if (bare.length) {
      world.audio?.play('creak')
      await world.boat.set({ x: 0.2, heel: 1.5 }, { dur: 0.6 })
      setNote((x0) => (x0 ? x0 + ' ' : '') + (bare.length === 4 ? 'Gelcoat on pontoon: that sound is paint. Fenders go out before she comes in.' : `She touched where there was no fender. ${4 - bare.length} out of 4 is not quite enough.`))
      for (const a of bare) { s.fenders.add(a); world.props.add('fender', { at: a, id: a }) }
      world.boat.set({ heel: 0 }, { dur: 0.8 })
    } else { world.audio?.play('thunk'); await world.boat.set({ x: 0.05 }, { dur: 0.8 }) }
    if (world.scenes !== id) return
    if (!s.ready.bow || !s.ready.stern) setNote((x) => (x ? x + ' ' : '') + 'No lines were ready, so somebody is scrambling for them now, with the boat already drifting.')
    for (const k in s.ready) s.ready[k].remove()
    s.ready = {}
    // the mate steps ashore from the shrouds: steps, never jumps
    s.mate?.remove()
    const e = world.env.dock
    world.crew.add({ id: 'ashore', at: V((e?.edgeX ?? -2.6) - 1.1, e?.deckY ?? 0.55, -1), pose: 'tail', look: 90 })
    s.out = 0.05; s.yaw = 0
    setPhase('lines'); s.phase = 'lines'
    const ends = { bow: 'dock:0', stern: 'dock:3', bspring: 'dock:2', sspring: 'dock:1' }
    world.spots.set(LINES.map((l) => ({ id: l.id, at: () => world.env.dockCleats?.[+ends[l.id].slice(5)] || V(0, 0, 0), label: l.name, state: 'pulse', side: 'l', onTap: () => {
      if (s.lines[l.id]) return
      const h = world.props.add('mooringLine', { from: l.from, to: l.to, slack: 0.05 })
      s.lines[l.id] = h; h.rope?.glow(true); setTimeout(() => h.rope?.glow(false), 2200)
      world.audio?.play('click')
      world.spots.update(l.id, { state: 'done', sub: l.stops })
      s.count()
      const k = Object.keys(s.lines).length
      setNote(k < 4 ? `${l.name}: ${l.stops}. Made off with an O-X-O.` : null)
      if (k === 4) { setPhase('fast'); s.phase = 'fast'; world.cam.go(fit(world, { target: [-0.5, 1.5, 0], az: 215, el: 24, r: 34, frame: 'world' }, 0.85, 'r'), { dur: 3 }); done?.() }
    } })))
  }

  return (
    <>
      <Goal title="Bring her alongside and make her fast" doneText="Made fast: bow, stern, two springs. Engine off."
        checks={[{ label: 'Four fenders out', ok: n.fenders >= 4, off: phase === 'rig' ? `tap the rail to hang fenders (${n.fenders} of 4)` : 'they went out late this time' },
          { label: 'Lines ready', ok: n.ready >= 2 || phase !== 'rig', off: `tap the bow and stern cleats to make the lines ready (${n.ready} of 2)` },
          { label: 'Alongside', ok: phase === 'lines' || phase === 'fast', off: thump ? 'too fast: she thumped and bounced off. Drag her in again, slower' : 'drag her in to the pontoon, slowly' },
          { label: 'Four lines on', ok: n.lines >= 4, off: `step ashore, then tap the pontoon cleats to run the lines (${n.lines} of 4)` }]} onDone={done} />
      <Panel at="br">
        {phase === 'rig' && <>
          <div>Fenders out: <b>{n.fenders} of 4</b> · Lines ready: <b>{n.ready} of 2</b></div>
        </>}
        {phase === 'lines' && <div>Lines on: <b>{n.lines} of 4</b>. Watch how she lies as each one goes on.</div>}
        {phase === 'fast' && <div style={{ maxWidth: '18rem' }}><b>Engine off.</b> Bow line, stern line, two springs, four fenders: every time. More lines in heavy weather.</div>}
        {note && <div style={{ maxWidth: '18rem', marginTop: '.3rem' }}>{note}</div>}
      </Panel>
    </>
  )
}

/* SternTo — the Mediterranean moor. She is backed into a gap on a stone quay between two neighbours. Tap to hang fenders both
   sides and across the stern; tap a stern cleat and then a quay ring to run each stern line (pick the far ring and they cross);
   choose what holds the bow off; then a hand on the stern lines: too slack and a gust sets her on the quay, too tight and there
   is nowhere to step. */
function buildQuay(zEdge) {
  const g = new THREE.Group(); g.name = 'quay'
  const stone = new THREE.MeshStandardMaterial({ color: 0xcdbfa6, roughness: 0.95 }), cap = new THREE.MeshStandardMaterial({ color: 0xe4d9c4, roughness: 0.9 })
  const wall = new THREE.Mesh(new THREE.BoxGeometry(90, 3.2, 14), stone); wall.position.set(0, -0.5, zEdge + 7); wall.receiveShadow = true; g.add(wall)
  const top = new THREE.Mesh(new THREE.BoxGeometry(90, 0.14, 1.1), cap); top.position.set(0, 1.14, zEdge + 0.55); top.receiveShadow = true; g.add(top)
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.6 })
  const rings = []
  for (let i = -6; i <= 6; i++) {
    const x = i * 2.75 + 1.375
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.36, 12), iron); b.position.set(x, 1.36, zEdge + 0.5); b.castShadow = true; g.add(b)
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), iron); h.position.set(x, 1.56, zEdge + 0.5); g.add(h)
    rings.push(V(x, 1.42, zEdge + 0.5))
  }
  // a few lamps and houses to make it a harbour front
  const warm = new THREE.MeshStandardMaterial({ color: 0xf0e2c8, roughness: 1 }), roof = new THREE.MeshStandardMaterial({ color: 0xb8623f, roughness: 1 })
  for (let i = -3; i <= 3; i++) {
    const w = 9 + (i * 37 % 5), hh = 5 + ((i * 53 + 7) % 4)
    const house = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 6), warm); house.position.set(i * 12.5, 1.1 + hh / 2, zEdge + 10.5); house.castShadow = true; g.add(house)
    const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, 2.2, 4), roof); r.rotation.y = Math.PI / 4; r.scale.z = 0.62; r.position.set(i * 12.5, 1.1 + hh + 1.1, zEdge + 10.5); g.add(r)
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 8), iron); lamp.position.set(i * 12.5 + 6, 2.7, zEdge + 2.6); g.add(lamp)
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); glow.position.set(i * 12.5 + 6, 4.35, zEdge + 2.6); g.add(glow)
  }
  return { g, rings }
}

export function SternTo({ done }) {
  const world = useWorld()
  const tween = useTweens(world)
  const [bow, setBow] = useState('lazy')
  const [tension, setTension] = useState(0.2)
  const [st, setSt] = useState({ fenders: 0, lines: 0, crossed: false })
  const [pick, setPick] = useState(null)
  const [note, setNote] = useState(null)
  const S = useRef({ lines: {}, fend: {}, tension: 0.2 })

  useEffect(() => {
    let live = true
    const s = S.current
    world.reset({ place: 'sea', time: 'dusk', wind: { from: 0, kn: 5 }, boat: { heading: 0, z: -24, sails: 'down', engine: true }, cam: fit(world, { target: [narrow() ? 0 : 3.5, 1, 0.5], az: 194, el: 50, r: 31, fov: 40, frame: 'world', elMin: 20, elMax: 75 }, 0.85), follow: false })
    const loa = world.boat.dims?.loa || 12.4
    s.zq = loa / 2 + 1.3 // the quay edge when she lies at z = 0 with the working gap
    const { g, rings } = buildQuay(s.zq)
    world.scene.add(g)
    s.rings = rings
    const B = (world.boat.dims?.beam || 4) + 1.5
    const LOOK = { '-3': [0xf4f1ea, 0x8a2f2a], '-2': [0x1f3a5c, 0xc9b78f], '-1': [0xf4f1ea, 0x2f5f4a], 1: [0xe9e2d2, 0x1f3a5c], 2: [0x7a2a2a, 0xd8cfb8], 3: [0xf4f1ea, 0x1f3a5c] }
    for (const k of [-3, -2, -1, 1, 2, 3]) {
      const l = loa * (k % 2 ? 0.95 : 0.86), x = k * B, z = s.zq - 1.0 - l / 2
      const nb = world.props.add('yacht', { x, z, heading: 0, sails: false, moored: true, heel: 0, speed: 0, loa: l, hull: LOOK[k][0], cover: LOOK[k][1] })
      if (nb.object) nb.object.scale.x = 0.6 // the far-off yacht is drawn beamy to read at a distance; alongside she has to match ours
      for (const sx of [-1, 1]) world.props.add('mooringLine', { from: V(x + sx * l * 0.13, 1.05 * l / 11, z + l / 2 - 0.2), to: rings.reduce((a, r) => (Math.abs(r.x - x - sx * 1.4) < Math.abs(a.x - x - sx * 1.4) ? r : a)), slack: 0.06 })
    }
    const ringFor = (side) => rings.reduce((a, r) => (Math.abs(r.x - side * 1.7) < Math.abs(a.x - side * 1.7) ? r : a))
    s.ring = { p: ringFor(-1), s: ringFor(1) }
    const refresh = () => {
      const L = s.lines
      const crossed = (L.p && L.p.ring === 's') || (L.s && L.s.ring === 'p')
      setSt({ fenders: Object.keys(s.fend).length, lines: Object.keys(L).length, crossed })
    }
    const spots = () => {
      const list = []
      for (const [id, label, anchors] of [['fp', 'Fenders, port', ['a_fender_p1', 'a_fender_p2', 'a_fender_p3']], ['fs', 'Fenders, starboard', ['a_fender_s1', 'a_fender_s2', 'a_fender_s3']]]) {
        list.push({ id, at: anchors[1], label, state: s.fend[id] ? 'done' : 'pulse', side: id === 'fp' ? 'l' : 'r', onTap: () => { if (s.fend[id]) return; s.fend[id] = anchors.map((a) => world.props.add('fender', { at: a })); world.audio?.play('thunk'); spots(); refresh() } })
      }
      list.push({ id: 'fa', at: 'a_stern', label: 'Fender across the stern', state: s.fend.fa ? 'done' : 'pulse', side: 'b', onTap: () => {
        if (s.fend.fa) return
        const f = world.props.add('fender', { at: 'a_stern', drop: 0.35 }); f.object.rotation.z = Math.PI / 2; f.object.position.y += 0.2; f.object.position.z += 0.25
        s.fend.fa = [f]; world.audio?.play('thunk'); spots(); refresh()
      } })
      for (const side of ['p', 's']) {
        list.push({ id: 'c' + side, at: 'a_cleat_stern_' + side, label: s.sel === side ? 'From this cleat…' : s.lines[side] ? 'Stern line' : 'Stern line from here', state: s.sel === side ? 'on' : s.lines[side] ? 'done' : 'pulse', side: side === 'p' ? 'l' : 'r', onTap: () => {
          if (s.lines[side]) { s.lines[side].h.remove(); delete s.lines[side] }
          s.sel = side; setPick(side); setNote(null); spots(); refresh()
        } })
      }
      if (s.sel) for (const r of ['p', 's']) list.push({ id: 'r' + r, at: s.ring[r], label: 'To this bollard', state: 'pulse', side: 't', onTap: () => {
        const side = s.sel
        const h = world.props.add('mooringLine', { from: 'a_cleat_stern_' + side, to: s.ring[r], slack: 0.05, radius: 0.04, color: 0xf4f1ea, flecks: 0xd0683a })
        s.lines[side] = { h, ring: r }; s.sel = null; setPick(null); world.audio?.play('click')
        setNote(r !== side ? 'That one leads across her stern. Straight back, one each side, so they do not cross.' : null)
        spots(); refresh()
      } })
      world.spots.set(list)
    }
    s.spots = spots
    // she backs in on arrival
    world.boat.ready.then(async () => {
      if (!live) return
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0x2f5f8a, look: 180 })
      await world.boat.set({ z: 0 }, { dur: 6 })
      if (!live) return
      s.in = true
      s.setBow('lazy')
      spots()
      // the stern lines: haul on them and she comes back to the quay; ease them and she lies off to her bow line
      world.grab?.add({ id: 'sternlines', kind: 'pull', at: (o) => (world.boat.anchor('a_stern', o) || o.set(0, 1.2, world.boat.state.z + loa / 2)).setY(o.y + 0.5), axis: (o) => o.set(0, 0, 1), travel: 2.6, min: 0, max: 1,
        value: () => s.tension, set: (v) => S.current.onTension?.(v), label: 'Stern lines', verbs: ['ease', 'haul in'], zone: () => [0.5, 0.9], enabled: () => !!(s.lines.p && s.lines.s) })
    })
    // the stern lines' tension sets the gap; gusts work her against whatever slack there is
    const off = world.onTick((dt, t) => {
      if (!s.in) return
      const k = s.tension, held = s.lines.p && s.lines.s
      const gap = 0.12 + (1 - k) * 2.6 // metres between the swim platform and the quay if she lay to her bow line
      const gust = Math.max(0, Math.sin(t * 0.55)) ** 3 // from ahead, pushing her back at the quay
      const back = held ? Math.min(gap - 0.02, k > 0.92 ? gap : gust * (1 - k) * (1 - k) * 5) : gust * 0.5
      const z = (1.3 - gap) + back + (held ? 0 : -1.2)
      world.boat.state.z += (z - world.boat.state.z) * Math.min(1, dt * 3)
      const touching = held && gap - back < 0.06
      if (touching && !s.touch) { world.audio?.play(k > 0.9 ? 'creak' : 'thunk'); s.setNote(k > 0.9 ? 'Hauled right in: the stern is grinding on the quay, and there is no gap left to step across safely.' : 'Too slack: the gust set her stern onto the quay.') }
      s.touch = touching
      for (const side of ['p', 's']) s.lines[side]?.h.set({ slack: 0.02 + (1 - k) * 0.12 * (1 - gust) })
    }, -1)
    return () => { live = false; off(); world.scene.remove(g); dispose(g) }
  }, [world])

  S.current.setNote = setNote
  S.current.setBow = (v) => {
    const s = S.current
    setBow(v)
    s.bowLine?.remove(); s.bowRope?.dispose?.(); if (s.bowRope) world.scene.remove(s.bowRope.mesh); s.bowRope = null; s.bowLine = null
    s.offBow?.(); s.offBow = null
    if (v === 'anchor') s.bowLine = world.props.add('anchor', { depth: 5, scope: 5, ax: 0, az: -32, seabed: false })
    else {
      // the lazy line: from the quay along the bottom and up to the bow cleat
      const r = new Rope({ color: 0x3d4a3a, radius: 0.04 }); world.scene.add(r.mesh); s.bowRope = r
      const a = new THREE.Vector3()
      s.offBow = world.onTick(() => { if (world.boat.anchor('a_cleat_bow_s', a)) r.setPath([...sagPath(a, V(a.x + 0.6, -4.2, a.z - 9), 0.06, 8), V(a.x + 1.5, -5, a.z - 14)]) })
    }
  }
  const onTension = S.current.onTension = (v) => { S.current.tension = v; setTension(v); setNote(null) }
  useEffect(() => () => { const s = S.current; s.offBow?.(); if (s.bowRope) { world.scene.remove(s.bowRope.mesh); s.bowRope.dispose() } }, [world])

  return (
    <>
      <Goal title="Stern-to: fenders out, two stern lines, close but not touching" doneText="Lying a short step off the quay, and held there."
        checks={[{ label: 'Fenders: both sides and astern', ok: st.fenders >= 3, off: `tap the glowing rails and the stern to hang fenders (${st.fenders} of 3)` },
          { label: 'Two stern lines, straight back', ok: st.lines >= 2 && !st.crossed, off: pick ? 'now tap the bollard on the quay it should go to' : st.crossed ? 'they cross: tap a cleat and lead it again' : 'tap a stern cleat, then its bollard' },
          { label: 'A step off the quay', ok: st.lines >= 2 && tension >= 0.5 && tension <= 0.9, off: st.lines < 2 ? 'then set the gap with the stern lines grip' : tension < 0.5 ? 'too slack: a gust sets her back on the quay. Haul in' : 'bar tight: she grinds on the quay. Ease a little' }]}
        onDone={done} />
      <Panel at="br">
        <Seg label="Holding the bow off" options={[{ id: 'lazy', label: 'Mooring line' }, { id: 'anchor', label: 'Own anchor' }]} value={bow} onChange={(v) => S.current.setBow(v)} />
        <div style={{ maxWidth: '18rem', minHeight: '2.6em' }}>{note || (st.crossed ? 'The stern lines are crossed. Tap a cleat to lead it again.' : bow === 'lazy' ? 'A line from the sea bed, picked up at the quay and walked forward to the bow.' : 'Her own anchor, let go well out as she backed in.')}</div>
      </Panel>
    </>
  )
}

/* PutToBed — the day's last scene. The deck is as a tired crew leaves it; tap each loose thing and it is squared away (sheet
   tails coil and hang, the handle goes to its pocket, the halyard is tied off the mast). When the deck is clear the camera
   draws back over the harbour at dusk. */
function messy(c, r, seed) {
  const pts = []
  let a = seed
  for (let i = 0; i < 26; i++) { a = (a * 9301 + 49297) % 233280; const u = a / 233280; a = (a * 9301 + 49297) % 233280; const v = a / 233280; pts.push(V(c.x + (u - 0.5) * r * 2, c.y + 0.02 + (i % 3) * 0.012, c.z + (v - 0.5) * r * 2.4)) }
  return pts
}
function coil(top, n = 26) {
  // a hanging coil: flat loops about 0.5 m long below `top`, finished with a few turns round its neck
  const pts = []
  for (let i = 0; i < n - 6; i++) { const t = (i / (n - 6)) * Math.PI * 2 * 4; pts.push(V(top.x + Math.sin(t) * 0.09 + (i % 2) * 0.006, top.y - 0.3 + Math.cos(t) * 0.24, top.z + i * 0.004)) }
  for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2 * 2; pts.push(V(top.x + Math.sin(t) * 0.05, top.y - 0.1 + i * 0.012, top.z + 0.07 + Math.cos(t) * 0.05)) }
  return pts
}

export function PutToBed({ done }) {
  const world = useWorld()
  const tween = useTweens(world)
  const [left, setLeft] = useState(null)
  const [last, setLast] = useState(null)

  useEffect(() => {
    let live = true
    const made = []
    world.reset({ place: 'dock', time: 'dusk', wind: { from: 320, kn: 5 }, boat: { heading: 0, sails: 'down' }, cam: fit(world, { target: [0, 1.6, 2.5], az: 150, el: 30, r: 13 }, 0.85) })
    for (const l of LINES) world.props.add('mooringLine', { from: l.from, to: l.to, slack: 0.05 })
    for (const a of FENDERS) world.props.add('fender', { at: a })
    world.boat.ready.then(() => {
      if (!live) return
      const b = world.boat, f = b.inner || b.group
      const loc = (name, dx = 0, dy = 0, dz = 0) => { const p = b.local(name); return p ? V(p.x + dx, p.y + dy, p.z + dz) : V(dx, 1.2 + dy, dz) }
      const jobs = []
      const rope = (id, label, where, hang, color, flecks, seed, said) => {
        const r = new Rope({ color, flecks, radius: 0.007 }); f.add(r.mesh); made.push(r)
        const from = messy(where, 0.3, seed), to = coil(hang)
        r.setPath(from)
        jobs.push({ id, label, at: () => f.localToWorld(where.clone()), said, run: () => tween(1.3, (k) => r.setPath(from.map((p, i) => p.clone().lerp(to[i], k)))) })
      }
      const sole = b.dims?.cockpitSoleY ?? 0.62
      const helm = loc('a_helm')
      rope('ms', 'Mainsheet tail', V(0, sole, helm.z - 1.9), loc('a_winch_halyard_s', 0.1, -0.25, 0.55), 0xf4f1ea, 0x1f63a0, 7, 'Mainsheet coiled and hung.')
      rope('jp', `${bt('headsailSheet')}, port`, loc('a_seat_p1', -0.1, 0.02, 0.4), loc('a_winch_primary_p', -0.42, 0.25, 0.1), 0xf4f1ea, 0xc8102e, 23, 'Sheet coiled, hung on the rail, clear of the sole.')
      rope('js', `${bt('headsailSheet')}, starboard`, loc('a_seat_s1', 0.1, 0.02, 0.5), loc('a_winch_primary_s', 0.42, 0.25, 0.1), 0xf4f1ea, 0x2f8a43, 41, 'Sheet coiled and hung.')
      // a winch handle left in the winch
      const handle = b.part('winch_handle')
      if (handle) {
        const home = { p: handle.position.clone(), q: handle.quaternion.clone(), parent: handle.parent }
        const top = loc('a_winch_primary_s', 0, 0.02, 0)
        f.attach(handle); handle.position.copy(top); handle.rotation.set(0, 0.6, 0)
        made.push({ dispose: () => { home.parent.add(handle); handle.position.copy(home.p); handle.quaternion.copy(home.q) }, mesh: null })
        jobs.push({ id: 'wh', label: 'Winch handle', at: () => f.localToWorld(top.clone().setY(top.y + 0.15)), said: 'Handle back in its pocket. Left in a winch it is a shin-breaker, and the first thing to go overboard.', run: async () => {
          const from = handle.position.clone(), to = home.parent.worldToLocal(f.localToWorld(from.clone())) && f.worldToLocal(home.parent.localToWorld(home.p.clone()))
          await tween(0.9, (k) => { handle.position.lerpVectors(from, to, k); handle.position.y += Math.sin(k * Math.PI) * 0.35 })
          world.audio?.play('thunk')
        } })
      }
      // a halyard left slapping the mast
      const hal = new Rope({ color: 0xf4f1ea, flecks: 0x1d1b18, radius: 0.006 }); f.add(hal.mesh); made.push(hal)
      const m0 = loc('a_mast_base', 0.12, 0.3, 0.02), m1 = loc('a_mast_base', 0.12, 9, 0.05), sh = loc('a_shroud_s', -0.05, 1.3, 0)
      let tied = 0, slap = 0
      const offHal = world.onTick((dt, t) => {
        const w = (1 - tied) * 0.09 * Math.sin(t * 7.3)
        hal.setPath([m0, V(m0.x + 0.05 + w + tied * (sh.x - m0.x) * 0.9, (m0.y + m1.y) * 0.32, m0.z + tied * (sh.z - m0.z) * 0.9), V(m0.x + w * 0.6 + tied * 0.25, (m0.y + m1.y) * 0.6, m0.z), m1])
        slap += dt
        if (!tied && slap > 0.86) { slap = 0; world.audio?.play('click', { gain: 0.5 }) }
      })
      made.push({ dispose: offHal, mesh: null })
      jobs.push({ id: 'hal', label: 'Slapping halyard', at: () => f.localToWorld(V(m0.x, m0.y + 2.2, m0.z)), said: 'Halyard tied off to the shroud, away from the mast. The whole marina will sleep better.', run: () => tween(1, (k) => { tied = k }) })
      const todo = new Set(jobs.map((j) => j.id))
      setLeft(todo.size)
      world.spots.set(jobs.map((j) => ({ id: j.id, at: j.at, label: j.label, state: 'pulse', onTap: async () => {
        if (!todo.has(j.id)) return
        todo.delete(j.id); world.spots.update(j.id, { state: 'done' }); world.audio?.play('whoosh', { gain: 0.4 })
        setLast(j.said); setLeft(todo.size)
        await j.run()
        if (!todo.size && live) {
          done?.()
          world.spots.clear()
          world.cam.go(fit(world, { target: [narrow() ? 0 : 5, 3.5, 0], az: 205, el: 13, r: 44 }, 0.85), { dur: 7 })
        }
      } })))
    })
    return () => { live = false; for (const m of made) { if (m.mesh) m.mesh.removeFromParent(); m.dispose?.() } }
  }, [world])

  const goTo = (h) => () => { location.hash = h }
  return (
    <>
      {left > 0 && <Hint at={narrow() ? 'tc' : 'bc'}>Tap anything left lying about and put it away.</Hint>}
      <Panel at="br">
        {left > 0 && <div><b>{left}</b> thing{left === 1 ? '' : 's'} still adrift.</div>}
        {last && left > 0 && <div style={{ maxWidth: '18rem', marginTop: '.25rem' }}>{last}</div>}
        {left === 0 && <div style={{ maxWidth: '19rem' }}>
          <div className="w3d-panel-title">All squared away.</div>
          <p style={{ margin: '.3rem 0 .45rem' }}>Lines doubled, sheets hung, nothing loose. {is('small') ? 'She' : 'The kettle is on below, and she'} is ready for whoever sails her next.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.25rem .3rem', margin: '0 0 .5rem' }} aria-label="Today">
            {['Cast off', 'Sails up', 'First tack', 'A reef in', 'Ship sighted', 'Anchor down', 'Home'].map((m) => <span key={m} style={{ font: '600 .58rem/1 var(--mono, ui-monospace, monospace)', letterSpacing: '.08em', textTransform: 'uppercase', padding: '.28rem .4rem', border: '1px solid currentColor', borderRadius: 2, opacity: 0.72 }}>{m}</span>)}
          </div>
          <p style={{ margin: '0 0 .55rem', fontStyle: 'italic' }}>You left the dock as a passenger this morning. You came back as crew. That was a good day.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem' }}>
            <Btn onClick={goTo('#/l/rope.coil/1')}>Coil a rope properly</Btn>
            <Btn onClick={goTo('#/l/knot.intro/1')}>Learn the knots</Btn>
            <Btn onClick={goTo('#/l/brief/1')}>More to explore</Btn>
          </div>
        </div>}
      </Panel>
    </>
  )
}
