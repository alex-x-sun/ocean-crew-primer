// Clutch: a bank of three rope clutches (jammers) on the coachroof, the lines leading aft to one winch.
//
//   const c = new Clutch(world, { lines: [{ name: 'MAIN HALYARD', color, flecks, lever }, ...3], loaded: [true, true, false] })
//   c.state → { lines: [{ open, load /*0..1*/, onWinch }], winch: i | null, tight }
//   await c.toWinch(i | null)   // lead line i round the winch (three turns and into the self-tailer), or take it off
//   await c.tighten(on = true)  // wind the winch until it carries the load: the clutch is unloaded
//   await c.open(i)             // with the winch holding: opens quietly ('open'). Loaded and not on a tight winch: 'bang', the line runs
//   await c.close(i)            // lever down ('close')
//   await c.easeOut(i)          // clutch open, winch holding: let the line out under control ('eased')
//   c.gestures(on, onTap)       // touch the 3D things themselves: a tap or an upward drag on a lever opens it, a tap or downward drag closes it;
//                               // a tap on the winch calls onTap('winch'). (Levers also call onTap('lever', i) instead of acting if onTap returns true.)
//   c.reload(i)                 // the line is hoisted and loaded again, clutch closed (after a 'bang')
//   c.onChange(fn(state, event, i))
//   c.point('lever0'..'lever2' | 'winch' | 'line0'..), c.view, c.dispose()
import * as THREE from 'three'
import { Rope } from '../rope.js'
import { Tweens, ease, mat, mesh, lathe, deckPiece } from './util.js'

const TAU = Math.PI * 2, RR = 0.0052
const DEF = [
  { name: 'MAIN HALYARD', color: 0xf4f1ea, flecks: 0xc8102e, lever: 0xc8102e },
  { name: 'JIB HALYARD', color: 0xf4f1ea, flecks: 0x1f63a0, lever: 0x1f63a0 },
  { name: 'REEF 1', color: 0xf4f1ea, flecks: 0x2f8a43, lever: 0x2f8a43 },
]
function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48
  const g = c.getContext('2d'); g.fillStyle = '#f7f3ea'; g.fillRect(0, 0, 256, 48); g.strokeStyle = '#1d1b18'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 253, 45)
  g.fillStyle = '#1d1b18'; g.font = '700 24px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 26)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

