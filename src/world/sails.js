// Sails: the mainsail and the headsail as cloth surfaces, rebuilt every frame from a handful of trim numbers.
// All positions are in the boat's own frame (the group that heels), so the sails heel with the hull.
//
//   const rig = new SailRig(A)            A = { main_tack, main_head, boom_end, jib_tack, jib_head, mast_base } (Vector3, boat frame)
//   rig.group                             add to the boat's inner group
//   rig.update(p, time)                   p = {
//       boom (deg, + = starboard), mainFill (-1..1: which side the main bellies to and how full), mainHoist 0..1, reef 0..2,
//       mainTwist (deg at the head), mainDepth (0.04..0.16), mainDraughtPos (0.3..0.55), mainLuff 0..1 (shiver → flog),
//       jibAngle (deg, signed like boom), jibFill, jibOut 0..1 (unfurled, or hoisted when A.furling === false), jibTwist, jibDepth, jibLuff,
//       staysailOut 0..1 (only if A has inner_bot / inner_top: a cutter's staysail),
//       tales: [{ side:'w'|'l', level:0|1|2, flow:'stream'|'lift'|'stall' }], leech: 'stream'|'stall',
//       eye: camera position in the boat frame (the tell tale on the far side of the jib is drawn as seen through the cloth) }
//       kite: null | { up 0..1 (hoisted), fill 0..1, side ±1 (the leeward side, like boom), twa (0..180), flog 0..1 }: a spinnaker on a pole }
//   rig.point(sail, name, out)            'head'|'tack'|'clew'|'luff'|'leech'|'foot' → boat-frame position (edge names give the mid-point)
//   rig.edge(sail, name)                  → Vector3[] along that edge (boat frame), for glows and labels
//   rig.glow(sail, name | null)           a glowing line along an edge or a dot on a corner
//   rig.stripes(on)                       draught stripes on the cloth
//   rig.clew('jib'|'main')                current clew position (boat frame) for the sheets
import * as THREE from 'three'

const D2R = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const V = () => new THREE.Vector3()

