import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Rope, sagPath } from '../../../world/rope.js'
import { Btn, Goal, Panel } from '../../../world/ui.jsx'
import { has } from '../../../boats.js'
import { useStage } from './_man.jsx'
import { boomFan } from './gybe.jsx'

// Lesson `deck` · Moving About. Open sea, wind from 0. Close-hauled on port tack (heading 45) she heels to starboard:
// the PORT side is the high, windward side. The figure in orange is "you".

const YOU = 0xe8632a
// the scene's running commentary sits inside the goal card, under the checks
const Note = ({ children }) => (children ? <div style={{ marginTop: '.3rem', fontSize: '.8125rem', lineHeight: 1.4, opacity: 0.85 }}>{children}</div> : null)
const gust = (ctx, kn, secs, back = 16) => { ctx.world.wind.kn = kn; ctx.world.audio?.play?.('whoosh'); ctx.after(secs, () => { ctx.world.wind.kn = back }) }

/* HighSide — DO. Tap the side deck you would take from the cockpit to the mast and the figure walks it: the high side with a hand
   on the rail, or the low side, where a gust puts the rail under and you end up crouched against the guard wires. Either can be tried again. */
export function HighSide({ done }) {
  const [note, setNote] = useState(null)
  const [at, setAt] = useState('cockpit')
  const [went, setWent] = useState({})
  const back = useRef(null)
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 16 }, boat: { heading: 45, sails: 'up', speed: 6 }, sim: { autoTrim: true, autoHelm: 45 },
      cam: { target: [0, 1.9, 0.6], az: 142, el: 30, r: w.width < 600 ? 17 : 13 }, orbit: true })
    ctx.boat(() => ctx.frame({ target: [0, 1.9, 0.6], az: 142, el: 30, r: w.width < 600 ? 17 : 13 }))
    w.boat.moving = true
    w.fx.windStreaks(true, { density: 0.4 })
    let you, busy = false
    const spots = (on) => w.spots.set(!on ? [] : [
      { id: 'hi', at: 'a_sidedeck_p', side: 'l', label: 'Windward side deck', sub: 'the high side', state: 'pulse', onTap: () => walk('p') },
      { id: 'lo', at: 'a_sidedeck_s', side: 'r', label: 'Leeward side deck', sub: 'the low side', state: 'pulse', onTap: () => walk('s') },
    ])
    async function walk(s) {
      if (busy) return
      busy = true; spots(false); setNote(null)
      if (s === 'p') {
        if (w.boat.has('handrails')) w.spots.highlight(['handrails'])
        you.say('One hand for me…', { secs: 2.5 })
        await you.to('a_sidedeck_p', { dur: 2.6 })
        if (!ctx.live) return
        you.say('…one for the boat.', { secs: 2.5 })
        await you.to('a_mastfoot_p', { dur: 2.4 })
        if (!ctx.live) return
        w.spots.highlight(null); w.fx.flash?.('a_mastfoot_p', 'good'); setWent((g) => ({ ...g, p: 1 }))
        setNote('The high side. If you slip here you slide down into the boat, not out of it, and the sails and their sheets are all on the other side. Low, unhurried, one hand for you and one for the boat.')
      } else {
        await you.to('a_sidedeck_s', { dur: 2.2 })
        if (!ctx.live) return
        gust(ctx, 29, 3.2)
        you.pose('crouch'); you.say('Whoa!', { secs: 2 }); w.audio?.play?.('splash')
        w.spots.highlight(['guardwires'], { color: 0xc8102e })
        setNote('A gust, and the lee rail is under. Down here the sea is at your feet, the deck slopes toward it, and the sail and its sheets are right over your head.')
        await ctx.wait(4)
        if (!ctx.live) return
        w.spots.highlight(null); you.pose('stand')
        await you.to('a_mastfoot_s', { dur: 2.6 })
        if (!ctx.live) return
        w.fx.flash?.('a_mastfoot_s', 'off'); setWent((g) => ({ ...g, s: 1 }))
        setNote('You got there, wet. Nobody is cross; but take the other side and see the difference.')
      }
      setAt('mast'); busy = false; done?.()
    }
    back.current = async () => {
      if (busy || !you) return
      busy = true; setNote(null)
      await you.to('a_companionway', { dur: 2.5 })
      if (!ctx.live) return
      busy = false; setAt('cockpit'); spots(true)
    }
    ctx.boat(() => {
      w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 })
      you = w.crew.add({ id: 'you', at: 'a_companionway', pose: 'stand', look: 0, color: YOU })
      spots(true)
    })
  })
  return (
    <>
      <Goal title="Get to the mast: tap the side deck you would go along" hold={0.4} doneText="The high side, one hand for you and one for the boat." onDone={done}
        checks={[
          { label: 'At the mast', ok: !!(went.p || went.s), off: 'Tap one of the two side decks.' },
          { label: 'By the high, windward side', ok: !!went.p, off: at === 'mast' ? 'That was the low side. Go back to the cockpit and try the other one.' : 'Now tap the windward side deck: the high side.' },
        ]}><Note>{note}</Note></Goal>
      {at === 'mast' && <Panel at="br"><Btn tone="pop" onClick={() => back.current?.()}>Back to the cockpit</Btn></Panel>}
    </>
  )
}