export class Clutch {
  constructor(world, { lines = DEF, loaded = [true, true, false] } = {}) {
    this.world = world
    this.lift = 0.08
    this.root = new THREE.Group(); this.root.name = 'clutch'
    this.tw = new Tweens(world); this.subs = new Set()
    this.s = { lines: lines.map((l, i) => ({ open: false, load: loaded[i] ? 1 : 0, onWinch: false })), winch: null, tight: false }
    this.v = lines.map((l, i) => ({ lever: 0, wrap: 0, run: 0, shake: 0, load: loaded[i] ? 1 : 0 }))
    this.vw = { tight: 0, drum: 0 }
    this.view = { pos: [0.72, 0.68, 1.0], target: [0, 0.03, 0.18], fov: 32, frame: 'world', abs: true, rMin: 0.25, rMax: 6 }
    const R = this.root
    deckPiece(R, { w: 0.95, d: 1.5, h: 0.08, radius: 0.04, x: 0, z: 0.15, panels: [{ kind: 'nonskid', x: -0.33, z: 0.15, w: 0.2, d: 1.25 }, { kind: 'nonskid', x: 0.33, z: 0.15, w: 0.2, d: 1.25 }] })
    this.X = [-0.075, 0, 0.075]
    this.levers = []; this.ropes = []
    lines.forEach((l, i) => {
      const x = this.X[i]
      const g = new THREE.Group(); g.position.set(x, 0, 0); R.add(g)
      const body = mesh(new THREE.BoxGeometry(0.05, 0.048, 0.15), mat.black, g); body.position.set(0, 0.03, 0)
      mesh(new THREE.BoxGeometry(0.058, 0.008, 0.16), mat.alu, g).position.y = 0.004
      // lever: hinged at the forward end, lies flat when closed, stands up and back when open
      const piv = new THREE.Group(); piv.position.set(0, 0.056, -0.06); g.add(piv)
      const lg = new THREE.BoxGeometry(0.04, 0.014, 0.135); lg.translate(0, 0.006, 0.0675)
      mesh(lg, mat.flat(l.lever, 0.45), piv)
      const tip = mesh(new THREE.BoxGeometry(0.044, 0.02, 0.03), mat.flat(l.lever, 0.45), piv); tip.position.set(0, 0.008, 0.135)
      this.levers.push(piv)
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.0215), new THREE.MeshBasicMaterial({ map: label(l.name) }))
      lab.rotation.x = -Math.PI / 2; lab.rotation.z = Math.PI / 2; lab.position.set(0, 0.0015, -0.17); g.add(lab)
      const r = new Rope({ color: l.color, flecks: l.flecks, radius: RR, radialSegments: 8, maxPoints: 300 }); R.add(r.mesh); this.ropes.push(r)
    })
    // organiser sheaves forward, and the winch aft
    for (const x of this.X) { const sh = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 20), mat.steel, R); sh.position.set(x, 0.012, -0.36) }
    const w = (this.winch = new THREE.Group()); w.position.set(0, 0, 0.5); R.add(w)
    mesh(lathe([[0, 0.006], [0.07, 0.006], [0.066, 0.026], [0, 0.026]]), mat.chrome, w)
    this.drum = mesh(lathe([[0.058, 0.026], [0.05, 0.04], [0.046, 0.07], [0.05, 0.1], [0.06, 0.112], [0.06, 0.118], [0.04, 0.118], [0.04, 0.124], [0.058, 0.126], [0.056, 0.134], [0.035, 0.14], [0, 0.14]], 40), mat.steel, w)
    this._off = world.onTick((dt) => this._tick(dt))
    this._tick(0)
  }
  get state() { return { lines: this.s.lines.map((l) => ({ ...l })), winch: this.s.winch, tight: this.s.tight } }
  onChange(fn) { this.subs.add(fn); return () => this.subs.delete(fn) }
  _emit(ev, i) { for (const f of this.subs) f(this.state, ev, i) }
  _tick() {
    const t = this.world.time
    this.drum.rotation.y = -this.vw.drum
    this.s.lines.forEach((L, i) => {
      const v = this.v[i], x = this.X[i], pts = []
      this.levers[i].rotation.x = -v.lever * 1.75
      const sh = v.shake ? Math.sin(t * 80 + i) * 0.006 * v.shake : 0
      const sagF = (1 - v.load) * 0.03
      // from the mast (far forward, rising) through the organiser and the clutch
      for (let k = 0; k <= 5; k++) { const u = k / 5; pts.push(new THREE.Vector3(x * (1 + 2.2 * (1 - u)), 0.03 + 0.2 * (1 - u) * (1 - u) - sagF * Math.sin(u * Math.PI) + sh * Math.sin(u * 7), -0.36 - 1.6 * (1 - u))) }
      pts.push(new THREE.Vector3(x, 0.03, -0.1), new THREE.Vector3(x, 0.03, 0.1))
      if (v.wrap > 0.01) {
        // to the winch: tangent on its starboard side, clockwise turns, up into the self-tailer, tail falls aft
        const k = v.wrap, taut = this.vw.tight, r = 0.05 + RR
        pts.push(new THREE.Vector3(THREE.MathUtils.lerp(x, r, k), 0.03 + 0.02 * k - (1 - taut) * 0.012 * k, 0.28))
        const wrap = TAU * 3.6 * k
        for (let a = 0; a <= wrap; a += TAU / 16) pts.push(new THREE.Vector3(Math.cos(a) * r, 0.05 + (a / TAU) * RR * 2.1 + (a > TAU * 3 ? (a - TAU * 3) / (TAU * 0.6) * 0.03 : 0), 0.5 + Math.sin(a) * r))
        const a = wrap, ex = Math.cos(a) * r, ez = 0.5 + Math.sin(a) * r
        pts.push(new THREE.Vector3(ex - Math.sin(a) * 0.1, 0.06, ez + Math.cos(a) * 0.1), new THREE.Vector3(ex - Math.sin(a) * 0.18 + 0.02, RR, ez + Math.cos(a) * 0.16 + 0.05), new THREE.Vector3(x + 0.1, RR, 0.74))
      } else {
        pts.push(new THREE.Vector3(x, 0.022, 0.2), new THREE.Vector3(x + 0.01, RR, 0.3), new THREE.Vector3(x - 0.02 + i * 0.02, RR, 0.42 + i * 0.03), new THREE.Vector3(x + 0.05 * (i - 1) - 0.14 * (i === 1 ? 1 : 0), RR, 0.52 + 0.1 * Math.abs(i - 1)))
      }
      this.ropes[i].setPath(pts, { samples: Math.min(300, pts.length * 3), offset: v.run })
    })
  }
  async toWinch(i) {
    const s = this.s
    if (s.winch === i) return
    if (s.winch != null) { const j = s.winch; if (s.tight) await this.tighten(false); s.lines[j].onWinch = false; s.winch = null; await this.tw.to(this.v[j], { wrap: 0 }, 0.5) }
    if (i != null) { s.winch = i; s.lines[i].onWinch = true; await this.tw.to(this.v[i], { wrap: 1 }, 0.9, ease.io) }
    this._emit('winch', i)
  }
  async tighten(on = true) {
    const s = this.s
    if (s.winch == null) { this._emit('needWinch'); return }
    s.tight = on
    const v = this.v[s.winch], run0 = v.run, d0 = this.vw.drum
    await this.tw.run(on ? 0.9 : 0.4, (k) => { this.vw.tight = on ? k : 1 - k; if (on) { this.vw.drum = d0 + k * 5; v.run = run0 - k * 0.04 } })
    this._emit(on ? 'tight' : 'slack', s.winch)
  }
  async open(i) {
    const s = this.s, L = s.lines[i], v = this.v[i]
    if (L.open) return
    L.open = true
    const held = s.winch === i && s.tight
    if (L.load > 0.3 && !held) {
      // the whole load lands on nothing: the lever kicks open and the line runs
      this._emit('bang', i)
      this.tw.to(v, { lever: 1 }, 0.09, ease.out)
      v.shake = 1
      const r0 = v.run
      await this.tw.run(0.9, (k) => { v.run = r0 + k * 1.6; v.shake = 1 - k; v.load = 1 - k }, ease.out)
      L.load = 0; v.shake = 0
      this._emit('ran', i)
    } else { await this.tw.to(v, { lever: 1 }, 0.3, ease.back); this._emit('open', i) }
  }
  async close(i) {
    const L = this.s.lines[i]
    if (!L.open) return
    L.open = false
    await this.tw.to(this.v[i], { lever: 0 }, 0.22, ease.out)
    this._emit('close', i)
  }
  async easeOut(i, m = 0.5) {
    const s = this.s, v = this.v[i]
    if (!(s.lines[i].open && s.winch === i)) { this._emit('needWinch', i); return }
    const r0 = v.run
    await this.tw.run(1.2, (k) => { v.run = r0 + k * m; v.load = Math.max(0, 1 - k) }, ease.io)
    s.lines[i].load = 0
    this._emit('eased', i)
  }
  async reload(i) {
    const L = this.s.lines[i], v = this.v[i]
    if (this.s.winch === i) await this.toWinch(null)
    L.open = false; L.load = 1
    this.tw.to(v, { lever: 0 }, 0.2)
    const r0 = v.run
    await this.tw.run(0.9, (k) => { v.run = r0 * (1 - k); v.load = k })
    this._emit('reload', i)
  }
  gestures(on = true, onTap) {
    this._gOff?.(); this._gOff = null
    if (!on) return
    const el = this.world.canvas, ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    let hit = null, y0 = 0, x0 = 0, moved = false
    const pick = (e) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, this.world.camera)
      for (let i = 0; i < this.levers.length; i++) if (ray.intersectObject(this.levers[i].parent, true).length) return { lever: i }
      if (ray.intersectObject(this.winch, true).length) return { winch: true }
      return null
    }
    const act = (i, dir) => {
      if (onTap?.('lever', i, dir)) return
      const open = this.s.lines[i].open
      if (dir > 0 || (dir === 0 && !open)) this.open(i); else this.close(i)
    }
    const down = (e) => { hit = pick(e); y0 = e.clientY; x0 = e.clientX; moved = false; if (hit && this.world.cam) { this._orb = this.world.cam.orbit; this.world.cam.orbit = false } }
    const move = (e) => {
      if (!hit || hit.lever == null || moved) return
      const dy = y0 - e.clientY
      if (Math.abs(dy) > 18) { moved = true; act(hit.lever, dy > 0 ? 1 : -1) }
    }
    const up = (e) => {
      if (!hit) return
      if (this.world.cam && this._orb != null) { this.world.cam.orbit = this._orb; this._orb = null }
      if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) { if (hit.lever != null) act(hit.lever, 0); else onTap?.('winch') }
      hit = null
    }
    el.addEventListener('pointerdown', down, true); el.addEventListener('pointermove', move); addEventListener('pointerup', up)
    this._gOff = () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
  }
  point(name) {
    const m = /^(lever|line)(\d)$/.exec(name)
    const p = m ? (m[1] === 'lever' ? [this.X[+m[2]], 0.09, 0.03] : [this.X[+m[2]] * 2, 0.08, -0.7]) : [0, 0.16, 0.5]
    return this.root.localToWorld(new THREE.Vector3(...p))
  }
  dispose() { this.gestures(false); this._off(); this.tw.dispose(); this.ropes.forEach((r) => r.dispose()); this.root.removeFromParent() }
}
