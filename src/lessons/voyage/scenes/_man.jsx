import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useWorld } from '../../../world/Stage3D.jsx'
import { Rope } from '../../../world/rope.js'
import { Btn, Call, Hint, Panel, Readout, Goal } from '../../../world/ui.jsx'
import { bt } from '../../../boats.js'

// Shared by the deck, tack and gybe scenes: a scene effect with safe timers, the turns of rope and the
// handle drawn on the boat's own winches, a press-and-hold button, and the headsail trimmer's job
// (the same hands in a tack and in a gybe, only the calls differ).

export const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

/** A scene's one effect. setup(ctx) runs after mount; ctx.tick / ctx.after / ctx.own clean up by themselves. */
export function useStage(setup, deps = []) {
  const world = useWorld()
  useEffect(() => {
    let live = true
    const offs = [], timers = new Set()
    // timers run on the world's clock, so they keep step with the sailing on a slow device and stop when the picture sleeps
    offs.push(world.onTick((dt) => { for (const t of [...timers]) { t.left -= dt; if (t.left <= 0) { timers.delete(t); if (live) t.fn() } } }))
    const ctx = {
      world,
      get live() { return live },
      tick(fn, order) { const off = world.onTick(fn, order); offs.push(off); return off },
      own(off) { offs.push(off) },
      after(secs, fn) { const t = { left: secs, fn }; timers.add(t); return t },
      wait(secs) { return new Promise((res) => ctx.after(secs, res)) },
      boat(fn) { world.boat.ready.then(() => { if (live) fn(world.boat) }) },
      /** Views are written for the 12.4 m cruiser: on another boat, step back (or in) in proportion. */
      frame(view, cockpit, maxK = Infinity) {
        const b = world.boat, k = (b.dims?.loa || 12.43) / 12.43
        if (Math.abs(k - 1) < 0.05) return
        const t = view.target.map((v) => v * k)
        if (cockpit) { // keep the cockpit (winches to wheel) where it was in the picture
          const hz = b.local('a_helm', new THREE.Vector3()).z, wz = b.has?.('a_winch_primary_s') ? b.local('a_winch_primary_s', new THREE.Vector3()).z : hz - 1.5 * k
          t[2] = (hz + wz) / 2 + (view.target[2] - 4.5) * Math.min(k, 1) * 0.7
        }
        // people do not shrink with the boat: on a small boat a cockpit view must not close in as far as the hull does
        const kr = cockpit ? Math.min(Math.max(k, 0.8), maxK) : k
        world.cam.go({ ...view, r: view.r * kr, target: t }, { dur: 0 })
      },
    }
    const end = setup(ctx)
    return () => { live = false; offs.forEach((f) => f()); timers.clear(); end?.() }
  }, deps)
  return world
}

/** Turns of sheet and a handle on one of the boat's primary winches. set({ turns, handle, spin }) */
export function winchGear(world, anchor, color = 0xf4f1ea) {
  const boat = world.boat, root = new THREE.Group()
  boat.inner.add(root)
  root.position.copy(boat.local(anchor, new THREE.Vector3()))
  const rope = new Rope({ color, radius: 0.012, flecks: 0xc8102e, radialSegments: 6, maxPoints: 160 })
  root.add(rope.mesh)
  const handle = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: 0.9, roughness: 0.35 })
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.022, 0.27), steel); arm.position.set(0, 0.03, 0.125)
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0x1d1b18, roughness: 0.7 })); grip.position.set(0, 0.1, 0.25)
  handle.add(arm, grip); handle.traverse((o) => { o.castShadow = true }); handle.visible = false
  root.add(handle)
  let turns = -1
  const R = 0.085
  const api = {
    root,
    set({ turns: n, handle: h, spin } = {}) {
      if (h != null) handle.visible = !!h
      if (spin) handle.rotation.y -= spin
      if (n != null && n !== turns) {
        turns = n
        rope.mesh.visible = n > 0
        if (n > 0) {
          const pts = [], steps = Math.round(n * 14)
          for (let i = 0; i <= steps; i++) { const a = -(i / 14) * Math.PI * 2, y = -0.17 + (i / 14) * 0.026; pts.push(new THREE.Vector3(Math.sin(a) * R, y, Math.cos(a) * R)) }
          rope.setPath(pts, { tension: 0.5 })
        }
      }
      return api
    },
    remove() { rope.dispose(); root.removeFromParent(); steel.dispose() },
  }
  return api
}

