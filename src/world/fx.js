// Drawn explanations in the scene: arrows, wedges and tracks painted on the water, and the wind made visible.
// Everything made here is removed by fx.clear() (world.reset() calls it).
//
//   fx.arrow({ from, to | dir, len, color, label, flat, width, frame, rel }) → { set(patch), remove(), object }
//       flat: true  lies on the water (y ignored); dir = compass bearing in degrees it points TO
//       flat: false a solid 3D arrow between two points; dir = Vector3 / [x,y,z]; frame: 'boat' rides (and heels) with the boat
//       rel: 'boat' (flat only) positions are offsets from the boat's position, so the arrow travels with it
//   fx.sector({ from, to, radius, inner = 0, color, opacity, label, at, rel }) → handle     a wedge on the water, bearings clockwise from → to
//   fx.ring({ at, radius, color, width, dashed, rel }) → handle
//   fx.path(points /* [[x,z], …] */, { color, width, dashed, head, rel }) → handle
//   fx.windStreaks(on = true, { density = 1, color })     thin streaks drifting downwind, near the water and at sail height
//   fx.clear()
import * as THREE from 'three'
import { D2R, ORDER, bearingVec } from './const.js'

const LIFT = 0.07
const xz = (p) => (Array.isArray(p) ? (p.length === 2 ? [p[0], p[1]] : [p[0], p[2]]) : [p.x, p.z])
const v3 = (p, out = new THREE.Vector3()) => (Array.isArray(p) ? out.set(p[0], p[1], p[2]) : out.copy(p))
let uid = 0

export class Fx {
  constructor(world) {
    this.world = world
    this.group = new THREE.Group(); this.group.name = 'fx'
    world.scene.add(this.group)
    this._decals = new Set(); this._all = new Set()
    world.onTick((dt, t) => this._tick(dt, t), ORDER.fx)
  }
  clear() {
    for (const h of [...this._all]) h.remove()
    this.windStreaks(false)
  }
  _tick(dt, t) {
    const env = this.world.env, b = this.world.boat?.group
    for (const d of this._decals) {
      const ox = d.rel === 'boat' && b ? b.position.x : 0, oz = d.rel === 'boat' && b ? b.position.z : 0
      d.mesh.position.set(ox, 0, oz)
      const p = d.mesh.geometry.attributes.position, a = p.array
      for (let i = 0; i < p.count; i++) a[i * 3 + 1] = env.seaHeight(a[i * 3] + ox, a[i * 3 + 2] + oz, t) + LIFT + (d.lift || 0)
      p.needsUpdate = true
    }
    if (this._streaks?.visible) this._tickStreaks(t)
  }

