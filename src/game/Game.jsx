// "Go sailing": the open-water game. The picture takes the page; the HUD lies over it. See docs/game.md.
import { useEffect, useRef, useState } from 'react'
import Stage3D, { useWorld } from '../world/Stage3D.jsx'
import { D2R, ORDER } from '../world/const.js'
import { installAlive } from './alive.js'
import { createGame, createUi } from './runtime.js'
import { createInput } from './input.js'
import * as store from './save.js'
import Hud from './hud.jsx'
import './game.css'
import { installChartLook } from './chart/look.js'
import { SheetFrame, useSheetClip } from './chart/Sheet.jsx'
import './chart/sheet.css'
import { lookFlags } from './things.js'

// The archipelago, the things in it and the passages are content modules; a stand-in covers any that is missing.
const found = import.meta.glob('./{map,things,quests}.js')
async function loadContent() {
  const stubs = await import('./dev-stubs.js')
  const get = async (name) => { try { return (await found[`./${name}.js`]?.()) || null } catch (e) { console.error('[game] ' + name + '.js failed to load', e); return null } }
  const [map, things, quests] = await Promise.all([get('map'), get('things'), get('quests')])
  return {
    buildMap: map?.buildMap || stubs.buildMap,
    things: things || stubs.things,
    QUESTS: quests?.QUESTS?.length ? quests.QUESTS : stubs.QUESTS,
    roam: quests?.roam, roamTick: quests?.roamTick, // bottles and landmarks, for free sailing too
  }
}

const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180

