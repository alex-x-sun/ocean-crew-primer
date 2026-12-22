import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useWorld } from '../../../world/Stage3D.jsx'
import { Panel, Btn, Seg, Call, Hint, Goal } from '../../../world/ui.jsx'
import { Rope, sagPath } from '../../../world/rope.js'
import { useTweens, fit, narrow, dispose } from './anchor.jsx'
import { has } from '../../../boats.js'

// Lesson `emergency` · Fire, Flood, Liferaft. The model has no inside, so the deck is ghosted (world.interior) and the
// gear stands in the hull where a typical cruising yacht keeps it. The skipper's safety brief gives the real places.

/** Where the gear is: [x across (-1 port .. 1 starboard), y metres above the waterline, z along (-1 bow .. 1 stern)]. */
const GEAR = {
  stove: ['stove', [-0.52, 0.06, 0.2], 'Galley stove'],
  gas: ['valve', [-0.62, 0.75, 0.3], 'Gas shut-off'],
  blanket: ['blanket', [-0.3, 0.55, 0.13], 'Fire blanket'],
  engine: ['engine', [0, 0.06, 0.4], 'Engine'],
  fuel: ['valve', [0.42, 0.3, 0.5], 'Fuel shut-off'],
  ext1: ['extinguisher', [0.72, 0.06, 0.1], 'Extinguisher'],
  ext2: ['extinguisher', [0.18, 0.06, -0.42], 'Extinguisher'],
  radio: ['radio', [0.8, 0.7, -0.08], 'VHF radio'],
  bag: ['bag', [0.5, 0.06, 0.26], 'Grab bag'],
  sc_heads: ['seacock', [0.5, 0.02, -0.22], 'Seacock: heads'],
  sc_galley: ['seacock', [-0.55, 0.02, 0.06], 'Seacock: galley sink'],
  sc_engine: ['seacock', [-0.3, 0.02, 0.47], 'Seacock: engine cooling'],
  sc_log: ['seacock', [-0.14, 0.02, -0.5], 'Seacock: log'],
  pump: ['pump', [0.5, 0.5, 0.56], 'Bilge pump'],
}
const INBOARD = () => !has('outboard') // a small boat with an outboard has no engine space, and no cooling-water seacock
const COCKS = () => ['sc_heads', 'sc_galley', 'sc_log', ...(INBOARD() ? ['sc_engine'] : [])]
const VIEW = { target: [0, 0.6, 0.8], az: 135, el: 52, r: 17 }

function useBelow(world, spec, build) {
  // reset, wait for the boat, ghost the deck, stand the gear in the hull; `build(place, at)` adds the scene's own things
  useEffect(() => {
    let live = true, cleanup
    world.reset({ ...spec, cam: fit(world, spec.cam, 1) })
    world.boat.ready.then(() => {
      if (!live) return
      const d = world.boat.dims || {}, hx = (d.beam || 4) / 2, hz = (d.loa || 12.4) / 2
      const at = (id) => { const p = GEAR[id][1]; return [p[0] * hx, p[1], p[2] * hz] }
      world.interior.show()
      const place = (ids) => ids.forEach((id) => world.interior.add(GEAR[id][0], at(id), { id }))
      cleanup = build(place, at)
    })
    return () => { live = false; cleanup?.() }
  }, [world])
}
const boatPt = (p) => ({ boat: [p[0], p[1] + 0.55, p[2]] })

/* Fire — below, with the deck ghosted. A flame at the galley or the engine; the fire triangle in the corner. Tap the gear:
   gas or fuel off takes FUEL, the blanket or shut hatches take OXYGEN, the extinguisher at the base takes HEAT. Opening the
   engine cover feeds it. Left alone it grows. */
