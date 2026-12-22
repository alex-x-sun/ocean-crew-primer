import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Btn, Call, Hint, Panel, Readout, Seg, Goal, Helm } from '../../../world/ui.jsx'
import { HeadsailJob, holdGrip, clamp, damp, useStage, wrap180 } from './_man.jsx'

// Lesson `tack` · Tacking. Open sea, wind from 0, 12 kn. Close-hauled on port tack is heading 45 (jib sheeted to starboard);
// after the tack she is on 315. Calls (handbook): "Ready about?" → "Yes!" · "Helm's a-lee" · "Lee-ho".

const TOP = { target: [0, 3, 0], az: 180, el: 60, r: 42 }
const TOP_PHONE = { target: [0, 3, 0], az: 180, el: 60, r: 58 }

/* TackWatch — LOOK. One tack seen from above, north up: the no-go wedge painted on the sea, the sim sails her through it,
   the three calls arrive where they belong and the track she leaves shows the zig-zag. Play as often as you like. */
export function TackWatch({ done }) {
  const [call, setCall] = useState(null)
  const [busy, setBusy] = useState(false)
  const [tag, setTag] = useState(null)
  const run = useRef(null)
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 45, sails: 'up', speed: 5.5 }, sim: { autoTrim: true, autoHelm: 45 },
      cam: w.width < 600 ? TOP_PHONE : TOP, orbit: true, followHeading: false })
    ctx.boat(() => ctx.frame(w.width < 600 ? TOP_PHONE : TOP))
    w.boat.moving = true
    w.fx.windStreaks(true, { density: 0.5 })
    w.fx.sector({ from: 320, to: 40, radius: 26, color: 0xc8102e, opacity: 0.16, label: 'NO-GO ZONE', rel: 'boat' })
    w.fx.arrow({ flat: true, from: [0, -34], dir: 180, len: 9, color: 0x1d1b18, label: 'WIND', rel: 'boat' })
    let to = 315, stage = 0
    ctx.boat(() => { w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 }); w.crew.add({ id: 't', at: 'a_seat_s1', pose: 'sit', look: 270 }) })
    run.current = () => {
      if (stage) return
      stage = 1; setBusy(true); setTag(null)
      setCall({ who: 'Skipper', text: 'Ready about?' }); w.audio?.play?.('bell')
      ctx.after(1.6, () => setCall({ who: 'Crew', text: 'Yes!', tone: 'reply' }))
      ctx.after(3, () => { stage = 2; setCall({ who: 'Skipper', text: 'Helm’s a-lee!' }); w.sim.course = to })
    }
    ctx.tick(() => {
      const o = w.sim.out
      if (stage === 2 && (to === 315 ? o.twa > 2 : o.twa < -2)) { stage = 3; setCall({ who: 'Skipper', text: 'Lee-ho!' }); w.audio?.play?.('flog'); setTag('The low side has become the high side.') }
      if (stage === 3 && Math.abs(wrap180(w.boat.state.heading - to)) < 4 && o.speed > 4) {
        stage = 0; to = to === 315 ? 45 : 315; setBusy(false); setCall(null); done?.()
      }
    })
    ctx.after(2.2, () => run.current?.())
  })
  return (
    <>
      {call ? <Call who={call.who} text={call.text} tone={call.tone} /> : <Hint>{tag || 'The bow goes through the wind; the sails change sides.'}</Hint>}
      <Panel at="br"><Btn tone="pop" disabled={busy} onClick={() => run.current?.()}>{busy ? 'Tacking…' : 'Tack again'}</Btn></Panel>
    </>
  )
}

/* TackTrimmer — DO. The headsail sheets through a real tack: tap the glowing winches and the sheet at the calls, hold to tail
   and to grind. Let go early and she loses way; hold on and the sail is aback. Nothing is scored; "Tack back" goes again. */
export function TackTrimmer({ done }) { return <HeadsailJob kind="tack" done={done} /> }

/* TackStations — DO. The other two jobs. Helm: from the helm's own eyes, turn the wheel through the wind to the mark on the new
   course (too slow and she stops in irons, too far and she falls off). Mainsheet: jam the traveller lines, take in the slack as the boom crosses. */
