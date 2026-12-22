import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Slider, Btn, Seg, Hint, Call, Readout } from '../../../world/ui.jsx'
import { useScene } from './_kit.jsx'
import { MOORING_NOTES } from '../alongside.jsx'
import { bt, Bt, is } from '../../../boats.js'

// Lesson `castoff` · Casting Off. The berth: pontoon to port (world.env.dockCleats), a breeze from 320 that blows her gently off.

const LINES = [
  { id: 'bow_line', from: 'a_cleat_bow_p', to: 'dock:0', slack: 0.05 },
  { id: 'stern_line', from: 'a_cleat_stern_p', to: 'dock:3', slack: 0.05 },
  { id: 'bow_spring', from: 'a_cleat_bow_p', to: 'dock:2', slack: 0.02 },
  { id: 'stern_spring', from: 'a_cleat_stern_p', to: 'dock:1', slack: 0.02 },
]
const dockPoint = (world, to, out) => out.copy(world.env.dockCleats?.[+to.split(':')[1]] || new THREE.Vector3(-3, 0.6, 0))
/** Rig the boat in her berth: bow line, stern line, two springs and four fenders. Returns the handles by id (+ `fenders`). */
export function rigBerth(world) {
  const P = world.props, h = { fenders: [] }
  for (const l of LINES) h[l.id] = P.add('mooringLine', { id: l.id, from: l.from, to: l.to, slack: l.slack, radius: 0.024 })
  for (let i = 1; i <= 4; i++) h.fenders.push(P.add('fender', { id: 'fender' + i, at: 'a_fender_p' + i }))
  return h
}
/** Middle of a mooring line (for its tag). */
const mid = (world, l) => (out) => { const a = world.boat.anchor(l.from); if (!a) return false; return dockPoint(world, l.to, out).lerp(a, 0.45) }
const berthView = (world) => { const L = world.boat.dims.loa; return { target: [-0.8, 0.5, 0], az: 205, el: 52, r: L * (world.width < 560 ? 3.2 : 2.3) } }

/* MooringLines — the four lines and the fenders are tags on the berth. Tap one and it lets go for a few seconds:
   the boat does exactly what that line was stopping (bow or stern swings out, she surges ahead or astern, the hull
   lands on the pontoon). Then it is made fast again. */
const LOOSE = {
  bow_line: [{ heading: 13, x: 0.55 }, 'Without it the breeze takes the bow away from the pontoon.'],
  stern_line: [{ heading: -13, x: 0.55 }, 'Without it the stern swings out, and the bow comes in.'],
  bow_spring: [{ z: -2.3 }, 'Without it she slides forward along the pontoon, as far as the other lines stretch.'],
  stern_spring: [{ z: 2.3 }, 'Without it she slides back. The two springs together stop her surging to and fro.'],
  fenders: [{ x: -0.5, heel: -2 }, 'Without them it is gelcoat on pontoon. That noise is expensive.'],
}
export function MooringLines({ done }) {
  const [sel, setSel] = useState(null)
  const [busy, setBusy] = useState(false)
  const R = useRef({ h: null, seen: new Set(), s: null, busy: false })
  const draw = (world, on) => world.spots.set([
    ...LINES.map((l) => ({ id: l.id, at: mid(world, l), label: MOORING_NOTES[l.id][0], side: l.id.startsWith('bow') ? 'r' : 'r', state: on === l.id ? 'on' : R.current.seen.has(l.id) ? 'done' : 'pulse', onTap: () => letGo(world, l.id) })),
    { id: 'fenders', at: 'a_fender_p2', label: 'Fenders', side: 'l', state: on === 'fenders' ? 'on' : R.current.seen.has('fenders') ? 'done' : 'pulse', onTap: () => letGo(world, 'fenders') },
  ])
  const letGo = async (world, id) => {
    const r = R.current
    if (r.busy) return
    r.busy = true; setBusy(true); setSel(id)
    r.seen.add(id); draw(world, id)
    const objs = id === 'fenders' ? r.h.fenders.map((f) => f.object) : [r.h[id].object]
    objs.forEach((o) => { o.visible = false })
    world.audio?.play(id === 'fenders' ? 'creak' : 'whoosh')
    await world.boat.set(LOOSE[id][0], { dur: 2.2 })
    if (!r.s.live()) return
    if (id === 'fenders') world.audio?.play('thunk')
    await new Promise((res) => r.s.later(res, 1400))
    await world.boat.set({ heading: 0, x: 0, z: 0, heel: 0 }, { dur: 1.6 })
    if (!r.s.live()) return
    objs.forEach((o) => { o.visible = true })
    world.audio?.play('click')
    r.busy = false; setBusy(false); draw(world, null)
    if (r.seen.size >= 5) done?.()
  }
  useScene((world, s) => {
    world.reset({ place: 'dock', wind: { from: 320, kn: 8 }, boat: { heading: 0, sails: 'down' }, cam: 'hero', orbit: true })
    R.current = { h: null, seen: new Set(), s, busy: false }
    setSel(null); setBusy(false)
    world.fx.windStreaks?.(true, { density: 0.6 })
    s.ready(() => {
      R.current.h = rigBerth(world)
      world.cam.reset(berthView(world), { orbit: true })
      draw(world, null)
    })
  })
  return (
    <>
      <Hint>{busy ? 'Watch what she does without it.' : sel ? 'Made fast again. Try another.' : 'Tap a line: it lets go for a moment.'}</Hint>
      {sel && (
        <Panel at="br" title={MOORING_NOTES[sel][0]}>
          <p style={{ margin: '.2rem 0 0', maxWidth: '17rem' }}>{MOORING_NOTES[sel][1]} {LOOSE[sel][1]}</p>
        </Panel>
      )}
    </>
  )
}

