import { useRef, useState } from 'react'
import * as THREE from 'three'
import { Btn, Call, Hint, Panel, Readout, Seg, Goal } from '../../../world/ui.jsx'
import { HeadsailJob, damp, useStage, wrap180 } from './_man.jsx'
import { sheetGrip } from './_sailing.jsx'

// Lesson `gybe` · Gybing. Open sea, wind from 0, 14 kn. Broad reach on port tack is heading 150 (boom out to starboard);
// the gybe takes her to 210. Calls (handbook): "Stand by to gybe" · "Ready to gybe?" → "Yes" / "No!" · "Helm to weather" · "Gybe-ho".

const TOP = (w) => ({ target: [0, 3, 0], az: 180, el: 68, r: w.width < 600 ? 60 : 44 })
// GybeWatch: close enough to see the boom and the people under it; world frame, so the stern is seen swinging through the wind
const WATCH = (w) => ({ target: [0, 3.5, 0.5], az: 180, el: 50, r: w.width < 600 ? 50 : 31 })

/** A translucent fan at boom height: everything the boom can sweep. Rides and heels with the boat. */
export function boomFan(world, color = 0xc8102e, opacity = 0.2) {
  const b = world.boat, tack = b.local('a_main_tack', new THREE.Vector3()), end = b.local('a_boom_end', new THREE.Vector3())
  const r = end.distanceTo(tack) + 0.1
  const geo = new THREE.CircleGeometry(r, 40, Math.PI / 2 - 1.45, 2.9) // centred on "aft" (+Z) once laid flat
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }))
  m.rotation.x = Math.PI / 2 // the circle's +Y becomes +Z (aft)
  m.position.set(tack.x, tack.y - 0.12, tack.z)
  m.renderOrder = 5
  b.inner.add(m)
  return { mesh: m, remove() { m.removeFromParent(); geo.dispose(); m.material.dispose() } }
}

/* GybeWatch — LOOK. The same gybe twice, from above: with the main brought to the centre first, and with it left right out,
   when the boom slams across the whole cockpit (the fan shows what it sweeps) and she rounds up. */
