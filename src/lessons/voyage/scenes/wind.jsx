import { useEffect, useRef, useState } from 'react'
import { Panel, Slider, Seg, Readout, Hint } from '../../../world/ui.jsx'
import { useScene, pv, near, useLive, beside, wrap360, kn } from './_sailing.jsx'

// Lesson `wind` · Wind in the Sails. Open sea, true wind from the north at 12 kn unless the learner moves it.

const SIGNS = {
  mast: 'The arrow at the masthead points into the wind you feel on deck.',
  water: 'Ripples march downwind. Dark patches on the water are gusts on their way.',
  shroud: 'Wool on the shrouds, flags, smoke ashore: anything loose streams away from the wind.',
}

/** A compass to drag the wind round: north is up, the little boat shows our heading. */
function WindDial({ value, heading, onChange }) {
  const box = useRef()
  const at = (e) => {
    const r = box.current.getBoundingClientRect()
    onChange(wrap360(Math.round((Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI / 5) * 5))
  }
  return (
    <label className="w3d-wheel">
      <span className="w3d-lbl">Wind from <small>{String(Math.round(value)).padStart(3, '0')}°</small></span>
      <span className="w3d-wheel-box" ref={box} style={{ touchAction: 'none', cursor: 'grab' }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e) }} onPointerMove={(e) => e.buttons && at(e)}>
        <svg viewBox="-50 -50 100 100" aria-hidden="true">
          <circle r="44" fill="rgba(47,134,206,.08)" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1 5.9" />
          <path d="M0 -13 C6 -4 6 6 4 12 H-4 C-6 6 -6 -4 0 -13Z" fill="currentColor" transform={`rotate(${heading})`} />
          <g transform={`rotate(${value})`}>
            <path d="M0 -46 V-22 M-6 -29 L0 -20 L6 -29" fill="none" stroke="#1f63a0" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cy="-46" r="6" fill="#1f63a0" stroke="#fbf6ee" strokeWidth="2" />
          </g>
        </svg>
        <input type="range" aria-label="Wind from, degrees" min="0" max="355" step="5" value={value} onChange={(e) => onChange(parseFloat(e.target.value))}
          style={{ pointerEvents: 'none' }} />
      </span>
    </label>
  )
}

/* FindWind: the learner drags the wind round the compass; streaks, the arrow on the water, the sails, the heel and
   the WINDWARD / LEEWARD tags all follow. Three spots name the signs sailors read the wind from. */
export function FindWind({ done }) {
  const [from, setFrom] = useState(0)
  const [sign, setSign] = useState(null)
  const arrow = useRef(null), moved = useRef(0), drawWind = useRef(null)
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 70, sails: 'up' }, sim: { autoTrim: true, autoHelm: 70 }, cam: near(world, pv({ target: [0, 5, 0], az: 180, el: 33, r: 46 })), followHeading: false })
    world.cam._yaw = 0 // north up: the dial and the picture agree
    world.boat.moving = true
    world.fx.windStreaks(true, { density: 1.1 })
    drawWind.current = () => {
      arrow.current?.remove()
      const f = (world.wind.from * Math.PI) / 180
      arrow.current = world.fx.arrow({ flat: true, from: [Math.sin(f) * 27, -Math.cos(f) * 27], dir: world.wind.from + 180, len: 12, width: 2.2, color: 0x1f63a0, label: 'WIND', rel: 'boat' })
    }
    drawWind.current()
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
  const turn = (v) => {
    setFrom(v); world.wind.from = v; drawWind.current?.()
    if (++moved.current === 6) done?.()
  }
  return (
    <>
      <Hint>Drag the wind round the boat. Watch which side becomes windward.</Hint>
      <Panel at="br" className="w3d-sail">
        <div className="w3d-row">
          <WindDial value={from} heading={70} onChange={turn} />
          <div className="w3d-note" style={{ flex: 1, minWidth: '8rem' }}>
            <div>Wind over the <b>{out.tack === 'port' ? 'port' : 'starboard'}</b> side. The boom is on the other.</div>
            <div style={{ opacity: 0.75, marginTop: '.3rem' }}>{sign ? SIGNS[sign] : 'Tap the glowing points: three ways to see the wind.'}</div>
          </div>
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
  const [sheet, setSheet] = useState(0.15)
  const [mode, setMode] = useState('across')
  const seen = useRef({})
  const world = useScene((world, ctx) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 90, main: 1, jib: 0, mainsheet: 0.15 }, sim: { autoTrim: false, autoHelm: 90, heel: 0 }, cam: near(world, pv({ target: [0.4, 4.5, 1.2], az: 180, el: 80, r: 25 })), followHeading: false })
    world.cam._yaw = 0 // the wind always comes from the top of the picture
    world.boat.moving = true
    ctx.ready(() => { world.boat.airflow(true, { density: 170, levels: [0.3], width: 0.085 }); world.boat.forces(true) })
    world.fx.arrow({ flat: true, from: [0, -24], dir: 180, len: 9, width: 1.8, color: 0x1f63a0, label: 'WIND', rel: 'boat' })
  })
  const o = useLive((w) => {
    const s = w.sim.out, run = Math.abs(s.twa) > 150
    return { speed: kn(s.speed), state: run ? 'push' : s.mainTrim < -0.25 ? 'flap' : s.mainTrim > 0.3 ? 'stall' : 'good' }
  })
  useEffect(() => { seen.current[o.state] = 1; if (seen.current.flap && seen.current.good && seen.current.stall) done?.() }, [o.state])
  const pull = (v) => { setSheet(v); world.boat.set({ mainsheet: v }) }
  const turn = (m) => {
    setMode(m)
    world.sim.course = m === 'across' ? 90 : 178
    pull(m === 'behind' ? 0.02 : 0.5)
    world.audio?.play('creak')
  }
  const [name, line] = WING_TEXT[o.state]
  return (
    <>
      <Hint>{mode === 'across' ? 'Ease the sheet until the sail flaps, then pull in until the air lets go.' : 'Wind behind: watch the air pile into the sail.'}</Hint>
      <Panel at="br" className="w3d-sail">
        <Seg options={[{ id: 'across', label: 'Across the wind' }, { id: 'behind', label: 'Wind behind' }]} value={mode} onChange={turn} />
        <Slider label="Mainsheet" value={sheet} onChange={pull} left="ease" right="pull in" format={() => ''} />
        <div className="w3d-row">
          <Readout label="Boat speed" value={o.speed} unit="kn" />
          <div className="w3d-note" style={{ flex: 1, minWidth: '9rem' }}><b>{name}.</b> {line}</div>
        </div>
      </Panel>
    </>
  )
}