export function TackStations({ done }) {
  const [station, setStation] = useState('helm')
  return (
    <>
      {station === 'helm' ? <HelmJob key="h" done={done} /> : <MainJob key="m" done={done} />}
      <div className="w3d-at-tr" style={{ position: 'absolute' }}><Seg options={[{ id: 'helm', label: 'Helm' }, { id: 'main', label: 'Mainsheet' }]} value={station} onChange={setStation} /></div>
    </>
  )
}

const EYE = (side) => ({ look: true, target: [side * 0.6, 2.5, 5.55], az: side * -4, el: -7, fov: 58 })

function HelmJob({ done }) {
  const [call, setCall] = useState(null)
  const [note, setNote] = useState('Wait for the call, then turn her through the wind.')
  const [o, setO] = useState({ speed: 0, pos: '' })
  const ref = useRef({ wheel: 0 })
  const again = useRef(null)
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 45, sails: 'up', speed: 5.5 }, sim: { autoTrim: true, autoHelm: false }, cam: EYE(-1), orbit: true })
    w.boat.moving = true
    // standing at the wheel on the high side, looking forward past the mast at the jib luff; the sprayhood is folded down
    ctx.boat((boat) => {
      const hood = boat.part('sprayhood'); if (hood) { hood.visible = false; ctx.own(() => { hood.visible = true }) }
      if (Math.abs((boat.dims?.loa || 12.43) / 12.43 - 1) > 0.05) { // another boat: stand at her own (windward) helm, not at a scaled-up cruiser's
        const e = boat.local(boat.has?.('a_eye_helm_p') ? 'a_eye_helm_p' : 'a_eye_helm', new THREE.Vector3())
        w.cam.go({ ...EYE(-1), target: [boat.has?.('a_eye_helm_p') ? e.x : -Math.abs(e.x || 0.6), e.y + 0.23, e.z + 0.3] }, { dur: 0 })
        for (const n of ['runner_p', 'runner_s']) { const r = boat.part(n); if (r) { r.visible = false; ctx.own(() => { r.visible = true }) } }
      }
    })
    w.fx.windStreaks(true, { density: 0.5 })
    let stage = 0, to = 315, ironsT = 0, ui = 0
    const mark = () => {
      const st = w.boat.state, b = to * Math.PI / 180
      w.spots.pin('mark', [st.x + Math.sin(b) * 400, 6, st.z - Math.cos(b) * 400], '▼ new course', { side: 't' })
    }
    const start = () => {
      stage = 0; setCall(null); setNote('Wait for the call, then turn her through the wind.')
      ctx.after(2.5, () => { setCall({ who: 'You', text: 'Ready about?' }); ctx.after(1.5, () => setCall({ who: 'Crew', text: 'Yes!', tone: 'reply' })) })
      ctx.after(5, () => { stage = 1; mark(); setCall({ who: 'You', text: 'Helm’s a-lee!' }); setNote(`Turn the wheel to ${to === 315 ? 'port (left)' : 'starboard (right)'}, steadily. The mark is where she should end up.`) })
    }
    again.current = () => { to = to === 315 ? 45 : 315; w.spots.unpin('mark'); start() }
    ctx.boat(() => start())
    ctx.tick((dt) => {
      const st = w.boat.state, out = w.sim.out
      if (w.cam.v?.look && Math.abs(out.twa) > 12) w.cam.v.tx = damp(w.cam.v.tx, out.twa > 0 ? 0.6 : -0.6, 1.2, dt) // the helm steps across to the new high side
      const err = wrap180(st.heading - to)
      if (stage === 1 && (to === 315 ? out.twa > 3 : out.twa < -3)) { stage = 2; setCall({ who: 'You', text: 'Lee-ho!' }); setNote('Through the wind. Start to straighten up before you think you need to.') }
      if (stage >= 1 && stage < 3 && out.inIrons && out.speed < 1.2) { ironsT += dt; if (ironsT > 2) { setNote('She has stopped head to wind: in irons. Too slow a turn. Hold the wheel over and she will fall off again.'); ironsT = -6 } } else if (ironsT > 0) ironsT = 0
      if (stage === 2) {
        const past = to === 315 ? -err : err // degrees beyond the new course
        if (past > 28) { setNote('Too far: she has fallen off onto a reach and is heeling hard. Bring her back up to the mark.'); stage = 2.5 }
        if (Math.abs(err) < 6 && Math.abs(st.rudder) < 6 && out.speed > 3.5) { stage = 3; setCall(null); setNote('On course and moving again. That is a tack from the wheel.'); done?.() }
      }
      if (stage === 2.5 && Math.abs(err) < 6 && Math.abs(st.rudder) < 6) { stage = 3; setCall(null); setNote('Back on the new course.'); done?.() }
      ui += dt; if (ui > 0.2) { ui = 0; setO({ speed: out.speed, pos: out.pointOfSail, stage }) }
    })
  })
  const s = o.stage || 0
  return (
    <>
      <Goal title="Tack her from the helm: through the wind, steady on the mark" hold={0.3} doneText="On course and moving again. That is a tack from the helm." onDone={() => {}}
        checks={[
          { label: 'Crew ready, “Helm’s a-lee!”', ok: s >= 1, off: 'Wait for the crew’s “Yes!”' },
          { label: 'Bow through the wind', ok: s >= 2, off: note },
          { label: 'Steady on the new course', ok: s === 3, off: note },
        ]}>{call && <div style={{ marginTop: '.3rem', fontWeight: 700, fontSize: '1.05em' }}><span style={{ opacity: 0.6, fontWeight: 500 }}>{call.who}: </span>“{String(call.text).replace(/[“”]/g, '')}”</div>}</Goal>
      <Helm />
      <Panel at="br">
        <div style={{ display: 'flex', gap: '.6rem', alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Readout label={o.pos || 'speed'} value={o.speed.toFixed(1)} unit="kn" />
          {s === 3 && <Btn tone="pop" onClick={() => again.current?.()}>Tack back</Btn>}
        </div>
      </Panel>
    </>
  )
}

function MainJob({ done }) {
  const [call, setCall] = useState(null)
  const [note, setNote] = useState('You are on the mainsheet. The traveller comes first.')
  const [ui, setUi] = useState({ stage: 0 })
  const held = useRef(null)
  const again = useRef(null)
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 12 }, boat: { heading: 45, sails: 'up', speed: 5.5 }, sim: { autoTrim: false, autoHelm: 45 },
      cam: { target: [0, 2.3, 1.2], az: 168, el: 30, r: w.width < 600 ? 10 : 8 }, orbit: true })
    ctx.boat((b) => {
      ctx.frame({ target: [0, 2.3, 1.2], az: 168, el: 30, r: w.width < 600 ? 10 : 8 }, true)
      if ((b.dims?.loa || 12.4) > 15) { // a long cockpit: stay with the helm, and take the running backstays out of the lens
        const h = b.local('a_helm', new THREE.Vector3())
        w.cam.go({ target: [0, h.y + 1.3, h.z - 1.8], az: 172, el: 38, r: w.width < 600 ? 10.5 : 8.5 }, { dur: 0 })
        for (const n of ['runner_p', 'runner_s']) { const r = b.part(n); if (r) { r.visible = false; ctx.own(() => { r.visible = true }) } }
      }
    })
    w.boat.moving = true
    const g = { stage: 0, jam: { p: false, s: false }, to: 315, slack: 0, caught: false }
    ctx.boat((b) => holdGrip(w, ctx, held, 'slack', { id: 'mainsheet', label: 'Mainsheet: take in the slack', verbs: ['', 'take in'],
      at: (v) => { const d = b.anchor('a_mainsheet_deck', v || new THREE.Vector3()), m = b.anchor('a_mainsheet_boom', new THREE.Vector3()); return d && m ? d.lerp(m, 0.45) : false },
      axis: () => new THREE.Vector3(0, -0.5, 1).applyQuaternion(b.group.quaternion).normalize(), enabled: () => g.stage === 2 || g.stage === 3 }))
    const spots = () => {
      const list = []
      if (g.stage === 1) for (const s of ['p', 's']) list.push({ id: 'tr' + s, at: { boat: [s === 'p' ? -0.75 : 0.75, 1.95, 0.85] }, side: s === 'p' ? 'l' : 'r', label: g.jam[s] ? 'Traveller line jammed' : 'Traveller line: slack', sub: g.jam[s] ? null : 'tap: take it up and jam it',
        state: g.jam[s] ? 'done' : 'pulse', onTap: () => { g.jam[s] = true; w.audio?.play?.('click'); spots(); if (g.jam.p && g.jam.s) { setCall({ who: 'You', text: 'Yes!', tone: 'reply' }); ctx.after(1.5, turn) } } })
      if (g.stage === 4) list.push({ id: 'car', at: 'part:traveller_car', label: 'Traveller car', sub: 'tap: she has settled, slide it for the new tack', state: 'pulse', onTap: () => { w.boat.set({ traveller: g.to === 315 ? -0.5 : 0.5 }, { dur: 0.8 }); g.stage = 5; setUi({ stage: 5 }); setNote('Trimmed for the new tack. The mainsheet’s part in a tack is small, and it is all about slack.'); spots(); done?.() } })
      w.spots.set(list)
      w.boat.lineGlow(g.stage === 1 ? 'traveller_line' : g.stage >= 2 && g.stage < 4 ? 'mainsheet' : null)
    }
    const turn = () => { g.stage = 2; setUi({ stage: 2 }); setCall({ who: 'Skipper', text: 'Helm’s a-lee!' }); setNote('As the boom comes to the middle the sheet goes slack. Drag the mainsheet in to take up the slack, so it cannot loop round a winch, or a neck.'); w.sim.course = g.to; spots() }
    const start = () => {
      g.stage = 0; g.jam = { p: false, s: false }; g.slack = 0; g.caught = false; setUi({ stage: 0 }); setCall(null); spots()
      ctx.after(2.5, () => { g.stage = 1; setUi({ stage: 1 }); setCall({ who: 'Skipper', text: 'Ready about?' }); setNote('Take up the slack in both traveller lines and jam them, so the car cannot crash across.'); spots() })
    }
    again.current = () => { g.to = g.to === 315 ? 45 : 315; w.boat.set({ traveller: 0 }, { dur: 0.5 }); start() }
    ctx.boat(() => { w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 }); start() })
    ctx.tick((dt) => {
      const st = w.boat.state, o = w.sim.out, a = Math.abs(o.twa)
      st.jibsheet = damp(st.jibsheet, w.sim.bestSheet(o.twa, 'jib'), 2.5, dt)
      const best = w.sim.bestSheet(o.twa)
      if (g.stage < 2 || g.stage >= 4) st.mainsheet = damp(st.mainsheet, best, 2, dt)
      else {
        // through the turn the sail stops pulling: whatever is not taken in hangs as slack
        const loose = a < 30
        if (loose && held.current !== 'slack') g.slack = Math.min(1, g.slack + dt * 0.5); else if (held.current === 'slack') g.slack = Math.max(0, g.slack - dt * 1.2)
        st.mainsheet = clamp(best - g.slack * 0.35, 0, 1)
        if (g.slack > 0.75 && !g.caught) { g.caught = true; setNote('The slack sheet has dropped in a loop across the cockpit as the boom crossed. That loop is what catches a winch, a handle or somebody’s head.') }
        if (g.stage === 2 && (g.to === 315 ? o.twa > 3 : o.twa < -3)) { g.stage = 3; setCall({ who: 'Skipper', text: 'Lee-ho!' }) }
        if (g.stage === 3 && a > 38 && o.speed > 3.5) { g.stage = 4; g.slack = 0; setUi({ stage: 4 }); setCall(null); setNote('She has settled on the new tack. Now, and only now, the traveller.'); spots() }
      }
    })
  })
  return (
    <>
      <Goal title="Mainsheet through the tack: lines jammed, slack in, then the traveller" hold={0.3} doneText="Boom across, no loop of slack, traveller up. Done." onDone={() => {}}
        checks={[
          { label: 'Traveller lines jammed', ok: ui.stage >= 2, off: 'Tap the traveller lines before the turn.' },
          { label: 'Settled on the new tack', ok: ui.stage >= 4, off: 'Drag the mainsheet in as the boom comes across: no loop of slack.' },
          { label: 'Traveller up to windward', ok: ui.stage >= 5, off: 'Now tap the traveller car.' },
        ]}>{call && <div style={{ marginTop: '.3rem', fontWeight: 700, fontSize: '1.05em' }}><span style={{ opacity: 0.6, fontWeight: 500 }}>{call.who}: </span>“{String(call.text).replace(/[“”]/g, '')}”</div>}{note && <div style={{ marginTop: '.3rem', fontSize: '.8125rem', lineHeight: 1.4, opacity: 0.85 }}>{note}</div>}</Goal>
      {(ui.stage === 2 || ui.stage === 3 || ui.stage === 5) && <Panel at="br">
        {ui.stage === 5 && <Btn tone="pop" onClick={() => again.current?.()}>Tack back</Btn>}
      </Panel>}
    </>
  )
}
