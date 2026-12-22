// Cleat: a 30 cm horn cleat on a piece of pontoon, and a mooring line made fast with O-X-O.
//
//   const c = new Cleat(world, { ropeColor, flecks, on: 'pontoon' | 'deck' })
//   await c.step(n)          // 0 = line just led to the cleat, 1 = round turn (O), 2 = + figure of eight (X), 3 = + round turn (O)
//   c.progress               // 0..3 as drawn (animates)
//   await c.lockingHitch(on) // the extra hitch people add: not needed, and it can jam (c.point('hitch') to mark it)
//   c.load(k)                // 0..1 how hard the boat pulls: the standing part tightens
//   c.onChange(fn(state, event))   state = { step, hitch, load }; events 'step' 'hitch'
//   c.gestures(on)           // drag in circles round the cleat: the rope follows the finger through O, X, O and settles on the nearest
//                            // whole stage when let go ('step'); going on past the last O emits 'extra'. Turns cam.orbit off while on.
//   c.point('cleat' | 'far' | 'near' | 'hitch' | 'line' | 'tail'), c.view, c.dispose()
import * as THREE from 'three'
import { Rope } from '../rope.js'
import { Tweens, ease, mat, mesh, lathe } from './util.js'

const RR = 0.0075, TAU = Math.PI * 2

