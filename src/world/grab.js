// Grips: the handles a learner puts a hand on. A rope is pulled, a wheel or a winch handle is turned, a car is slid
// along its track — always by dragging the grip that sits on the thing itself, the same way in every scene.
//
//   const g = world.grab.add({
//     id, kind: 'pull' | 'turn' | 'slide',
//     at: () => Vector3 | 'anchor' | 'part:name' | Object3D,      where the grip sits (asked every frame)
//     pull:  axis: () => Vector3 (world direction in which a drag RAISES the value), travel: metres for the whole range
//     turn:  centre: () => Vector3, normal: () => Vector3; the value counts turns (clockwise seen from the side the
//            normal points to is positive); perTurn: how much the value changes in one turn (default 1);
//            leave `at` out and give radius (metres, or a function) and the grip rides round the rim as it turns
//            (phase: where on the rim it starts, radians from the top); world.grab.radius('part:wheel') measures a part
//     slide: a: () => Vector3, b: () => Vector3    the value is `min` at a and `max` at b
//     value: () => number, set: (v) => void, min, max,
//     label, verbs: ['ease', 'pull in'], zone: () => [lo, hi] | null, spring, rest, enabled: () => bool,
//     onStart, onEnd, onChange, load: () => 0..1, step (keyboard step), gauge: false to hide the gauge,
//     near: metres (hidden when the camera is farther away than this) })
//   g.remove() · g.pulse() · g.el (the button) · g.dragging
//   world.grab.clear()      (world.reset does it)
//   world.fx.flash(at, 'good' | 'off')     a quick ring on a thing that was just touched
//
// The grip is an HTML button laid over the canvas, so it takes touch, mouse and keys (arrows), and a drag on it never
// turns the camera. Drags are read through the screen projection of the rope's line, the track or the wheel's circle,
// so the hand follows the real thing from any camera angle.
import * as THREE from 'three'
import { ORDER, clamp } from './const.js'

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3()
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _box = new THREE.Box3()
const fnv = (f) => (typeof f === 'function' ? f : () => f)