/* BoomZone — DO. The red fan is everything the boom sweeps. Put yourself somewhere (tap a spot), press Gybe, and the boom
   comes across for real: low in the cockpit it passes overhead; standing on deck inside the fan it goes through where your head was. */
export function BoomZone({ done }) {
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState({})
  const gybe = useRef(null)
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 14 }, boat: { heading: 150, sails: 'up', speed: 6 }, sim: { autoTrim: true, autoHelm: 150 },
      cam: { target: [0, 2.6, 1.2], az: 180, el: 52, r: w.width < 600 ? 19 : 15 }, orbit: true })
    ctx.boat(() => ctx.frame({ target: [0, 2.6, 1.2], az: 180, el: 52, r: w.width < 600 ? 19 : 15 }, true))
    w.boat.moving = true
    let you, fan, where = 'seat', to = 210, moving = false
    ctx.own(() => fan?.remove())
    const PLACES = {
      seat: { at: 'a_seat_p2', pose: 'sit', label: 'Sitting in the cockpit', short: 'Cockpit seat', hit: false },
      way: { at: 'a_companionway', pose: 'stand', label: 'Standing in the companionway', short: 'Companionway', hit: false },
      side: { at: 'a_sidedeck_p', pose: 'stand', label: 'Standing on the side deck', short: 'Side deck', hit: true },
      roof: { at: 'a_mastfoot_s', pose: 'stand', label: 'Standing by the mast', short: 'By the mast', hit: true },
    }
    const spots = () => w.spots.set(Object.entries(PLACES).map(([id, p]) => ({ id, at: p.at, label: w.width < 600 ? p.short : p.label, side: w.width < 600 ? (id === 'way' ? 'r' : id === 'seat' ? 'b' : 't') : id === 'side' || id === 'seat' ? 'l' : 'r', state: id === where ? 'on' : 'pulse',
      onTap: async () => { if (moving || id === where) return; moving = true; where = id; spots(); setNote(null); await you.to(p.at, { dur: 1.6 }); if (!ctx.live) return; you.pose(p.pose); moving = false } })))
    gybe.current = () => {
      if (moving) return
      setBusy(true); setNote(null); w.sim.course = to
    }
    ctx.own(w.sim.onEvent((type) => {
      if (type !== 'gybe') return
      w.audio?.play?.('thunk'); w.audio?.play?.('flog')
      const p = PLACES[where]
      if (p.hit) {
        you.pose('crouch'); you.say('!!', { secs: 1.5 }); w.fx.flash?.(p.at, 'off'); setRes((r) => ({ ...r, hit: 1 }))
        setNote('The boom has just gone through the place your head was. It gives no warning and it does not slow down. On deck in a gybe you are inside the fan.')
        ctx.after(2.2, () => you.pose(p.pose))
      } else { w.fx.flash?.(p.at, 'good'); setRes((r) => ({ ...r, clear: 1 })) }
      if (!p.hit) setNote(where === 'seat' ? 'Clear. Sitting low in the cockpit the boom passes over you. In any tack or gybe: in the cockpit, low, and know which way the boom is going.'
        : 'Clear, just: the boom passed above you. The mainsheet crossed with it, right in front of your face. Lower is better.')
      to = to === 210 ? 150 : 210
      ctx.after(3, () => { setBusy(false); done?.() })
    }))
    ctx.boat(() => {
      fan = boomFan(w)
      w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 })
      w.crew.add({ id: 'mate', at: 'a_seat_s2', pose: 'sit', look: 270, color: 0xd9a21b })
      you = w.crew.add({ id: 'you', at: PLACES.seat.at, pose: 'sit', look: 90, color: YOU })
      spots()
    })
  })
  return (
    <>
      <Goal title="The red fan is what the boom sweeps. Pick your place, then gybe" hold={0.4} doneText="Low, in the cockpit, and knowing which way the boom is going." onDone={() => {}}
        checks={[
          { label: 'Through a gybe with your head clear', ok: !!res.clear, off: res.hit ? 'That place is inside the fan. Tap somewhere lower, out of the red, and gybe again.' : 'Tap where you want to be, then press Gybe.' },
        ]}><Note>{note}</Note></Goal>
      <Panel at="br"><Btn tone="pop" disabled={busy} onClick={() => gybe.current?.()}>{busy ? 'Gybing…' : 'Gybe!'}</Btn></Panel>
    </>
  )
}