export class Cleat {
  constructor(world, { ropeColor = 0x1c2f4f, flecks = 0xf4f1ea, on = 'pontoon' } = {}) {
    this.world = world
    this.lift = 0.035
    this.root = new THREE.Group(); this.root.name = 'cleat'
    this.s = { step: 0, hitch: false, load: 0.5 }
    this.v = { p: 0, hitch: 0, load: 0.5 }
    this.subs = new Set(); this.tw = new Tweens(world)
    this.view = { pos: [0.42, 0.5, 0.62], target: [0, 0.03, -0.04], fov: 30, frame: 'world', abs: true, rMin: 0.25, rMax: 6 }
    const R = this.root
    if (on === 'deck') { const d = mesh(new THREE.BoxGeometry(0.8, 0.04, 0.6), mat.gel, R); d.position.y = -0.02 } else {
      for (let i = -3; i <= 3; i++) { const p = mesh(new THREE.BoxGeometry(0.9, 0.035, 0.118), mat.wood, R); p.position.set(0, -0.0175, i * 0.122) }
    }
    // the cleat: base plate, two legs, one bar with tapering horns
    const cm = mat.flat(0xb9bec2, 0.38, 1)
    const base = mesh(new THREE.BoxGeometry(0.17, 0.008, 0.05), cm, R); base.position.y = 0.004
    for (const x of [-0.05, 0.05]) { const leg = mesh(lathe([[0.02, 0.006], [0.014, 0.016], [0.0125, 0.034], [0.016, 0.044]], 20), cm, R); leg.position.x = x; leg.scale.z = 1.25 }
    const prof = []
    for (let i = 0; i <= 20; i++) { const t = i / 20, x = (t - 0.5) * 0.3, k = Math.abs(t - 0.5) * 2; prof.push([Math.max(0.0005, 0.0165 * Math.sqrt(1 - Math.pow(k, 2.6)) * (1 - 0.3 * k)), x]) }
    const bar = mesh(lathe(prof, 20), cm, R, 'horns'); bar.rotation.z = Math.PI / 2; bar.position.y = 0.052; bar.scale.set(1, 1, 0.9)
    this.rope = new Rope({ color: ropeColor, flecks, radius: RR, radialSegments: 10, maxPoints: 400 })
    R.add(this.rope.mesh)
    this.hitchRope = new Rope({ color: ropeColor, flecks, radius: RR, radialSegments: 10, maxPoints: 80 })
    R.add(this.hitchRope.mesh)
    this._off = world.onTick(() => this._lay())
    this._lay()
  }
  get state() { return { ...this.s } }
  get progress() { return this.v.p }
  onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn) }
  _emit(ev) { for (const f of this.subs) f(this.state, ev) }

  // point on the whole made-up path at parameter q in 0..3
  _at(q, out) {
    if (q <= 1) { const u = q * TAU; return out.set(0.082 * Math.cos(u), 0.017, 0.031 * Math.sin(u)) }
    if (q <= 2) {
      const t = Math.PI / 2 + (q - 1) * TAU, c = Math.cos(t)
      const up = Math.pow(c * c, 1.6)
      return out.set(0.106 * Math.sin(t), 0.03 + 0.048 * up + (q > 1.5 ? 0.013 * up : 0), -0.024 * Math.sin(2 * t))
    }
    const u = (q - 2) * TAU
    return out.set(0.086 * Math.cos(u), 0.033, 0.034 * Math.sin(u))
  }
  _lay() {
    const v = this.v, pts = []
    const sag = (1 - v.load) * 0.1
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector3(0.082 - 0.3 * (1 - t) * (1 - t), 0.017 + 0.42 * (1 - t) - sag * Math.sin(t * Math.PI), -1.9 * (1 - t))) }
    const n = Math.ceil(v.p * 40)
    for (let i = 1; i <= n; i++) pts.push(this._at(Math.min(v.p, i / 40), new THREE.Vector3()))
    const end = pts[pts.length - 1], prev = pts[pts.length - 2]
    const dir = end.clone().sub(prev).setY(0).normalize()
    // the free end: a short tail laid on the planks
    pts.push(end.clone().addScaledVector(dir, 0.07).setY(Math.max(RR, end.y * 0.6)))
    const side = new THREE.Vector3(-dir.z, 0, dir.x)
    pts.push(end.clone().addScaledVector(dir, 0.17).addScaledVector(side, 0.03).setY(RR))
    pts.push(end.clone().addScaledVector(dir, 0.3).addScaledVector(side, 0.09).setY(RR))
    pts.push((this._tail = end.clone().addScaledVector(dir, 0.4).addScaledVector(side, 0.2).setY(RR)))
    this.rope.setPath(pts, { samples: Math.min(400, pts.length * 3) })
    // locking hitch: a twisted loop dropped over the +X horn
    if (v.hitch > 0.01) {
      const h = [], k = v.hitch
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU * k; h.push(new THREE.Vector3(0.105 + 0.03 * Math.cos(a) + (1 - k) * 0.1, 0.052 + 0.024 * Math.sin(a) * 1 + (1 - k) * 0.08, 0.026 * Math.sin(a + 1.2) )) }
      this.hitchRope.setPath(h, { samples: 60 }); this.hitchRope.mesh.visible = true
    } else this.hitchRope.mesh.visible = false
  }
  async step(n) {
    n = THREE.MathUtils.clamp(Math.round(n), 0, 3)
    this.s.step = n
    await this.tw.to(this.v, { p: n }, 0.25 + 0.6 * Math.abs(n - this.v.p), ease.io)
    this._emit('step')
  }
  async lockingHitch(on = true) { this.s.hitch = on; await this.tw.to(this.v, { hitch: on ? 1 : 0 }, 0.5, on ? ease.back : ease.io); this._emit('hitch') }
  load(k) { this.s.load = k; this.tw.to(this.v, { load: k }, 0.4, ease.spring) }
  gestures(on = true) {
    this._gOff?.(); this._gOff = null
    if (!on) return
    const el = this.world.canvas, cam = this.world.cam, c = new THREE.Vector3()
    const hadOrbit = cam?.orbit
    if (cam) { cam.orbit = false; cam.grab = true }
    let last = null, base = 0, acc = 0
    const ang = (e) => {
      const r = el.getBoundingClientRect()
      c.set(0, 0.04, 0); this.root.localToWorld(c); c.project(this.world.camera)
      return Math.atan2((e.clientY - r.top) - (1 - c.y) / 2 * r.height, (e.clientX - r.left) - (c.x + 1) / 2 * r.width)
    }
    const down = (e) => { this.tw.kill(); last = ang(e); base = this.v.p; acc = 0; el.setPointerCapture?.(e.pointerId) }
    const move = (e) => {
      if (last == null) return
      const a = ang(e); let d = a - last; last = a
      if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU
      acc += Math.abs(d) * (Math.sign(d) === Math.sign(acc || d) ? 1 : -1) * Math.sign(acc || d)
      const want = base + Math.abs(acc) / TAU
      if (want > 3.25 && !this._extra) { this._extra = true; this._emit('extra') }
      const p = THREE.MathUtils.clamp(want, 0, 3)
      if (Math.floor(p + 0.02) > Math.floor(this.v.p + 0.02)) { this.s.step = Math.floor(p + 0.02); this._emit('step') }
      this.v.p = p
    }
    const up = () => { if (last == null) return; last = null; this._extra = false; const n = Math.round(this.v.p + 0.15); if (Math.abs(n - this.v.p) > 1e-3 || n !== this.s.step) this.step(n) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); addEventListener('pointerup', up)
    this._gOff = () => { if (cam && hadOrbit != null) { cam.orbit = hadOrbit; cam.grab = false } el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
  }
  point(name) {
    const p = { cleat: [0, 0.07, 0], far: [0.15, 0.06, 0], near: [-0.15, 0.06, 0], hitch: [0.12, 0.085, 0], line: [0.03, 0.2, -0.8] }[name]
    return this.root.localToWorld(p ? new THREE.Vector3(...p) : this._tail.clone())
  }
  dispose() { this.gestures(false); this._off(); this.tw.dispose(); this.rope.dispose(); this.hitchRope.dispose(); this.root.removeFromParent() }
}
