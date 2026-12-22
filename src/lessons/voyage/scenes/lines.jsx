import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Panel, Slider, Btn, Seg, Goal } from '../../../world/ui.jsx'
import { useScene, useLatest } from './_kit.jsx'
import { LINE_NOTES, SAIL_NOTES } from '../alongside.jsx'
import { bt, Bt, is } from '../../../boats.js'
import { rigBerth } from './castoff.jsx'
import { grip } from './aboard.jsx'

// Lesson `lines` · Lines and Sails. Alongside, a light breeze over the port bow (the pontoon side) so a hoisted sail
// fills gently to starboard and can be worked without the boat going anywhere. Names follow the handbook.

const txt = (v) => (typeof v === 'function' ? v() : v)
const lerp3 = (a, b, k, out) => out.copy(a).lerp(b, k)

/* SailControls — every working line is a tag on the real boat. Tap one: its whole run glows, the camera goes to it,
   and one slider puts that line in the learner's hand: the halyard sends the sail up the mast, the sheet swings the
   boom, the traveller slides, the vang pulls the boom down, the car walks along its track. */
function controls(world) {
  const b = world.boat, furl = is('furl') && b.has('furler')
  const A = (n) => b.anchor(n) || new THREE.Vector3()
  const mast = (k) => (out) => lerp3(A('a_mast_base'), A('a_masthead'), k, out)
  const stay = (k) => (out) => lerp3(A('a_forestay_bot'), A('a_forestay_top'), k, out)
  const L = b.dims.loa, H = b.dims.mastHeight, mz = b.local('a_mast_base')?.z ?? -1
  const list = [
    { id: 'main_halyard', note: 'main_halyard', glow: 'main_halyard', at: mast(0.13), key: 'main', ends: ['down', 'hoisted'], side: 'l',
      view: { target: [0, H * 0.45, mz], az: 125, el: 8, r: L * 2.5 } },
    furl
      ? { id: 'furling_line', note: 'furling_line', glow: 'furling_line', at: 'a_furler', key: 'jib', ends: ['rolled up', 'all out'], side: 't',
        view: { target: [0, H * 0.3, mz - L * 0.2], az: 75, el: 12, r: L * 2.1 } }
      : { id: 'jib_halyard', note: 'jib_halyard', glow: 'jib_halyard', at: stay(0.35), key: 'jib', ends: ['down', 'hoisted'], side: 'l',
        view: { target: [0, H * 0.4, mz - L * 0.15], az: 75, el: 10, r: L * 2.4 } },
    { id: 'mainsheet', note: 'mainsheet', glow: 'mainsheet', at: 'a_boom_end', key: 'mainsheet', ends: ['eased', 'hard in'], need: { main: 1 }, side: 'r',
      view: { target: [0.8, H * 0.2, L * 0.12], az: 200, el: 32, r: L * 1.25 } },
    { id: 'jibsheet', note: 'jibsheet', glow: 'jibsheet_s', at: (out) => (b.state.jib > 0.5 && b.sailPoint('jib', 'clew', out)) || out.copy(A('a_winch_primary_s')), key: 'jibsheet', ends: ['eased', 'hard in'], need: { jib: 1 }, side: 'b',
      view: { target: [1, H * 0.16, -L * 0.02], az: 150, el: 28, r: L * 1.35 } },
    b.has('traveller') && { id: 'traveller', note: 'traveller', glow: 'traveller_line', parts: ['traveller', 'traveller_car'], at: 'a_mainsheet_deck', key: 'traveller', min: -1, ends: ['to port', 'to starboard'], need: { main: 1 }, side: 'b',
      view: { target: [0, b.dims.deckY + 1.2, L * 0.14], az: 180, el: 38, r: L * 0.75 } },
    { id: 'vang', note: 'vang', glow: b.lines?.vang ? 'vang' : null, parts: ['vang'], at: 'a_vang_boom', key: 'vang', ends: ['off', 'hard on'], need: { main: 1 }, side: 'l',
      view: { target: [0.8, H * 0.36, L * 0.1], az: 200, el: 18, r: L * 1.9 } }, // from astern, looking up the leech: twist is what the vang changes
    b.has('car_s') && { id: 'car', note: 'car', glow: 'jibsheet_s', parts: ['car_s', 'track_s'], at: 'a_car_s', key: 'car', min: -1, ends: ['aft', 'forward'], need: { jib: 1 }, side: 'r',
      view: { target: [1.2, H * 0.25, -L * 0.05], az: 110, el: 14, r: L * 1.6 } },
  ].filter(Boolean)
  return list
}
/** What the rest of the boat does when one line moves (there is no sailing model alongside: the scene plays its part). */
function work(world, line, v) {
  const b = world.boat, st = b.state, p = { [line.key]: v }
  const ms = line.key === 'mainsheet' ? v : st.mainsheet, tr = line.key === 'traveller' ? v : st.traveller, vg = line.key === 'vang' ? v : st.vang
  const main = line.key === 'main' ? v : st.main, jib = line.key === 'jib' ? v : st.jib, js = line.key === 'jibsheet' ? v : st.jibsheet
  p.boom = main > 0.05 ? 6 + (1 - ms) * 58 + tr * 7 : 0
  p.pitch = 0
  // a sail that is part-way up, or eased right off, shakes
  p.luff = Math.max(main > 0.05 && main < 0.97 ? 0.75 : 0, main > 0.5 && ms < 0.18 ? 0.5 : 0, jib > 0.5 && js < 0.15 ? 0.55 : 0, jib > 0.05 && jib < 0.9 ? 0.5 : 0)
  // the vang is shown on an eased sheet, where it does its work: off, the boom lifts and the top of the sail twists open
  b.visOverride = line.key === 'vang' ? { mainTwist: 7 + (1 - vg) * 34 } : null
  b.set(p)
  world.audio?.loop?.('flog', p.luff > 0.4 ? p.luff * 0.6 : 0)
}
/** The grip that puts a line in the hand: a rope is pulled along its own run, a car or traveller slides on its track. */
function handle(world, line, get, set) {
  const b = world.boat, L = b.dims.loa, V = (x, y, z) => new THREE.Vector3(x, y, z)
  const at = (o = new THREE.Vector3()) => (typeof line.at === 'function' ? line.at(o) : o.copy(b.anchor(line.at) || o)) || o
  const base = { id: line.id, value: get, set, min: line.min ?? 0, max: 1, label: txt(LINE_NOTES[line.note][0]), verbs: line.ends, at: () => at() }
  if (line.key === 'traveller') { const w = (b.dims.beam || 4) * 0.28; return { ...base, kind: 'slide', a: () => at().add(V(-w, 0, 0)), b: () => at().add(V(w, 0, 0)), at: () => at().add(V(get() * w, 0, 0)) } }
  if (line.key === 'car') { const w = L * 0.06; return { ...base, kind: 'slide', a: () => at().add(V(0, 0, w)), b: () => at().add(V(0, 0, -w)) } }
  const axis = line.key === 'main' ? V(0, -1, 0) // haul down on the halyard and the sail goes up
    : line.key === 'jib' ? (line.id === 'furling_line' ? V(0, 0.2, -1) : V(0, -1, 0))
    : line.key === 'mainsheet' ? V(0, -1, 0.25) : line.key === 'jibsheet' ? V(0.1, -0.2, 1) : V(0, -1, -0.4)
  axis.normalize()
  return { ...base, kind: 'pull', axis: () => axis, travel: line.key === 'main' || line.key === 'jib' ? L * 0.22 : L * 0.12, load: () => (line.key === 'main' || line.key === 'jib' ? 0.3 : 0.15) }
}
const wide = (world) => { const d = world.boat.dims; return { target: [0.4, d.mastHeight * 0.14, -d.loa * 0.02], az: 142, el: 19, r: d.loa * (world.width < 560 ? 3.1 : 1.7) } }
export function SailControls({ done }) {
  const [sel, setSel] = useState(null) // the chosen line
  const [val, setVal] = useState(0)
  const [seen, setSeen] = useState(0)
  const R = useRef({ lines: [], seen: new Set() })
  const [hands, setHands] = useState(!!0)
  const selRef = useLatest(sel)
  const pick = (world, line) => {
    const b = world.boat
    setSel(line)
    world.audio?.play('click')
    if (line) {
      if (line.need) { for (const k in line.need) if (b.state[k] < 0.95) { b.set({ [k]: line.need[k] }, { dur: 1.6 }); work(world, { key: k }, 1); b.set({ luff: 0 }) } }
      if (line.key === 'vang') { b.set({ mainsheet: 0.42, boom: 6 + 0.58 * 58 }, { dur: 1.2 }); b.visOverride = { mainTwist: 7 + (1 - b.state.vang) * 34 } } else b.visOverride = null
      setVal(b.state[line.key])
      b.lineGlow(line.glow || null)
      world.spots.highlight(line.parts || null)
      world.cam.go(line.view, { dur: 1.3 })
      // the line goes into the learner's hand: a grip on the line itself
      const r = R.current
      r.ungrip?.(); r.v0 = b.state[line.key]
      const set = (v) => { setVal(v); work(world, line, v); if (Math.abs(v - r.v0) > 0.25 * (1 - (line.min ?? 0)) && !r.seen.has(line.id)) { r.seen.add(line.id); setSeen(r.seen.size); world.audio?.play('click'); world.fx.flash?.(world.spots.locate(line.at, new THREE.Vector3()), 'good') } }
      r.ungrip = grip(world, handle(world, line, () => b.state[line.key], set))
      setHands(!!world.grab?.add)
    } else { R.current.ungrip?.(); R.current.ungrip = null; b.visOverride = null; b.lineGlow(null); world.spots.highlight(null); world.cam.go(wide(world), { dur: 1.2 }) }
    world.spots.set(R.current.lines.filter((l) => !line || l === line).map((l) => ({ id: l.id, at: l.at, label: txt(LINE_NOTES[l.note][0]), side: l.side, state: l === line ? 'on' : R.current.seen.has(l.id) ? 'done' : 'pulse', onTap: () => pick(world, l) })).filter((sp) => !(line && world.grab?.add)))
  }
  const world = useScene((world, s) => {
    world.reset({ place: 'dock', wind: { from: 300, kn: 6 }, boat: { heading: 0, sails: 'down', boom: 0, mainsheet: 0.85, jibsheet: 0.7, vang: 0.4, jibSide: 's' }, cam: 'hero', orbit: true })
    setSel(null); R.current = { lines: [], seen: new Set() }
    s.ready(() => {
      rigBerth(world)
      R.current.lines = controls(world)
      pick(world, null)
      world.spots.onMiss(() => { if (selRef.current) pick(world, null) })
    })
    s.off(() => { R.current.ungrip?.(); if (world.boat) world.boat.visOverride = null; world.audio?.loop?.('flog', 0); world.spots.onMiss(null) })
  })
  const note = sel && LINE_NOTES[sel.note]
  return (
    <>
      <Goal title="Take four lines in hand. Pull each one and see what it moves." hold={0.6} onDone={done} doneText="Every line has one job. Now you have felt four of them."
        checks={[{ label: `${Math.min(seen, 4)} of 4 lines worked`, ok: seen >= 4, off: sel ? (R.current.seen.has(sel.id) ? 'tap the water to step back, then pick another line' : 'drag the grip on the line and watch what moves') : 'tap a line’s tag to take hold of it' }]} />
      {sel && (
        <Panel at="br" title={txt(note[0])}>
          <p style={{ margin: '.2rem 0 .5rem', maxWidth: '18rem' }}>{txt(note[1])}</p>
          {!hands && <Slider label={sel.key === 'main' || sel.key === 'jib' ? 'Haul' : 'Pull'} value={val} min={sel.min ?? 0} max={1} step={0.01} left={sel.ends[0]} right={sel.ends[1]} format={() => ''}
            onChange={(v) => { setVal(v); work(world, sel, v) }} />}
          <div style={{ marginTop: '.45rem' }}><Btn onClick={() => pick(world, null)}>All the lines</Btn></div>
        </Panel>
      )}
    </>
  )
}