export function Fire({ done }) {
  const world = useWorld()
  const [where, setWhere] = useState('galley')
  const [tri, setTri] = useState({ heat: true, fuel: true, oxygen: true })
  const [note, setNote] = useState(null)
  const [call, setCall] = useState(null)
  const S = useRef({})

  useBelow(world, { place: 'sea', wind: { from: 0, kn: 8 }, boat: { heading: 60, sails: 'down', heel: 0 }, cam: VIEW }, (place, at) => {
    const s = S.current
    place(['stove', 'gas', 'blanket', 'ext1', 'ext2', 'radio', ...(INBOARD() ? ['engine', 'fuel'] : [])])
    s.at = at
    s.start?.('galley')
    const off = world.onTick((dt) => { if (s.flame && s.flame.size > 0.05 && s.flame.size < 2 && !s.held) s.flame.size += dt * 0.02 })
    return off
  })

  S.current.start = (w) => {
    const s = S.current, I = world.interior
    if (!s.at) return
    s.flame?.object.removeFromParent(); s.flame && (s.flame.size = 0)
    const p = s.at(w === 'galley' ? 'stove' : 'engine')
    s.flame = I.flame([p[0], p[1] + (w === 'galley' ? 0.8 : 0.9), p[2]], 1)
    s.tri = { heat: true, fuel: true, oxygen: true }; s.held = false; s.shout = false
    setTri(s.tri); setNote(null); setCall(null); setWhere(w)
    const kill = (side, text, to) => {
      s.tri = { ...s.tri, [side]: false, out: to === 0 }; setTri(s.tri); setNote(text)
      s.flame.size = to; s.held = true
      if (to === 0) { world.audio?.play('whoosh'); done?.() }
    }
    const spot = (id, label, fn, pulse = true) => ({ id, at: boatPt(s.at(id)), label, state: pulse ? 'pulse' : 'idle', side: s.at(id)[0] < 0 ? 'l' : 'r', onTap: () => { world.spots.update(id, { state: 'done' }); fn() } })
    const common = [
      { id: 'shout', at: 'a_companionway', label: 'Shout “FIRE!”', state: 'pulse', side: 't', onTap: () => { s.shout = true; s.tri = { ...s.tri, shout: true }; setTri(s.tri); setCall('FIRE! FIRE! FIRE!'); setTimeout(() => setCall((c) => (c === 'FIRE! FIRE! FIRE!' ? null : c)), 2800); world.spots.update('shout', { state: 'done' }); setNote('Everyone knows, everyone is on deck in a life jacket. Now: fuel, air, heat.'); world.crew.add({ id: 'c1', at: 'a_seat_s1', pose: 'stand' }); world.crew.add({ id: 'c2', at: 'a_seat_p1', pose: 'stand', color: 0x2f5f8a }) } },
      spot('radio', 'VHF radio', () => setNote('Call for help by every means you have, early. A fire you have put out is an easy call to cancel.'), false),
    ]
    const ext = (id) => spot(id, 'Extinguisher', () => {
      if (s.flame.size < 0.05) return setNote('Kept handy by the companionway and in the forecabin, so there is always one between you and the way out.')
      kill('heat', 'Aimed at the BASE of the fire, sweeping side to side. Spraying the tops of the flames does very little.', s.tri.fuel && w === 'engine' ? 0.35 : 0)
      if (s.flame.size > 0) setNote('Knocked down at the base, but the fuel is still feeding it. Shut the fuel off.')
    })
    if (w === 'galley') world.spots.set([...common,
      spot('gas', 'Gas shut-off', () => { world.interior.get('gas')?.getObjectByName('lever')?.rotation.set(0, Math.PI / 2, 0); world.audio?.play('click'); kill('fuel', 'Gas off at the valve: the burner dies. The pan of fat is still alight.', Math.min(s.flame.size, 0.55)) }),
      spot('blanket', 'Fire blanket', () => kill('oxygen', 'Laid over the pan, hands behind the blanket, and left there. No air, no fire. Never water on burning fat.', 0)),
      ext('ext1'), ext('ext2'),
    ])
    else world.spots.set([...common,
      ({ ...spot('engine', 'Open the engine cover', () => { s.flame.size = Math.min(2.4, s.flame.size * 1.9); s.held = false; world.audio?.play('whoosh'); setNote('Air is what it wants: lifting the cover fed it. Keep the space shut and fight it through the small port.'); world.spots.update('engine', { state: 'idle' }) }, false), side: 'l' }),
      spot('fuel', 'Engine stop & fuel shut-off', () => { world.interior.get('fuel')?.getObjectByName('lever')?.rotation.set(0, Math.PI / 2, 0); world.audio?.play('click'); kill('fuel', 'Engine stopped, fuel shut off: nothing more is being pumped into it.', s.tri.heat ? 0.5 : 0) }),
      { id: 'vents', at: 'a_mast_base', label: 'Shut hatches and vents', state: 'pulse', side: 't', onTap: () => { world.spots.update('vents', { state: 'done' }); kill('oxygen', 'Closed down: it is starved of air and dying back. Keep it shut.', s.tri.fuel ? 0.4 : 0) } },
      ext('ext1'), ext('ext2'),
    ])
  }
  const out = !tri.heat || !tri.fuel || !tri.oxygen
  return (
    <>
      <Goal key={where} title="Fire below: raise the alarm and put it out" doneText="Out. Keep watching it: fires re-light." hold={0.3}
        checks={[{ label: 'Shouted “Fire!”', ok: !!tri.shout, off: 'tell everyone first: tap the companionway to shout' },
          { label: 'Fire out', ok: !!tri.out, off: out ? 'knocked down, not out: take away another side of the triangle' : 'take away its fuel, its air or its heat: tap the gear below' }]} onDone={done} />
      {call && <Call who="You" text={call} tone="alarm" at="tl" />}
      <Panel at="br">
        {INBOARD() && <Seg label="Where" options={[{ id: 'galley', label: 'Galley' }, { id: 'engine', label: 'Engine' }]} value={where} onChange={(v) => S.current.start(v)} />}
        <div style={{ display: 'flex', gap: '.35rem', margin: '.4rem 0' }}>
          {['heat', 'fuel', 'oxygen'].map((k) => <span key={k} className="w3d-lbl" style={{ padding: '.2rem .45rem', border: '1px solid var(--w3d-ink, #1d1b18)', background: tri[k] ? '#f2a81d' : 'transparent', opacity: tri[k] ? 1 : 0.45, textDecoration: tri[k] ? 'none' : 'line-through' }}>{k}</span>)}
        </div>
        <div style={{ maxWidth: '18rem', minHeight: '3.9em' }}>{note || 'A fire needs all three. Tap the gear below decks to take one away.'}</div>
      </Panel>
    </>
  )
}

