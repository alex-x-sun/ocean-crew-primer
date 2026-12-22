// The camera: named views that travel with the boat, smooth moves between them, and orbiting by hand.
//
//   cam.go(view, { dur = 1.2 }) → Promise        view = preset name | { pos, target, fov, frame } | { target, az, el, r, fov, frame, look }
//   cam.orbit = true | false                     drag to turn, pinch / wheel to zoom (within the view's limits)
//   cam.follow = true | false                    travel with the boat ('boat' frame views)
//   cam.followHeading = true | false             also turn with the boat (false: the view keeps its compass direction)
//   cam.focus (Vector3, world) · cam.distance    where it looks, and from how far
//   cam.dragged                                  the last press on the canvas was a drag, not a tap
//
// A view is a target point, the bearing (az) and elevation (el) from which the camera looks at it, and a
// distance r. In the 'boat' frame, az 0 = from dead ahead, 90 = from the starboard beam, 180 = from astern.
// `look: true` views sit at a fixed eye point (the helm) and turn the head instead.
import * as THREE from 'three'
import { D2R, ORDER, clamp, lerp, ease, angDiff } from './const.js'

// Lengths are in boat lengths (L); t = target [x, y, z].
const PRESETS = {
  hero: { az: 138, el: 13, r: 3.0, t: [0, 0.6, 0], wide: 1 },
  side: { az: 90, el: 5, r: 3.05, t: [0, 0.62, 0], wide: 1.2 },
  top: { az: 180, el: 89.5, r: 2.3, t: [0, 0, 0], wide: 0.4 },
  stern: { az: 180, el: 22, r: 1.75, t: [0, 0.14, -0.22], wide: 0.5 },
  bow: { az: 18, el: 16, r: 2.2, t: [0, 0.2, 0], wide: 0.6 },
  cockpit: { az: 162, el: 38, r: 0.8, t: [0, 0.12, 0.27], wide: 0.6 },
  mast: { az: 150, el: 24, r: 0.85, t: [0, 0.24, -0.08], wide: 0.5 },
  foredeck: { az: 32, el: 30, r: 0.85, t: [0, 0.12, -0.3], wide: 0.5 },
  helm: { look: true, az: 0, el: -5, t: [0, 0.27, 0.36], fov: 62 },
  under: { az: 112, el: -7, r: 2.0, t: [0, 0.02, 0], wide: 1, elMin: -35 },
  far: { az: 140, el: 22, r: 5.6, t: [0, 0.3, 0], wide: 0.3 },
  bench: { frame: 'world', abs: true, az: 150, el: 26, r: 1.7, t: [0, 0.12, 0], rMin: 0.35, rMax: 6 },
}

export class Cam {
  constructor(world) {
    this.world = world
    this.orbit = true; this.follow = true; this.followHeading = true
    this.focus = new THREE.Vector3(); this.distance = 30
    this.dragged = false
    this.v = { frame: 'boat', tx: 0, ty: 7, tz: 0, az: 138, el: 13, r: 33, fov: 35, look: false }
    this.lim = { elMin: 2, elMax: 89.5, rMin: 3, rMax: 110 }
    this._o = new THREE.Vector3(); this._yaw = 0 // the frame the view rides in
    this._vel = { az: 0, el: 0 }
    this._tween = null
    this._bind()
    world.onTick((dt) => this._tick(dt), ORDER.cam)
  }
  get L() { return this.world.boat?.dims?.loa || 12.4 }

  /** Turn a preset name or a view spec into numbers in metres and degrees. */
  resolve(view) {
    const L = this.L
    let p = typeof view === 'string' ? PRESETS[view] || PRESETS.hero : view
    const out = { frame: p.frame || 'boat', look: !!p.look, fov: p.fov || (p.look ? 60 : 35) }
    if (p.pos && p.target) {
      const d = new THREE.Vector3(p.pos[0] - p.target[0], p.pos[1] - p.target[1], p.pos[2] - p.target[2])
      out.r = d.length() || 1; out.el = Math.asin(clamp(d.y / out.r, -1, 1)) / D2R; out.az = Math.atan2(d.x, -d.z) / D2R
      ;[out.tx, out.ty, out.tz] = p.target
      if (out.look) { [out.tx, out.ty, out.tz] = p.pos; out.az += 180; out.el = -out.el }
    } else {
      const s = typeof view === 'string' && !p.abs ? L : 1
      const t = p.t || p.target || [0, 0, 0]
      out.tx = t[0] * s; out.ty = t[1] * s; out.tz = t[2] * s
      out.az = p.az ?? 138; out.el = p.el ?? 14; out.r = (p.r ?? 2.7) * s
      if (typeof view === 'string') {
        const b = this.world.boat
        if (view === 'helm' && b?.anchor && b.group) {
          const a = b.anchor('a_eye_helm', _v) // world → the boat's level frame
          if (a) { a.sub(_t.set(b.group.position.x, 0, b.group.position.z)).applyAxisAngle(_up, (b.state?.heading || 0) * D2R); out.tx = a.x; out.ty = a.y; out.tz = a.z }
        }
        if (p.wide && b?.dims?.mastHeight && (view === 'hero' || view === 'side')) out.ty = ((b.dims.deckY || 1.2) + b.dims.mastHeight) * 0.46
        // narrow screens: step back so the boat still fits
        const asp = this.world.camera.aspect || 1.5
        if (p.wide) out.r *= Math.max(1, (0.62 + p.wide * 0.5) / asp)
      }
    }
    const far = out.frame === 'world' && p.abs
    // zoom limits always leave room around where the view starts (a close-up of a winch can still be zoomed)
    out.lim = { elMin: p.elMin ?? (out.look ? -50 : 2), elMax: p.elMax ?? (out.look ? 50 : 89.5), rMin: p.rMin ?? Math.min(far ? 0.35 : 0.3 * L, (out.r || 1) * 0.5), rMax: p.rMax ?? Math.max(far ? 6 : 9 * L, (out.r || 1) * 2.5) }
    return out
  }