/** A grip that stands in for a hold button: while it is dragged past a small dead band, `held.current` is `name`;
 *  let go and it springs back. `spec` is the rest of a world.grab spec (at, axis, label, verbs, enabled…). */
export function holdGrip(w, ctx, held, name, spec) {
  let v = 0
  const off = () => { v = 0; if (held.current === name) held.current = null }
  const g = w.grab?.add?.({ kind: 'pull', spring: true, rest: 0, min: 0, max: 1, travel: 0.7, gauge: false, value: () => v,
    set: (x) => { v = x; if (x > 0.1) held.current = name; else if (held.current === name) held.current = null }, onEnd: off, ...spec }) || null
  ctx.own(() => { off(); try { g?.remove() } catch { /* the world was reset first */ } })
  return g
}

/** A button that does its thing for as long as it is held (pointer, Space or Enter). `held` is a ref the tick reads. */
export function Hold({ held, name, children, tone = 'pop', disabled }) {
  const [down, setDown] = useState(false)
  const set = (v) => { held.current = v ? name : (held.current === name ? null : held.current); setDown(v) }
  useEffect(() => () => { if (held.current === name) held.current = null }, [])
  const key = (v) => (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat || !v) set(v) } }
  return (
    <Btn tone={tone} on={down} disabled={disabled} style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); set(true) }} onPointerUp={() => set(false)} onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)} onContextMenu={(e) => e.preventDefault()} onKeyDown={key(true)} onKeyUp={key(false)} onBlur={() => set(false)}>
      {children}
    </Btn>
  )
}

const VIEW = (w) => (w.width < 600 ? { target: [0, 2.6, 2.2], az: 180, el: 34, r: 12.5 } : { target: [0, 2.6, 1.6], az: 176, el: 30, r: 10 })
const other = (s) => (s === 's' ? 'p' : 's')
const SIDE = { p: 'port', s: 'starboard' }

// The wording of the two manoeuvres. Courses are for wind from 0: `a` on port tack, `b` on starboard.
const KINDS = {
  tack: { a: 45, b: 315, kn: 12, ask: 'Ready about?', go: 'Helm’s a-lee!', ho: 'Lee-ho!', hoName: 'Lee-ho', again: 'Tack back' },
  gybe: { a: 150, b: 210, kn: 14, standby: 'Stand by to gybe', ask: 'Ready to gybe?', go: 'Helm to weather!', ho: 'Gybe-ho!', hoName: 'Gybe-ho', again: 'Gybe back' },
}