/* CastOff — engine running, three crew at their stations. Tap a line and the hand next to it lets it go and calls it clear.
   Any order works and the boat answers the order chosen (the bow blows off early, the stern swings out). With the last
   line aboard she motors out with a wake; then the fenders come in. */
const SAY = { bow_line: 'Bow line clear!', stern_line: 'Stern line clear!', bow_spring: 'Bow spring clear!', stern_spring: 'Stern spring clear!' }
export function CastOff({ done }) {
  const [off, setOff] = useState([])
  const [call, setCall] = useState({ who: 'Skipper', text: 'Engine’s on. Springs off first, then the stern line, then the bow.' })
  const [stage, setStage] = useState('berth') // berth → away → clear
  const R = useRef(null)
  const draw = (world) => {
    const r = R.current
    world.spots.set(LINES.filter((l) => !r.off.has(l.id)).map((l) => ({ id: l.id, at: mid(world, l), label: MOORING_NOTES[l.id][0], sub: 'tap to let go', side: 'r', state: 'pulse', onTap: () => letGo(world, l.id) })))
  }
  const letGo = (world, id) => {
    const r = R.current, b = world.boat
    if (r.off.has(id)) return
    r.off.add(id); setOff([...r.off])
    r.h[id].remove()
    world.audio?.play('whoosh')
    const who = id.startsWith('bow') ? r.bow : r.stern
    who?.pose('tail'); who?.say(SAY[id], { secs: 2.2 }); r.s.later(() => who?.pose('stand'), 1400)
    const left = LINES.filter((l) => !r.off.has(l.id)).map((l) => l.id)
    draw(world)
    if (!left.length) {
      // all gone: away she goes
      setStage('away'); setCall({ who: 'Skipper', text: 'All gone. Coming astern, slowly.' })
      b.moving = true
      // real sternway (negative speed: the boat integrates it and the wash is heard), easing off the pontoon as she goes
      b.set({ heading: 0, x: Math.max(b.state.x, 1.1), rudder: 0 }, { dur: 4 })
      b.set({ speed: -2.9 }, { dur: 2.4 })
      r.s.later(() => b.set({ speed: 0 }, { dur: 1.6 }), 7000)
      world.cam.go({ target: [1.2, 1, 3.5], az: 152, el: 32, r: r.camR * 1.05 }, { dur: 6 })
      r.s.later(() => { setCall({ who: 'Skipper', text: 'We’re clear. Fenders in, lines coiled and away.' }); world.spots.set([{ id: 'fenders', at: 'a_fender_p2', label: 'Fenders', sub: 'tap to bring them in', side: 'l', state: 'pulse', onTap: () => fendersIn(world) }]) }, 8300)
      return
    }
    const bowHeld = left.includes('bow_line'), sternHeld = left.includes('stern_line')
    if (!bowHeld && sternHeld) { b.set({ heading: left.includes('bow_spring') ? 5 : 10, x: 0.25 }, { dur: 3 }); setCall({ who: 'Skipper', text: 'Bow’s gone early, she’s blowing off. Hold that stern line till I say.' }); world.audio?.play('creak') }
    else if (bowHeld && !sternHeld) { b.set({ heading: left.includes('stern_spring') ? -4 : -9, x: 0.25 }, { dur: 3 }); setCall({ who: 'Skipper', text: 'Stern’s away. Now the bow, and we go.' }) }
    else if (!bowHeld && !sternHeld) setCall({ who: 'Skipper', text: 'Only a spring holding her now. Let it go and I’ll drive her out.' })
    else if (left.length === 2) setCall({ who: 'Skipper', text: 'Springs are off and she’s lying quiet. Stern line next.' })
    else setCall({ who: 'Skipper', text: 'Good. And the other spring.' })
  }
  const fendersIn = (world) => {
    const r = R.current
    world.spots.clear()
    r.bow?.to('a_sidedeck_p', { dur: 2 })
    r.h.fenders.forEach((f, i) => r.s.later(() => { f.remove(); world.audio?.play('thunk') }, 500 + i * 450))
    r.s.later(() => { world.boat.set({ speed: 4.5, heading: 105, rudder: 16 }, { dur: 7 }).then(() => world.boat.set({ rudder: 0 }, { dur: 1 })); setStage('clear'); setCall({ who: 'Skipper', text: 'Tidy boat. Let’s go sailing.' }); done?.() }, 2600)
  }
  useScene((world, s) => {
    world.reset({ place: 'dock', wind: { from: 320, kn: 8 }, boat: { heading: 0, sails: 'down', engine: true }, cam: 'hero', orbit: true })
    R.current = { off: new Set(), h: null, s }
    setOff([]); setStage('berth'); setCall({ who: 'Skipper', text: 'Engine’s on. Springs off first, then the stern line, then the bow.' })
    world.fx.windStreaks?.(true, { density: 0.6 })
    s.ready(() => {
      const r = R.current, L = world.boat.dims.loa
      r.h = rigBerth(world)
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0x1f4e8c })
      r.bow = world.crew.add({ id: 'bow', at: 'a_foredeck', pose: 'stand', look: 270, color: 0xd9482b })
      r.stern = world.crew.add({ id: 'stern', at: 'a_sidedeck_p', pose: 'stand', look: 270, color: 0xf2c230 })
      r.camR = L * (world.width < 560 ? 3.3 : 2.4)
      world.cam.reset({ target: [-0.5, 1, 0], az: 150, el: 34, r: r.camR }, { orbit: true })
      draw(world)
    })
    s.off(() => { if (world.boat) world.boat.moving = false })
  })
  return (
    <>
      <Call who={call.who} text={call.text} at="tc" />
      <Panel at="br">
        <div className="w3d-lbl">Lines aboard</div>
        <div style={{ fontFamily: 'var(--s-serif, Georgia, serif)', fontSize: '1.25rem', fontWeight: 650 }}>{off.length} of 4</div>
        <p style={{ margin: '.25rem 0 0', maxWidth: '15rem' }}>{stage === 'berth' ? 'Bring all of each line aboard: nothing trailing near the propeller.' : stage === 'away' ? 'Under way, backing out of the berth.' : 'Fenders stowed. Open water ahead.'}</p>
      </Panel>
    </>
  )
}