  reset(view, spec = {}) {
    this.grab = false; this.orbit = spec.orbit ?? true; this.follow = spec.follow ?? true; this.followHeading = spec.followHeading ?? true
    this._tween = null; this._vel.az = this._vel.el = 0
    const r = this.resolve(view)
    this.lim = r.lim
    // From one step to the next in the same place the camera glides to its new view instead of cutting: the page
    // turns, the picture stays one picture. (A scene that then calls cam.go() simply takes over from where it is.)
    const place = spec.place || 'sea', time = spec.time || 'day'
    const glide = this._view !== undefined && !spec.cut && !this.world.still && !this.world.reducedMotion && place === this._place && time === this._time && r.frame === this.v.frame && !!r.look === !!this.v.look && this.world.scenes > 2
    this._place = place; this._time = time
    this._view = view
    if (glide) {
      const from = { ...this.v }, to = { ...r }; delete to.lim
      to.az = from.az + angDiff(to.az, from.az)
      this._frame(1, true)
      this._tween = { from, to, t: 0, dur: 0.9, done() {} }
      this._apply()
      return
    }
    Object.assign(this.v, r); delete this.v.lim
    this._frame(1, true); this._apply()
  }

  go(view, { dur = 1.2 } = {}) {
    const to = this.resolve(view)
    this._view = view
    this.lim = to.lim
    if (to.frame !== this.v.frame || to.look !== this.v.look) this._reframe(to.frame, to.look)
    this._vel.az = this._vel.el = 0
    if (this.world.reducedMotion) dur = Math.min(dur, 0.3) // prefers-reduced-motion: the camera cuts rather than flies
    if (dur <= 0 || this.world.still) { Object.assign(this.v, to); delete this.v.lim; this._tween = null; return Promise.resolve() }
    const from = { ...this.v }
    to.az = from.az + angDiff(to.az, from.az)
    return new Promise((done) => { this._tween?.done(); this._tween = { from, to, t: 0, dur, done } })
  }
  // Keep the picture still while the numbers change meaning (boat frame ↔ world frame, orbit ↔ look).
  _reframe(frame, look) {
    const cam = this.world.camera
    const pos = cam.position.clone(), tgt = this.focus.clone()
    this.v.frame = frame; this.v.look = look
    this._frame(1, true)
    const inv = (p) => p.sub(this._o).applyAxisAngle(_up, this._yaw * D2R)
    inv(pos); inv(tgt)
    const d = look ? tgt.clone().sub(pos) : pos.clone().sub(tgt)
    const r = d.length() || 1
    this.v.el = Math.asin(clamp(d.y / r, -1, 1)) / D2R; this.v.az = Math.atan2(d.x, -d.z) / D2R
    if (!look) this.v.r = r
    const e = look ? pos : tgt
    this.v.tx = e.x; this.v.ty = e.y; this.v.tz = e.z
  }

  // Where the frame is: the boat's position and heading (never its heel).
  _frame(dt, now) {
    const b = this.world.boat
    if (this.v.frame !== 'boat' || !b?.group) { this._o.set(0, 0, 0); this._yaw = 0; return }
    if (!this.follow && !now) return
    const p = b.group.position
    this._o.set(p.x, 0, p.z)
    const h = b.state?.heading ?? 0
    if (now) this._yaw = this.followHeading ? h : this._yaw
    else if (this.followHeading) this._yaw += angDiff(h, this._yaw) * Math.min(1, dt * 2.2)
  }