export function GybeWatch({ done }) {
  const [call, setCall] = useState(null)
  const [mode, setMode] = useState('controlled')
  const [busy, setBusy] = useState(false)
  const [tag, setTag] = useState(null)
  const run = useRef(null)
  const modeRef = useRef(mode); modeRef.current = mode
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 14 }, boat: { heading: 150, sails: 'up', speed: 6 }, sim: { autoTrim: false, autoHelm: 150 }, cam: WATCH(w), orbit: true, followHeading: false })
    ctx.boat(() => ctx.frame(WATCH(w)))
    w.boat.moving = true
    w.fx.windStreaks(true, { density: 0.5 })
    w.fx.arrow({ flat: true, from: [11, -7], dir: 180, len: 7, color: 0x1d1b18, label: 'WIND', rel: 'boat' })
    const g = { stage: 0, to: 210, centre: false, round: 0, fan: null }
    ctx.own(() => g.fan?.remove())
    ctx.boat(() => { w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 }); w.crew.add({ id: 'm', at: 'a_companionway', pose: 'tail', look: 0, color: 0x3f8f4e }) })
    run.current = () => {
      if (g.stage) return
      const wild = modeRef.current === 'wild'
      g.stage = 1; setBusy(true); setTag(null); g.fan?.remove(); g.fan = null
      setCall({ who: 'Skipper', text: 'Stand by to gybe' })
      ctx.after(1.8, () => { setCall({ who: 'Skipper', text: 'Ready to gybe?' }); g.centre = !wild })
      ctx.after(wild ? 3.4 : 6.5, () => { setCall({ who: 'Crew', text: wild ? 'Er… yes?' : 'Yes!', tone: 'reply' }) })
      ctx.after(wild ? 4.8 : 8, () => { g.stage = 2; setCall({ who: 'Skipper', text: 'Helm to weather!' }); w.sim.course = g.to })
    }
    ctx.tick((dt) => {
      const st = w.boat.state, o = w.sim.out, sim = w.sim
      st.jibsheet = damp(st.jibsheet, sim.bestSheet(o.twa, 'jib'), 2.5, dt)
      const best = sim.bestSheet(o.twa)
      st.mainsheet = damp(st.mainsheet, g.centre ? 1 : best, g.centre ? 0.9 : 1.4, dt)
      if (g.stage === 2 && (g.to === 210 ? o.twa > 0 && o.twa < 178 : o.twa < 0 && o.twa > -178)) {
        g.stage = 3; setCall({ who: 'Skipper', text: 'Gybe-ho!', tone: g.centre ? 'call' : 'alarm' })
        if (!g.centre) {
          w.audio?.play?.('thunk'); w.audio?.play?.('flog'); g.fan = boomFan(w); g.round = 1
          ctx.after(0.25, () => w.audio?.play?.('thunk')); ctx.after(0.9, () => w.audio?.play?.('splash'))
          if (sim._s) sim._s.heel += (g.to === 210 ? 1 : -1) * 24 // the slam throws her over on her new leeward side
          w.crew.get('m')?.pose('crouch'); w.crew.get('helm')?.pose('crouch', { dur: 0.15 })
          ctx.after(2.6, () => { w.crew.get('m')?.pose('tail'); w.crew.get('helm')?.pose('helm') })
          setTag('Nobody brought the main in: the boom has swept the whole cockpit in under half a second, and she is rounding up.')
          sim.course = g.to + (g.to === 210 ? 38 : -38) // she rounds up toward the wind
          ctx.after(3.5, () => { sim.course = g.to })
        } else { w.audio?.play?.('creak'); setTag('Main centred first: the boom steps across a few degrees and is eased out on the new side.') }
        ctx.after(1.2, () => { g.centre = false })
      }
      if (g.stage === 3 && Math.abs(wrap180(st.heading - g.to)) < 4 && Math.abs(st.boom) > 40) {
        g.stage = 4
        ctx.after(1.5, () => { g.stage = 0; g.to = g.to === 210 ? 150 : 210; setBusy(false); setCall(null); done?.() })
      }
    })
    ctx.after(2, () => run.current?.())
  })
  return (
    <>
      {call ? <Call who={call.who} text={call.text} tone={call.tone} /> : <Hint>{tag || 'The stern goes through the wind. The sails stay full the whole way round.'}</Hint>}
      {call && tag && <div className="w3d-panel w3d-at-tl" style={{ maxWidth: 'min(18rem, max(9rem, calc(50% - 7.6rem)))', fontSize: '.8125rem', lineHeight: 1.4 }}>{tag}</div>}
      <Panel at="br">
        <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Seg options={[{ id: 'controlled', label: 'Controlled' }, { id: 'wild', label: 'Left to itself' }]} value={mode} onChange={setMode} />
          <Btn tone="pop" disabled={busy} onClick={() => run.current?.()}>{busy ? 'Gybing…' : 'Gybe'}</Btn>
        </div>
      </Panel>
    </>
  )
}

/* GybeMain — DO. The mainsheet through a gybe: haul the boom to the centre and jam the traveller before saying yes (or say "No!"),
   ease smoothly as she comes across. Say yes too soon and the boom comes over on its own; hold it in too long and she rounds up. */
