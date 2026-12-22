import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Seg, Readout, Goal } from '../../../world/ui.jsx'
import { useScene, pv, near, useLive, beside, wrap360, kn, grip, sheetGrip } from './_sailing.jsx'

// Lesson `wind` · Wind in the Sails. Open sea, true wind from the north at 12 kn unless the learner moves it.

const SIGNS = {
  mast: 'The arrow at the masthead points into the wind you feel on deck.',
  water: 'Ripples march downwind. Dark patches on the water are gusts on their way.',
  shroud: 'Wool on the shrouds, flags, smoke ashore: anything loose streams away from the wind.',
}

/* FindWind: the learner drags the wind round the compass; streaks, the arrow on the water, the sails, the heel and
   the WINDWARD / LEEWARD tags all follow. Three spots name the signs sailors read the wind from. */
export function FindWind({ done }) {
  const [sign, setSign] = useState(null)
  const [moved, setMoved] = useState(false)
  const arrow = useRef(null), drawWind = useRef(null)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 70, sails: 'up' }, sim: { autoTrim: true, autoHelm: 70 }, cam: near(world, pv({ target: [0, 5, 0], az: 180, el: 33, r: 46 })), followHeading: false })
    world.cam._yaw = 0 // north up: the dial and the picture agree
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 1.1 })
    drawWind.current = () => {
      arrow.current?.remove()
      const f = (world.wind.from * Math.PI) / 180
      arrow.current = world.fx.arrow({ flat: true, from: [Math.sin(f) * 18, -Math.cos(f) * 18], dir: world.wind.from + 180, len: 8, width: 2.2, color: 0x1f63a0, label: 'WIND', rel: 'boat' })
    }
    drawWind.current()
    // the wind arrow is the control: take hold of its tail and walk it round the boat
    const st = world.boat.state
    grip(world, ctx, {
      id: 'wind', kind: 'turn', label: 'Wind', verbs: ['back it', 'veer it'], perTurn: 360, step: 5,
      at: () => { const f = (world.wind.from * Math.PI) / 180; return new THREE.Vector3(st.x + Math.sin(f) * 19, 0.6, st.z - Math.cos(f) * 19) },
      centre: () => new THREE.Vector3(st.x, 0.6, st.z), normal: () => new THREE.Vector3(0, 1, 0),
      value: () => world.wind.from, set: (v) => { world.wind.from = wrap360(v); drawWind.current?.(); setMoved(true) },
    })
    const side = () => (world.sim.out.twa >= 0 ? 1 : -1) // + = wind over starboard
    world.spots.pin('ww', (v) => beside(world, side(), 6.5, 1.2, -3)(v), <span className="w3d-bigtag">Windward</span>, { side: 't' })
    world.spots.pin('lw', (v) => beside(world, -side(), 6.5, 1.2, -3)(v), <span className="w3d-bigtag alt">Leeward</span>, { side: 't' })
    const tap = (id) => () => { setSign(id); world.spots.update(id, { state: 'done' }); world.audio?.play('click') }
    ctx.ready(() => world.spots.set([
      { id: 'mast', at: 'a_masthead', label: 'Masthead indicator', state: 'pulse', onTap: tap('mast') },
      { id: 'water', at: (v) => { const f = (world.wind.from * Math.PI) / 180; return v.set(world.boat.state.x + Math.sin(f) * 15 + 7, 0.3, world.boat.state.z - Math.cos(f) * 15) }, label: 'Ripples', state: 'pulse', onTap: tap('water') },
      { id: 'shroud', at: (v) => { const p = world.boat.anchor('a_shroud_p', v); if (p) p.y += 2.2; return p }, label: 'Wool on the shrouds', side: 'r', state: 'pulse', onTap: tap('shroud') },
    ]))
  })
  const out = useLive((w) => ({ tack: w.sim.out.tack }))
  return (
    <>
      <Goal title="Take the wind by its arrow and bring it round to her other side" hold={1} doneText="Wind over the starboard side now: windward and leeward have swapped, and so has the boom." onDone={done}
        checks={[{ label: 'Wind over the starboard side', ok: moved && out.tack === 'starboard', off: 'Still coming over the port side: drag the WIND arrow round past her bow or stern.' }]} />
      <Panel at="br" className="w3d-sail">
        <div className="w3d-note">
          <div>Wind over the <b>{out.tack === 'port' ? 'port' : 'starboard'}</b> side. The boom is on the other.</div>
          <div style={{ opacity: 0.75, marginTop: '.3rem' }}>{sign ? SIGNS[sign] : 'Tap the glowing points: three ways to see the wind.'}</div>
        </div>
      </Panel>
    </>
  )
}

