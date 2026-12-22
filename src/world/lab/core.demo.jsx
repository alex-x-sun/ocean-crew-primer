import { useEffect, useState } from 'react'
import * as THREE from 'three'
import Stage3D, { useWorld } from '../Stage3D.jsx'
import { Panel, Slider, Btn, Seg, Call, Readout, Hint } from '../ui.jsx'

// Bench scenes for the world itself: every place, time of day, camera view, hotspots, drawn effects and controls.
// Until the real boat is there, a plain stand-in hull marks where it floats.
function standIn(world) {
  if (world.boat) return () => {}
  const g = new THREE.Group()
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 8.6, 6, 16), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.35 }))
  hull.rotation.x = Math.PI / 2; hull.scale.y = 1; hull.scale.x = 1; hull.position.y = 0.1; hull.scale.set(1, 1, 0.55)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 17, 10), new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 0.7, roughness: 0.35 }))
  mast.position.set(0, 9.4, -1.2)
  g.add(hull, mast)
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true })
  world.scene.add(g)
  const off = world.onTick((dt, t) => { g.position.y = world.env.seaHeight(0, 0, t) * 0.6 })
  return () => { off(); g.removeFromParent() }
}

const scene = (spec, Extra) => function Scene() {
  const world = useWorld()
  const [ready, setReady] = useState(false)
  // a parent's effect runs after its children's: the extras mount only once the scene has been reset
  useEffect(() => {
    world.reset(spec)
    setReady(true)
    return standIn(world)
  }, [world])
  return Extra && ready ? <Extra world={world} /> : null
}

function SpotsDemo({ world }) {
  const [found, setFound] = useState({})
  const [sel, setSel] = useState(null)
  useEffect(() => {
    const names = [['mast', 'Mast', 'Holds the sails up.'], ['boom', 'Boom', 'Swings across: keep your head down.'], ['wheel', 'Wheel'], ['keel', 'Keel'], ['pulpit', 'Pulpit']]
    world.spots.set([
      ...names.map(([id, label, sub]) => ({ id, at: 'part:' + id, label, sub: sel === id ? sub : undefined, state: sel === id ? 'on' : found[id] ? 'done' : 'pulse', onTap: () => { setSel(id); setFound((f) => ({ ...f, [id]: 1 })) } })),
      { id: 'top', at: [0, 17.5, -1.2], label: 'Masthead', state: 'idle', side: 't' },
      { id: 'ghost', at: { boat: [3, 1, 4] }, label: 'Ghost', state: 'ghost' },
    ])
    world.spots.highlight(sel ? [sel] : ['boom', 'forestay'])
    world.spots.pin('note', [0, 0.3, -9], 'pinned note')
    world.spots.onPart((name) => setSel(name))
  }, [world, found, sel])
  return <><Hint>Tap a part of the boat</Hint><Panel at="bl">selected: <b>{sel || 'none'}</b> · found {Object.keys(found).length}</Panel></>
}

function FxDemo({ world }) {
  const [from, setFrom] = useState(40)
  useEffect(() => { world.wind.from = from }, [from])
  useEffect(() => {
    const fx = world.fx
    fx.windStreaks(true)
    fx.sector({ from: -40, to: 40, radius: 26, color: 0xc8102e, label: 'No-go zone', rel: 'boat' })
    fx.sector({ from: 40, to: 80, radius: 26, inner: 20, color: 0x2f86ce, opacity: 0.35, label: 'Close-hauled' })
    fx.ring({ at: [0, 0], radius: 30, dashed: true })
    fx.path([[14, 26], [10, 12], [14, 0], [8, -12], [16, -24]], { dashed: true, head: true, color: 0xd0683a, label: 'your track' })
    fx.arrow({ flat: true, from: [-18, -22], dir: 180, len: 10, color: 0x1d1b18, label: 'Wind' })
    fx.arrow({ from: [0, 6, 0], dir: [1, 0.15, -0.3], len: 4, color: 0x00857c, label: 'Lift' })
    fx.arrow({ from: [0, 6, 0], to: [0.6, 6, 2.4], color: 0xc8102e, label: 'Drag', width: 0.09 })
  }, [world])
  return <Panel at="br"><Slider label="Wind from" value={from} onChange={setFrom} min={0} max={359} step={1} unit="°" /></Panel>
}

