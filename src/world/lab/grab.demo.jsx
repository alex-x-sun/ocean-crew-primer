import { useEffect, useState } from 'react'
import { useWorld } from '../Stage3D.jsx'
import { Goal, Helm, Panel, Readout } from '../ui.jsx'

// Bench for the hands-on kit: grips (world.grab), <Goal>, <Helm>.   #/lab/grab/sail   #/lab/grab/keelboat
function Bench({ boatId }) {
  const world = useWorld()
  const [o, setO] = useState({ trim: 0, speed: 0, trav: 0, sheet: 0 })
  const [done, setDone] = useState(false)
  useEffect(() => {
    const { boat, sim } = world
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 60, sails: 'up', jibsheet: 0.25, mainsheet: 0.7 }, sim: { autoTrim: false, autoHelm: 60 }, cam: 'cockpit' })
    if (boatId) boat.load(boatId)
    boat.moving = true
    const V = world.camera.position.clone(), A = V.clone(), B = V.clone()
    const side = () => (sim.out.tack === 'port' ? 's' : 'p') // the working sheet is to leeward
    // the genoa sheet: pull it along its own line, from the winch towards the tail
    world.grab.add({
      id: 'genoa-sheet', kind: 'pull', label: 'Genoa sheet', verbs: ['ease', 'pull in'],
      at: (out) => { const w = boat.anchor('winch_primary_' + side(), out); return w ? out.add(V.set(0, 0.25, 0.55).transformDirection(boat.group.matrixWorld).multiplyScalar(0.6)) : false },
      axis: (out) => out.set(0, 0.2, 1).transformDirection(boat.group.matrixWorld),
      travel: 1.4, value: () => boat.state.jibsheet, set: (v) => boat.set({ jibsheet: v }), min: 0, max: 1,
      zone: () => { const t = sim.out.jibTrim, v = boat.state.jibsheet; return Math.abs(t) < 0.25 ? [Math.max(0, v - 0.06), Math.min(1, v + 0.06)] : t < 0 ? [Math.min(0.94, v + 0.08), Math.min(1, v + 0.2)] : [Math.max(0, v - 0.2), Math.max(0.06, v - 0.08)] },
      load: () => Math.min(1, sim.out.aws / 25),
    })
    // the traveller car: slide it along its track
    world.grab.add({
      id: 'traveller', kind: 'slide', label: 'Traveller', verbs: ['to port', 'to starboard'],
      at: (out) => { const p = world.spots.locate('part:traveller_car', out); return p },
      a: (out) => { const p = boat.anchor('mainsheet_deck', out); return p ? p.add(A.set(-0.6, 0, 0).transformDirection(boat.group.matrixWorld).multiplyScalar(0.6)) : false },
      b: (out) => { const p = boat.anchor('mainsheet_deck', out); return p ? p.add(B.set(0.6, 0, 0).transformDirection(boat.group.matrixWorld).multiplyScalar(0.6)) : false },
      value: () => boat.state.traveller, set: (v) => boat.set({ traveller: v }), min: -1, max: 1,
    })
    const id = setInterval(() => setO({ trim: sim.out.jibTrim, speed: sim.out.speed, trav: boat.state.traveller, sheet: boat.state.jibsheet }), 120)
    if (world.still) boat.ready.then(() => world.renderOnce(3))
    return () => clearInterval(id)
  }, [world, boatId])
  const trimmed = Math.abs(o.trim) < 0.25
  return (
    <>
      <Goal title="Trim the genoa until she stops flapping, then put the traveller up to windward"
        checks={[
          { label: 'Genoa drawing', ok: trimmed, off: o.trim < 0 ? 'Still flapping: pull the sheet in.' : 'Sheeted too hard: ease it out.' },
          { label: 'Traveller to windward', ok: o.trav < -0.4, off: 'Slide the traveller car up to the windward side.' },
        ]}
        hold={1} doneText="Trimmed. Feel her go." onDone={() => setDone(true)} />
      <Helm />
      <Panel at="br"><Readout label="Speed" value={o.speed.toFixed(1)} unit="kn" /><Readout label="Sheet" value={o.sheet.toFixed(2)} />{done && <b>onDone fired</b>}</Panel>
    </>
  )
}
export default { sail: () => <Bench />, keelboat: () => <Bench boatId="keelboat" />, ocean: () => <Bench boatId="ocean" /> }
