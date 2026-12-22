// Air round the sails, made visible: streaks that arrive with the apparent wind, bend round the cloth, run fast
// over the leeward side and tumble when the sail is stalled; and the forces that result.
//
//   boat.airflow(on, { density = 150, levels = [0.16, 0.34, 0.52] })   levels: heights as fractions of the mainsail luff
//   boat.forces(on)                                                    arrows: LIFT (the sails' total), DRIVE, SIDE, and the KEEL's answer under water
//   boat.flow.force                                                    { drive, side, total } 0..1, for read-outs
//
// Qualitative, not CFD: each streak steers towards the nearest sail's surface direction with a weight that falls off
// with distance, speeds up to leeward and slows to windward, and may never cross the cloth.
import * as THREE from 'three'

const D2R = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const TRAIL = 16
const C_SLOW = new THREE.Color(0xe8f3fb), C_FAST = new THREE.Color(0x0c3f7a), C_TURB = new THREE.Color(0xd0683a)

function label(text, color) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 80
  const g = c.getContext('2d')
  g.font = '700 34px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const w = Math.min(312, g.measureText(text).width + 36), x = 160 - w / 2
  g.fillStyle = 'rgba(245,236,223,.94)'; g.strokeStyle = color; g.lineWidth = 4 // a small paper tag, so the name reads over sea, sail and deck alike
  g.beginPath(); g.roundRect(x, 12, w, 56, 10); g.fill(); g.stroke()
  g.fillStyle = color; g.fillText(text, 160, 42)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }))
  s.scale.set(2.6, 0.65, 1); s.renderOrder = 31
  s.raycast = () => {} // a label is never a tap target (and Sprite.raycast needs a camera the picker does not set)
  return s
}
class Arrow {
  constructor(color, text) {
    const css = '#' + new THREE.Color(color).getHexString()
    const m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false })
    this.group = new THREE.Group()
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 10).translate(0, 0.5, 0), m)
    this.head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 14).translate(0, 0.25, 0), m)
    this.shaft.renderOrder = this.head.renderOrder = 30
    this.tag = label(text, css)
    this.group.add(this.shaft, this.head, this.tag)
    this._d = new THREE.Vector3(); this._len = 0
    this.tagAt = 1; this.tagPush = new THREE.Vector3(); this._w = new THREE.Vector3()
  }
  set(from, vec, dt, cam) {
    const len = vec.length()
    this._len = dt ? this._len + (len - this._len) * (1 - Math.exp(-6 * dt)) : len
    const L = this._len
    this.group.visible = L > 0.25
    if (!this.group.visible) return
    this.group.position.copy(from)
    this._d.copy(vec).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), this._d)
    this.shaft.quaternion.copy(q); this.head.quaternion.copy(q)
    this.shaft.scale.set(1, Math.max(0.01, L - 0.45), 1)
    this.head.position.copy(this._d).multiplyScalar(Math.max(0, L - 0.5))
    // the name sits at `tagAt` along the arrow (1 = just past the tip), pushed sideways by `tagPush`, so that arrows
    // which start from one point (lift, drive, side force) keep their names apart
    this.tag.position.copy(this._d).multiplyScalar(this.tagAt >= 1 ? L + 0.5 : L * this.tagAt).add(this.tagPush); this.tag.position.y += 0.35
    this.tag.visible = L > 0.9 // a stub of an arrow has no room for a name: the tags would pile up on the boat
    if (cam) { const k = clamp(this.group.localToWorld(this._w.copy(this.tag.position)).distanceTo(cam.position) / 30, 0.45, 2.2) * (cam.fov / 35); this.tag.scale.set(3.4 * k, 0.85 * k, 1) } // same size on screen from any distance
  }
}