/* Flood — water rising in the ghosted hull from one failed fitting (a different one each time). Tap the pump to hold it,
   tap seacocks to find the one that is spraying, tap it again to close it (or drive a bung into a hole), then pump her dry. */
export function Flood({ done }) {
  const world = useWorld()
  const [kind, setKind] = useState('seacock')
  const [note, setNote] = useState(null)
  const [level, setLevel] = useState(0.25)
  const [fs, setFs] = useState({})
  const S = useRef({ level: 0.25 })

  useBelow(world, { place: 'sea', wind: { from: 0, kn: 8 }, boat: { heading: 60, sails: 'down', heel: 0 }, cam: { target: [0, 0.3, -0.5], az: 110, el: 48, r: 18 } }, (place, at) => {
    const s = S.current
    place([...COCKS(), 'pump', 'radio'])
    s.at = at
    s.start?.('seacock')
    let shown = 0
    const off = world.onTick((dt) => {
      if (s.leak) s.level = Math.min(1, s.level + dt * 0.022)
      world.interior.water(s.level)
      world.boat.state.pitch = -s.level * 1.6
      if (Math.abs(s.level - shown) > 0.02) { shown = s.level; setLevel(s.level) }
      const h = world.interior.get('pump')?.getObjectByName('lever')
      if (h) h.rotation.z += ((s.stroke > 0 ? 0.7 : -0.2) - h.rotation.z) * 0.3
      s.stroke = Math.max(0, (s.stroke || 0) - dt)
    })
    return off
  })

  S.current.start = (k) => {
    const s = S.current
    if (!s.at) return
    setKind(k); setNote(null); setFs({})
    s.sprayH?.remove(); s.level = 0.25; s.found = false
    const cocks = COCKS()
    s.bad = k === 'seacock' ? cocks[Math.floor(Math.random() * cocks.length)] : 'hole'
    const d = world.boat.dims || {}
    s.hole = [(d.beam || 4) * 0.2, 0.05, -(d.loa || 12) * 0.3]
    const p = k === 'seacock' ? s.at(s.bad) : s.hole
    s.leak = true
    s.sprayH = world.interior.spray([p[0], p[1] + 0.25, p[2]])
    s.sprayH.object.visible = false // nobody has found it yet
    for (const c of cocks) world.interior.get(c)?.getObjectByName('lever')?.rotation.set(0, Math.PI / 2, 0)
    const spots = [
      { id: 'pump', at: boatPt(s.at('pump')), label: 'Pump!', state: 'pulse', side: 'r', onTap: () => {
        s.stroke = 0.35; world.audio?.play('creak', { gain: 0.5 }); s.level = Math.max(0, s.level - 0.07)
        if (!s.leak && s.level <= 0.01) { setNote('Dry. Pump, find it, stop it: in that order, every time. Then keep an eye on that fitting all the way home.'); done?.() }
        else if (s.leak && !s.found) setNote('You are holding your own, no more. Somebody has to find where it is coming in.')
      } },
      ...cocks.map((c) => ({ id: c, at: boatPt(s.at(c)), label: GEAR[c][2], state: 'pulse', side: s.at(c)[0] < 0 ? 'l' : 'r', onTap: () => {
        if (c !== s.bad) { world.spots.update(c, { state: 'done', sub: 'dry' }); setNote('Dry here: not this one. Keep looking.'); return }
        if (!s.found) { s.found = true; setFs((f) => ({ ...f, found: true })); s.sprayH.object.visible = true; world.spots.update(c, { state: 'on', sub: 'the hose has come off: tap to close it' }); setNote('Found it. Close the seacock.'); return }
        if (!s.leak) return
        s.leak = false; setFs((f) => ({ ...f, stopped: true })); s.sprayH.remove(); world.audio?.play('click')
        world.interior.get(c)?.getObjectByName('lever')?.rotation.set(0, 0, 0)
        world.spots.update(c, { state: 'done', sub: 'closed' }); setNote('Lever across the pipe: closed. It has stopped. Now pump her dry.')
      } })),
      { id: 'radio', at: boatPt(s.at('radio')), label: 'VHF radio', state: 'idle', side: 'r', onTap: () => setNote('Raise the alarm early, and get the liferaft ready, while you still have the time.') },
    ]
    if (k === 'hole') spots.push({ id: 'hole', at: { boat: [s.hole[0], 0.7, s.hole[2]] }, label: 'Look forward', state: 'pulse', side: 'l', onTap: () => {
      if (!s.found) { s.found = true; setFs((f) => ({ ...f, found: true })); s.sprayH.object.visible = true; world.spots.update('hole', { label: 'A hole, and no valve', sub: 'tap to drive in a wooden bung', state: 'on' }); setNote('Found it: she has hit something. There is no seacock to close here.'); return }
      if (!s.leak) return
      s.leak = false; setFs((f) => ({ ...f, stopped: true })); s.sprayH.remove(); world.audio?.play('thunk')
      world.interior.add('bung', [s.hole[0], 0.2, s.hole[2]], { id: 'bung', scale: 2.2 })
      world.spots.update('hole', { label: 'Bung driven in', sub: 'a cushion braced against it would do too', state: 'done' }); setNote('Plugged, more or less. Now pump, and keep pumping.')
    } })
    world.spots.set(spots)
  }
  return (
    <>
      <Goal key={kind} title="Water coming in: pump, find it, stop it" doneText="Dry, and the leak is stopped. Watch that fitting all the way home." hold={0.3}
        checks={[{ label: 'Found the leak', ok: !!fs.found, off: 'tap the pump to hold the level, and check each seacock in turn' },
          { label: 'Stopped it', ok: !!fs.stopped, off: kind === 'hole' ? 'no valve here: tap it again to drive in a bung' : 'tap that seacock again to close it' },
          { label: 'Pumped dry', ok: !!fs.stopped && level <= 0.03, off: 'now pump her dry: keep tapping the pump' }]} onDone={done} />
      <Panel at="br">
        <Seg label="What happened" options={[{ id: 'seacock', label: 'A fitting failed' }, { id: 'hole', label: 'Hull holed' }]} value={kind} onChange={(v) => S.current.start(v)} />
        <div style={{ margin: '.45rem 0 .2rem', height: '.5rem', border: '1px solid var(--w3d-ink, #1d1b18)' }}><div style={{ width: Math.round(level * 100) + '%', height: '100%', background: '#2f86ce' }} /></div>
        <div className="w3d-lbl">Water in the bilge</div>
        <div style={{ maxWidth: '18rem', minHeight: '3.9em', marginTop: '.3rem' }}>{note || 'Tap the pump to pump. Tap the seacocks to check them one by one.'}</div>
      </Panel>
    </>
  )
}