/** The headsail trimmer's job through a tack or a gybe, in real time, on the boat's own winches. */
export function HeadsailJob({ kind, done }) {
  const K = KINDS[kind]
  const [ui, setUi] = useState({ phase: 'sail', call: null, tone: 'call', who: 'Skipper', note: null, tailed: false, handle: false, hard: false })
  const [nums, setNums] = useState({ speed: 0, dead: 0, trim: 0 })
  const held = useRef(null)
  const act = useRef({})
  useStage((ctx) => {
    const w = ctx.world
    w.reset({
      place: 'sea', wind: { from: 0, kn: K.kn }, boat: { heading: K.a, sails: 'up', speed: 5, jibSide: 's' },
      sim: { autoTrim: false, autoHelm: K.a }, cam: VIEW(w), orbit: true,
    })
    w.boat.moving = true
    // everything the tick and the taps share
    const g = { phase: 'sail', work: 's', turnsLazy: 0, flaked: false, handleReady: false, safety: true, released: false, crossed: false, crossT: 0, relT: 0,
      tailed: false, handle: false, hard: false, target: K.b, dead: 0, counting: false, early: false, late: false, gear: null, mainIn: false, runs: 0 }
    const put = (patch) => setUi((u) => ({ ...u, ...patch }))
    const say = (text, tone = 'call', who = 'Skipper') => put({ call: text, tone, who })
    const note = (text) => put({ note: text })
    const play = (n) => w.audio?.play?.(n)

    ctx.boat((boat) => {
      const st = boat.state
      st.mainsheet = w.sim.bestSheet(w.sim.twaOf(st.heading)); st.jibsheet = w.sim.bestSheet(w.sim.twaOf(st.heading), 'jib')
      g.gear = { s: winchGear(w, 'a_winch_primary_s'), p: winchGear(w, 'a_winch_primary_p') }
      ctx.own(() => { g.gear.s.remove(); g.gear.p.remove() })
      // hands on the new sheet: drag its tail to haul hand over hand; then swing the handle round to grind (back to ease)
      const newWinch = (dy, dz) => (v) => { const p = boat.local('a_winch_primary_' + other(g.work), v || new THREE.Vector3()); if (!p) return false; p.y += dy; p.z += dz; boat.inner.updateWorldMatrix(true, false); return p.applyMatrix4(boat.inner.matrixWorld) }
      const bdir = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(boat.group.quaternion).normalize()
      holdGrip(w, ctx, held, 'tail', { id: 'tail', at: newWinch(0.34, 0.95), axis: () => bdir(0, 0.25, 1), label: 'New sheet: haul it in', verbs: ['', 'haul'],
        enabled: () => g.released && g.phase !== 'done' && !g.tailed && g.turnsLazy >= 3 })
      let gv = 0
      const gg = w.grab?.add?.({ id: 'grind', kind: 'turn', centre: newWinch(0.16, 0), normal: () => bdir(0, 1, 0), radius: 0.5, gauge: false, value: () => gv,
        set: (x) => { const d = x - gv; gv = x; if (Math.abs(d) > 1e-4) { g.gripHeld = d > 0 ? 'grind' : 'ease'; g.gripT = w.time; held.current = g.gripHeld } },
        onEnd: () => { if (g.gripHeld) { if (held.current === g.gripHeld) held.current = null; g.gripHeld = null } },
        label: 'Winch handle: grind', verbs: ['ease', 'grind'], enabled: () => g.handle && g.phase !== 'done' })
      ctx.own(() => { try { gg?.remove() } catch { /* reset first */ } })
      w.crew.add({ id: 'helm', at: 'a_helm', pose: 'helm', look: 0, color: 0x2f6fb0 })
      if (kind === 'gybe') w.crew.add({ id: 'main', at: 'a_companionway', pose: 'tail', look: 0, color: 0x3f8f4e })
      // the learner's own body: at the working winch until the sheet is let go, then across to the new one
      const root = w.crew.get('helm')?.object.parent, sole = boat.dims.cockpitSoleY || 0.62, wz = boat.anchor('a_winch_primary_s')
      if (root && wz) {
        const lz = root.worldToLocal(wz.clone ? wz.clone() : wz).z
        g.youAt = (side) => [side === 's' ? 0.36 : -0.36, sole, lz + 0.05]
        g.you = w.crew.add({ id: 'you', at: g.youAt(g.work), parent: root, pose: 'stand', look: g.work === 's' ? 90 : 270, color: 0xd9482b })
      }
      ctx.frame(VIEW(w), true)
      begin()
    })

    const drawGear = () => {
      if (!g.gear) return
      const lazy = other(g.work)
      const wTurns = g.released ? 0 : 4 + (g.safety ? 1 : 0)
      g.gear[g.work].set({ turns: wTurns, handle: false })
      g.gear[lazy].set({ turns: g.turnsLazy + (g.tailed ? 1 : 0) + (g.phase === 'done' ? 1 : 0), handle: g.handle })
    }
    const spots = () => {
      const lazy = other(g.work), W = 'a_winch_primary_' + g.work, Lz = 'a_winch_primary_' + lazy, list = []
      const ph = w.width < 600, sideOf = (s) => (ph ? (s === 'p' ? 'r' : 'l') : s === 'p' ? 'l' : 'r')
      const sole = { boat: [g.work === 's' ? 0.8 : -0.8, (w.boat.dims.cockpitSoleY || 0.62) + 0.5, 3.1] }
      if (g.phase === 'ready') {
        list.push({ id: 'flake', at: sole, label: g.flaked ? 'Sheet flaked, clear to run' : 'Working sheet: in a heap', sub: g.flaked ? null : 'tap to flake it', state: g.flaked ? 'done' : 'pulse', side: 'b', onTap: () => A.flake() })
        list.push({ id: 'lazy', at: Lz, label: g.turnsLazy >= 3 ? 'Lazy winch: three turns on' : `Lazy winch: ${g.turnsLazy} turn${g.turnsLazy === 1 ? '' : 's'}`, sub: g.turnsLazy >= 3 ? null : 'tap to lay a turn, clockwise', state: g.turnsLazy >= 3 ? 'done' : 'pulse', side: sideOf(lazy), onTap: () => A.turn() })
        list.push({ id: 'handle', at: 'a_winch_handle', label: g.handleReady ? 'Handle in hand' : 'Winch handle', sub: g.handleReady ? null : ph ? 'tap: have it ready' : 'tap: have it ready, not on the winch', state: g.handleReady ? 'done' : 'pulse', side: 'b', onTap: () => A.handleReady() })
      }
      if (['ready', 'helm', 'ho'].includes(g.phase) && !g.released && !(ph && g.phase === 'ready')) {
        const urgent = g.phase === 'ho' || (g.phase === 'helm' && !g.safety && false)
        list.push({ id: 'work', at: W, side: sideOf(g.work),
          label: g.safety ? 'Working winch: safety turn on' : g.phase === 'ho' ? 'LET GO!' : 'Safety turn off: ready to let go',
          sub: g.safety ? (g.phase === 'ready' ? 'leave it for now' : 'tap: safety turn off') : 'tap to spin the turns off',
          state: (g.phase === 'helm' && g.safety) || urgent ? 'pulse' : g.phase === 'ready' ? 'ghost' : 'on', onTap: () => A.work() })
      }
      if (g.released && g.phase !== 'done') {
        const label = !g.tailed ? (g.turnsLazy < 3 ? `New winch: ${g.turnsLazy} turns` : 'New winch: tail the sheet in') : !g.handle ? 'In the self-tailer' : 'Handle on: grind'
        const sub = g.turnsLazy < 3 ? 'tap to lay a turn' : !g.tailed ? (g.hard ? 'tap: fourth turn, into the self-tailer' : null) : !g.handle ? 'tap: handle on' : 'tap when she is trimmed: handle away'
        list.push({ id: 'new', at: Lz, label, sub, state: (g.turnsLazy < 3 || (g.hard && !g.tailed) || (g.tailed && !g.handle)) ? 'pulse' : 'on', side: sideOf(lazy), onTap: () => A.fresh() })
      }
      w.spots.set(list)
      drawGear()
      put({ phase: g.phase, tailed: g.tailed, handle: g.handle, hard: g.hard, lazy: g.turnsLazy, released: g.released })
    }

    // the learner's hands
    const A = act.current = {
      flake() { if (!g.flaked) { g.flaked = true; play('click'); spots() } },
      turn() { if (g.turnsLazy < 3) { g.turnsLazy++; play('creak'); spots() } },
      handleReady() { if (!g.handleReady) { g.handleReady = true; play('click'); spots() } },
      yes() {
        if (g.phase !== 'ready') return
        say('Yes!', 'reply', 'You'); play('pop')
        g.phase = 'wait'; spots()
        ctx.after(1.6, () => { if (kind === 'gybe') { g.mainIn = true; say('Main coming in…', 'call', 'Mainsheet') } else goHelm() })
      },
      work() {
        if (g.released) return
        if (g.safety) {
          g.safety = false; play('click')
          if (g.phase === 'ready') note('Not yet. The safety turn stays on until the helm goes down: it is what stops the sheet being kicked out of the jaws.')
          spots(); return
        }
        A.letGo()
      },
      letGo() {
        if (g.released || !['ready', 'wait', 'helm', 'ho'].includes(g.phase)) return
        g.released = true; g.relT = w.time; g.counting = true
        if (g.crossed) note(null)
        play('whoosh'); play('flog')
        const st = w.boat.state
        w.boat.set({ jibsheet: 0 }, { dur: 0.35 })
        st.jibSide = 'auto'
        if (!g.crossed) {
          g.early = true
          note(kind === 'tack'
            ? 'Let go before “Lee-ho”: the sail is flogging on the old side and she is losing the speed she needs to get round.'
            : `Let go before “Gybe-ho”: the ${bt('headsail')} has blown forward round the front of the forestay. The new sheet has to drag it all the way back.`)
        }
        if (g.phase === 'ready' || g.phase === 'wait') { if (g.phase === 'ready') say('We are going anyway!', 'call'); ctx.after(1.2, goHelm) }
        spots()
      },
      fresh() {
        if (!g.released || g.phase === 'done') return
        if (g.turnsLazy < 3) { g.turnsLazy++; play('creak'); spots(); return }
        if (!g.tailed) { if (!g.hard) { note('Pull the slack in by hand first: drag the tail of the new sheet. The self-tailer comes when it goes hard.'); return } g.tailed = true; play('click'); spots(); return }
        if (!g.handle) { g.handle = true; play('thunk'); spots(); return }
        A.tidy()
      },
      tidy() {
        if (!g.handle && !g.tailed) return
        g.handle = false; g.phase = 'done'; g.counting = false; play('click')
        const o = w.sim.out
        note(o.jibTrim < -0.25 ? 'Handle away, safety turn on. The sail is still lifting at the luff: a little more sheet would have her flying.'
          : o.jibTrim > 0.3 ? 'Handle away, safety turn on. She is sheeted a bit hard: the leeward tell tales are hanging. If in doubt, let it out.'
            : 'Handle away, safety turn on, lines tidied. That is the whole job.')
        say(null); spots(); done?.()
      },
      again() { g.runs++; begin(true) },
    }

    function begin(swap) {
      const st = w.boat.state
      if (swap) { g.work = other(g.work); g.target = g.target === K.b ? K.a : K.b }
      Object.assign(g, { phase: 'sail', turnsLazy: 0, flaked: false, handleReady: false, safety: true, released: false, crossed: false, tailed: false, handle: false, hard: false, dead: 0, counting: false, early: false, late: false, mainIn: false, lateSaid: false })
      st.jibSide = g.work
      note(null); say(null); spots()
      ctx.after(swap ? 2.5 : 3.5, () => {
        if (K.standby) { say(K.standby); ctx.after(2.2, ask) } else ask()
      })
    }
    function ask() { g.phase = 'ready'; say(K.ask); play('bell'); spots() }
    function goHelm() {
      if (g.phase === 'helm' || g.phase === 'ho' || g.phase === 'done') return
      g.phase = 'helm'; g.mainIn = false
      say(K.go); play('creak'); w.cam.followHeading = true
      ctx.after(0.7, () => { w.sim.course = g.target }) // the call, a beat, then the wheel goes over
      w.crew.get('helm')?.pose('helm')
      spots()
    }

    ctx.tick((dt) => {
      const boat = w.boat, st = boat.state, sim = w.sim, o = sim.out
      if (!g.gear || !sim.active) return
      if (g.gripHeld && w.time - g.gripT > 0.25) { if (held.current === g.gripHeld) held.current = null; g.gripHeld = null } // the handle has stopped going round
      const twa = o.twa, a = Math.abs(twa)
      // somebody else is on the mainsheet: in a gybe they centre the boom first, and ease it once she is through
      let main = sim.bestSheet(twa)
      if (kind === 'gybe' && (g.mainIn || g.phase === 'helm' || (g.phase === 'ho' && w.time - g.crossT < 1.2))) main = 1
      st.mainsheet = damp(st.mainsheet, main, main > st.mainsheet ? 1.1 : 1.6, dt)
      if (g.mainIn && st.mainsheet > 0.93) { g.mainIn = false; goHelm() }
      // through the wind?
      const newSide = g.target === K.b ? twa > 0 : twa < 0
      if (g.phase === 'helm' && newSide && (kind === 'tack' ? a > 3 : a < 177)) {
        g.phase = 'ho'; g.crossed = true; g.crossT = w.time
        say(K.ho); play('bell'); if (!g.released) play('flog'); spots()
      }
      if (g.phase === 'ho' && !g.released && !g.lateSaid && w.time - g.crossT > 3) {
        g.lateSaid = true; g.late = true
        note(kind === 'tack' ? 'She is through the wind and the old sheet is still made fast: the sail is aback, pressed against the rigging, and it is stopping her. Let go!'
          : 'The old sheet is still made fast: the sail is held aback on the wrong side. Let go!')
      }
      // the new sheet: hand over hand while the sail is light, then the winch
      const best = sim.bestSheet(twa, 'jib'), lazyOk = g.turnsLazy >= 3
      if (g.released && g.phase !== 'done') {
        const slow = g.early && kind === 'gybe' ? 0.3 : 1
        if (held.current === 'tail' && lazyOk && !g.tailed) {
          const lim = best * 0.78
          if (st.jibsheet < lim) st.jibsheet = Math.min(lim, st.jibsheet + dt * 0.55 * slow)
          else if (!g.hard) { g.hard = true; play('creak'); spots() }
          g.gear[other(g.work)].set({ spin: dt * 5 })
        }
        if (held.current === 'grind' && g.handle) {
          st.jibsheet = Math.min(1, st.jibsheet + dt * 0.085 * slow)
          g.gear[other(g.work)].set({ spin: dt * 7 })
          g._rt = (g._rt || 0) + dt; if (g._rt > 0.12) { g._rt = 0; play('ratchet') }
        }
        if (held.current === 'ease' && g.tailed) st.jibsheet = Math.max(0, st.jibsheet - dt * 0.1)
      }
      if (g.counting) { if (g.crossed && Math.abs(o.jibTrim) < 0.25 && st.jibsheet > best * 0.8) g.counting = false; else g.dead += dt }
      // the figure follows the hands: stands by the loaded winch, crosses when the sheet has gone, tails, then grinds
      if (g.you) {
        const side = g.released ? other(g.work) : g.work, to = g.youAt(side), pos = g.you.object.position
        const dx = to[0] - pos.x, far = Math.abs(dx) > 0.03
        if (far) pos.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 1.5)
        const want = far ? 'walk' : held.current === 'grind' && g.handle ? 'grind' : held.current === 'tail' || held.current === 'ease' ? 'tail'
          : g.phase === 'done' || g.phase === 'sail' ? 'stand' : !g.released && !g.safety ? 'tail' : g.released && g.turnsLazy < 3 ? 'crouch' : 'stand'
        if (g.you.poseName !== want) g.you.pose(want, { dur: 0.25 })
        if (g.you._face !== side && !far) { g.you._face = side; g.you.look(side === 's' ? 90 : 270) }
        if (far && g.you._face !== 'x') { g.you._face = 'x'; g.you.look(dx > 0 ? 90 : 270) }
      }
      // the old winch spins as the sheet runs out
      if (g.released && w.time - g.relT < 0.7) g.gear[g.work].set({ spin: -dt * 22 })
      g._ui = (g._ui || 0) + dt
      if (g._ui > 0.2) { g._ui = 0; setNums({ speed: o.speed, dead: g.dead, trim: o.jibTrim }) }
    })
  }, [kind])

  const A = act.current, p = ui.phase
  const trimWord = nums.trim < -0.25 ? 'lifting: more sheet' : nums.trim > 0.3 ? 'stalled: ease a touch' : 'flying'
  return (
    <>
      <Goal title={`Your winches through the ${kind}: old sheet off on the call, new sheet in fast`} hold={0.3} doneText={`${bt('headsail')} drawing on the new side. That is the whole job.`} onDone={() => {}}
        checks={[
          { label: 'New winch loaded, “Yes!”', ok: p !== 'sail' && p !== 'ready', off: p === 'ready' ? 'Tap the glowing points to get ready, then shout “Yes!”' : 'Listen for the skipper’s call.' },
          { label: `Old sheet off on “${kind === 'gybe' ? 'Gybe' : 'Lee'}-ho!”`, ok: !!ui.released, off: p === 'ho' ? 'Now: tap the old winch and throw the turns off.' : 'Hold it. Not until the call.' },
          { label: 'Slack in by hand', ok: !!ui.tailed || p === 'done', off: (ui.lazy ?? 0) < 3 ? 'Tap the new winch: three turns on, clockwise, before you pull.' : ui.hard ? 'It has gone hard: tap the new winch, fourth turn, into the self-tailer.' : 'Drag the tail of the new sheet: hand over hand, before she fills.' },
          { label: 'Tell tales flying', ok: p === 'done', off: ui.handle ? 'Swing the handle round and round until she stops lifting (backwards eases). Then tap the winch: handle away.' : 'Tap the new winch: handle on.' },
        ]}>{ui.call && <div style={{ marginTop: '.3rem', fontWeight: 700, fontSize: '1.05em' }}><span style={{ opacity: 0.6, fontWeight: 500 }}>{ui.who}: </span>“{String(ui.call).replace(/[“”]/g, '')}”</div>}{ui.note && <div style={{ marginTop: '.3rem', fontSize: '.8125rem', lineHeight: 1.4, opacity: 0.85 }}>{ui.note}</div>}</Goal>
      <Panel at="br">
        <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Readout label="Speed" value={nums.speed.toFixed(1)} unit="kn" />
          {nums.dead > 0.3 && <Readout label="Sail not driving" value={nums.dead.toFixed(1)} unit="s" />}
          {(ui.tailed || p === 'done') && <Readout label="Tell tales" value={trimWord} />}
          {p === 'ready' && <Btn tone="pop" onClick={() => A.yes?.()}>Shout “Yes!”</Btn>}
          {p === 'done' && <Btn tone="pop" onClick={() => A.again?.()}>{KINDS[kind].again}</Btn>}
        </div>
      </Panel>
    </>
  )
}