function clothTexture({ stripes = false, battens = false, uv = false } = {}) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024
  const g = c.getContext('2d')
  g.fillStyle = '#f6f1e6'; g.fillRect(0, 0, 256, 1024)
  // weave: a faint noise so the cloth is not flat colour
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '120,105,85'},${0.03 + Math.random() * 0.04})`; g.fillRect(Math.random() * 256, Math.random() * 1024, 2, 1) }
  // panel seams: cross-cut panels, each a touch different in tone (v runs up the sail, canvas y runs down)
  const n = 11
  for (let i = 0; i < n; i++) {
    const y = (i / n) * 1024
    g.fillStyle = `rgba(110,95,75,${i % 2 ? 0.035 : 0})`; g.fillRect(0, y, 256, 1024 / n)
    g.strokeStyle = 'rgba(95,85,70,.42)'; g.lineWidth = 2
    g.beginPath(); g.moveTo(0, y + 6); g.lineTo(256, y - 6); g.stroke()
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1
    g.beginPath(); g.moveTo(0, y + 9); g.lineTo(256, y - 3); g.stroke()
  }
  // luff and leech tapes, corner patches
  g.fillStyle = 'rgba(70,75,90,.28)'; g.fillRect(0, 0, 7, 1024)
  g.fillStyle = 'rgba(70,75,90,.16)'; g.fillRect(249, 0, 7, 1024)
  g.fillStyle = 'rgba(60,70,95,.22)'
  g.beginPath(); g.moveTo(0, 1024); g.lineTo(60, 1024); g.lineTo(0, 960); g.fill()
  g.beginPath(); g.moveTo(256, 1024); g.lineTo(196, 1024); g.lineTo(256, 985); g.fill()
  if (battens) for (const v of [0.24, 0.44, 0.63, 0.81]) { g.fillStyle = 'rgba(60,62,70,.5)'; g.fillRect(0, (1 - v) * 1024 - 3, 256, 6) }
  if (uv) { g.fillStyle = '#27436b'; g.fillRect(241, 0, 15, 1024); g.fillRect(0, 1006, 256, 18) } // sacrificial strip on leech and foot
  if (stripes) for (const v of [0.25, 0.5, 0.75]) { g.fillStyle = '#1d1b18'; g.fillRect(0, (1 - v) * 1024 - 5, 256, 10) }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

function clothMaterial(opts) {
  const plain = clothTexture(opts), striped = clothTexture({ ...opts, stripes: true })
  const m = new THREE.MeshStandardMaterial({ map: plain, side: THREE.DoubleSide, roughness: 0.92, metalness: 0, emissive: 0xfff4dd, emissiveIntensity: 0.16, emissiveMap: plain })
  m.userData = { plain, striped }
  return m
}

// A cloth grid whose vertices are rewritten in place.
class Cloth {
  constructor(cols, rows, material) {
    this.cols = cols; this.rows = rows
    const n = (cols + 1) * (rows + 1)
    this.pos = new Float32Array(n * 3)
    const uv = new Float32Array(n * 2), idx = []
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i
      uv[k * 2] = i / cols; uv[k * 2 + 1] = j / rows
      if (i < cols && j < rows) idx.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1)
    }
    const geo = (this.geometry = new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(idx)
    this.mesh = new THREE.Mesh(geo, material)
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
  }
  put(i, j, x, y, z) { const k = (j * (this.cols + 1) + i) * 3; this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z }
  get(i, j, out) { const k = (j * (this.cols + 1) + i) * 3; return out.set(this.pos[k], this.pos[k + 1], this.pos[k + 2]) }
  done() { this.geometry.attributes.position.needsUpdate = true; this.geometry.computeVertexNormals() }
}

// camber line: 0 at both ends, 1 at the draught position p
const camber = (u, p) => (u < p ? 1 - ((p - u) / p) ** 2 : 1 - ((u - p) / (1 - p)) ** 2)

const RIBBON_SEG = 6
class Ribbon { // a tell tale: a short strip of wool that streams, lifts or hangs
  constructor(color, len = 0.62, width = 0.08) {
    this.len = len; this.width = width
    this.pos = new Float32Array((RIBBON_SEG + 1) * 2 * 3)
    const idx = []
    for (let i = 0; i < RIBBON_SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6
    this.phase = Math.random() * 10
    this.dir = V(); this.cur = new THREE.Vector3(0, 0, 1)
  }
  /** On the far side of the cloth it is seen through the sail, as on a real one: fainter, and not hidden by the cloth. */
  through(on) { const m = this.mesh.material; if (m.depthTest === !on) return; m.depthTest = !on; m.opacity = on ? 0.5 : 1 }
  // base: root point; aft: unit vector along the flow; flow: 'stream'|'lift'|'stall'
  update(base, aft, normal, flow, t, dt) {
    const ph = this.phase
    const d = this.dir.copy(aft)
    let wob = 0.05, freq = 9
    if (flow === 'lift') { d.y += 0.9 + 0.35 * Math.sin(t * 13 + ph); d.addScaledVector(normal, 0.35 * Math.sin(t * 17 + ph)); wob = 0.22; freq = 19 }
    else if (flow === 'stall') { d.multiplyScalar(0.25 + 0.3 * Math.sin(t * 5 + ph)); d.y -= 0.95; d.addScaledVector(normal, 0.3 * Math.sin(t * 7 + ph * 2)); wob = 0.16; freq = 11 }
    d.normalize()
    this.cur.lerp(d, 1 - Math.exp(-10 * (dt || 0.016))).normalize()
    const w = this.width / 2
    for (let i = 0; i <= RIBBON_SEG; i++) {
      const s = i / RIBBON_SEG, k = i * 6
      const wave = Math.sin(t * freq - s * 5 + ph) * wob * s * this.len
      const x = base.x + this.cur.x * s * this.len + normal.x * wave, y = base.y + this.cur.y * s * this.len + (flow === 'stream' ? Math.sin(t * 7 + s * 4 + ph) * 0.012 * s : wave * 0.5), z = base.z + this.cur.z * s * this.len + normal.z * wave
      this.pos[k] = x; this.pos[k + 1] = y + w; this.pos[k + 2] = z
      this.pos[k + 3] = x; this.pos[k + 4] = y - w; this.pos[k + 5] = z
    }
    this.mesh.geometry.attributes.position.needsUpdate = true
  }
}

export class SailRig {
  constructor(A) {
    this.A = A
    this.group = new THREE.Group(); this.group.name = 'sails'
    this.mainMat = clothMaterial({ battens: true })
    this.jibMat = clothMaterial({ uv: true })
    this.main = new Cloth(14, 26, this.mainMat); this.main.mesh.name = 'mainsail'
    this.jib = new Cloth(12, 22, this.jibMat); this.jib.mesh.name = 'jib'
    this.group.add(this.main.mesh, this.jib.mesh)
    // the rolled-up jib on the forestay
    this.roll = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshStandardMaterial({ color: 0x27436b, roughness: 0.9 }))
    this.roll.castShadow = true
    this.group.add(this.roll)
    // tell tales: [level][0 = port side (red), 1 = starboard side (green)]
    this.tales = [0, 1, 2].map(() => [new Ribbon(0xd8232a), new Ribbon(0x1f9d55)])
    this.tales.flat().forEach((r) => this.group.add(r.mesh))
    this.leech = [0.3, 0.55, 0.8].map(() => new Ribbon(0xd8232a, 0.5, 0.06))
    this.leech.forEach((r) => this.group.add(r.mesh))
    // glow
    this.glowLine = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffc640, depthTest: false, transparent: true, opacity: 0.95 }))
    this.glowLine.renderOrder = 20; this.glowLine.frustumCulled = false; this.glowLine.visible = false
    this.glowDot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), this.glowLine.material)
    this.glowDot.renderOrder = 20; this.glowDot.visible = false
    this.group.add(this.glowLine, this.glowDot)
    this._glow = null
    this._clew = { main: V(), jib: V() }
    this.E = A.boom_end.distanceTo(A.main_tack)
    this.J = Math.hypot(A.mast_base.z - A.jib_tack.z, A.mast_base.x - A.jib_tack.x)
    this.footJ = this.J * 1.04
    this.furling = A.furling !== false
    this._h = V()
    // a cutter's staysail on the inner forestay
    if (A.inner_bot && A.inner_top) {
      this.stayMat = clothMaterial({})
      this.stay = new Cloth(10, 18, this.stayMat); this.stay.mesh.name = 'staysail'
      this.group.add(this.stay.mesh)
      this.stayTack = A.inner_bot.clone().lerp(A.inner_top, 0.05); this.stayHead = A.inner_bot.clone().lerp(A.inner_top, 0.93)
      this.footS = Math.hypot(A.mast_base.z - this.stayTack.z, A.mast_base.x - this.stayTack.x) * 0.98
      this._clew.staysail = V()
    }
    this.p = {}
  }

  stripes(on) { for (const m of [this.mainMat, this.jibMat, this.stayMat].filter(Boolean)) { m.map = m.emissiveMap = on ? m.userData.striped : m.userData.plain; m.needsUpdate = true } }
  clew(sail) { return this._clew[sail] }

  update(p, t, dt) {
    this.p = p
    this._main(p, t); this._jib(p, t); this._tales(p, t, dt); this._glowUpdate(t)
    if (p.kite || this.kite) this._kite(p.kite, t)
  }

  // The spinnaker: a three-cornered balloon from the masthead, its tack on a pole squared to the wind, its clew flying to leeward.
  _kite(k, t) {
    if (!this.kite) {
      if (!k) return
      const c = document.createElement('canvas'); c.width = 64; c.height = 256
      const g = c.getContext('2d')
      // the book's colours, in broad horizontal panels (canvas y runs down, v runs up the sail)
      const bands = ['#f6f1e6', '#b23a2e', '#f6f1e6', '#27436b', '#f6f1e6', '#b23a2e', '#b23a2e']
      bands.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, (i / bands.length) * 256, 64, 256 / bands.length + 1) })
      g.strokeStyle = 'rgba(40,40,50,.25)'; g.lineWidth = 1
      for (let i = 1; i < 14; i++) { g.beginPath(); g.moveTo(0, i * 18.3); g.lineTo(64, i * 18.3); g.stroke() }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
      this.kiteMat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 })
      this.kite = new Cloth(12, 14, this.kiteMat); this.kite.mesh.name = 'spinnaker'
      this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.4, metalness: 0.6 }))
      this.pole.geometry.rotateX(Math.PI / 2); this.pole.geometry.translate(0, 0, 0.5) // along +z, from the mast out
      this.group.add(this.kite.mesh, this.pole)
      this._kv = [V(), V(), V(), V(), V(), V()]
    }
    const up = k ? clamp(k.up ?? 1, 0, 1) : 0
    this.kite.mesh.visible = this.pole.visible = up > 0.02
    if (!k || up <= 0.02) return
    const A = this.A, J = this.J, lee = k.side < 0 ? -1 : 1, a = clamp(k.twa ?? 140, 60, 180), fill = clamp(k.fill ?? 1, 0, 1), flog = clamp(k.flog ?? 0, 0, 1)
    const [T, C, H, d, P, Q] = this._kv
    const my = A.mast_base.y + 1.7, mz = A.mast_base.z
    const th = clamp(a - 82, 8, 84) * D2R, ph = (104 - 0.38 * (a - 90)) * D2R
    T.set(-lee * Math.sin(th) * J * 1.02, my + 0.5, mz - Math.cos(th) * J * 1.02) // the pole end, to windward
    C.set(lee * Math.sin(ph) * J * 1.12, my + 0.9 + 0.8 * fill, mz - Math.cos(ph) * J * 1.12 - J * 0.25) // the clew, flying to leeward
    H.copy(A.jib_head); H.y = Math.max(H.y, A.main_head.y * 0.96); H.z -= 0.25
    d.set(lee * Math.sin(a * D2R), 0.22, Math.cos(a * D2R)).normalize() // where the wind blows to, in the boat's frame
    const span = T.distanceTo(C), depth = span * (0.1 + 0.34 * fill), cols = this.kite.cols, rows = this.kite.rows
    const fx = A.jib_tack.x, fy = A.jib_tack.y + 0.6, fz = (A.jib_tack.z + mz) / 2
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, sh = Math.sin(Math.PI * Math.min(1, v * 1.08)) // shoulders: widest a third of the way up
      P.copy(T).lerp(H, v); Q.copy(C).lerp(H, v)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols, across = Math.sin(Math.PI * u), belly = across ** 0.75 * (0.25 + 0.75 * sh) * (1 - v * v * 0.55)
        const wide = (u - 0.5) * span * 0.3 * sh * (0.4 + 0.6 * fill)
        const fl = flog * (Math.sin(t * 13 + i * 1.7 + j * 0.9) * 0.22 + Math.sin(t * 21 + i * 0.6 - j * 1.3) * 0.12) * across * (1 - v * 0.5)
        let x = P.x + (Q.x - P.x) * u + d.x * depth * belly + ((C.x - T.x) / span) * wide + d.x * fl - lee * fl * 0.6
        let y = P.y + (Q.y - P.y) * u + d.y * depth * belly - (1 - fill) * across * (1 - v) * 1.6 + fl * 0.5
        let z = P.z + (Q.z - P.z) * u + d.z * depth * belly + ((C.z - T.z) / span) * wide + d.z * fl
        if (up < 1) { const s = up * up * (3 - 2 * up); x = fx + (x - fx) * s; y = fy + (y - fy) * s; z = fz + (z - fz) * s }
        this.kite.put(i, j, x, y, z)
      }
    }
    this.kite.done()
    this.pole.position.set(0, my, mz); this.pole.lookAt(this.group.localToWorld(P.copy(T))); this.pole.scale.set(1, 1, Math.hypot(T.x, T.y - my, T.z - mz) * (up < 1 ? up : 1))
  }

  _main(p, t) {
    const { main } = this, A = this.A, C = main.cols, R = main.rows
    const hoist = clamp(p.mainHoist ?? 1, 0, 1) * (1 - 0.2 * clamp(p.reef || 0, 0, 2))
    main.mesh.visible = true
    const fill = clamp(p.mainFill ?? 1, -1, 1), side = fill < 0 ? -1 : 1, full = Math.abs(fill)
    const luff = clamp(p.mainLuff || 0, 0, 1)
    const depth = (p.mainDepth ?? 0.1) * full * (1 - 0.75 * luff)
    const dp = p.mainDraughtPos ?? 0.42
    const boom = (p.boom || 0) * D2R, twist = (p.mainTwist ?? 12) * D2R * side * (0.35 + 0.65 * full)
    const P = A.main_head.y - A.main_tack.y, E = this.E
    const stackTop = 1 - hoist // sail coordinate below which the cloth lies on the boom
    for (let j = 0; j <= R; j++) {
      const s = j / R
      const c = E * ((1 - s) * (1 + 0.24 * Math.sin(Math.PI * s)) + 0.035 * s) // chord with roach and a headboard
      const stacked = s < stackTop - 1e-6
      const h = stacked ? 0 : (s - stackTop) // fraction of P above the boom
      const y = A.main_tack.y + (stacked ? 0.04 + (s / Math.max(stackTop, 1e-6)) * 0.34 * Math.min(1, stackTop * 3) : 0.04 + h * P)
      const lz = A.main_tack.z + (A.main_head.z - A.main_tack.z) * h
      const th = boom + (stacked ? 0 : twist * Math.pow(h / Math.max(hoist, 0.05), 1.25))
      const dx = Math.sin(th), dz = Math.cos(th), nx = Math.cos(th) * side, nz = -Math.sin(th) * side
      const cc = stacked ? E * (1 - 0.1 * s) : c
      const zig = stacked ? ((j % 2) * 2 - 1) * 0.07 : 0
      const footFlat = stacked ? 0 : Math.min(1, h * P / 0.9) // the foot is held flat along the boom
      for (let i = 0; i <= C; i++) {
        const u = i / C
        let off = stacked ? zig * Math.sin(Math.PI * u) : cc * depth * camber(u, dp) * (0.25 + 0.75 * footFlat)
        if (!stacked && luff > 0) {
          off += cc * (luff * 0.05 * Math.sin(t * 23 + s * 19) * Math.exp(-u * 4.5) + Math.max(0, luff - 0.45) * 0.3 * Math.sin(t * 12.5 + u * 8 - s * 6) * Math.sin(Math.PI * u) * (0.3 + s)) * side
        }
        main.put(i, j, A.main_tack.x + dx * cc * u + nx * off, y - (stacked ? 0 : 0.03 * u * (1 - h)), lz + dz * cc * u + nz * off)
      }
    }
    main.done()
    main.get(C, 0, this._clew.main)
  }

  _jib(p, t) {
    const A = this.A, out = clamp(p.jibOut ?? 1, 0, 1)
    // the roll on the forestay (roller furling), or nothing (a hanked sail comes down on deck)
    const len = A.jib_tack.distanceTo(A.jib_head)
    this.roll.visible = this.furling && out < 0.98
    if (this.roll.visible) {
      const r = 0.03 + 0.045 * (1 - out)
      this.roll.position.addVectors(A.jib_tack, A.jib_head).multiplyScalar(0.5); this.roll.scale.set(r, len * 0.97, r)
      this.roll.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V().subVectors(A.jib_head, A.jib_tack).normalize())
    }
    this._headsail(this.jib, this._clew.jib, A.jib_tack, A.jib_head, this.footJ, out, !this.furling, p.jibAngle ?? 12, p.jibFill ?? 1, p.jibTwist ?? 12, p.jibDepth ?? 0.11, p.jibLuff || 0, t, 0)
    if (this.stay) {
      const o = clamp(p.staysailOut ?? 0, 0, 1), sgn = (p.jibFill ?? 1) < 0 ? -1 : 1
      this._headsail(this.stay, this._clew.staysail, this.stayTack, this.stayHead, this.footS, o, true, sgn * (Math.abs(p.jibAngle ?? 12) + 2), p.jibFill ?? 1, (p.jibTwist ?? 12) * 0.9, (p.jibDepth ?? 0.11) * 0.9, p.jibLuff || 0, t, 3.1)
    }
  }

  // One headsail. `out` 0..1: rolled round the stay (furling) or lowered down it (hanked).
  _headsail(cloth, clew, tack, headFull, f, out, hanked, angleDeg, fillIn, twistDeg, depthIn, luffIn, t, ph) {
    const C = cloth.cols, R = cloth.rows
    cloth.mesh.visible = out > 0.02
    if (!cloth.mesh.visible) { clew.copy(tack); return }
    const fill = clamp(fillIn, -1, 1), side = fill < 0 ? -1 : 1, full = Math.abs(fill)
    const luff = clamp(luffIn, 0, 1)
    const depth = depthIn * full * (1 - 0.75 * luff)
    const ang = angleDeg * D2R, twist = twistDeg * D2R * side * (0.3 + 0.7 * full)
    const head = hanked ? this._h.copy(tack).lerp(headFull, Math.max(out, 0.03)) : headFull
    const fo = hanked ? 1 : out // a furled sail gets narrower, a lowered one shorter
    clew.set(tack.x + Math.sin(ang) * f * fo, tack.y + (0.75 - 0.25 * (1 - fo)) * Math.min(1, f / 4.8), tack.z + Math.cos(ang) * f * fo)
    const len = tack.distanceTo(head), sagN = 0.012 * len * full
    for (let j = 0; j <= R; j++) {
      const s = j / R
      const lx = tack.x + (head.x - tack.x) * s, ly = tack.y + (head.y - tack.y) * s, lz = tack.z + (head.z - tack.z) * s
      const hollow = -0.035 * f * Math.sin(Math.PI * s) // leech: from the clew to the head, a little hollow
      const ex = clew.x + (head.x - clew.x) * s, ey = clew.y + (head.y - clew.y) * s, ez = clew.z + (head.z - clew.z) * s
      let cx = ex - lx, cz = ez - lz
      const cl = Math.hypot(cx, cz) || 1e-4
      // twist: upper chords open to leeward, turning about the luff
      const tw = twist * Math.pow(s, 1.2), ct = Math.cos(tw), st = Math.sin(tw)
      const rx = cx * ct + cz * st, rz = -cx * st + cz * ct
      cx = rx * (1 + hollow / cl); cz = rz * (1 + hollow / cl)
      const ux = cx / cl, uz = cz / cl, nx = uz * side, nz = -ux * side
      const sag = sagN * Math.sin(Math.PI * s) * side
      for (let i = 0; i <= C; i++) {
        const u = i / C
        let off = cl * depth * camber(u, 0.38) * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, s * 1.15 + 0.12))) + sag * (1 - u)
        if (luff > 0) off += cl * (luff * 0.07 * Math.sin(t * 25 + s * 21 + ph) * Math.exp(-u * 4) + Math.max(0, luff - 0.45) * 0.34 * Math.sin(t * 13 + u * 7 - s * 7 + ph) * Math.sin(Math.PI * u) * (0.4 + s)) * side
        const foot = j === 0 ? -0.05 * Math.sin(Math.PI * u) * f * fo : 0 // foot round
        cloth.put(i, j, lx + cx * u + nx * off, ly + (ey - ly) * u + foot, lz + cz * u + nz * off)
      }
    }
    cloth.done()
  }

  _tales(p, t, dt) {
    const { jib, main } = this, a = V(), b = V(), aft = V(), n = V(), base = V()
    const out = clamp(p.jibOut ?? 1, 0, 1), fill = p.jibFill ?? 1, lee = fill < 0 ? -1 : 1 // +1: leeward side is starboard
    const flows = {}
    for (const x of p.tales || []) flows[x.level + x.side] = x.flow
    const col = Math.max(1, Math.round(jib.cols * 0.16))
    this.tales.forEach((pair, level) => {
      const j = Math.round(jib.rows * (0.2 + level * 0.24))
      jib.get(col, j, a); jib.get(col + 2, j, b)
      aft.subVectors(b, a).normalize(); n.set(aft.z, 0, -aft.x)
      pair.forEach((rib, k) => {
        const sideSign = k === 0 ? -1 : 1 // port ribbon sits on the port face
        const isLee = sideSign === lee
        rib.mesh.visible = out > 0.6
        base.copy(a).addScaledVector(n, 0.03 * sideSign)
        if (p.eye) rib.through(((p.eye.x - a.x) * n.x + (p.eye.z - a.z) * n.z) * sideSign < 0)
        rib.update(base, aft, n, flows[level + (isLee ? 'l' : 'w')] || 'stream', t, dt)
      })
    })
    const hoist = clamp(p.mainHoist ?? 1, 0, 1)
    this.leech.forEach((rib, k) => {
      const j = Math.round(main.rows * [0.4, 0.62, 0.84][k])
      main.get(main.cols, j, a); main.get(main.cols - 2, j, b)
      aft.subVectors(a, b).normalize(); n.set(aft.z, 0, -aft.x)
      rib.mesh.visible = hoist > 0.9 && !(p.reef > 0)
      rib.update(a, aft, n, (p.leech === 'stall' || p.leech === 'top') && k === 2 ? 'stall' : p.leech === 'stall' ? 'lift' : 'stream', t, dt)
    })
  }

  edge(sail, name) {
    const c = sail === 'jib' ? this.jib : sail === 'staysail' && this.stay ? this.stay : this.main, pts = []
    if (name === 'luff') for (let j = 0; j <= c.rows; j += 2) pts.push(c.get(0, j, V()))
    else if (name === 'leech') for (let j = 0; j <= c.rows; j += 2) pts.push(c.get(c.cols, j, V()))
    else if (name === 'foot') for (let i = 0; i <= c.cols; i += 2) pts.push(c.get(i, 0, V()))
    else if (name === 'head') pts.push(c.get(0, c.rows, V()))
    else if (name === 'tack') pts.push(c.get(0, 0, V()))
    else if (name === 'clew') pts.push(c.get(c.cols, 0, V()))
    return pts
  }
  point(sail, name, out = V()) {
    const e = this.edge(sail, name)
    return e.length ? out.copy(e[Math.floor(e.length / 2)]) : out
  }
  glow(sail, name) { this._glow = name ? { sail, name } : null; this._glowUpdate(0, true) }
  _glowUpdate(t, force) {
    const g = this._glow
    this.glowLine.visible = this.glowDot.visible = false
    if (!g) return
    const pts = this.edge(g.sail, g.name)
    const pulse = 0.75 + 0.25 * Math.sin(t * 5)
    this.glowLine.material.opacity = pulse
    if (pts.length === 1) { this.glowDot.visible = true; this.glowDot.position.copy(pts[0]); this.glowDot.scale.setScalar(0.9 + 0.2 * Math.sin(t * 5)) }
    else if (pts.length > 1) {
      this.glowLine.geometry.dispose()
      this.glowLine.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.07, 6, false)
      this.glowLine.visible = true
    }
  }
  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose() })
    for (const m of [this.mainMat, this.jibMat, this.stayMat].filter(Boolean)) { m.userData.plain.dispose(); m.userData.striped.dispose(); m.dispose() }
    if (this.kiteMat) { this.kiteMat.map.dispose(); this.kiteMat.dispose(); this.pole.material.dispose() }
  }
}