/* Liferaft — on the skipper's word only. Tap to get ready (Mayday, grab bag, painter made fast), choose the side to launch,
   pull the painter to inflate it, board, cut the painter last. Launched without its painter it blows away; launched to
   windward it is pinned against the hull. */
function buildRaft() {
  const g = new THREE.Group(); g.name = 'liferaft'
  const or = new THREE.MeshStandardMaterial({ color: 0xf06a1c, roughness: 0.7 }), blk = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.8 })
  const add = (geo, mat, y, rx) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (rx) m.rotation.x = rx; m.castShadow = true; g.add(m); return m }
  add(new THREE.TorusGeometry(1.15, 0.2, 10, 8), blk, 0.12, Math.PI / 2)
  add(new THREE.TorusGeometry(1.15, 0.2, 10, 8), or, 0.46, Math.PI / 2)
  add(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 8), blk, 0.05)
  const canopy = add(new THREE.ConeGeometry(1.32, 1.25, 8, 1, true, 0.6, Math.PI * 2 - 1.2), or, 1.25); canopy.material = or.clone(); canopy.material.side = THREE.DoubleSide
  add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 1.93)
  return g
}
function buildCanister() {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.6, 6, 14), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 }))
  m.rotation.z = Math.PI / 2; m.castShadow = true
  const g = new THREE.Group(); g.add(m)
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 14), new THREE.MeshStandardMaterial({ color: 0xf06a1c })); band.rotation.z = Math.PI / 2; g.add(band)
  return g
}

