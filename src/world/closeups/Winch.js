// Winch: a two-speed self-tailing sheet winch on a piece of coaming, with its handle and a loaded sheet.
//
//   const w = new Winch(world, { ropeColor, flecks, turns = 0, load = 0, maxIn = 1.6 })
//   scene.add(w.root)                      // drum axis = local Y, foot of the winch at the root's origin
//   w.state  → { turns, tailed, handle, safety, load /*0..1*/, in /*metres pulled in*/, gear /*0|1|2*/, slipping, busy }
//   w.onChange(fn(state, event))           // events: 'turn' 'wrong' 'tailed' 'untailed' 'handle' 'grind' 'pull' 'heavy'
//                                          //         'ease' 'flick' 'slip' 'safety' 'needTurns' 'needHandle' 'needUntail'
//   await w.addTurn(dir = 1)               // clockwise seen from above; dir -1 shows the rope falling off ('wrong')
//   await w.removeTurn()
//   w.pullByHand(metres)                   // works while the load is light; then 'heavy'
//   await w.intoSelfTailer() / w.outOfSelfTailer()
//   await w.handle(true | false)           // insert (clicks home) / remove and lay on deck
//   w.grind(direction, dt)                 // +1 = handle clockwise = fast gear, -1 = slow gear; the drum only ever turns clockwise
//   w.grindBy(radians)                     // same, from a drag gesture
//   await w.safetyTurn()
//   w.ease(metres)                         // out of the self-tailer, palm on the drum, surge it round
//   await w.flickOff()                     // spin the turns off the top, all but the last; the sheet runs
//   w.set({ turns, tailed, handle, load, in, safety })   // jump to a state, no animation
//   w.gestures(on)                         // drag in circles round the drum: lays turns (clockwise; the other way falls off), and with the
//                                          // handle in it grinds (clockwise fast gear, anticlockwise slow gear). Turns cam.orbit off while on.
//   w.point('top' | 'drum' | 'tailer' | 'tail' | 'load' | 'handle')  → world position (for hotspots)
//   w.view                                 // suggested camera { pos, target, fov }
//   w.dispose()
// Under load with fewer than three turns the rope slips: shown, never scored.
import * as THREE from 'three'
import { Rope } from '../rope.js'
import { Tweens, ease, mat, mesh, lathe, deckPiece } from './util.js'

const RR = 0.0062 // rope radius
const Y0 = 0.05 // height of the first turn
const PITCH = RR * 2.08
const drumR = (y) => 0.0585 + 0.012 * Math.pow(Math.abs(y - 0.082) / 0.05, 2.2) // hourglass
const JAW_Y = 0.151, JAW_R = 0.058
const TAIL = new THREE.Vector3(-0.52, 0.16, 0.1)
const TAU = Math.PI * 2

function ribbedBump() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 8
  const g = c.getContext('2d')
  for (let x = 0; x < 256; x++) { const v = 128 + 110 * Math.sin((x / 256) * TAU * 40); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 8) }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