function UiDemo({ world }) {
  const [v, setV] = useState(0.4), [seg, setSeg] = useState('full'), [call, setCall] = useState(0)
  const calls = [['Skipper', 'Ready about?', 'call'], ['Crew', 'Ready!', 'reply'], ['Helm', 'Helm’s a-lee!', 'call'], ['Everyone', 'MAN OVERBOARD!', 'alarm']]
  return (
    <>
      <Call who={calls[call][0]} text={calls[call][1]} tone={calls[call][2]} />
      <Hint at="tl">Drag to look around</Hint>
      <Panel at="br" title="Trim the jib">
        <Slider label="Jib sheet" value={v} onChange={setV} left="eased" right="hard in" format={(x) => Math.round(x * 100)} unit="%" />
        <Seg label="Sail area" options={[{ id: 'full', label: 'Full' }, { id: 'r1', label: '1 reef' }, { id: 'r2', label: '2 reefs' }]} value={seg} onChange={setSeg} />
        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
          <Btn onClick={() => setCall((call + 1) % calls.length)}>Next call</Btn><Btn on>Grind</Btn><Btn tone="pop">Release</Btn><Btn tone="alarm">MOB</Btn>
        </div>
      </Panel>
      <Panel at="bl"><div style={{ display: 'flex', gap: '1.2rem' }}><Readout label="Speed" value="6.4" unit="kn" tone="good" /><Readout label="Heel" value="18" unit="°" /><Readout label="Wind" value="45" unit="° P" /></div></Panel>
    </>
  )
}

// The bench: something small on the paper, catching a soft shadow.
function StudioDemo({ world }) {
  useEffect(() => {
    const g = new THREE.Group()
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.16, 32), new THREE.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.95, roughness: 0.25 }))
    drum.position.y = 0.1
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.03, 32), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5 }))
    base.position.y = 0.015
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.035, 32), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.4 }))
    top.position.y = 0.195
    g.add(drum, base, top); g.traverse((o) => { o.castShadow = true; o.receiveShadow = true })
    world.scene.add(g)
    world.spots.set([{ id: 'd', at: [0, 0.12, 0.085], label: 'Drum', sub: 'Rope goes on clockwise', state: 'pulse' }])
    return () => g.removeFromParent()
  }, [world])
  return <Hint>Studio: a bench for close-ups</Hint>
}

function CamDemo({ world }) {
  const views = ['hero', 'side', 'top', 'stern', 'bow', 'cockpit', 'mast', 'foredeck', 'helm', 'under', 'far']
  const [v, setV] = useState('hero')
  return <Panel at="bc"><div style={{ display: 'flex', gap: '.35rem', flexWrap: 'wrap', maxWidth: '34rem' }}>{views.map((n) => <Btn key={n} on={n === v} onClick={() => { setV(n); world.env.set({ xray: n === 'under' ? 0.8 : 0 }); world.cam.go(n) }}>{n}</Btn>)}</div></Panel>
}

// Two steps of a pretend lesson inside the real lesson stage markup, to prove the canvas survives the change.
function StepA() { const w = useWorld(); useEffect(() => { w.reset({ place: 'dock', cam: 'hero' }) }, [w]); return <Hint>Step 1: at the dock</Hint> }
function StepB() { const w = useWorld(); useEffect(() => { w.reset({ place: 'dock', cam: 'hero' }); w.cam.go('cockpit', { dur: 1.6 }); w.spots.set([{ id: 'w', at: 'part:wheel', label: 'Wheel', state: 'pulse' }]) }, [w]); return <Hint>Step 2: the cockpit</Hint> }
function Steps() {
  const [i, setI] = useState(0)
  const S = [StepA, StepB][i]
  return (<><S key={i} /><Panel at="br"><Btn on onClick={() => setI(1 - i)}>{i ? '← Back' : 'Next step →'}</Btn></Panel></>)
}

const cams = Object.fromEntries(['hero', 'side', 'top', 'stern', 'bow', 'cockpit', 'mast', 'foredeck', 'helm', 'under', 'far'].map((c) => ['cam-' + c, scene({ place: 'sea', wind: { from: 300, kn: 14 }, boat: { heading: 20 }, cam: c, xray: c === 'under' ? 0.8 : 0 })]))
export default {
  sea: scene({ place: 'sea', wind: { from: 310, kn: 14 } }),
  dock: scene({ place: 'dock' }),
  'dock-top': scene({ place: 'dock', cam: 'top' }),
  'dock-stern': scene({ place: 'dock', cam: 'stern' }),
  bay: scene({ place: 'bay', wind: { from: 200, kn: 6 } }),
  'bay-far': scene({ place: 'bay', cam: 'far' }),
  studio: scene({ place: 'studio' }, StudioDemo),
  dusk: scene({ place: 'sea', time: 'dusk' }),
  night: scene({ place: 'sea', time: 'night' }),
  'night-dock': scene({ place: 'dock', time: 'night' }),
  under: scene({ place: 'sea', xray: 0.85, cam: 'under' }),
  xray: scene({ place: 'sea', xray: 1, cam: 'side' }),
  ...cams,
  cams: scene({ place: 'sea', wind: { from: 300, kn: 12 } }, CamDemo),
  spots: scene({ place: 'sea', cam: 'hero' }, SpotsDemo),
  fx: scene({ place: 'sea', cam: { az: 150, el: 40, r: 60, target: [0, 2, 0] }, wind: { from: 40, kn: 14 } }, FxDemo),
  ui: scene({ place: 'sea' }, UiDemo),
  steps: Steps,
}