export function Liferaft({ done }) {
  const world = useWorld()
  const tween = useTweens(world)
  const [call, setCall] = useState({ who: 'Skipper', text: 'Prepare to abandon. Not yet: she is still our best liferaft.' })
  const [note, setNote] = useState(null)
  const [stage, setStage] = useState('ready') // ready → afloat → inflated → boarded → away
  const S = useRef({})

  useEffect(() => {
    let live = true
    const s = S.current
    const made = []
    // wind from the north, she lies beam-on heading east: port is the windward side, starboard the lee
    world.reset({ place: 'sea', wind: { from: 0, kn: 14 }, boat: { heading: 90, sails: 'down', pitch: -2.5, heel: 2 }, cam: fit(world, { target: [0, 1, 1], az: 150, el: 30, r: 26 }, 0.9), follow: false })
    world.fx.windStreaks(true)
    world.fx.arrow({ flat: true, from: [0, -22], dir: 180, len: 9, color: 0x1f63a0, label: 'WIND' })
    world.boat.ready.then(() => {
      if (!live) return
      const b = world.boat
      b.part('liferaft') && (b.part('liferaft').visible = true)
      world.crew.add({ id: 'sk', at: 'a_helm', pose: 'stand', color: 0x2f5f8a })
      world.crew.add({ id: 'c1', at: 'a_seat_s1', pose: 'sit' })
      world.crew.add({ id: 'c2', at: 'a_seat_p1', pose: 'sit', color: 0xe0b020 })
      const can = buildCanister(), raft = buildRaft(); raft.visible = false
      world.scene.add(can, raft); made.push(can, raft); can.visible = false
      const painter = new Rope({ color: 0xf4f1ea, flecks: 0xc8102e, radius: 0.012 }); world.scene.add(painter.mesh); made.push(painter.mesh); painter.mesh.visible = false
      s.pos = new THREE.Vector3(); s.vel = new THREE.Vector3()
      const cleat = new THREE.Vector3(), tmp = new THREE.Vector3()
      Object.assign(s, { can, raft, painter, afloat: false, fast: false, side: null })
      const off = world.onTick((dt, t) => {
        if (s.afloat) {
          const y = world.env.seaHeight(s.pos.x, s.pos.z)
          const o = s.raft.visible ? s.raft : s.can
          // the wind takes it: free, it is gone; on its painter it lies at the end of it; to windward it is held against the hull
          if (!s.fast) s.pos.z += dt * 2.4
          else if (s.side === 'lee') s.pos.z += (s.homeZ - s.pos.z) * dt * 1.2 + Math.sin(t * 1.1) * dt * 0.12
          else if (s.side === 'wind') s.pos.z += (s.hullZ - s.pos.z) * dt * 3 + Math.abs(Math.sin(t * 2.6)) * dt * 0.9
          o.position.set(s.pos.x, y + (s.raft.visible ? 0 : 0.1), s.pos.z)
          o.rotation.z = Math.sin(t * 1.7) * 0.06; o.rotation.x = Math.cos(t * 1.3) * 0.05
        }
        if (s.fast && b.anchor('a_cleat_stern_s', cleat)) {
          const end = s.afloat ? tmp.copy(s.pos).setY(0.35) : b.anchor('a_liferaft', tmp)
          painter.mesh.visible = true; painter.setPath(sagPath(cleat, end, s.afloat ? 0.12 : 0.3, 10))
        } else painter.mesh.visible = false
      })
      made.push({ off })
      const say = (text, who = 'Skipper') => setCall({ who, text })
      const base = () => world.spots.set([
        { id: 'radio', at: 'a_companionway', label: 'Mayday, by every means', state: s.may ? 'done' : 'pulse', side: 't', onTap: () => { s.may = true; setNote('VHF, EPIRB, flares: position, how many aboard, “abandoning to the liferaft”.'); base() } },
        { id: 'bag', at: { boat: [0.5, 1.6, 1.8] }, label: 'Grab bags', state: s.bag ? 'done' : 'pulse', side: 'r', onTap: () => { s.bag = true; setNote('Water, food, flares, handheld radio and GPS, papers, the medical kit and anyone’s own medication. Warm clothes stuffed inside your jacket.'); base() } },
        { id: 'painter', at: 'a_cleat_stern_s', label: s.fast ? 'Painter made fast' : 'Check the painter is made fast', state: s.fast ? 'done' : 'pulse', side: 'b', onTap: () => { s.fast = true; world.audio?.play('click'); setNote('The painter is the raft’s line to the boat, and the cord that fires the gas bottle. It is tied on before anything goes over the side.'); base() } },
        { id: 'lee', at: [0, 0.6, 5.2], label: 'Launch to leeward', sub: 'downwind side', state: 'pulse', side: 'b', onTap: () => launch('lee') },
        { id: 'wind', at: [0, 0.6, -5.4], label: 'Launch to windward', sub: 'upwind side', state: 'pulse', side: 't', onTap: () => launch('wind') },
      ])
      const launch = async (side) => {
        const id = world.scenes
        say('Abandon ship. Launch the liferaft!')
        world.spots.clear()
        b.part('liferaft') && (b.part('liferaft').visible = false)
        b.anchor('a_liferaft', s.pos)
        const from = s.pos.clone(), to = new THREE.Vector3(from.x * 0.6, 0, side === 'lee' ? 4.4 : -4.4)
        can.visible = true; raft.visible = false
        s.side = side; s.homeZ = 6.5; s.hullZ = -(b.dims?.beam || 4) / 2 - 0.9
        s.afloat = false
        await tween(0.9, (k) => { can.position.lerpVectors(from, to, k); can.position.y += Math.sin(k * Math.PI) * 1.6; can.rotation.x = k * 5 })
        if (world.scenes !== id) return
        world.audio?.play('splash'); s.pos.copy(to); s.afloat = true
        setStage('afloat')
        if (!s.fast) {
          setNote('Nobody had made the painter fast. It is blowing away faster than anyone can swim. Painter first.')
          await tween(4)
          if (world.scenes !== id) return
          s.afloat = false; can.visible = false; b.part('liferaft') && (b.part('liferaft').visible = true)
          setStage('ready'); setNote('Back in its cradle. Painter first, then launch.'); say('Prepare to abandon. Painter first.'); base()
          return
        }
        setNote(side === 'lee' ? 'In the boat’s lee the water is quieter and the raft lies off on its painter, clear of the hull.' : 'To windward the raft is blown hard against the hull, and the boat drifts down on top of it. (The windward side is only for when a fire leaves no choice.)')
        const next = [{ id: 'pull', at: () => s.pos.clone().setY(0.9), label: 'Pull the painter', sub: 'a sharp tug at its full length', state: 'pulse', side: 't', onTap: inflate }]
        if (side === 'wind') next.push({ id: 'again', at: 'a_helm', label: 'Haul it back, launch to leeward', state: 'idle', side: 't', onTap: () => { s.afloat = false; can.visible = false; raft.visible = false; setStage('ready'); launch('lee') } })
        world.spots.set(next)
      }
      const inflate = () => {
        world.audio?.play('pop'); can.visible = false; raft.visible = true; raft.scale.setScalar(0.2)
        tween(1.1, (k) => raft.scale.setScalar(0.2 + 0.8 * k))
        setStage('inflated'); setNote('The gas fires and it inflates in seconds, upright, canopy up.')
        world.spots.set([{ id: 'board', at: () => s.pos.clone().setY(1.6), label: 'Board', sub: 'strongest first', state: 'pulse', side: 't', onTap: board },
          ...(s.side === 'wind' ? [{ id: 'again', at: 'a_helm', label: 'Haul it round to leeward', state: 'idle', side: 't', onTap: () => { s.side = 'lee'; s.pos.z = 4.4; setNote('Walked round the stern on its painter, into the lee.') } }] : [])])
      }
      const board = async () => {
        world.spots.clear()
        world.cam.go(fit(world, { frame: 'world', target: [s.pos.x, 0.8, s.pos.z], az: 205, el: 24, r: 12 }, 0.9, false), { dur: 1.6 }) // come in close: who is in the raft matters now
        setStage('boarded'); setNote('The strongest go first, to load the stores and haul the others in. Step across dry if you can: wet people get cold fast.')
        for (const [i, cid] of ['c1', 'c2', 'sk'].entries()) {
          await tween(0.9)
          const f = world.crew.get(cid); f?.remove()
          const fig = world.crew.add({ id: cid + 'r', at: new THREE.Vector3(0, 0, 0), pose: 'sit', color: [0xd9482b, 0xe0b020, 0x2f5f8a][i] })
          if (fig) { raft.add(fig.object); fig.object.position.set(Math.sin(i * 2.1) * 0.55, 0.25, Math.cos(i * 2.1) * 0.55); fig.object.rotation.y = i * 2.1 + Math.PI }
          world.audio?.play('thunk', { gain: 0.5 })
        }
        say('All aboard the raft?')
        world.spots.set([{ id: 'cut', at: () => s.pos.clone().setY(1.2), label: 'Cut the painter', sub: 'last of all', state: 'pulse', side: 't', onTap: () => {
          s.fast = false; world.spots.clear(); setStage('away'); world.audio?.play('click')
          setCall(null); setNote('Clear of the yacht. Seasickness pills for everyone, straight away. And everybody pees: it matters more than it sounds.')
          world.cam.go(fit(world, { target: [0, 1, 10], az: 150, el: 24, r: 40 }, 0.9), { dur: 5 }); done?.()
        } }])
      }
      base()
    })
    return () => { live = false; for (const m of made) { if (m.off) m.off(); else { m.removeFromParent?.(); dispose(m) } } S.current.painter?.dispose?.() }
  }, [world])

  return (
    <>
      <Goal title="Abandon ship, in the right order" doneText="Away in the raft, together, with the grab bags." hold={0.3}
        checks={[{ label: 'Raft over the side', ok: stage !== 'ready', off: 'get ready first (Mayday, grab bags, painter made fast), then launch to leeward' },
          { label: 'Inflated', ok: ['inflated', 'boarded', 'away'].includes(stage), off: 'pull the painter hard, at its full length' },
          { label: 'Everyone aboard', ok: ['boarded', 'away'].includes(stage), off: 'board from the lee side, strongest first' },
          { label: 'Painter cut', ok: stage === 'away', off: 'last of all: cut the painter' }]} onDone={done} />
      {call && <Call who={call.who} text={call.text} at="tl" tone={/Abandon ship/.test(call.text) ? 'alarm' : 'call'} />}
      <Panel at="br">
        <div style={{ maxWidth: '18rem', minHeight: '3.9em' }}>{note || (stage === 'ready' ? 'Get ready first. Tap what has to happen before the raft goes over, then choose the side.' : '')}</div>
      </Panel>
    </>
  )
}