class Grip {
  constructor(grab, spec) {
    this.grab = grab; this.world = grab.world
    this.spec = { min: spec.kind === 'turn' ? -Infinity : 0, max: spec.kind === 'turn' ? Infinity : 1, travel: 1.2, perTurn: 1, ...spec }
    this.id = spec.id || 'grip' + ++grab._n
    this.dragging = false; this.fresh = true; this._inZone = null; this._x = 0; this._y = 0; this._dir = [1, 0]; this._vis = false
    const el = (this.el = document.createElement('button'))
    el.type = 'button'
    el.className = 'w3d-grip w3d-grip-' + this.spec.kind + ' w3d-grip-fresh'
    el.style.visibility = 'hidden'
    el.setAttribute('aria-label', (spec.label || this.id) + (spec.verbs ? ': arrow keys to ' + spec.verbs.join(' or ') : ''))
    el.innerHTML =
      '<span class="w3d-grip-knob" aria-hidden="true"><i class="w3d-grip-a w3d-grip-a0"></i><i class="w3d-grip-a w3d-grip-a1"></i></span>' +
      (spec.label ? '<span class="w3d-grip-label"></span>' : '') +
      '<span class="w3d-grip-gauge" aria-hidden="true"><span class="w3d-grip-v0"></span><span class="w3d-grip-track"><i class="w3d-grip-zone"></i><i class="w3d-grip-thumb"></i></span><span class="w3d-grip-v1"></span></span>'
    this._knob = el.querySelector('.w3d-grip-knob'); this._gauge = el.querySelector('.w3d-grip-gauge')
    this._zone = el.querySelector('.w3d-grip-zone'); this._thumb = el.querySelector('.w3d-grip-thumb'); this._track = el.querySelector('.w3d-grip-track')
    if (spec.label) el.querySelector('.w3d-grip-label').textContent = spec.label
    const [v0, v1] = spec.verbs || ['', '']
    el.querySelector('.w3d-grip-v0').textContent = v0; el.querySelector('.w3d-grip-v1').textContent = v1
    if (this.spec.gauge === false || !this.bounded) this._track.style.display = 'none'
    if (this.spec.gauge === false && !spec.verbs) this._gauge.style.display = 'none'
    el.addEventListener('pointerdown', (e) => this._down(e))
    el.addEventListener('pointermove', (e) => this._move(e))
    el.addEventListener('pointerup', (e) => this._up(e))
    el.addEventListener('pointercancel', (e) => this._up(e))
    el.addEventListener('lostpointercapture', (e) => this._up(e))
    el.addEventListener('keydown', (e) => this._key(e))
    el.addEventListener('keyup', (e) => { if (this._keyed) { this._keyed = false; this._end() } })
    el.addEventListener('blur', () => { if (this._keyed) { this._keyed = false; this._end() } })
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    // a touch that starts on a grip must never scroll the page (touch-action alone is not honoured everywhere)
    el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault() }, { passive: false })
  }
  get bounded() { return Number.isFinite(this.spec.min) && Number.isFinite(this.spec.max) }
  get value() { try { return +this.spec.value() || 0 } catch { return 0 } }
  _set(v) {
    const s = this.spec, old = this.value
    v = clamp(v, s.min, s.max)
    if (v === old) return
    s.set(v)
    s.onChange?.(v, this)
    // a tick for every notch of travel: the hand hears the rope come in
    const notch = s.kind === 'turn' ? (s.perTurn || 1) / 12 : (this.bounded ? (s.max - s.min) / 24 : 0.05)
    if (notch > 0 && Math.floor(v / notch) !== Math.floor(old / notch) && this.dragging) {
      const load = this._load()
      try { this.world.audio?.play?.(s.sound || (s.kind === 'slide' ? 'click' : 'ratchet'), { gain: 0.35 + 0.4 * load, rate: 1 - 0.35 * load }) } catch { /* silent is fine */ }
    }
  }
  _load() { try { return clamp(+(this.spec.load?.() ?? 0) || 0, 0, 1) } catch { return 0 } }
  _zoneNow() { try { const z = this.spec.zone?.(); return Array.isArray(z) ? z : null } catch { return null } }

  // ----- pointer -----
  _down(e) {
    if (e.button > 0 || this.dragging) return
    if (!this._enabled()) return
    e.preventDefault(); e.stopPropagation()
    try { this.el.setPointerCapture(e.pointerId) } catch { /* synthetic events have no capture */ }
    this._pid = e.pointerId
    this._begin()
    this._v0 = this.value; this._x0 = e.clientX; this._y0 = e.clientY
    if (this.spec.kind === 'turn') { this._ang = this._angle(e); this._acc = 0 }
  }
  _begin() {
    this.dragging = true; this.fresh = false; this._spring = false
    this.el.classList.remove('w3d-grip-fresh', 'w3d-grip-pulse'); this.el.classList.add('w3d-grip-drag')
    this.grab.active = this
    if (this.world.cam) this.world.cam.dragged = true // a tap handler on the canvas must not read the release as a tap
    this.spec.onStart?.(this)
  }
  _move(e) {
    if (!this.dragging || e.pointerId !== this._pid) return
    e.preventDefault()
    const s = this.spec, cam = this.world.camera, W = this.world.width, H = this.world.height
    const heavy = 1 - 0.55 * this._load()
    const dx = e.clientX - this._x0, dy = e.clientY - this._y0
    if (s.kind === 'pull') {
      // one metre of the rope's line, on the screen
      const at = this._at(_p); if (!at) return
      let ax, ay, len
      const axis = fnv(s.axis)(_n)
      if (axis) {
        _q.copy(at).addScaledVector(_n.copy(axis).normalize(), 1)
        const a = _c.copy(at).project(cam), b = _q.project(cam)
        ax = (b.x - a.x) * 0.5 * W; ay = -(b.y - a.y) * 0.5 * H; len = Math.hypot(ax, ay)
      }
      if (!axis || len < 14) { ax = 0; ay = -1; len = 90 } // the rope runs straight at the eye: pull up the screen instead
      else { ax /= len; ay /= len; len = Math.max(len, 45) }
      const metres = (dx * ax + dy * ay) / len
      this._set(this._v0 + (metres / s.travel) * (this.bounded ? s.max - s.min : 1) * heavy)
    } else if (s.kind === 'slide') {
      const a = fnv(s.a)(_p), b = fnv(s.b)(_q); if (!a || !b) return
      const A = _c.copy(a).project(cam), B = _n.copy(b).project(cam)
      let ax = (B.x - A.x) * 0.5 * W, ay = -(B.y - A.y) * 0.5 * H
      let l2 = ax * ax + ay * ay
      if (l2 < 30 * 30) { const l = Math.sqrt(l2) || 1; ax = (ax / l) * 30 || 30; ay = (ay / l) * 30; l2 = 900 } // an end-on track still takes a finger's width of travel
      this._set(this._v0 + ((dx * ax + dy * ay) / l2) * (s.max - s.min))
    } else {
      const face = this._facing()
      let turns
      if (Math.abs(face) < 0.22) turns = (dx / 220) * 1 // seen edge-on, a wheel is turned by sliding along it
      else {
        const a = this._angle(e)
        let d = a - this._ang
        if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI
        this._ang = a
        this._acc += d * Math.sign(face)
        turns = this._acc / (2 * Math.PI)
      }
      this._set(this._v0 + turns * s.perTurn * heavy)
    }
  }
  _up(e) {
    if (!this.dragging || (e.pointerId !== undefined && e.pointerId !== this._pid)) return
    try { this.el.releasePointerCapture(this._pid) } catch { /* already gone */ }
    this._end()
  }
  _end() {
    if (!this.dragging) return
    this.dragging = false
    this.el.classList.remove('w3d-grip-drag')
    if (this.grab.active === this) this.grab.active = null
    if (this.spec.spring) this._spring = true
    this.spec.onEnd?.(this)
  }
  _key(e) {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!dir || !this._enabled()) return
    e.preventDefault()
    const s = this.spec
    if (!this._keyed) { this._keyed = true; this._begin() }
    const step = s.step ?? (s.kind === 'turn' ? (s.perTurn || 1) / 12 : this.bounded ? (s.max - s.min) / 30 : 0.05)
    this._set(this.value + dir * step * (e.shiftKey ? 3 : 1))
  }
  /** Angle of the pointer round the wheel's centre, on the screen (grows clockwise). */
  _angle(e) {
    const s = this.spec, c = this.grab.locate(s.centre || s.at, _p)
    const r = this.world.canvas.getBoundingClientRect()
    let cx = r.left + r.width / 2, cy = r.top + r.height / 2
    if (c) { _c.copy(c).project(this.world.camera); cx = r.left + (_c.x * 0.5 + 0.5) * r.width; cy = r.top + (-_c.y * 0.5 + 0.5) * r.height }
    return Math.atan2(e.clientY - cy, e.clientX - cx)
  }
  /** +1 the wheel's face (the side its normal points to) looks at the camera, -1 its back does, near 0 edge-on. */
  _facing() {
    const s = this.spec, c = this.grab.locate(s.centre || s.at, _p), n = s.normal ? fnv(s.normal)(_n) : null
    if (!c || !n) return 1
    _q.copy(this.world.camera.position).sub(c).normalize()
    return _q.dot(_c.copy(n).normalize())
  }
  /** Where the grip sits now. A turning grip given a `radius` (and no `at`) rides round the rim as it is turned. */
  _at(out) {
    const s = this.spec
    if (s.at !== undefined && s.at !== null) return this.grab.locate(s.at, out)
    if (s.kind !== 'turn' || !s.centre) return false
    const c = this.grab.locate(s.centre, out); if (!c) return false
    const r = typeof s.radius === 'function' ? s.radius() : s.radius
    const n = s.normal ? fnv(s.normal)(_n) : null
    if (!r || !n) return out
    _u.copy(n).normalize()                                   // n
    _v.set(0, 1, 0).addScaledVector(_u, -_u.y)                // up, flattened into the wheel's plane
    if (_v.lengthSq() < 1e-4) _v.set(1, 0, 0).addScaledVector(_u, -_u.x)
    _v.normalize()
    _w.crossVectors(_v, _u)                                   // to the right, seen from the side the normal points to
    const th = (this.value / (s.perTurn || 1)) * Math.PI * 2 + (s.phase || 0)
    return out.addScaledVector(_v, r * Math.cos(th)).addScaledVector(_w, r * Math.sin(th))
  }
  _enabled() { try { return this.spec.enabled ? !!this.spec.enabled() : true } catch { return true } }

  // ----- every frame -----
  _tick(dt, cam, W, H) {
    const s = this.spec, el = this.el
    if (this._spring && !this.dragging) {
      const rest = s.rest ?? clamp(0, s.min, s.max), v = this.value, n = Math.abs(v - rest) < 1e-3 ? rest : rest + (v - rest) * Math.exp(-9 * dt)
      if (n !== v) { s.set(n); s.onChange?.(n, this) } else this._spring = false
    }
    const at = this._enabled() && this._at(_p)
    if (!at) return this._show(false)
    const wx = _p.x, wy = _p.y, wz = _p.z
    if (s.near && !this.dragging && cam.position.distanceTo(_p) > s.near) return this._show(false) // too small to put a hand on from here
    _c.copy(_p).project(cam)
    const x = (_c.x * 0.5 + 0.5) * W, y = (-_c.y * 0.5 + 0.5) * H
    if (_c.z > 1 || _c.z < -1 || x < -30 || x > W + 30 || y < -30 || y > H + 30) return this._show(false)
    this._show(true)
    if (Math.abs(x - this._x) > 0.2 || Math.abs(y - this._y) > 0.2) { this._x = x; this._y = y; el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)` }
    // which way the arrows point
    let ax = 1, ay = 0
    if (s.kind === 'pull') {
      const axis = fnv(s.axis)(_n)
      if (axis) { _q.set(wx, wy, wz).addScaledVector(_n.copy(axis).normalize(), 1).project(cam); ax = (_q.x - _c.x) * W; ay = -(_q.y - _c.y) * H; if (Math.hypot(ax, ay) < 28) { ax = 0; ay = -1 } }
      else { ax = 0; ay = -1 }
    } else if (s.kind === 'slide') {
      const a = fnv(s.a)(_q)
      if (a) { const A0x = _q.project(cam).x, A0y = _q.y; const b = fnv(s.b)(_n); if (b) { _n.project(cam); ax = (_n.x - A0x) * W; ay = -(_n.y - A0y) * H } }
    }
    const l = Math.hypot(ax, ay) || 1
    const deg = s.kind === 'turn' ? 0 : Math.round((Math.atan2(ay / l, ax / l) * 180) / Math.PI)
    if (deg !== this._deg) { this._deg = deg; this._knob.style.setProperty('--w3d-grip-rot', deg + 'deg') }
    if (s.kind === 'turn') { const spin = Math.round(this.value / (s.perTurn || 1) * 360 * (this._facing() < 0 ? -1 : 1)); if (spin !== this._spin) { this._spin = spin; this._knob.style.setProperty('--w3d-grip-spin', spin + 'deg') } }
    // the gauge: where the value is, and where it wants to be
    const v = this.value, z = this._zoneNow()
    const inZone = z ? v >= z[0] && v <= z[1] : null
    if (this.bounded) {
      const f = (n) => clamp((n - s.min) / (s.max - s.min), 0, 1) * 100
      const tv = f(v).toFixed(1)
      if (tv !== this._tv) { this._tv = tv; this._thumb.style.left = tv + '%' }
      const zk = z ? f(z[0]).toFixed(0) + ':' + f(z[1]).toFixed(0) : ''
      if (zk !== this._zk) { this._zk = zk; if (z) { this._zone.style.display = ''; this._zone.style.left = f(z[0]) + '%'; this._zone.style.width = Math.max(2, f(z[1]) - f(z[0])) + '%' } else this._zone.style.display = 'none' }
    }
    if (inZone !== this._inZone) {
      const was = this._inZone
      this._inZone = inZone
      el.classList.toggle('w3d-grip-in', inZone === true); el.classList.toggle('w3d-grip-out', inZone === false)
      if (was !== null && inZone !== null && this.dragging) {
        try { navigator.vibrate?.(inZone ? 12 : 6) } catch { /* no buzzer */ }
        try { this.world.audio?.play?.('click', { gain: inZone ? 0.8 : 0.4, rate: inZone ? 1.25 : 0.8 }) } catch { /* silent is fine */ }
      }
    }
    // the tag keeps clear of the edges: flip it to the other side near the right-hand edge
    const flip = x > W - 150
    if (flip !== this._flip) { this._flip = flip; el.classList.toggle('w3d-grip-flip', flip) }
  }
  _show(on) { if (on !== this._vis) { this._vis = on; this.el.style.visibility = on ? '' : 'hidden'; if (!on && this.dragging) this._end() } }

  pulse() { const el = this.el; el.classList.remove('w3d-grip-pulse'); void el.offsetWidth; el.classList.add('w3d-grip-pulse'); clearTimeout(this._pt); this._pt = setTimeout(() => el.classList.remove('w3d-grip-pulse'), 2600) }
  remove() { this.grab._remove(this) }
}

export class Grab {
  constructor(world) {
    this.world = world
    this.items = []
    this.active = null // the grip being dragged
    this._n = 0
    const layer = (this.layer = document.createElement('div'))
    layer.className = 'w3d-grips'
    world.onTick((dt) => this._tick(dt), ORDER.spots + 1)
  }
  add(spec) {
    if (spec.id) this.items.find((g) => g.id === spec.id)?.remove()
    const g = new Grip(this, spec)
    this.items.push(g)
    this.layer.appendChild(g.el)
    this._place()
    return g
  }
  get(id) { return this.items.find((g) => g.id === id) || null }
  _remove(g) { const i = this.items.indexOf(g); if (i < 0) return; this.items.splice(i, 1); if (g.dragging) g._end(); clearTimeout(g._pt); g.el.remove() }
  clear() { for (const g of [...this.items]) this._remove(g) }
  reset() { this.clear(); this.layer.querySelectorAll('.w3d-flash').forEach((e) => e.remove()) }
  /** World position of an `at`: a function, an anchor name, 'part:name', an Object3D, a Vector3 (see spots.locate). */
  locate(at, out) {
    if (typeof at === 'function') { const v = at(out); return v ? (v === out ? out : out.copy(v)) : false }
    return this.world.spots.locate(at, out)
  }
  /** Half the largest dimension of a part (the rim of a wheel), in metres; `fallback` until the model is in. */
  radius(part, fallback = 0.4) {
    const o = this.world.boat?.part?.(String(part).replace(/^part:/, '')); if (!o) return fallback
    if (!o.userData._rad) { o.updateWorldMatrix(true, true); const z = _box.setFromObject(o).getSize(_q); o.userData._rad = Math.max(z.x, z.y, z.z) / 2 || fallback }
    return o.userData._rad
  }
  _place() { const host = this.world.host; if (host && this.layer.parentElement !== host) host.appendChild(this.layer) }
  _tick(dt) {
    if (!this.items.length && !this.layer.childElementCount) return
    this._place()
    const w = this.world, cam = w.camera, W = w.width, H = w.height
    for (const g of this.items) g._tick(dt, cam, W, H)
  }
  /** A quick ring where something was touched: 'good' (it took) or 'off' (not that, not yet). */
  flash(at, tone = 'good') {
    const p = this.locate(at, _p); if (!p) return
    this._place()
    const w = this.world
    _c.copy(p).project(w.camera)
    if (_c.z > 1 || _c.z < -1) return
    const el = document.createElement('span')
    el.className = 'w3d-flash w3d-flash-' + tone
    el.style.transform = `translate3d(${((_c.x * 0.5 + 0.5) * w.width).toFixed(1)}px,${((-_c.y * 0.5 + 0.5) * w.height).toFixed(1)}px,0)`
    el.innerHTML = '<i></i>'
    this.layer.appendChild(el)
    setTimeout(() => el.remove(), 900)
    try { w.audio?.play?.(tone === 'good' ? 'click' : 'thunk', { gain: tone === 'good' ? 0.7 : 0.35, rate: tone === 'good' ? 1.2 : 0.8 }) } catch { /* silent is fine */ }
  }
}

export function install(world) {
  world.grab = new Grab(world)
  if (world.fx) world.fx.flash = (at, tone) => world.grab.flash(at, tone)
}