  _tick(dt) {
    const v = this.v, tw = this._tween
    if (tw) {
      tw.t += Math.max(dt, this.world.realDt || 0) / tw.dur
      const k = ease(Math.min(1, tw.t))
      for (const key of ['tx', 'ty', 'tz', 'az', 'el', 'r', 'fov']) if (tw.to[key] != null && tw.from[key] != null) v[key] = lerp(tw.from[key], tw.to[key], k)
      if (tw.t >= 1) { this._tween = null; tw.done() }
    } else if (this._vel.az || this._vel.el) {
      // a flick keeps turning a little
      v.az += this._vel.az * dt; v.el = clamp(v.el + this._vel.el * dt, this.lim.elMin, this.lim.elMax)
      const f = Math.exp(-dt * 6); this._vel.az *= f; this._vel.el *= f
      if (Math.abs(this._vel.az) < 0.5) this._vel.az = 0
      if (Math.abs(this._vel.el) < 0.5) this._vel.el = 0
    }
    this._frame(dt)
    this._apply()
    // while the picture can be turned, a finger on it turns it; otherwise it scrolls the page (phones)
    const grab = this.orbit || !!this.grab // cam.grab: a scene handles drags on the picture itself (winch, cleat): keep the page from scrolling
    if (this._touch !== grab) { this._touch = grab; this.world.canvas.style.touchAction = grab ? 'none' : 'pan-y'; this.world.canvas.style.cursor = this.orbit ? '' : 'default' }
  }

  _apply() {
    const v = this.v, cam = this.world.camera
    const yaw = -this._yaw * D2R
    const t = _t.set(v.tx, v.ty, v.tz).applyAxisAngle(_up, yaw).add(this._o)
    const az = (v.az + this._yaw) * D2R, el = v.el * D2R
    const dir = _d.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
    if (v.look) {
      cam.position.copy(t); cam.up.set(0, 1, 0)
      cam.lookAt(_v.copy(t).add(dir))
      this.focus.copy(t).addScaledVector(dir, 8).setY(0); this.distance = 14
    } else {
      cam.position.copy(t).addScaledVector(dir, v.r)
      const env = this.world.env
      if (v.el >= 0 && env && env.place !== 'studio') cam.position.y = Math.max(cam.position.y, env.seaHeight(cam.position.x, cam.position.z) + 0.25)
      // looking straight down, "up" on screen is the bearing the camera came from, turned round: the bow points up
      if (v.el > 80) cam.up.set(-Math.sin(az), 0.02, Math.cos(az)); else cam.up.set(0, 1, 0)
      cam.lookAt(t)
      this.focus.copy(t); this.distance = v.r
    }
    if (cam.fov !== v.fov) { cam.fov = v.fov; cam.updateProjectionMatrix() }
    cam.updateMatrixWorld()
  }

  // ---------- by hand ----------
  _bind() {
    const el = this.world.canvas
    const pts = new Map()
    let pinch = 0, moved = 0, last = 0
    const stop = () => { this._tween?.done(); this._tween = null }
    el.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size === 1) { moved = 0; this.dragged = false }
      this._vel.az = this._vel.el = 0
      try { el.setPointerCapture(e.pointerId) } catch { /* gone */ }
    })
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      p.x = e.clientX; p.y = e.clientY
      moved += Math.abs(dx) + Math.abs(dy)
      if (moved > 7) this.dragged = true
      if (!this.orbit || !this.dragged) return
      stop()
      const v = this.v
      if (pts.size === 1) {
        const k = (v.look ? -0.12 : 0.28) * (360 / Math.max(360, this.world.width)) ** 0.35
        const now = performance.now(), dt = Math.max(8, now - last) / 1000; last = now
        const daz = -dx * k, del = dy * k * 0.8
        v.az += daz; v.el = clamp(v.el + del, this.lim.elMin, this.lim.elMax)
        this._vel.az = lerp(this._vel.az, daz / dt, 0.5); this._vel.el = lerp(this._vel.el, del / dt, 0.5)
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) this._zoom(pinch / d)
        pinch = d
      }
    })
    const up = (e) => {
      pts.delete(e.pointerId); pinch = 0
      if (performance.now() - last > 90) this._vel.az = this._vel.el = 0
      this._vel.az = clamp(this._vel.az, -240, 240); this._vel.el = clamp(this._vel.el, -120, 120)
    }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', (e) => { if (!this.orbit) return; e.preventDefault(); stop(); this._zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016)) }, { passive: false })
    el.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  _zoom(f) {
    const v = this.v
    if (v.look) v.fov = clamp(v.fov * f, 28, 75)
    else v.r = clamp(v.r * f, this.lim.rMin, this.lim.rMax)
  }
}
const _up = new THREE.Vector3(0, 1, 0), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3()