/* SailParts — both sails set at the berth. Six tags on the sail: tap a corner and it glows, tap an edge and the whole
   edge lights from end to end, with what is made fast there. A switch moves the tags to the headsail; "Let it flog"
   shakes the sail for a few seconds to show what wears a sail out. */
const ORDER = ['head', 'tack', 'clew', 'luff', 'leech', 'foot']
const SIDES = { head: 'l', tack: 'r', clew: 'l', luff: 'r', leech: 'l', foot: 'b' }
export function SailParts({ done }) {
  const [sail, setSail] = useState('main')
  const [part, setPart] = useState(null)
  const [found, setFound] = useState(0)
  const [flog, setFlog] = useState(false)
  const R = useRef({ seen: new Set(), s: null })
  const show = (world, sl, pt) => {
    const b = world.boat
    setSail(sl); setPart(pt)
    b.sailGlow(sl, pt)
    if (pt) { R.current.seen.add(sl + pt); setFound(R.current.seen.size); world.audio?.play('click'); }
    world.spots.set(ORDER.map((n) => ({ id: n, at: (out) => b.sailPoint(sl, n, out), label: SAIL_NOTES[n][0], side: SIDES[n], state: n === pt ? 'on' : R.current.seen.has(sl + n) ? 'done' : 'pulse', onTap: () => show(world, sl, n) })))
  }
  const world = useScene((world, s) => {
    world.reset({ place: 'dock', wind: { from: 300, kn: 6 }, boat: { heading: 0, sails: 'up', boom: 14, mainsheet: 0.8, jibsheet: 0.75, jibSide: 's' }, cam: 'side', orbit: true })
    R.current = { seen: new Set(), s }
    setFound(0)
    s.ready(() => { rigBerth(world); const d = world.boat.dims; const ph = world.width < 560; world.cam.reset({ target: [0, d.mastHeight * (ph ? 0.3 : 0.56), -d.loa * 0.06], az: 82, el: 3, r: d.loa * (ph ? 4.9 : 3.15) }, { orbit: true }); show(world, 'main', null) })
    s.off(() => world.audio?.loop?.('flog', 0))
  })
  const shake = () => {
    if (flog) return
    setFlog(true)
    world.boat.set({ luff: 1 }, { dur: 0.4 }); world.audio?.loop?.('flog', 0.8)
    R.current.s.later(() => { world.boat.set({ luff: 0 }, { dur: 0.8 }); world.audio?.loop?.('flog', 0); setFlog(false) }, 3500)
  }
  return (
    <>
      <Goal title="Name the sail: three corners and three edges" hold={0.4} onDone={done} doneText="Head, tack, clew. Luff, leech, foot. The same on every sail."
        checks={[{ label: `${Math.min(found, 6)} of 6 found`, ok: found >= 6, off: flog ? 'this is flogging: a few minutes of it does a season’s wear' : part ? 'tap the others' : 'tap a corner or an edge of the sail' }]} />
      <Panel at="br" title={part ? SAIL_NOTES[part][0] : null}>
        {part && <p style={{ margin: '.2rem 0 .5rem', maxWidth: '17rem' }}>{part === 'clew' && sail === 'jib' ? `The back corner. The ${bt('headsail')} sheets are tied here, with bowlines.` : part === 'clew' ? 'The back corner. On the main the outhaul holds it to the boom end.' : SAIL_NOTES[part][1]}</p>}
        <Seg label="Sail" options={[{ id: 'main', label: 'Mainsail' }, { id: 'jib', label: Bt('headsail') }]} value={sail} onChange={(v) => show(world, v, null)} />
        <div style={{ marginTop: '.45rem', display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <Btn onClick={shake} on={flog}>Let it flog</Btn>
          <span className="w3d-lbl">{found} of 12</span>
        </div>
      </Panel>
    </>
  )
}