/* GoForward — DO. Cockpit to foredeck with two tethers: at each stage clip the free one ahead, then unclip the one behind.
   Unclip first and for a moment you are attached to nothing; a gust arrives to make the point, then you carry on. */
export function GoForward({ done }) {
  const [note, setNote] = useState('You are clipped to the D-ring in the cockpit. You clipped on before you came out of the companionway.')
  const [end, setEnd] = useState(false)
  const [slip, setSlip] = useState(false)
  const [prog, setProg] = useState(0)
  const again = useRef(null)
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 16 }, boat: { heading: 45, sails: 'up', speed: 6 }, sim: { autoTrim: true, autoHelm: 45 },
      cam: (w.width < 600 ? { target: [0.2, 2, 0.6], az: 196, el: 46, r: 23 } : { target: [-0.6, 2, -0.6], az: 205, el: 40, r: 15 }), orbit: true })
    ctx.boat(() => ctx.frame((w.width < 600 ? { target: [0.2, 2, 0.6], az: 196, el: 46, r: 23 } : { target: [-0.6, 2, -0.6], az: 205, el: 40, r: 15 })))
    w.boat.moving = true
    let you, i = 0, ahead = false, loose = false, moving = false, second = null, pts = [], stations = []
    const rope2 = () => { if (!second) { second = new Rope({ color: 0xf2c230, flecks: 0x1d1b18, radius: 0.011, radialSegments: 6, maxPoints: 48 }); w.scene.add(second.mesh) } return second }
    const drop2 = () => { second?.dispose(); second = null }
    ctx.own(drop2)
    const A = new THREE.Vector3(), B = new THREE.Vector3()
    ctx.tick(() => {
      if (second && you && pts[i + 1]) { you.chest(A); pts[i + 1].getWorldPosition(B); second.setPath(sagPath(A, B, 0.12, 10)) }
    }, 5)
    const spots = () => {
      if (moving || i >= 3) { w.spots.set([]); return }
      const list = []
      if (!ahead) list.push({ id: 'clip', at: pts[i + 1], label: 'Clip the free tether here', sub: i === 0 ? 'the jackstay' : i === 1 ? 'past the shrouds' : 'forward end of the jackstay', side: w.width < 600 ? 'r' : 'l', state: 'pulse', onTap: clip })
      if (!loose) list.push({ id: 'un', at: pts[i], label: 'Unclip this one', side: w.width < 600 ? 'b' : 'r', state: ahead ? 'pulse' : 'idle', onTap: unclip })
      w.spots.set(list)
    }
    function clip() {
      ahead = true; rope2(); w.audio?.play?.('click')
      if (loose) { loose = false; setNote('Attached again. Clip ahead first, then let go behind: that way there is never a moment on nothing.'); go() } else { setNote('Both tethers on. Now the one behind can come off.'); spots() }
    }
    function unclip() {
      w.audio?.play?.('click')
      if (ahead) { go(); return }
      loose = true; you.clip(null); setSlip(true); w.fx.flash?.(pts[i], 'off')
      setNote('For this moment you are attached to nothing. And that is when the gust comes.')
      gust(ctx, 28, 2.5); you.pose('crouch'); you.say('…!', { secs: 2 })
      spots()
    }
    async function go() {
      moving = true; spots()
      you.clip(pts[i + 1]); drop2(); you.pose('stand')
      i++; ahead = false; setProg(i)
      await you.to(stations[i], { dur: 2.6 })
      if (!ctx.live) return
      moving = false
      if (i === 1) setNote('On the windward jackstay. It runs the length of the side deck, so the hook slides along with you.')
      if (i === 2) setNote('The shrouds are in the way of the hook. Second tether on ahead of them before the first comes off.')
      if (i === 3) {
        you.pose('clipOn')
        setNote('At the bow. Sit down to work, and give the hook a tug. Ask yourself: if I fell to the end of this tether, where would I end up? Clip as far to windward as you can. Going back is the same in reverse, and you do not unclip until you are inside the companionway.')
        setEnd(true); done?.()
      }
      spots()
    }
    again.current = async () => {
      if (moving) return
      moving = true; setEnd(false); setSlip(false); setProg(0); spots()
      i = 0; ahead = false; loose = false; drop2()
      you.pose('stand'); await you.to(stations[0], { dur: 3.5 })
      if (!ctx.live) return
      you.clip(pts[0]); moving = false; setNote('Back in the cockpit, on the D-ring.'); spots()
    }
    ctx.boat((boat) => {
      const j0 = boat.local('a_jackstay_p0', new THREE.Vector3()), j1 = boat.local('a_jackstay_p1', new THREE.Vector3())
      const onJack = (z) => j0.clone().lerp(j1, THREE.MathUtils.clamp((z - j0.z) / (j1.z - j0.z), 0, 1))
      const sd = boat.local('a_sidedeck_p', new THREE.Vector3()), mf = boat.local('a_mastfoot_p', new THREE.Vector3())
      const local = [boat.local('a_dring_1', new THREE.Vector3()), onJack(sd.z - 0.5), onJack(mf.z - 0.9), j1.clone()]
      pts = local.map((p) => { const o = new THREE.Object3D(); o.position.copy(p); boat.inner.add(o); return o })
      ctx.own(() => pts.forEach((o) => o.removeFromParent()))
      stations = ['a_companionway', 'a_sidedeck_p', 'a_mastfoot_p', 'a_foredeck']
      if (has('jackstays')) w.spots.highlight(['jackstay_p'], { color: 0xf37021 })
      w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 })
      you = w.crew.add({ id: 'you', at: stations[0], pose: 'stand', look: 0, color: YOU })
      you.clip(pts[0])
      spots()
    })
  })
  return (
    <>
      <Goal title="Go forward to the bow without ever being unclipped" hold={0.4} doneText="Clip ahead first, then let go behind: never a moment on nothing." onDone={() => {}}
        checks={[
          { label: `At the bow (${Math.min(prog, 3)} of 3 moves)`, ok: end, off: 'Tap where the free tether goes next, then unclip the one behind.' },
          { label: 'Never on nothing', ok: end && !slip, off: slip ? (end ? 'You were unclipped for a moment on the way. Go again: clip ahead first, every time.' : 'You let go before clipping on ahead. Carry on, clip first from here.') : 'Clip ahead first, then unclip behind.' },
        ]}><Note>{note}</Note></Goal>
      {end && <Panel at="br"><Btn tone="pop" onClick={() => again.current?.()}>Go again</Btn></Panel>}
    </>
  )
}