/* HoistSails — out in open water under engine, head to wind. The learner hauls the main halyard (the sail climbs, shaking
   and empty), bears away (it fills, she heels and goes), lets the headsail out, and stops the engine. Try to hoist with
   the wind in the sail and it will not go up. */
export function HoistSails({ done }) {
  const furl = is('furl')
  const [main, setMain] = useState(0)
  const [jib, setJib] = useState(0)
  const [off, setOff] = useState(false) // bearing away
  const [engine, setEngine] = useState(true)
  const [say, setSay] = useState(null)
  const [kn, setKn] = useState(2)
  const R = useRef(null)
  const world = useScene((world, s) => {
    world.reset({ place: 'sea', wind: { from: 0, kn: 10 }, boat: { heading: 0, speed: 2, sails: 'down', engine: true, mainsheet: 0.9, jibsheet: 0.5 }, cam: 'hero', orbit: true })
    R.current = { s, main: 0, jib: 0, off: false, engine: true, mast: null }
    setMain(0); setJib(0); setOff(false); setEngine(true); setSay(null)
    world.boat.moving = true
    world.fx.windStreaks?.(true)
    s.ready(() => {
      const b = world.boat, L = b.dims.loa, H = b.dims.mastHeight
      world.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', color: 0x1f4e8c })
      R.current.mast = world.crew.add({ id: 'mast', at: b.anchor('a_winch_halyard_s') ? 'a_companionway' : 'a_mastfoot_s', pose: 'stand', look: 0, color: 0xd9482b })
      const ph = world.width < 560; world.cam.reset({ target: ph ? [0, H * 0.4, 0] : [L * 0.34, H * 0.46, L * -0.28] /* desktop: stand her left of the control panel */, az: 140, el: 7, r: L * (ph ? 3.9 : 3.05) }, { orbit: true })
      b.lineGlow('main_halyard')
    })
    s.tick(() => { const v = Math.round((world.sim?.active ? world.sim.out.speed : world.boat.state.speed) * 10) / 10; setKn((k) => (k === v ? k : v)) })
    s.off(() => { world.boat.moving = false; world.sim?.off?.(); world.audio?.loop?.('flog', 0) })
  })
  const sync = () => {
    const r = R.current, b = world.boat; if (!r) return
    const sailing = r.off && r.main > 0.98
    if (sailing) { if (!world.sim.active) world.sim.on({ autoTrim: true }) } else if (world.sim?.active) { world.sim.off(); b.set({ heel: 0, boom: 0 }, { dur: 1 }) }
    if (!sailing) {
      const shake = r.off ? (r.main > 0.05 ? 0.9 : r.jib > 0.05 ? 0.7 : 0) : (r.main > 0.05 && r.main < 0.98) || r.jib > 0.05 ? 1 : r.main >= 0.98 ? 0.45 : 0
      b.set({ luff: shake, speed: r.engine ? 2 : 0 }, { dur: r.engine ? 0.3 : 4 })
      world.audio?.loop?.('flog', shake * 0.7)
    } else world.audio?.loop?.('flog', 0)
    if (sailing && r.jib > 0.95 && !r.engine) done?.()
  }
  const haul = (v) => {
    const r = R.current; if (!r) return
    if (r.off && v > r.main && r.main < 0.98) { setSay('She will not go up: the wind is in the sail and it is pinned against the rigging. Bring her head to wind.'); world.audio?.play('creak'); return }
    r.main = v; setMain(v)
    world.boat.set({ main: v }); world.boat.lineGlow('main_halyard')
    r.mast?.pose('tail'); clearTimeout(r.t); r.t = setTimeout(() => r.mast?.pose('stand'), 700)
    if (v > 0.98) setSay('All the way up, luff tight. Head to wind she just shakes, empty. Now bear away.')
    else if (v > 0.05) setSay('Head to wind the sail goes up empty and easy.')
    sync()
  }
  const turn = (id) => {
    const r = R.current, away = id === 'off'; if (!r) return
    r.off = away; setOff(away)
    world.boat.set({ rudder: away ? 14 : -14 }, { dur: 0.6 }).then(() => world.boat.set({ rudder: 0 }, { dur: 2.5 }))
    world.boat.set({ heading: away ? 50 : 0 }, { dur: 4 })
    world.boat.lineGlow(null)
    if (away) setSay(r.main > 0.98 ? 'The main fills, she leans and picks up. That is the sail driving her now.' : r.main > 0.05 ? 'Half up and full of wind: it flogs, and it will not go any higher like this.' : 'Bare poles and the engine. Nothing to fill yet.')
    else setSay('Head to wind again: the sails empty.')
    R.current.s.later(sync, away ? 1500 : 300)
  }
  const unroll = (v) => {
    const r = R.current; if (!r) return
    r.jib = v; setJib(v)
    world.boat.set({ jib: v }); world.boat.lineGlow(furl ? 'furling_line' : 'jib_halyard')
    if (v > 0.95) setSay(r.off && r.main > 0.98 ? `${Bt('headsail')} out and drawing. Feel her go.` : `It flogs until she bears away and the sheet comes on.`)
    sync()
  }
  const stop = () => {
    const r = R.current; if (!r) return
    r.engine = !r.engine; setEngine(r.engine)
    world.boat.set({ engine: r.engine }); world.audio?.play('click')
    setSay(r.engine ? null : r.off && r.main > 0.98 ? 'Engine off. Listen: just water.' : 'No engine and no sail drawing: she slows and stops.')
    sync()
  }
  const sailing = off && main > 0.98
  return (
    <>
      <Hint>{main < 0.98 && !off ? 'Head to wind. Haul the main halyard.' : !off ? 'Now bear away from the wind.' : main < 0.98 ? 'Come back head to wind to finish the hoist.' : jib < 0.95 ? `${furl ? 'Unroll' : 'Hoist'} the ${bt('headsail')}.` : engine ? 'Both sails drawing. Stop the engine.' : 'Sailing.'}</Hint>
      <Panel at="br">
        <Slider label="Main halyard" value={main} onChange={haul} left="down" right="up" format={() => ''} />
        <Seg label="Helm" options={[{ id: 'wind', label: 'Head to wind' }, { id: 'off', label: 'Bear away' }]} value={off ? 'off' : 'wind'} onChange={turn} />
        <Slider label={furl ? `${Bt('headsail')}: furling line` : `${Bt('headsail')} halyard`} value={jib} onChange={unroll} left={furl ? 'rolled' : 'down'} right={furl ? 'out' : 'up'} format={() => ''} />
        <div style={{ display: 'flex', gap: '.6rem', alignItems: 'flex-end', marginTop: '.4rem', flexWrap: 'wrap' }}>
          <Btn on={engine} onClick={stop}>{engine ? 'Engine: on' : 'Engine: off'}</Btn>
          <Readout label={sailing ? 'Under sail' : engine ? 'Under engine' : 'Stopped'} value={kn.toFixed(1)} unit=" kn" />
        </div>
        {say && <p style={{ margin: '.45rem 0 0', maxWidth: '18rem' }}>{say}</p>}
      </Panel>
    </>
  )
}