  // ---------- paint on the water ----------
  _decal(tris, { color = 0x1d1b18, opacity = 0.85, rel, lift = 0, label, labelAt }) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris), 3).setUsage(THREE.DynamicDrawUsage))
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false; mesh.renderOrder = 2
    this.group.add(mesh)
    const d = { mesh, rel, lift }
    this._decals.add(d)
    const id = label ? 'fx' + ++uid : null
    if (label) this.world.spots.pin(id, () => _p.set(labelAt[0], 0.4, labelAt[1]).add(mesh.position), label, { className: 'w3d-fxlabel' })
    const h = {
      object: mesh,
      remove: () => { this._decals.delete(d); this._all.delete(h); mesh.removeFromParent(); g.dispose(); m.dispose(); if (id) this.world.spots.unpin(id) },
    }
    this._all.add(h)
    return h
  }

  /** A wedge on the water between two compass bearings (clockwise from `from` to `to`). */
  sector({ from = -40, to = 40, radius = 30, inner = 0, color = 0xc8102e, opacity = 0.3, label, at = [0, 0], rel = 'boat' } = {}) {
    const [cx, cz] = xz(at)
    let span = (((to - from) % 360) + 360) % 360 || 360
    const na = Math.max(2, Math.ceil(span / 5)), nr = Math.max(1, Math.ceil((radius - inner) / 2.5))
    const tris = []
    const pt = (i, j) => { const a = (from + (span * i) / na) * D2R, r = inner + ((radius - inner) * j) / nr; return [cx + Math.sin(a) * r, 0, cz - Math.cos(a) * r] }
    for (let i = 0; i < na; i++) for (let j = 0; j < nr; j++) tris.push(...pt(i, j), ...pt(i + 1, j), ...pt(i, j + 1), ...pt(i + 1, j), ...pt(i + 1, j + 1), ...pt(i, j + 1))
    const mid = (from + span / 2) * D2R, lr = inner + (radius - inner) * 0.66
    return this._decal(tris, { color, opacity, rel, label, labelAt: [cx + Math.sin(mid) * lr, cz - Math.cos(mid) * lr] })
  }
  ring({ at = [0, 0], radius = 10, color = 0x1d1b18, width = 0.3, dashed = false, opacity = 0.7, rel, label } = {}) {
    const [cx, cz] = xz(at)
    const n = Math.max(24, Math.ceil((radius * 6.28) / 1.6)), tris = []
    const pt = (i, r) => { const a = (i / n) * Math.PI * 2; return [cx + Math.sin(a) * r, 0, cz - Math.cos(a) * r] }
    for (let i = 0; i < n; i++) { if (dashed && i % 2) continue; const a = pt(i, radius - width / 2), b = pt(i + 1, radius - width / 2), c = pt(i, radius + width / 2), d = pt(i + 1, radius + width / 2); tris.push(...a, ...b, ...c, ...b, ...d, ...c) }
    return this._decal(tris, { color, opacity, rel, label, labelAt: [cx, cz - radius] })
  }
  /** A track on the water through points [[x, z], …]. */
  path(points, { color = 0x1d1b18, width = 0.32, dashed = false, head = false, opacity = 0.8, rel, label } = {}) {
    const pts = points.map(xz), tris = []
    // resample every ~1.2 m so the track follows the waves and dashes are even
    const s = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.2))
      for (let k = 1; k <= n; k++) s.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n])
    }
    const nrm = (i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l] }
    const end = head ? s.length - 3 : s.length - 1
    for (let i = 0; i < end; i++) {
      if (dashed && i % 3 === 2) continue
      const n0 = nrm(i), n1 = nrm(i + 1), w = width / 2, a = s[i], b = s[i + 1]
      const p = [[a[0] + n0[0] * w, 0, a[1] + n0[1] * w], [a[0] - n0[0] * w, 0, a[1] - n0[1] * w], [b[0] + n1[0] * w, 0, b[1] + n1[1] * w], [b[0] - n1[0] * w, 0, b[1] - n1[1] * w]]
      tris.push(...p[0], ...p[1], ...p[2], ...p[1], ...p[3], ...p[2])
    }
    if (head && s.length > 3) {
      const b = s[s.length - 1], a = s[s.length - 3], n = nrm(s.length - 2), w = width * 1.9
      tris.push(a[0] + n[0] * w, 0, a[1] + n[1] * w, a[0] - n[0] * w, 0, a[1] - n[1] * w, b[0], 0, b[1])
    }
    const m = s[Math.floor(s.length / 2)]
    return this._decal(tris, { color, opacity, rel, label, labelAt: m })
  }

  // ---------- arrows ----------
  arrow(o = {}) {
    return o.flat ? this._flatArrow(o) : this._solidArrow(o)
  }
  _flatArrow(o) {
    let cur = { color: 0x1d1b18, width: 0.9, opacity: 0.9, ...o }, h = null
    const build = () => {
      const [ax, az] = xz(cur.from || [0, 0])
      let bx, bz
      if (cur.to) [bx, bz] = xz(cur.to)
      else { const d = bearingVec(cur.dir || 0), l = cur.len || 8; bx = ax + d.x * l; bz = az + d.z * l }
      const len = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux
      const w = cur.width / 2, hl = Math.min(len * 0.45, cur.width * 2.2), n = Math.max(1, Math.ceil((len - hl) / 1.5)), tris = []
      const P = (t, s) => [ax + ux * t + nx * s, 0, az + uz * t + nz * s]
      for (let i = 0; i < n; i++) { const t0 = ((len - hl) * i) / n, t1 = ((len - hl) * (i + 1)) / n; tris.push(...P(t0, w), ...P(t0, -w), ...P(t1, w), ...P(t0, -w), ...P(t1, -w), ...P(t1, w)) }
      tris.push(...P(len - hl, w * 2.3), ...P(len - hl, -w * 2.3), ...P(len, 0))
      h = this._decal(tris, { color: cur.color, opacity: cur.opacity, rel: cur.rel, lift: 0.03, label: cur.label, labelAt: [ax + ux * len * 0.5 + nx * (w + 0.9), az + uz * len * 0.5 + nz * (w + 0.9)] })
    }
    build()
    const out = { get object() { return h.object }, set: (p) => { h.remove(); cur = { ...cur, ...p }; build(); this._all.delete(h); return out }, remove: () => { h.remove(); this._all.delete(out) } }
    this._all.add(out)
    return out
  }
  _solidArrow(o) {
    const cur = { color: 0x1d1b18, width: 0.12, ...o }
    const mat = new THREE.MeshStandardMaterial({ color: cur.color, roughness: 0.55, emissive: cur.color, emissiveIntensity: 0.35, fog: false })
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0), mat)
    const head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 16).translate(0, 0.5, 0), mat)
    const g = new THREE.Group(); g.add(shaft, head); g.name = 'arrow'
    shaft.castShadow = head.castShadow = false
    const id = 'fx' + ++uid
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3()
    const place = () => {
      const parent = cur.frame === 'boat' && this.world.boat?.group ? this.world.boat.group : this.group
      if (g.parent !== parent) parent.add(g)
      v3(cur.from || [0, 0, 0], a)
      if (cur.to) v3(cur.to, b); else b.copy(a).addScaledVector(v3(cur.dir || [0, 1, 0], d).normalize(), cur.len ?? 2)
      d.subVectors(b, a)
      const len = d.length()
      g.visible = len > 1e-3
      if (!g.visible) return
      const w = cur.width, hl = Math.min(len * 0.5, w * 4.2)
      g.position.copy(a); g.quaternion.setFromUnitVectors(_y, d.normalize())
      shaft.scale.set(w / 2, len - hl, w / 2); head.scale.set(w * 1.35, hl, w * 1.35); head.position.y = len - hl
      mat.color.set(cur.color); mat.emissive.set(cur.color)
      if (cur.label) this.world.spots.pin(id, () => g.localToWorld(_p.set(0, len + w * 2, 0)), cur.label, { className: 'w3d-fxlabel', side: 't' })
      else this.world.spots.unpin(id)
    }
    place()
    const h = {
      object: g,
      set: (p) => { Object.assign(cur, p); place(); return h },
      remove: () => { this._all.delete(h); g.removeFromParent(); shaft.geometry.dispose(); head.geometry.dispose(); mat.dispose(); this.world.spots.unpin(id) },
    }
    this._all.add(h)
    return h
  }

  // ---------- the wind, made visible ----------
  windStreaks(on = true, { density = 1, color = 0xffffff } = {}) {
    if (!on) { if (this._streaks) this._streaks.visible = false; return }
    const N = Math.round(260 * density)
    if (!this._streaks || this._streaks.count !== N) {
      this._streaks?.removeFromParent(); this._streaks?.geometry.dispose()
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0]), 3))
      const seed = new Float32Array(N * 4)
      for (let i = 0; i < N * 4; i++) seed[i] = Math.random()
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
      g.instanceCount = N
      const m = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uDir: { value: new THREE.Vector3(0, 0, 1) }, uSpeed: { value: 6 }, uFocus: { value: new THREE.Vector3() }, uBox: { value: 70 }, uColor: { value: new THREE.Color(color) }, uColor2: { value: new THREE.Color(0x3d5f80) }, uTop: { value: 16 } },
        vertexShader: /* glsl */`
          attribute vec4 aSeed; uniform float uTime, uSpeed, uBox, uTop; uniform vec3 uDir, uFocus; varying float vA; varying float vU; varying float vLow;
          void main(){
            vec3 side = normalize(cross(uDir, vec3(0.0, 1.0, 0.0)));
            // two layers: skimming the water, and up at sail height
            float low = step(aSeed.w, 0.45);
            float y = mix(1.6 + pow(aSeed.z, 1.3) * uTop, 0.18 + aSeed.z * 0.9, low);
            float travel = uTime * uSpeed * (0.8 + 0.4 * aSeed.w);
            float along = mod(aSeed.x * uBox + travel - dot(uFocus, uDir), uBox) - uBox * 0.5;
            float across = mod(aSeed.y * uBox - dot(uFocus, side), uBox) - uBox * 0.5;
            vec3 c = uFocus * vec3(1.0, 0.0, 1.0) + uDir * along + side * across + vec3(0.0, y, 0.0);
            float len = (1.6 + 2.6 * aSeed.w) * (0.6 + uSpeed * 0.07);
            vec3 toCam = normalize(cameraPosition - c);
            vec3 wide = normalize(cross(uDir, toCam));
            vec3 p = c + uDir * (position.x - 0.5) * len + wide * position.y * mix(0.05, 0.07, low);
            float edge = 1.0 - smoothstep(0.32, 0.5, max(abs(along), abs(across)) / uBox);
            vA = edge * (0.5 + 0.35 * aSeed.z); vU = position.x; vLow = low;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */`uniform vec3 uColor, uColor2; varying float vA; varying float vU; varying float vLow;
          // pale over the water, slate against the paper sky
          void main(){ float a = vA * smoothstep(0.0, 0.5, vU) * (1.0 - smoothstep(0.85, 1.0, vU)); gl_FragColor = vec4(mix(uColor2, uColor, vLow), a * mix(0.75, 1.0, vLow)); }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
      })
      this._streaks = new THREE.Mesh(g, m)
      this._streaks.count = N; this._streaks.frustumCulled = false; this._streaks.renderOrder = 4; this._streaks.name = 'wind'
      this.world.scene.add(this._streaks)
    }
    this._streaks.material.uniforms.uColor.value.set(color)
    this._streaks.visible = true
  }
  _tickStreaks(t) {
    const u = this._streaks.material.uniforms, w = this.world
    bearingVec(w.wind.from + 180, u.uDir.value)
    u.uTime.value = t; u.uSpeed.value = 2.5 + w.wind.kn * 0.42
    const d = w.cam?.distance || 30
    u.uBox.value = Math.max(40, Math.min(160, d * 2.4))
    u.uTop.value = (w.boat?.dims?.mastHeight || 17) * 1.05
    u.uFocus.value.copy(w.cam?.focus || _p.set(0, 0, 0))
  }
}
const _p = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0)
