// The 3D world: one WebGL canvas that lives for the whole session and is moved between lesson steps.
// Plain three.js, no React in here. Conventions (see docs/3d.md):
//   metres, Y up. North = -Z, east = +X. Compass angles in degrees, clockwise seen from above.
//   A boat's own frame: bow = -Z, starboard = +X, origin on the waterline amidships.
//   heading 0 = bow to north; wind.from 0 = wind blowing from the north (towards +Z).
import * as THREE from 'three'
import { PAPER, ORDER } from './const.js'
import { Env } from './env.js'
import { Cam } from './cam.js'
import { Spots } from './spots.js'
import { Fx } from './fx.js'

export { PAPER, D2R, ORDER, bearingVec, clamp, lerp, ease, angDiff } from './const.js'

// Modules written alongside this one (the boat, the sailing model, the crew, props) plug themselves in:
// each exports install(world) and puts its object on the world (world.boat, world.sim, world.crew, world.props, world.closeups).
// world.reset() calls each one's reset(spec) if it has one.
const plugins = import.meta.glob(['./{boat,sim,crew,props,audio,interior,grab}.js', './closeups/index.js'], { eager: true })

export class World {
  constructor() {
    const canvas = (this.canvas = document.createElement('canvas'))
    canvas.className = 'w3d-canvas'
    canvas.setAttribute('aria-label', '3D scene')
    this.ok = true
    try {
      const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }))
      r.setClearColor(PAPER, 0)
      r.outputColorSpace = THREE.SRGBColorSpace
      r.toneMapping = THREE.ACESFilmicToneMapping
      r.shadowMap.enabled = true
      r.shadowMap.type = THREE.PCFSoftShadowMap
    } catch (e) {
      this.ok = false // no WebGL: Stage3D shows a card instead
      this.error = e
    }
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 3000)
    this.clock = new THREE.Clock()
    this.time = 0
    this.wind = { from: 0, kn: 12 } // true wind
    this._ticks = []
    this._raf = 0
    this._size = [0, 0]
    this._listeners = new Set()
    this.pixelRatio = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2)
    this.still = typeof location !== 'undefined' && /[?&]still\b/.test(location.search) // tests: no draw loop, call renderOnce()
    this._loop = this._loop.bind(this)
    const rm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    this.reducedMotion = !!rm?.matches // shorter camera moves, a calmer sea
    rm?.addEventListener?.('change', () => { this.reducedMotion = rm.matches })
    if (!this.ok) return

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.stop(); this._emit() })
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; if (this.host && !this.still) this.start(); this._emit() })

    this.env = new Env(this)
    this.cam = new Cam(this)
    this.spots = new Spots(this)
    this.fx = new Fx(this)
    this.onTick(() => { if (this._hideBoat && this.boat?.group?.visible) this.boat.group.visible = false }, ORDER.cam - 1)
    for (const [file, m] of Object.entries(plugins)) { try { m.install?.(this) } catch (e) { console.error('[world] ' + file + ' failed to install', e) } }
    this.reset({})
  }

  /** Run fn(dt, time) every frame until the returned function is called. Lower `order` runs earlier (see ORDER). */
  onTick(fn, order = 0) {
    const t = { fn, order }
    this._ticks.push(t)
    this._ticks.sort((a, b) => a.order - b.order)
    return () => { const i = this._ticks.indexOf(t); if (i >= 0) this._ticks.splice(i, 1) }
  }

  /** Something the React side should know about changed (context lost, day ↔ night): onChange(fn) → off. */
  onChange(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn) }
  _emit() { for (const f of this._listeners) f() }

  /**
   * Start a scene from a clean slate. Every scene calls this first; anything not named goes back to its default.
   *   { place, time, wind: { from, kn }, xray, boat: {…boat.set fields}, cam: preset | view, orbit, follow, followHeading,
   *     sim, crew, props }   (the last three are handed to those modules' own reset)
   */
  reset(spec = {}) {
    if (!this.ok) return
    this.scenes = (this.scenes || 0) + 1 // a scene's async code can compare this to know it has been replaced
    this.wind = { from: 0, kn: 12, ...(spec.wind || {}) }
    this.fx.clear()
    this.spots.reset()
    const place = spec.place || 'sea'
    this.env.reset({ place, time: spec.time || 'day', xray: spec.xray || 0 })
    for (const k of ['grab', 'sim', 'boat', 'crew', 'props', 'closeups', 'interior']) { try { this[k]?.reset?.(spec[k] ?? (k === 'boat' ? {} : undefined), spec) } catch (e) { console.error('[world] ' + k + '.reset failed', e) } }
    // the bench has no boat unless the scene asks for it (the boat module shows itself again when its model lands, hence the tick)
    const hide = place === 'studio' && !spec.boat?.visible
    if (this.boat?.group && this._hideBoat && !hide) this.boat.group.visible = this.boat._loaded ?? true
    this._hideBoat = hide
    this.cam.reset(spec.cam || (place === 'studio' ? 'bench' : 'hero'), spec)
    if (this.still) this.renderOnce(0)
  }

  /** Put the canvas into a host element (the lesson stage) and start drawing; detach() stops. */
  attach(host) {
    this.host = host
    host.prepend(this.canvas)
    if (!this.ok) return
    this._ro = new ResizeObserver(() => this.resize())
    this._ro.observe(host)
    // Scrolled off the screen (phones), the loop sleeps.
    this._io = new IntersectionObserver(([e]) => { if (this.host !== host) return; if (e.isIntersecting && !this.still && !this.lost) this.start(); else this.stop() })
    this._io.observe(host)
    this._size = [0, 0]
    this.resize()
    if (!this.still) this.start()
  }
  detach() {
    this.stop()
    this._ro?.disconnect(); this._io?.disconnect()
    this.canvas.remove()
    this.host = null
  }
  resize() {
    if (!this.host || !this.ok) return
    const w = Math.max(2, this.host.clientWidth), h = Math.max(2, this.host.clientHeight)
    if (w === this._size[0] && h === this._size[1] && this.renderer.getPixelRatio() === this.pixelRatio) return
    this._size = [w, h]
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // The canvas may run past the stage (under the page's margins): keep the picture centred on the stage itself.
    const box = this.host.parentElement?.classList.contains('w3d') ? this.host.parentElement : null
    // (On phones the picture is a box of its own with the controls stacked under it: nothing to centre on then.)
    const bleed = box && (w > box.offsetWidth || h > box.offsetHeight)
    const cx = bleed ? Math.round(box.offsetWidth / 2 - (this.host.offsetLeft + w / 2)) : 0, cy = bleed ? Math.round(box.offsetHeight / 2 - (this.host.offsetTop + h / 2)) : 0
    if (cx || cy) this.camera.setViewOffset(w, h, -cx, -cy, w, h); else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
    this.step(0) // no blank frame while the page lays out
  }
  get width() { return this._size[0] }
  get height() { return this._size[1] }

  start() { if (!this._raf && this.ok) { this.clock.getDelta(); this._raf = requestAnimationFrame(this._loop) } }
  stop() { cancelAnimationFrame(this._raf); this._raf = 0 }
  _loop() {
    this._raf = requestAnimationFrame(this._loop)
    if (document.hidden) { this.clock.getDelta(); return }
    const raw = this.clock.getDelta()
    this._quality(raw)
    this.realDt = Math.min(raw, 0.25) // camera moves keep real time on a slow device; the simulation gets the clamped step
    this.step(Math.min(raw, 0.05))
  }
  // A slow device draws fewer pixels first (2 → 1.5 → 1), then a smaller shadow map. It never steps back up in a session.
  _quality(dt) {
    if (dt > 0.25) return // a hitch (tab switch, model parse), not a trend
    this._ft = this._ft == null ? dt : this._ft * 0.95 + dt * 0.05
    this._qn = (this._qn || 0) + 1
    if (this._qn < 90 || this._ft < 1 / 42) return
    this._qn = 0; this._ft = 1 / 60
    if (this.pixelRatio > 1) { this.pixelRatio = this.pixelRatio > 1.5 ? 1.5 : 1; this.resize() }
    else if (!this.lowShadows) { this.lowShadows = true; this.env.setShadowSize(1024) }
  }
  /** Advance the world by dt seconds and draw one frame. */
  step(dt) {
    if (!this.ok || this.lost) return
    this.time += dt
    for (const t of this._ticks.slice()) t.fn(dt, this.time)
    this.renderer.render(this.scene, this.camera)
  }
  /** Tests and screenshots: advance by `seconds` (in 1/30 s steps) and draw. */
  renderOnce(seconds = 0) {
    for (let t = 0; t < seconds; t += 1 / 30) { this.time += 1 / 30; for (const k of this._ticks.slice()) k.fn(1 / 30, this.time) }
    this.step(0)
  }
}

/** Free an object's geometries, materials and textures and take it out of the scene (for things a scene made itself). */
export function dispose(obj) {
  obj?.traverse?.((o) => {
    o.geometry?.dispose?.()
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
    for (const m of ms) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose?.() }
  })
  obj?.removeFromParent?.()
}

let world = null
/** The session's one world (created on first use; `boatId` is the model it loads first). */
export function getWorld(boatId) {
  if (!world) { World.prototype.initialBoat = boatId; world = new World(); if (typeof window !== 'undefined') window.__world = world }
  return world
}
