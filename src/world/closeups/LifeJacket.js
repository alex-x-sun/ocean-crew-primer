// LifeJacket: a crew member on the bench putting on a lifejacket with harness, and a tether to clip on.
//
//   const j = new LifeJacket(world, { color })
//   j.state → { stage: 'off'|'on'|'belt'|'strap'|'inflated', hood, light, clip: null|'jackstay'|'dring'|'guardwire', holds }
//   j.set(stage)            jump/animate to a stage:  off → on (over the head) → belt (waist belt pulled tight)
//                           → strap (crotch strap fastened: now it is worn properly) → inflated (toggle pulled: it pops open)
//   j.next()                the next stage ('inflated' wraps to 'strap': repacked)
//   j.fistCheck()           a fist between belt and chest: the belt should be that tight
//   j.hood(on) · j.light(on)   spray hood and flashing light (only once inflated)
//   j.clip(target | null)   tether from the harness ring to 'jackstay' (webbing on deck), 'dring' (fixed eye) or 'guardwire'
//   await j.tug()           → true if it holds; the guard wire bends and its stanchion leans: not a strong point
//   j.onChange(fn(state, event))    events: 'stage' 'pop' 'fist' 'clip' 'tug'
//   j.point('toggle' | 'belt' | 'strap' | 'collar' | 'whistle' | 'light' | 'ring' | 'jackstay' | 'dring' | 'guardwire' | 'head'), j.view, j.figure, j.dispose()
import * as THREE from 'three'
import { Figure } from '../crew.js'
import { Tweens, ease, mat, mesh, deckPiece } from './util.js'