export class Airflow {
  constructor(boat) {
    this.boat = boat
    this.on = false; this.forcesOn = false
    this.density = 150; this.levels = [0.16, 0.34, 0.52]; this.width = 0.055
    this.force = { drive: 0, side: 0, total: 0 }
    this.group = new THREE.Group(); this.group.name = 'airflow'
    this.arrows = null
  }
  rebuild() {
    this.boat.inner.add(this.group)
    this._build()
  }
  _build() {
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose() }
    const n = this.density, nv = n * TRAIL * 2
    this.pos = new Float32Array(nv * 3); this.col = new Float32Array(nv * 4)
    const idx = []
    for (let p = 0; p < n; p++) for (let i = 0; i < TRAIL - 1; i++) { const a = (p * TRAIL + i) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = this.on
    this.group.add(this.mesh)
    this.parts = Array.from({ length: n }, (_, i) => ({ x: 0, z: 0, level: i % this.levels.length, age: 1e9, turb: 0, fast: 0, trail: new Float32Array(TRAIL * 2), n: 0, seed: Math.random() * 100 }))
    this._acc = 0
  }
  setFlow(on, { density, levels, width } = {}) {
    if (levels) this.levels = levels
    if (width) this.width = width
    if (density && density !== this.density) { this.density = density; if (this.boat.root) this._build() }
    this.on = on
    if (this.mesh) this.mesh.visible = on
    if (on) for (const p of this.parts || []) p.age = 1e9
  }
  setForces(on) {
    this.forcesOn = on
    if (on && !this.arrows) {
      this.arrows = { lift: new Arrow(0x14213d, 'LIFT'), drive: new Arrow(0x2f8a43, 'DRIVE'), side: new Arrow(0xd0683a, 'SIDE FORCE'), keel: new Arrow(0x1f63a0, 'KEEL') }
      this.arrows.side.tagAt = 0.55 // the side force runs close to the lift arrow: name it half way along, on the aft side
      for (const a of Object.values(this.arrows)) this.group.add(a.group)
    }
    if (this.arrows) for (const a of Object.values(this.arrows)) a.group.visible = on
  }

  _wind() { // apparent wind in the boat frame
    const boat = this.boat, sim = boat.world.sim, st = boat.state
    if (sim?.active) return { awa: sim.out.awa, aws: sim.out.aws, mainStall: Math.max(0, sim.out.mainTrim), jibStall: Math.max(0, sim.out.jibTrim), mainLuff: boat.vis.mainLuff || 0, jibLuff: boat.vis.jibLuff || 0 }
    const w = boat.world.wind, twa = (((w.from - st.heading + 180) % 360) + 360) % 360 - 180, r = twa * D2R
    const x = w.kn * Math.sin(r), y = w.kn * Math.cos(r) + (st.speed || 0)
    return { awa: Math.atan2(x, y) / D2R, aws: Math.hypot(x, y), mainStall: 0, jibStall: 0, mainLuff: st.luff, jibLuff: st.luff }
  }

  // the sails cut at each level: polylines in x,z
  _sections() {
    const { sails, A, state: st } = this.boat, out = []
    const P = A.main_head.y - A.main_tack.y
    for (let L = 0; L < this.levels.length; L++) {
      const y = A.main_tack.y + this.levels[L] * P, secs = []
      for (const [name, cloth, y0, y1, up] of [['main', sails.main, A.main_tack.y, A.main_tack.y + P * st.main * (1 - 0.2 * st.reef), st.main > 0.5], ['jib', sails.jib, A.jib_tack.y, A.jib_head.y, st.jib > 0.5]]) {
        if (!up || y < y0 + 0.2 || y > y1 - 0.3) continue
        const s = (y - y0) / (y1 - y0), j = clamp(Math.round((name === 'main' ? 1 - st.main * (1 - 0.2 * st.reef) + s * st.main * (1 - 0.2 * st.reef) : s) * cloth.rows), 0, cloth.rows - 1)
        const pts = new Float32Array((cloth.cols + 1) * 2), k0 = j * (cloth.cols + 1) * 3
        for (let i = 0; i <= cloth.cols; i++) { pts[i * 2] = cloth.pos[k0 + i * 3]; pts[i * 2 + 1] = cloth.pos[k0 + i * 3 + 2] }
        const chord = Math.hypot(pts[cloth.cols * 2] - pts[0], pts[cloth.cols * 2 + 1] - pts[1])
        if (chord > 0.4) secs.push({ name, pts, n: cloth.cols + 1, chord, lee: (name === 'main' ? this.boat.vis.mainFill : this.boat.vis.jibFill) < 0 ? -1 : 1 })
      }
      out.push({ y, secs })
    }
    return out
  }