const WING_TEXT = {
  flap: ['Flapping', 'The air passes straight by. No curve, no lift.'],
  good: ['Pulling', 'Air hugs both sides and speeds up round the outside: lift.'],
  stall: ['Stalled', 'Too tight. The air tears away from the back of the sail. It looks tidy and it is slow.'],
  push: ['Pushed', 'Wind behind: the sail just blocks it, like a parachute. No wing at work here.'],
}

/* SailWing: mainsail only, seen from above with live airflow and force arrows. The learner works the mainsheet
   between flapping and stalled, and can turn downwind to see the sail simply pushed. */
export function SailWing({ done }) {
  const [mode, setMode] = useState('across')
  const [touched, setTouched] = useState(false)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 90, main: 1, jib: 0, mainsheet: 0.15 }, sim: { autoTrim: false, autoHelm: 90, heel: 0 }, cam: near(world, pv({ target: [0.4, 4.5, 1.2], az: 180, el: 80, r: 25 })), followHeading: false })
    world.cam._yaw = 0 // the wind always comes from the top of the picture
    world.boat.moving = true
    ctx.ready(() => { world.boat.airflow(true, { density: 170, levels: [0.3], width: 0.085 }); world.boat.forces(true); world.boat.lineGlow('mainsheet'); sheetGrip(world, ctx, 'main', { onSet: () => setTouched(true) }) })
    world.fx.arrow({ flat: true, from: [0, -24], dir: 180, len: 9, width: 1.8, color: 0x1f63a0, label: 'WIND', rel: 'boat' })
  })
  const o = useLive((w) => {
    const s = w.sim.out, run = Math.abs(s.twa) > 150
    return { speed: kn(s.speed), state: run ? 'push' : s.mainTrim < -0.25 ? 'flap' : s.mainTrim > 0.3 ? 'stall' : 'good' }
  })
  const pull = (v) => world.boat.set({ mainsheet: v }, { dur: 1.2 })
  const turn = (m) => {
    setMode(m)
    world.sim.course = m === 'across' ? 90 : 178
    pull(m === 'behind' ? 0.02 : 0.5)
    world.audio?.play('creak')
  }
  const [name, line] = WING_TEXT[o.state]
  return (
    <>
      <Goal title="Drag the mainsheet until the air hugs both sides of the sail" hold={1.2} doneText="Pulling: the air speeds up round the outside. That is lift." onDone={done}
        checks={[
          { label: 'Not flapping', ok: touched && o.state !== 'flap', off: 'Flapping: the air passes straight by. Pull the sheet in.' },
          { label: 'Not stalled', ok: o.state !== 'stall', off: 'Stalled: too tight, the air tears away behind the sail. Ease the sheet.' },
          { label: 'Wind across her', ok: o.state !== 'push', off: 'Wind behind: the sail is only pushed. Go back across the wind.' },
        ]} />
      <Panel at="br" className="w3d-sail">
        <Seg options={[{ id: 'across', label: 'Across the wind' }, { id: 'behind', label: 'Wind behind' }]} value={mode} onChange={turn} />
        <div className="w3d-row">
          <Readout label="Boat speed" value={o.speed} unit="kn" />
          <div className="w3d-note" style={{ flex: 1, minWidth: '9rem' }}><b>{name}.</b> {line}</div>
        </div>
      </Panel>
    </>
  )
}