export class Winch {
  constructor(world, { ropeColor = 0xf4f1ea, flecks = 0x1f63a0, turns = 0, load = 0, maxIn = 1.6 } = {}) {
    this.world = world
    this.maxIn = maxIn
    this.lift = 0.1
    this.root = new THREE.Group(); this.root.name = 'winch'
    this.s = { turns, tailed: false, handle: false, safety: false, load, in: load * maxIn, gear: 0, slipping: false, busy: false }
    this.v = { turns, tail: 0, lift: 0, safety: 0, wrong: 0, shake: 0, handleK: 0, handleA: 0.6, drumA: 0, palm: 0 } // what is drawn
    this.subs = new Set()
    this.tw = new Tweens(world)
    this.view = { pos: [0.62, 0.56, 0.78], target: [-0.02, 0.1, 0], fov: 30, frame: 'world', abs: true, rMin: 0.25, rMax: 6 }
    this._build(ropeColor, flecks)
    this._off = world.onTick((dt) => this._tick(dt))
    this._layRope()
  }
  get state() { return { ...this.s } }
  onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn) }
  _emit(ev) { for (const f of this.subs) f(this.state, ev) }

  _build(ropeColor, flecks) {
    const R = this.root
    // a piece of cockpit coaming
    deckPiece(R, { w: 1.25, d: 0.92, h: 0.1, radius: 0.045, x: 0.05, z: 0.06, panels: [{ kind: 'teak', x: 0.05, z: 0.375, w: 1.1, d: 0.165 }, { kind: 'nonskid', x: -0.34, z: -0.14, w: 0.3, d: 0.42 }, { kind: 'nonskid', x: 0.44, z: -0.14, w: 0.3, d: 0.42 }] })
    const pad = mesh(new THREE.CylinderGeometry(0.097, 0.1, 0.008, 48), mat.grey, R); pad.position.y = 0.004
    // base (fixed)
    mesh(lathe([[0, 0.008], [0.088, 0.008], [0.089, 0.014], [0.085, 0.028], [0.08, 0.036], [0, 0.036]]), mat.chrome, R, 'base')
    // drum (turns)
    const drum = (this.drum = new THREE.Group()); drum.name = 'drum'; R.add(drum)
    const prof = [[0.079, 0.036]]
    for (let i = 0; i <= 14; i++) { const y = 0.038 + (i / 14) * 0.094; prof.push([drumR(y), y]) }
    prof.push([0.08, 0.134], [0.0805, 0.138])
    const bump = ribbedBump()
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: 1, roughness: 0.3, bumpMap: bump, bumpScale: 2.2 })
    mesh(lathe(prof, 80), drumMat, drum, 'drumSkin')
    // self-tailer: two toothed jaws with a gap for the rope
    const jawMat = mat.flat(0x2a2c2f, 0.55, 0.2)
    mesh(lathe([[0.05, 0.138], [0.0805, 0.138], [0.079, 0.1445], [0.056, 0.148], [0.05, 0.148]], 64), jawMat, drum, 'jawLow')
    mesh(lathe([[0.05, 0.154], [0.056, 0.154], [0.076, 0.1585], [0.077, 0.164], [0.05, 0.166]], 64), jawMat, drum, 'jawTop')
    const tooth = new THREE.BoxGeometry(0.022, 0.0035, 0.004)
    for (let i = 0; i < 28; i++) for (const y of [0.1475, 0.155]) {
      const t = mesh(tooth, jawMat, drum); const a = (i / 28) * TAU
      t.position.set(Math.cos(a) * 0.066, y, Math.sin(a) * 0.066); t.rotation.y = -a + 0.35
    }
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 40), jawMat, drum).position.y = 0.151
    // top cap (fixed) with the stripper arm and the handle socket
    mesh(lathe([[0, 0.164], [0.05, 0.164], [0.052, 0.172], [0.046, 0.184], [0.03, 0.188], [0, 0.188]], 48), mat.chrome, R, 'cap')
    const arm = new THREE.Group(); arm.name = 'stripper'; R.add(arm)
    const a1 = mesh(new THREE.BoxGeometry(0.062, 0.007, 0.02), mat.steel, arm); a1.position.set(0.062, 0.178, 0)
    const a2 = mesh(new THREE.BoxGeometry(0.008, 0.034, 0.02), mat.steel, arm); a2.position.set(0.09, 0.163, 0)
    const a3 = mesh(new THREE.BoxGeometry(0.03, 0.006, 0.02), mat.steel, arm); a3.position.set(0.078, 0.1475, 0)
    arm.rotation.y = -2.95 // where the rope climbs into the jaws (the tail then leaves away from the load)
    this.stripA = 2.95
    const sock = (this.socket = new THREE.Group()); sock.position.y = 0.188; R.add(sock)
    const star = new THREE.Shape()
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 0.0085 : 0.0125; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
    const hole = mesh(new THREE.ExtrudeGeometry(star, { depth: 0.002, bevelEnabled: false }), mat.rubber, sock); hole.rotation.x = -Math.PI / 2; hole.position.y = -0.0015
    // handle
    const h = (this.handleObj = new THREE.Group()); h.name = 'handle'; R.add(h)
    const hin = new THREE.Group(); h.add(hin); this.handleIn = hin
    mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.04, 8), mat.steel, hin).position.y = 0.0
    mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.022, 24), mat.alu, hin).position.y = 0.028
    const armG = new THREE.BoxGeometry(0.25, 0.016, 0.034); armG.translate(0.125, 0, 0)
    const ar = mesh(armG, mat.alu, hin); ar.position.y = 0.032
    const lock = mesh(new THREE.BoxGeometry(0.04, 0.008, 0.016), mat.red, hin); lock.position.set(0.035, 0.044, 0)
    const grip = new THREE.Group(); grip.position.set(0.25, 0.04, 0); hin.add(grip)
    mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.012, 20), mat.alu, grip)
    mesh(lathe([[0, 0.006], [0.015, 0.006], [0.0175, 0.03], [0.018, 0.07], [0.016, 0.094], [0.01, 0.102], [0, 0.104]], 24), mat.rubber, grip, 'grip')
    // ropes: one rope, drawn in a single path
    this.rope = new Rope({ color: ropeColor, flecks, radius: RR, radialSegments: 10, maxPoints: 640 })
    R.add(this.rope.mesh)
    // the palm that eases (a soft pad that presses on the turns)
    this.palm = mesh(new THREE.SphereGeometry(0.05, 20, 12), mat.flat(0xe8b89a, 0.8), R, 'palm'); this.palm.scale.set(0.55, 1.15, 1); this.palm.visible = false
  }

  // ---- drawing the rope ----
  _layRope() {
    const v = this.v, s = this.s, pts = []
    const P = (x, y, z) => pts.push(new THREE.Vector3(x, y, z))
    const r0 = drumR(Y0) + RR
    const shake = v.shake ? Math.sin(this.world.time * 70) * 0.006 * v.shake : 0
    const sag = (1 - Math.min(1, s.load * 3)) * 0.035
    // standing part, from the sail (far away along -Z) to the drum
    for (let i = 0; i <= 6; i++) { const t = i / 6, z = -2.6 * (1 - t); P(r0 + shake * Math.sin(t * 9), Y0 + 0.012 * (1 - t) - sag * Math.sin(t * Math.PI) * (t < 1 ? 1 : 0), z) }
    // turns, clockwise from above = increasing angle here
    const tailP = TAIL.clone()
    if (v.wrong) tailP.z = THREE.MathUtils.lerp(tailP.z, -0.5, v.wrong), tailP.x = THREE.MathUtils.lerp(tailP.x, 0.5, v.wrong)
    const dT = Math.hypot(tailP.x, tailP.z)
    let exitA = Math.atan2(tailP.z, tailP.x) - Math.acos(Math.min(1, r0 / dT)); exitA = ((exitA % TAU) + TAU) % TAU
    const wrap = Math.max(0, v.turns) * TAU + (v.tail > 0 ? 0 : exitA * (1 - v.wrong))
    const lift = v.lift // flicking off: loops open upwards
    let a = 0, y = Y0
    const stepA = TAU / 24
    for (a = stepA; a < wrap; a += stepA) {
      const k = a / TAU
      y = Y0 + k * PITCH + lift * (0.05 + k * 0.07)
      const r = (y < 0.134 ? drumR(y) : 0.07) + RR + lift * 0.035 * Math.min(1, k)
      P(Math.cos(a) * r, y, Math.sin(a) * r)
    }
    a = wrap; y = Y0 + (wrap / TAU) * PITCH + lift * (0.05 + (wrap / TAU) * 0.07)
    if (v.tail > 0) {
      // up over the stripper arm into the jaws, round, and out
      const start = a, climbTo = start + ((this.stripA - (start % TAU) + TAU * 2) % TAU) + 0.0001
      const yTop = THREE.MathUtils.lerp(y, JAW_Y, v.tail)
      for (let b = start; b < climbTo; b += stepA) { const k = (b - start) / (climbTo - start), yy = y + (yTop - y) * k * k; P(Math.cos(b) * (drumR(Math.min(yy, 0.13)) + RR + 0.01 * k * v.tail), yy, Math.sin(b) * (drumR(Math.min(yy, 0.13)) + RR + 0.01 * k * v.tail)) }
      const inJaw = climbTo + TAU * 0.78 * v.tail
      for (let b = climbTo; b <= inJaw; b += stepA) { const rj = THREE.MathUtils.lerp(0.075, JAW_R + RR * 0.6, v.tail); P(Math.cos(b) * rj, yTop, Math.sin(b) * rj) }
      const ex = inJaw, ox = Math.cos(ex) * 0.062, oz = Math.sin(ex) * 0.062, tx = -Math.sin(ex), tz = Math.cos(ex)
      // safety turn: one more loop over the top of the jaws
      if (v.safety > 0) for (let b = ex; b < ex + TAU * v.safety; b += stepA) P(Math.cos(b) * 0.079, yTop + 0.016, Math.sin(b) * 0.079)
      const e2 = ex + TAU * v.safety, ox2 = Math.cos(e2) * 0.079, oz2 = Math.sin(e2) * 0.079, tx2 = -Math.sin(e2), tz2 = Math.cos(e2)
      const bx = v.safety > 0 ? ox2 : ox, bz = v.safety > 0 ? oz2 : oz, ux = v.safety > 0 ? tx2 : tx, uz = v.safety > 0 ? tz2 : tz
      P(bx + ux * 0.06, yTop - 0.006, bz + uz * 0.06)
      P(bx + ux * 0.13, 0.09, bz + uz * 0.13)
      P(bx + ux * 0.17, 0.03, bz + uz * 0.17)
      P(bx + ux * 0.2, RR, bz + uz * 0.2)
      P(bx + ux * 0.27 - uz * 0.03, RR, bz + uz * 0.27 + ux * 0.03)
      P(bx + ux * 0.3 - uz * 0.1, RR, bz + uz * 0.3 + ux * 0.1)
      P(bx + ux * 0.24 - uz * 0.16, RR, bz + uz * 0.24 + ux * 0.16)
      this._tailEnd = pts[pts.length - 6]
    } else {
      const r = drumR(Math.min(y, 0.13)) + RR
      P(Math.cos(a) * r, y, Math.sin(a) * r)
      const hand = tailP.clone(); hand.y = y + 0.06 + v.lift * 0.12
      P(...new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).lerp(hand, 0.5).toArray())
      P(hand.x, hand.y, hand.z)
      P(hand.x - 0.07, 0.07, hand.z + 0.06); P(hand.x - 0.1, RR, hand.z + 0.12); P(hand.x - 0.04, RR, hand.z + 0.22); P(hand.x + 0.06, RR, hand.z + 0.25)
      this._tailEnd = hand
    }
    this.rope.setPath(pts, { samples: Math.min(640, Math.round(pts.length * 2.5)), offset: -s.in })
  }
  _tick(dt) {
    const v = this.v, s = this.s
    this.drum.rotation.y = -v.drumA
    // handle: in the socket, or lying on the coaming
    const k = v.handleK
    this.handleObj.position.set(THREE.MathUtils.lerp(0.16, 0, k), THREE.MathUtils.lerp(0.02, 0.2 + 0.05 * Math.sin(k * Math.PI), k), THREE.MathUtils.lerp(0.26, 0, k))
    this.handleObj.rotation.y = -v.handleA
    this.palm.visible = v.palm > 0.01
    if (this.palm.visible) { const r = drumR(0.085) + 0.02 + (1 - v.palm) * 0.08; this.palm.position.set(Math.cos(2.2) * r, 0.085, Math.sin(2.2) * r); this.palm.rotation.y = -2.2 }
    if (s.gear && this.world.time - this._lastGrind > 0.25) { s.gear = 0; this._emit('idle') }
    this._layRope()
  }

  // ---- actions ----
  async addTurn(dir = 1) {
    const s = this.s
    if (s.busy) return
    if (s.tailed) { this._emit('needUntail'); return }
    s.busy = true
    if (dir < 0) {
      await this.tw.to(this.v, { wrong: 1 }, 0.45, ease.out); this._emit('wrong')
      await this.tw.to(this.v, { wrong: 0 }, 0.5, ease.spring)
    } else if (s.turns < 5) {
      s.turns++
      await this.tw.to(this.v, { turns: s.turns }, 0.55, ease.io)
      this._emit('turn')
    }
    s.busy = false
  }
  async removeTurn() {
    const s = this.s
    if (s.busy || s.turns <= 0) return
    if (s.tailed) { this._emit('needUntail'); return }
    s.busy = true; s.turns--
    await this.tw.to(this.v, { turns: s.turns }, 0.45)
    s.busy = false; this._emit('turn'); this._checkSlip()
  }
  pullByHand(m = 0.15) {
    const s = this.s
    if (s.tailed) { this._emit('needUntail'); return }
    if (s.load > 0.32) { this.tw.to(this.v, { shake: 0.6 }, 0.08).then(() => this.tw.to(this.v, { shake: 0 }, 0.3)); this._emit('heavy'); return }
    this._haul(m); this.v.drumA += m / 0.065 * (s.turns ? 1 : 0)
    this._emit('pull')
  }
  _haul(m) { const s = this.s; s.in = THREE.MathUtils.clamp(s.in + m, 0, this.maxIn); s.load = Math.pow(s.in / this.maxIn, 1.6) }
  async intoSelfTailer() {
    const s = this.s
    if (s.busy || s.tailed) return
    if (s.turns < 3) { this._emit('needTurns'); return }
    s.busy = true
    if (s.turns < 4) { s.turns++; await this.tw.to(this.v, { turns: s.turns }, 0.45) }
    await this.tw.to(this.v, { tail: 1 }, 0.6, ease.back)
    s.tailed = true; s.busy = false; this._emit('tailed')
  }
  async outOfSelfTailer() {
    const s = this.s
    if (s.busy || !s.tailed) return
    s.busy = true
    if (s.safety) { await this.tw.to(this.v, { safety: 0 }, 0.35); s.safety = false }
    await this.tw.to(this.v, { tail: 0 }, 0.45)
    s.tailed = false; s.busy = false; this._emit('untailed'); this._checkSlip()
  }
  async handle(on = true) {
    const s = this.s
    if (s.handle === on) return
    if (on && s.safety) { await this.tw.to(this.v, { safety: 0 }, 0.3); s.safety = false }
    s.handle = on
    await this.tw.to(this.v, { handleK: on ? 1 : 0 }, on ? 0.5 : 0.6, on ? ease.back : ease.io)
    this._emit('handle')
  }
  grind(direction = 1, dt = 1 / 60) { this.grindBy(direction * 7 * dt) }
  grindBy(rad) {
    const s = this.s, v = this.v
    if (!s.handle) { this._emit('needHandle'); return }
    const dir = Math.sign(rad) || 1, gear = dir > 0 ? 1 : 2
    const ratio = gear === 1 ? 1 : 1 / 3.2
    // a loaded winch gets hard to turn in first gear
    const stiff = gear === 1 ? 1 - 0.8 * Math.max(0, (s.load - 0.45) / 0.55) : 1
    const d = Math.abs(rad) * stiff
    v.handleA += dir * d
    this._lastGrind = this.world.time
    if (s.gear !== gear) { s.gear = gear; this._emit('grind') }
    if (s.turns < 3 && s.load > 0.2) { this._slip(); return }
    if (s.turns === 0) return
    v.drumA += d * ratio
    const before = s.in
    this._haul(d * ratio * 0.065)
    if (s.in !== before) this._emit('grind')
  }
  async safetyTurn() {
    const s = this.s
    if (s.busy || !s.tailed || s.safety) return
    if (s.handle) await this.handle(false)
    s.busy = true
    await this.tw.to(this.v, { safety: 1 }, 0.6)
    s.safety = true; s.busy = false; this._emit('safety')
  }
  ease(m = 0.05) {
    const s = this.s
    if (s.tailed) { this._emit('needUntail'); return }
    this.v.palm = 1; clearTimeout(this._palmT); this._palmT = setTimeout(() => this.tw.to(this.v, { palm: 0 }, 0.3), 500)
    s.in = Math.max(0, s.in - m); s.load = Math.pow(s.in / this.maxIn, 1.6)
    this._emit('ease')
  }
  async flickOff() {
    const s = this.s
    if (s.busy) return
    if (s.tailed) { this._emit('needUntail'); return }
    if (s.handle) await this.handle(false)
    s.busy = true
    await this.tw.to(this.v, { lift: 1 }, 0.22, ease.out)
    s.turns = Math.min(s.turns, 1)
    await this.tw.to(this.v, { turns: s.turns }, 0.3, ease.lin)
    this.tw.to(this.v, { lift: 0 }, 0.3)
    this._emit('flick')
    const from = s.in
    this.v.shake = 0.8
    await this.tw.run(0.7, (k) => { s.in = from * (1 - k); s.load = Math.pow(s.in / this.maxIn, 1.6); this.v.shake = 0.8 * (1 - k) }, ease.out)
    s.busy = false; this._emit('ran')
  }
  _checkSlip() { if (this.s.turns < 3 && this.s.load > 0.2 && !this.s.tailed) this._slip() }
  async _slip() {
    const s = this.s
    if (s.slipping) return
    s.slipping = true; this._emit('slip')
    const from = s.in, to = Math.max(0, from - 0.45)
    await this.tw.run(0.5, (k) => { s.in = from + (to - from) * k; s.load = Math.pow(s.in / this.maxIn, 1.6); this.v.shake = 1 - k }, ease.out)
    this.v.shake = 0; s.slipping = false; this._emit('slipped')
  }
  set(p) {
    const s = this.s, v = this.v
    this.tw.kill(); s.busy = false; s.slipping = false
    if (p.load != null) { s.load = p.load; s.in = Math.pow(p.load, 1 / 1.6) * this.maxIn }
    if (p.in != null) { s.in = p.in; s.load = Math.pow(s.in / this.maxIn, 1.6) }
    if (p.turns != null) s.turns = v.turns = p.turns
    if (p.tailed != null) { s.tailed = p.tailed; v.tail = p.tailed ? 1 : 0 }
    if (p.handle != null) { s.handle = p.handle; v.handleK = p.handle ? 1 : 0 }
    if (p.safety != null) { s.safety = p.safety; v.safety = p.safety ? 1 : 0 }
    v.lift = v.wrong = v.shake = 0
    this._layRope(); this._emit('set')
  }

  // ---- drag gestures: circle the drum to lay a turn, circle with the handle in to grind ----
  gestures(on = true) {
    this._gOff?.(); this._gOff = null
    if (!on) return
    const el = this.world.canvas, c = new THREE.Vector3(), cam = this.world.cam
    const hadOrbit = cam?.orbit
    if (cam) { cam.orbit = false; cam.grab = true } // a drag here works the winch, it does not turn the view
    let last = null, acc = 0, base = 0
    const ang = (e) => {
      const r = el.getBoundingClientRect()
      c.set(0, 0.1, 0); this.root.localToWorld(c); c.project(this.world.camera)
      return Math.atan2((e.clientY - r.top) - (1 - c.y) / 2 * r.height, (e.clientX - r.left) - (c.x + 1) / 2 * r.width)
    }
    const down = (e) => { last = ang(e); acc = 0; base = this.s.turns; el.setPointerCapture?.(e.pointerId) }
    const move = (e) => {
      if (last == null) return
      const a = ang(e); let d = a - last; last = a
      if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU
      const s = this.s
      if (s.handle) { this.grindBy(d); return }
      if (s.tailed || s.busy) return
      acc += d
      if (acc < -0.9) { acc = 0; last = null; this.addTurn(-1); return }
      if (s.turns >= 5 && acc > 0) acc = 0
      this.v.turns = base + THREE.MathUtils.clamp(acc / TAU, -0.12, 1)
      if (acc >= TAU * 0.92) { s.turns = base + 1; this.v.turns = s.turns; base = s.turns; acc = 0; this._emit('turn') }
    }
    const up = () => {
      if (last != null && !this.s.handle && !this.s.tailed && !this.s.busy && Math.abs(this.v.turns - this.s.turns) > 1e-3) this.tw.to(this.v, { turns: this.s.turns }, 0.3, ease.spring)
      last = null
    }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); addEventListener('pointerup', up)
    this._gOff = () => { if (cam && hadOrbit != null) { cam.orbit = hadOrbit; cam.grab = false } el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
  }

  point(name) {
    const p = { top: [0, 0.2, 0], drum: [0.07, 0.085, 0.02], tailer: [Math.cos(this.stripA) * 0.09, 0.16, Math.sin(this.stripA) * 0.09], load: [0.066, 0.06, -0.35], handle: [0.2, 0.05, 0.2] }[name]
    const out = p ? new THREE.Vector3(...p) : (this._tailEnd || TAIL).clone()
    return this.root.localToWorld(out)
  }
  dispose() { this.gestures(false); clearTimeout(this._palmT); this._off(); this.tw.dispose(); this.rope.dispose(); this.root.removeFromParent() }
}