  update(dt, t) {
    if (!this.boat.root || !this.mesh) return
    const any = this.on || this.forcesOn
    this.group.visible = any
    if (!any) return
    const w = this._wind(), boat = this.boat, A = boat.A, L = boat.dims.loa
    const fx = -Math.sin(w.awa * D2R), fz = Math.cos(w.awa * D2R) // where the air goes
    if (this.forcesOn) this._forces(w, fx, fz, dt)
    if (!this.on) return
    const secs = this._sections()
    const cx = 0, cz = A.mast_base.z + L * 0.1, R = L * 0.6, W = L * 0.42
    const px = -fz, pz = fx // across the flow
    const cam = boat.inner.worldToLocal(boat.world.camera.position.clone())
    const V0 = 3.4 * clamp(w.aws / 12, 0.5, 1.5)
    this._acc += dt
    const rec = this._acc > 1 / 18; if (rec) this._acc = 0
    const n = this.parts.length
    for (let i = 0; i < n; i++) {
      const p = this.parts[i]
      const along = (p.x - cx) * fx + (p.z - cz) * fz
      if (p.age > 12 || along > R || Math.abs((p.x - cx) * px + (p.z - cz) * pz) > W * 1.3) {
        const a = (Math.random() * 2 - 1) * W, back = p.age > 1e8 ? (Math.random() * 2 - 1) * R : -R // first time: fill the whole field
        p.x = cx + fx * back + px * a; p.z = cz + fz * back + pz * a; p.age = 0; p.n = 0; p.turb = 0; p.fast = 0
      }
      // steer by the sails
      let vx = fx, vz = fz, speed = 1, turb = 0, fast = 0
      for (const s of secs[p.level].secs) {
        let best = 1e9, bi = 0
        for (let k = 0; k < s.n; k++) { const dx = p.x - s.pts[k * 2], dz = p.z - s.pts[k * 2 + 1], d = dx * dx + dz * dz; if (d < best) { best = d; bi = k } }
        const d = Math.sqrt(best), k0 = Math.max(0, bi - 1), k1 = Math.min(s.n - 1, bi + 1)
        let tx = s.pts[k1 * 2] - s.pts[k0 * 2], tz = s.pts[k1 * 2 + 1] - s.pts[k0 * 2 + 1]
        const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl
        if (tx * fx + tz * fz < 0) { tx = -tx; tz = -tz }
        const luff = s.name === 'main' ? w.mainLuff : w.jibLuff, stall = s.name === 'main' ? w.mainStall : w.jibStall
        let nx = tz, nz = -tx // the cloth's normal on its leeward (downwind, convex) face
        if (nx * fx + nz * fz < 0) { nx = -nx; nz = -nz }
        const sx = p.x - s.pts[bi * 2], sz = p.z - s.pts[bi * 2 + 1]
        const lee = sx * nx + sz * nz > 0
        const u = bi / (s.n - 1)
        let wgt = Math.exp(-((d / (0.42 * s.chord)) ** 2)) * (1 - 0.85 * luff)
        if (stall > 0.3 && lee && u > 0.2) { // separated flow: slow, swirling, no longer following the cloth
          const sw = stall * wgt
          turb = Math.max(turb, sw); speed *= 1 - 0.6 * sw
          const ang = Math.sin(t * 6 + p.seed + i) * 2.4 * sw
          const c = Math.cos(ang), sn = Math.sin(ang), ox = vx * c - vz * sn, oz = vx * sn + vz * c; vx = ox; vz = oz
          wgt *= 1 - stall * 0.8
        } else if (lee) { speed *= 1 + 0.75 * wgt; fast = Math.max(fast, wgt) } else speed *= 1 - 0.38 * wgt
        vx += (tx - vx) * wgt * 0.92; vz += (tz - vz) * wgt * 0.92
        if (d < 0.14 && luff < 0.5) { const push = (0.14 - d) / 0.14; vx += (sx / (d || 1)) * push * 1.5; vz += (sz / (d || 1)) * push * 1.5 }
      }
      const vl = Math.hypot(vx, vz) || 1
      p.x += (vx / vl) * speed * V0 * dt; p.z += (vz / vl) * speed * V0 * dt; p.age += dt
      p.turb += (turb - p.turb) * Math.min(1, dt * 6); p.fast += (fast - p.fast) * Math.min(1, dt * 6)
      if (rec || p.n === 0) {
        p.trail.copyWithin(2, 0, (TRAIL - 1) * 2); p.trail[0] = p.x; p.trail[1] = p.z; p.n = Math.min(TRAIL, p.n + 1)
      }
      // ribbon
      const y = secs[p.level].y, base = i * TRAIL * 2
      const col = p.turb > 0.25 ? C_TURB : p.fast > 0.3 ? C_FAST : C_SLOW
      const near = clamp((Math.hypot(cam.x - p.x, cam.y - y, cam.z - p.z) - 1) / 2, 0, 1) // streaks brushing the lens fade out
      const edge = Math.min(1, p.age * 2) * clamp((R - along) / 2.5, 0, 1) * near
      for (let k = 0; k < TRAIL; k++) {
        const kk = Math.min(k, p.n - 1), x = k === 0 ? p.x : p.trail[kk * 2], z = k === 0 ? p.z : p.trail[kk * 2 + 1]
        const k2 = Math.min(kk + 1, p.n - 1)
        let dx = x - p.trail[k2 * 2], dz = z - p.trail[k2 * 2 + 1]
        if (dx === 0 && dz === 0) { dx = vx; dz = vz }
        // offset = dir × toCamera, so the ribbon faces the eye
        const tx2 = cam.x - x, ty2 = cam.y - y, tz2 = cam.z - z
        let ox = -dz * ty2, oy = dz * tx2 - dx * tz2, oz = dx * ty2
        const ol = Math.hypot(ox, oy, oz) || 1, wd = this.width * (1 + 0.5 * p.fast) * (1 - k / TRAIL * 0.7)
        ox *= wd / ol; oy *= wd / ol; oz *= wd / ol
        const v = (base + k * 2) * 3, c = (base + k * 2) * 4, a = (1 - k / (TRAIL - 1)) * 0.85 * edge
        this.pos[v] = x + ox; this.pos[v + 1] = y + oy; this.pos[v + 2] = z + oz
        this.pos[v + 3] = x - ox; this.pos[v + 4] = y - oy; this.pos[v + 5] = z - oz
        this.col[c] = this.col[c + 4] = col.r; this.col[c + 1] = this.col[c + 5] = col.g; this.col[c + 2] = this.col[c + 6] = col.b; this.col[c + 3] = this.col[c + 7] = a
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true
  }
  _forces(w, fx, fz, dt) {
    const boat = this.boat, st = boat.state, A = boat.A, sails = boat.sails, sim = boat.world.sim
    const up = st.main > 0.5 || st.jib > 0.5
    const luff = Math.max(w.mainLuff, w.jibLuff), stall = Math.max(w.mainStall, w.jibStall)
    const q = up ? (w.aws / 14) ** 2 : 0
    const lift = q * (1 - 0.9 * luff) * (1 - 0.35 * stall) * clamp(Math.abs(w.awa) / 25, 0, 1), drag = q * (0.12 + 0.75 * stall + 0.5 * clamp((Math.abs(w.awa) - 110) / 60, 0, 1))
    // lift is square to the apparent wind, on the leeward side
    const leeX = w.awa >= 0 ? -1 : 1
    let lx = -fz, lz = fx; if (lx * leeX < 0) { lx = -lx; lz = -lz }
    const F = new THREE.Vector3(lx * lift + fx * drag, 0, lz * lift + fz * drag)
    const k = 4.2
    const ce = sails.main.get(Math.round(sails.main.cols * 0.4), Math.round(sails.main.rows * 0.4), new THREE.Vector3())
    if (st.main < 0.5) ce.copy(sails.jib.get(Math.round(sails.jib.cols * 0.4), Math.round(sails.jib.rows * 0.4), new THREE.Vector3()))
    ce.x *= 0.5
    const a = this.arrows
    const cam = boat.world.camera, out = Math.sign(F.x) || 1
    a.lift.tagPush.set(out * 0.9, 0, -0.9) // outboard and forward of its tip
    a.drive.tagPush.set(-out * 1.5, 0, -0.3) // on the windward side of its tip
    a.side.tagPush.set(0, 0, 1.25) // aft of its shaft
    a.keel.tagPush.set(-out * 0.9, 0, 1.1) // windward of its tip, clear of the drive arrow
    a.lift.set(ce, F.clone().multiplyScalar(k), dt, cam)
    a.drive.set(ce, new THREE.Vector3(0, 0, F.z * k), dt, cam)
    a.side.set(ce, new THREE.Vector3(F.x * k, 0, 0), dt, cam)
    const moving = clamp(st.speed / 2.5, 0, 1)
    a.keel.set(new THREE.Vector3(0, -boat.dims.draft * 0.55, A.mast_base.z + boat.dims.loa * 0.08), new THREE.Vector3(-F.x * k * moving * (sim?.opts?.keel === false ? 0 : 1), 0, 0), dt, cam) // no keel (sim option), no answer
    this.force.drive = clamp(-F.z, -1, 1.5); this.force.side = Math.abs(F.x); this.force.total = F.length()
    void sim
  }
}