export function GybeMain({ done }) {
  const [call, setCall] = useState(null)
  const [note, setNote] = useState(null)
  const [ui, setUi] = useState({ stage: 0, boom: 70 })
  const held = useRef(null)
  const act = useRef({})
  useStage((ctx) => {
    const w = ctx.world
    w.reset({ place: 'sea', wind: { from: 0, kn: 14 }, boat: { heading: 150, sails: 'up', speed: 6 }, sim: { autoTrim: false, autoHelm: 150 },
      cam: { target: [0, 2.8, 0.8], az: 180, el: 36, r: w.width < 600 ? 14.5 : 11.5 }, orbit: true })
    ctx.boat(() => ctx.frame({ target: [0, 2.8, 0.8], az: 180, el: 36, r: w.width < 600 ? 14.5 : 11.5 }, true))
    w.boat.moving = true
    const g = { stage: 0, to: 210, jam: false, crossT: 0, eased: false, slam: false, pinnedT: 0, fan: null, t: 0 }
    ctx.own(() => g.fan?.remove())
    // the mainsheet in the hand: drag it in to bring the boom to the middle (it gets heavy), drag it out to let it run
    ctx.boat(() => sheetGrip(w, { off: ctx.own }, 'main', { label: 'Mainsheet', spec: {
      enabled: () => g.stage >= 1 && g.stage <= 5,
      set: (v) => { const st = w.boat.state, best = w.sim.bestSheet(w.sim.out.twa); if (v > st.mainsheet) st.mainsheet = Math.min(1, v); else { st.mainsheet = Math.max(best, v); if (g.stage === 5) g.eased = true } },
      zone: () => { if (g.stage === 5) { const best = w.sim.bestSheet(w.sim.out.twa); return [Math.max(0, best - 0.07), Math.min(1, best + 0.07)] } return [0.92, 1] },
      load: () => 0.15 + 0.45 * w.boat.state.mainsheet,
      // seen from astern on either gybe: towards you and down hauls in, away and up lets it run
      axis: () => new THREE.Vector3(0, -0.5, 1).applyQuaternion(w.boat.group.quaternion).normalize(), travel: 2.2,
    } }))
    const say = (text, tone, who = 'Skipper') => setCall(text ? { who, text, tone } : null)
    const spots = () => {
      const list = []
      if (g.stage === 1 || g.stage === 2) list.push({ id: 'trav', at: 'a_mainsheet_deck', side: 't', label: g.jam ? 'Traveller lines jammed' : 'Traveller lines', sub: g.jam ? null : 'tap: take up the slack, jam both', state: g.jam ? 'done' : 'pulse', onTap: () => { g.jam = true; w.audio?.play?.('click'); spots() } })
      w.spots.set(list)
      w.boat.lineGlow(g.stage >= 1 && g.stage <= 4 ? 'mainsheet' : null)
      setUi((u) => ({ ...u, stage: g.stage, jam: g.jam }))
    }
    const start = () => {
      Object.assign(g, { stage: 0, jam: false, eased: false, slam: false, pinnedT: 0 }); g.fan?.remove(); g.fan = null
      setNote(null); say(null); spots()
      ctx.after(2.5, () => { g.stage = 1; say('Stand by to gybe'); spots(); setNote('Your station: the mainsheet. Get ready at it.') })
      ctx.after(5, ask)
    }
    const ask = () => { if (g.stage > 2) return; g.stage = 2; say('Ready to gybe?'); w.audio?.play?.('bell'); spots(); setNote('Haul the main in until the boom is over the middle of the boat. By hand at first; it gets heavy.') }
    const A = act.current = {
      yes() {
        if (g.stage !== 2) return
        say('Yes!', 'reply', 'You'); g.stage = 3; spots()
        const centred = Math.abs(w.boat.state.boom) < 12
        setNote(centred ? (g.jam ? 'Boom centred, traveller jammed. Now watch the boom.' : 'Boom centred. (The traveller lines are still loose: the car will bang across.)') : 'You said yes with the boom still out there…')
        ctx.after(1.6, () => { g.stage = 4; say('Helm to weather!'); w.sim.course = g.to; spots() })
      },
      no() {
        if (g.stage !== 2) return
        say('NO!', 'alarm', 'You (arm in the air)')
        setNote('Good call. If you are not ready, say so, and put an arm up: a shout gets lost in the wind. The skipper waits.')
        ctx.after(5, () => { if (g.stage === 2) say('Ready to gybe?') })
      },
      again() { g.to = g.to === 210 ? 150 : 210; start() },
    }
    ctx.boat(() => { w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 }); w.crew.add({ id: 'j', at: 'a_seat_p1', pose: 'sit', look: 90, color: 0xd9a21b }); start() })
    ctx.tick((dt) => {
      const st = w.boat.state, o = w.sim.out, sim = w.sim
      st.jibsheet = damp(st.jibsheet, sim.bestSheet(o.twa, 'jib'), 2.5, dt)
      const best = sim.bestSheet(o.twa)
      if (g.stage < 1 || g.stage >= 6) st.mainsheet = damp(st.mainsheet, best, 1.5, dt)
      else {
        const h = held.current
        if (h === 'haul') { st.mainsheet = Math.min(1, st.mainsheet + dt * (st.mainsheet < 0.6 ? 0.3 : 0.11)); g.t += dt; if (st.mainsheet >= 0.6 && g.t > 0.13) { g.t = 0; w.audio?.play?.('ratchet') } }
        if (h === 'ease') { st.mainsheet = Math.max(best, st.mainsheet - dt * 0.4); if (g.stage === 5) g.eased = true }
      }
      const through = g.to === 210 ? o.twa > 0 && o.twa < 178 : o.twa < 0 && o.twa > -178
      if (g.stage === 4 && through) {
        g.stage = 5; g.crossT = w.time
        if (st.mainsheet < 0.75) {
          g.slam = true; say('Gybe-ho!', 'alarm'); w.audio?.play?.('thunk'); w.audio?.play?.('flog'); g.fan = boomFan(w)
          setNote('The boom came across on its own, all the way, in under half a second. This is the gybe that breaks gear and heads. Centre it first, then say yes.')
          sim.course = g.to + (g.to === 210 ? 30 : -30); ctx.after(3, () => { sim.course = g.to })
        } else { say('Gybe-ho!'); w.audio?.play?.('creak'); setNote('She is through. Ease the sheet out smoothly on the new side.') }
        spots()
      }
      if (g.stage === 5) {
        if (!g.slam && st.mainsheet > 0.8) {
          g.pinnedT += dt
          if (g.pinnedT > 2.2 && !g.round) { g.round = true; sim.course = g.to + (g.to === 210 ? 32 : -32); setNote('Held in hard, the main is driving her round toward the wind and laying her over. Ease!') }
        } else if (g.round) { g.round = false; sim.course = g.to }
        if (Math.abs(st.mainsheet - best) < 0.07 && w.time - g.crossT > 1.5) {
          g.stage = 6; sim.course = g.to; say(null); spots(); done?.()
          setNote(g.slam ? 'Trimmed on the new gybe. Go again, and this time bring the boom in before you answer.' : 'Eased and trimmed on the new gybe. Controlled all the way: that is the job.')
        }
      }
      g.u = (g.u || 0) + dt; if (g.u > 0.15) { g.u = 0; setUi((u) => ({ ...u, boom: Math.abs(st.boom), heel: Math.abs(o.heel) })) }
    })
  })
  const A = act.current, s = ui.stage
  return (
    <>
      <Goal title="Mainsheet through the gybe: boom to the middle first, then let it run" hold={0.3} doneText="A soft gybe: the boom crossed on a short sheet and ran out under control." onDone={() => {}}
        checks={[
          { label: 'Boom centred before “Yes!”', ok: s >= 3, off: s === 2 ? (ui.boom < 12 ? 'Centred. Say “Yes!”' : 'Drag the mainsheet in until the boom is over the middle. Not ready? Say “No!”') : 'Stand by: wait for “Ready to gybe?”' },
          { label: 'Stern through the wind', ok: s >= 5, off: 'Hold her there. Wait for “Gybe-ho!”' },
          { label: 'Sheet eased out on the new side', ok: s >= 6, off: 'Now drag the mainsheet out: let it run smoothly to the green.' },
        ]}>{call && <div style={{ marginTop: '.3rem', fontWeight: 700, fontSize: '1.05em' }}><span style={{ opacity: 0.6, fontWeight: 500 }}>{call.who}: </span>“{String(call.text).replace(/[“”]/g, '')}”</div>}{note && <div style={{ marginTop: '.3rem', fontSize: '.8125rem', lineHeight: 1.4, opacity: 0.85 }}>{note}</div>}</Goal>
      <Panel at="br">
        <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Readout label="Boom off centre" value={Math.round(ui.boom)} unit="°" tone={ui.boom < 10 ? 'good' : undefined} />
          {s === 2 && <><Btn tone="pop" onClick={() => A.yes?.()}>“Yes!”</Btn><Btn onClick={() => A.no?.()}>“No!”</Btn></>}
          {s === 6 && <Btn tone="pop" onClick={() => A.again?.()}>Gybe back</Btn>}
        </div>
      </Panel>
    </>
  )
}

/* GybeJib — DO. The headsail sheets through a gybe: the same hands as in the tack, with the one rule that matters here:
   hold the old sheet until "Gybe-ho". Let go early and the sail blows forward and takes four times as long to get back. */
export function GybeJib({ done }) { return <HeadsailJob kind="gybe" done={done} /> }