const ORDER = ['off', 'on', 'belt', 'strap', 'inflated']
export class LifeJacket {
  constructor(world, { color = 0x2f86ce } = {}) {
    this.world = world
    this.root = new THREE.Group(); this.root.name = 'lifejacket'
    this.lift = 0.1
    this.tw = new Tweens(world); this.subs = new Set()
    this.s = { stage: 'off', hood: false, light: false, clip: null, holds: null }
    this.view = { pos: [1.5, 1.45, -4.3], target: [0.1, 0.9, -0.3], fov: 30, frame: 'world', abs: true, rMin: 0.25, rMax: 6 }
    this.viewChest = { pos: [1.0, 1.52, -3.45], target: [0.15, 1.22, -0.1], fov: 30, frame: 'world', abs: true, rMin: 0.25, rMax: 6 } // belt, toggle, light: close enough to see them
    const f = (this.figure = new Figure(world, { color, jacket: false }))
    this.root.add(f.object)
    f.heading = 0
    // a piece of side deck to stand on, with the furniture to clip to
    deckPiece(this.root, { w: 2.5, d: 2.0, h: 0.1, radius: 0.05, x: 0, z: -0.45, panels: [{ kind: 'nonskid', x: 0, z: -0.05, w: 2.2, d: 0.95 }, { kind: 'teak', x: 0, z: -1.2, w: 2.3, d: 0.22 }] })
    const R = this.root, steel = mat.steel
    const web = (this.web = mesh(new THREE.BoxGeometry(1.9, 0.006, 0.032), mat.flat(0xf07a1a, 0.8), R, 'jackstay')); web.position.set(0, 0.012, -0.62)
    for (const x of [-0.97, 0.97]) { const e = mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 14), steel, R); e.position.set(x, 0.02, -0.62); e.rotation.y = Math.PI / 2 }
    const eye = mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 16), steel, R, 'dring'); eye.position.set(0.62, 0.028, -0.2)
    mesh(new THREE.BoxGeometry(0.09, 0.006, 0.05), steel, R).position.set(0.62, 0.003, -0.2)
    this.stanchions = [-0.85, 0.85].map((x) => { const g = new THREE.Group(); g.position.set(x, 0, -1.15); R.add(g); const c = new THREE.CylinderGeometry(0.0125, 0.0125, 0.64, 10); c.translate(0, 0.32, 0); mesh(c, steel, g); mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.03, 12), steel, g).position.y = 0.015; return g })
    this.wireGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()])
    this.wires = [0.62, 0.34].map((y) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x7c8388 })); l.userData.y = y; R.add(l); return l })
    this.fist = mesh(new THREE.SphereGeometry(0.045, 14, 10), mat.flat(0xe9b48f, 0.7), f.j.torso, 'fist'); this.fist.position.set(0, 0.26, -0.15); this.fist.visible = false
    this.v = { bend: 0, lift: 0 }
    this.clipP = new THREE.Vector3()
    this._off = world.onTick((dt, t) => this._tick(dt, t))
    this._tick(0, 0)
  }
  get state() { return { ...this.s } }
  onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn) }
  _emit(ev) { for (const f of this.subs) f(this.state, ev) }
  _tick(dt, t) {
    const v = this.v
    this.stanchions.forEach((g, i) => { g.rotation.x = v.bend * 0.22; g.rotation.z = (i ? 1 : -1) * v.bend * 0.1 })
    for (const l of this.wires) {
      const y = l.userData.y, top = y > 0.5, p = l.geometry.attributes.position
      const lean = top ? v.bend : v.bend * 0.5
      p.setXYZ(0, -0.85 + lean * 0.06, y, -1.15 + Math.sin(lean * 0.22) * y); p.setXYZ(2, 0.85 - lean * 0.06, y, -1.15 + Math.sin(lean * 0.22) * y)
      p.setXYZ(1, 0.1, y - (top ? 0 : 0.01), -1.15 + (top ? v.bend * 0.3 : 0.02) + Math.sin(lean * 0.22) * y); p.needsUpdate = true
    }
    this.web.position.y = 0.012 + v.lift * 0.5; this.web.scale.y = 1
    const c = this.s.clip
    if (c) {
      const p = c === 'jackstay' ? [0.25, 0.02 + v.lift, -0.62] : c === 'dring' ? [0.62, 0.05, -0.2] : [0.1, 0.62, -1.15 + v.bend * 0.3]
      this.root.localToWorld(this.clipP.set(...p))
    }
    this.figure._tick(dt, t)
  }
  set(stage) {
    if (!ORDER.includes(stage)) return
    const was = this.s.stage
    this.s.stage = stage
    this.figure.lifejacket(stage, stage === 'inflated' ? 0.7 : 0.55)
    if (stage !== 'inflated') { this.s.hood = false; this.figure.hood(false) }
    this._emit(stage === 'inflated' && was !== 'inflated' ? 'pop' : 'stage')
  }
  next() { const i = ORDER.indexOf(this.s.stage); this.set(i >= ORDER.length - 1 ? 'strap' : ORDER[i + 1]) }
  async fistCheck() {
    this.fist.visible = true; this.fist.scale.setScalar(0.01)
    await this.tw.run(0.3, (k) => this.fist.scale.setScalar(k), ease.back)
    this._emit('fist')
    await this.tw.wait(1.2)
    await this.tw.run(0.2, (k) => this.fist.scale.setScalar(1 - k))
    this.fist.visible = false
  }
  hood(on) { this.s.hood = !!on && this.s.stage === 'inflated'; this.figure.hood(this.s.hood); this._emit('stage') }
  light(on) { this.s.light = !!on; this.figure.light(on); this._emit('stage') }
  clip(target) {
    this.s.clip = target || null; this.s.holds = null
    if (target) { this._tick(0, this.world.time); this.figure.clip(this.clipP); this.figure.pose('clipOn') } else { this.figure.clip(null); this.figure.pose('stand') }
    this._emit('clip')
  }
  async tug() {
    const c = this.s.clip
    if (!c) return null
    const weak = c === 'guardwire'
    if (weak) { await this.tw.to(this.v, { bend: 1 }, 0.25, ease.out); await this.tw.wait(0.5); this.tw.to(this.v, { bend: 0.25 }, 0.5, ease.spring) } else {
      await this.tw.to(this.v, { lift: c === 'jackstay' ? 0.05 : 0.01 }, 0.12, ease.out); await this.tw.to(this.v, { lift: 0 }, 0.4, ease.spring)
    }
    this.s.holds = !weak; this._emit('tug')
    return !weak
  }
  point(name) {
    const f = this.figure, T = f.j.torso
    const loc = { toggle: [-0.1, 0.17, -0.17], belt: [0.1, 0.2, -0.15], strap: [0, -0.1, -0.1], collar: [0.1, 0.45, -0.14], whistle: [-0.09, 0.3, -0.26], light: [0.11, 0.5, -0.2], ring: [0.045, 0.19, -0.15], head: [0, 0.85, 0] }[name]
    if (loc) { T.updateWorldMatrix(true, false); return T.localToWorld(new THREE.Vector3(...loc)) }
    const p = { jackstay: [0.25, 0.03, -0.62], dring: [0.62, 0.05, -0.2], guardwire: [0.1, 0.62, -1.15] }[name] || [0, 1, 0]
    return this.root.localToWorld(new THREE.Vector3(...p))
  }
  dispose() { this._off(); this.tw.dispose(); this.figure.clip(null); this.figure._unsay(); this.root.removeFromParent() }
}