function Play() {
  const world = useWorld()
  const [game, setGame] = useState(null)
  const uiRef = useRef(null)
  if (!uiRef.current) uiRef.current = createUi()
  const ui = uiRef.current
  const act = useRef({})
  const [look, setLook] = useState(null)
  useSheetClip(world, look)

  useEffect(() => {
    if (!world) return
    let live = true, g = null, input = null
    const offs = []
    loadContent().then((content) => {
      if (!live) return
      const place = 'open' // the whole-sky, whole-sea place in src/world/env.js
      const L = world.boat.dims?.loa || 12.4
      const tall = innerHeight > innerWidth * 1.2 // a phone held upright: stand further back and higher, so the hull clears the thumbs
      // well outside the boat, low on her windward quarter: the whole of her is in the picture, and the water ahead beside her
      const QUARTER = tall ? 10 : 18
      const chase = { frame: 'boat', target: [0, L * (tall ? 0.26 : 0.4), 0], az: 180 - QUARTER, el: tall ? 11 : 6.5, r: L * (tall ? 5 : 3.7), fov: tall ? 56 : 45, rMin: L * 1.4, rMax: L * 9, elMin: 3, elMax: 80 }
      const near = { ...chase, r: L * (tall ? 3.6 : 2.4), el: chase.el + 2 }
      world.reset({ place, time: 'day', wind: { from: 250, kn: 12 }, boat: { main: 1, jib: 1 }, sim: { autoTrim: false, drift: true }, cam: chase, orbit: true, cut: true })
      const map = content.buildMap(world)
      g = createGame(world, ui, { map, QUESTS: content.QUESTS, things: content.things, roam: content.roam, roamTick: content.roamTick })
      offs.push(installAlive(g)) // burgee, cat's paws, shallows, the long view
      // the living chart: sea, land and sky are redrawn as ink on the page (src/game/chart)
      const lk = installChartLook(world)
      lookFlags.chart = true
      lk.restyle(map.group)
      for (const p of Object.values(map.places || {})) if (p.name && p.kind !== 'mark') lk.label(p.name, p.x, p.z + 26, { kind: p.kind === 'reef' || p.kind === 'lane' || p.kind === 'rock' ? 'water' : 'place', size: p.kind === 'harbour' || p.kind === 'village' ? 15 : 12 })
      { // the compass rose goes where a chart puts it: in the widest piece of open deep water
        let best = null, bs = -1
        const half = map.size / 2, pl = Object.values(map.places || {})
        for (let x = -half + 300; x <= half - 300; x += 100) for (let z = -half + 300; z <= half - 300; z += 100) {
          let sc = Math.min(map.depthAt(x, z), map.depthAt(x + 200, z), map.depthAt(x - 200, z), map.depthAt(x, z + 200), map.depthAt(x, z - 200)) > 15 ? 1 : 0
          if (!sc) continue
          sc = Math.min(600, ...pl.map((p) => Math.hypot(p.x - x, p.z - z))) - Math.hypot(x, z) * 0.12
          if (sc > bs) { bs = sc; best = [x, z] }
        }
        if (best) lk.rose(best[0], best[1], 190)
      }
      { // soundings: a depth figure every 170 m or so, where there is water to sound
        const pts = [], half = map.size / 2
        for (let x = -half + 85; x < half; x += 170) for (let z = -half + 85; z < half; z += 170) {
          const xx = x + 52 * Math.sin(z * 0.9 + x * 0.31), zz = z + 52 * Math.cos(x * 1.3 - z * 0.17), d = map.depthAt(xx, zz)
          if (d > 0.6) pts.push({ x: xx, z: zz, t: d < 10 ? d.toFixed(1).replace('.0', '') : String(Math.round(Math.min(d, 60))) })
        }
        lk.soundings(pts)
      }
      let trackN = 0
      offs.push(world.onTick(() => { if (g.track.length < trackN) lk.track.reset(); trackN = g.track.length; lk.track.add(g.boat.x, g.boat.z) }, ORDER.spots))
      offs.push(() => lk.dispose())
      setLook(lk)

      // ---- what the keys do
      const panel = (p) => ui.set((s) => ({ panel: s.panel === p ? null : p }))
      let close = false
      Object.assign(act.current, {
        panel,
        // the ropes (levels fork): each says whose job it is when the level has not handed it over yet
        reef: () => { const n = g.sailing.reef(); if (n == null) return; g.toast(n ? n + (n > 1 ? ' reefs' : ' reef') + ' in: less sail, less heel' : 'Reefs shaken out: full sail'); world.audio?.play('flog') },
        assist: () => { const L = g.LEVELS, i = L.findIndex((l) => l.id === g.level); g.setLevel(L[(i + 1) % L.length].id) }, // T: the next level up, round to the wheel alone
        kite: () => g.sailing.kite('toggle'), pole: () => g.sailing.kite('gybe'), heave: () => g.sailing.heave(),
        look: () => { if (g._marker) { lookT = 3.2; idle = 9 } else g.toast('Nothing marked just now.') },
        cam: () => { close = !close; ui.set({ close }); world.cam.go({ ...(close ? near : chase), az: world.cam.v.az }, { dur: 0.8 }); idle = 9 },
        full: () => { const el = document.querySelector('.game-root'); if (document.fullscreenElement) document.exitFullscreen?.(); else el?.requestFullscreen?.().catch(() => {}) },
      })
      input = createInput({ onAction: (n) => { if (n === 'esc') ui.set({ panel: null }); else if (n === 'chart' || n === 'log' || n === 'passages') panel(n); else act.current[n]?.() } })
      g.input = input

      // ---- the chase camera: on the windward quarter, looking a little into the turn; a drag looks round and it swings back
      let idle = 9, shake = 0, lookT = 0, pull = 0, opened = false, breath = 0, roll = 0, fovK = 0, quarter = 0
      const calm = world.reducedMotion
      const relMark = () => (g._marker ? wrap180(g.bearingTo(g._marker.target) - g.boat.heading) : 0)
      const cv = world.canvas
      const touch = () => { idle = 0 }
      cv.addEventListener('pointerdown', touch); cv.addEventListener('wheel', touch, { passive: true })
      const moved = (e) => { if (e.buttons || e.pointerType === 'touch') idle = 0 }
      cv.addEventListener('pointermove', moved)
      offs.push(() => { cv.removeEventListener('pointerdown', touch); cv.removeEventListener('wheel', touch); cv.removeEventListener('pointermove', moved) })
      offs.push(world.onTick((dt) => {
        if (!dt) return
        const cam = world.cam, v = cam.v, st = world.boat.state
        if (g.overview) return // the chart has the camera (chart/Overview.jsx)
        const twa = world.sim.out.twa || 0
        if (g.cut) quarter = world.sim.twaOf(st.heading) < 0 ? -QUARTER : QUARTER // start on the right side of her
        const astern = { ...chase, az: 180 - quarter }
        if (g.cut && g.swoop) { // cast off from the chart: come down onto the boat in one move
          g.cut = false; g.swoop = false; close = false; pull = 0; opened = true; idle = 9; ui.set({ close: false })
          cam.orbit = true; cam.follow = true; cam.followHeading = true
          cam.go(astern, { dur: calm ? 0.3 : 3.2 })
        }
        if (g.cut) {
          g.cut = false; close = false; pull = 0; ui.set({ close: false })
          if (!opened && !calm) { // the opening shot: from high off the quarter down to the chase view, while she is already sailing
            opened = true
            cam.reset({ ...chase, az: 180 - Math.sign(quarter) * 62, el: 46, r: L * 8.5, fov: 40 }, { orbit: true, cut: true, place })
            cam.go(astern, { dur: 2.8 })
          } else { opened = true; cam.reset(astern, { orbit: true, cut: true, place }) }
          idle = 9
        }
        idle += dt
        lookT = Math.max(0, lookT - dt)
        // near land the picture stands back and up, so the shore and the way out are both in it
        const want = g.boat.depth < 7 ? 1 : 0, was = pull
        pull += (want - pull) * (1 - Math.exp(-dt * 1.2))
        if (!cam._tween) v.r = Math.min(chase.rMax, v.r + chase.r * 0.25 * (pull - was))
        // the windward side, changed slowly after a tack or gybe, and held while she is head to wind or dead before it
        const side = Math.abs(twa) > 25 && Math.abs(twa) < 165 ? Math.sign(twa) : Math.sign(quarter) || 1
        quarter += (side * QUARTER - quarter) * (1 - Math.exp(-dt * 0.7))
        if (!cam._tween && idle > 2.2) {
          const k = 1 - Math.exp(-dt * (lookT > 0 ? 3 : 1.6))
          // hands off the picture: swing back astern, a little into the turn; left alone longer, a little toward the mark
          const rel = relMark(), bias = lookT > 0 ? rel : idle > 5 ? Math.max(-24, Math.min(24, rel * 0.45)) : 0
          v.az += wrap180(180 - quarter - st.rudder * 0.45 + bias - v.az) * k
          v.el += ((close ? near : chase).el + pull * 5 - v.el) * k
        }
      }, ORDER.cam - 1))
      offs.push(world.onTick((dt) => { // lean with her, and take the knocks
        const c = world.camera, st = world.boat.state
        if (g.shake) { shake = g.shake; g.shake = 0 }
        shake = Math.max(0, shake - dt * 1.8)
        // kicks from the game (a gust, a tack, a mark rounded) decay here; speed opens the lens a little
        const kk = g.kick
        if (kk.fov) { breath = Math.max(breath, kk.fov); kk.fov = 0 }
        if (kk.roll) { roll = kk.roll * (st.heel >= 0 ? 1 : -1); kk.roll = 0 }
        breath = Math.max(0, breath - dt * 0.9); roll *= Math.exp(-dt * 2.4)
        fovK += ((calm ? 0 : Math.max(0, Math.min(1, (Math.abs(g.boat.speed) - 6.5) / 3))) - fovK) * (1 - Math.exp(-dt * 0.8))
        if (!calm && !world.cam._tween) { c.fov = world.cam.v.fov + fovK * 5 + Math.sin(Math.min(1, breath) * Math.PI) * 2.2; c.updateProjectionMatrix() }
        c.rotateZ(-st.heel * 0.06 * D2R + (calm ? 0 : -roll * 1.6 * D2R) + (shake && !calm ? Math.sin(world.time * 47) * shake * 0.02 : 0))
        if (shake && !calm) c.position.y += Math.sin(world.time * 61) * shake * 0.25
      }, ORDER.cam + 1))

      g.next() // straight out on the first passage that is not done yet
      ui.set({ ready: true })
      setGame(g)
      if (import.meta.env.DEV || true) window.__game = g
    })
    return () => { live = false; for (const f of offs) f(); input?.dispose(); g?.dispose(); if (world.ok) world.reset({}) }
  }, [world, ui])

  if (!game) return <div className="w3d-loading" role="status"><span className="w3d-loading-dot" aria-hidden="true" />Making sail…</div>
  return <Hud game={game} ui={ui} look={look} actions={{ panel: (p) => act.current.panel(p), reef: () => act.current.reef(), assist: () => act.current.assist(), kite: () => act.current.kite(), pole: () => act.current.pole(), heave: () => act.current.heave(), cam: () => act.current.cam(), full: () => act.current.full() }} />
}

export default function Game() {
  useEffect(() => { document.documentElement.classList.add('game-on'); return () => document.documentElement.classList.remove('game-on') }, [])
  return (
    <SheetFrame>
      <Stage3D className="game-stage"><Play /></Stage3D>
    </SheetFrame>
  )
}
