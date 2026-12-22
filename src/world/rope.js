// Rope: a smooth tube along a list of points, drawn as braided yacht rope.
//
//   const r = new Rope({ color = 0xf4f1ea, radius = 0.006, flecks = 0xc8102e | null, radialSegments = 8, maxPoints = 256 })
//   scene.add(r.mesh)
//   r.setPath(points /* THREE.Vector3[] */, { closed = false, tension = 0.5, samples /* default: from the point count */, offset = 0 /* metres: slides the braid along, to show the rope running */ })
//   r.glow(on, color = 0xffc640)     highlight
//   r.setColor(color, flecks)        change the cover
//   r.length                         length of the last path, metres
//   r.dispose()
//   sagPath(a, b, slack = 0.1, n = 12)  → points of a line hanging between a and b (slack = extra length as a fraction)
//
// The buffers are allocated once (maxPoints rings) and rewritten in place, so setPath can run every frame.
import * as THREE from 'three'

const texCache = new Map()
function braidTexture(color, flecks) {
  const key = color + ':' + flecks
  if (texCache.has(key)) return texCache.get(key)
  const W = 64, H = 64
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c }
  const c = mk(), g = c.getContext('2d'), b = mk(), gb = b.getContext('2d')
  const base = new THREE.Color(color), dark = base.clone().multiplyScalar(0.78), fl = flecks == null ? null : new THREE.Color(flecks)
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, W, H)
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, W, H)
  // a 2-over-2 plait: diamonds leaning both ways; u runs along the rope, v round it
  const n = 4, cw = W / n, ch = H / n
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) {
    for (let k = 0; k < 2; k++) {
      const cx = (i + (k ? 0.5 : 0)) * cw + cw / 2, cy = (j + (k ? 0.5 : 0)) * ch + ch / 2
      const isFleck = fl && k === 0 && ((i + j * 2) % 4 + 4) % 4 === 0
      const grad = g.createLinearGradient(cx - cw / 2, cy, cx + cw / 2, cy)
      const col = isFleck ? fl : base
      grad.addColorStop(0, '#' + col.clone().multiplyScalar(0.7).getHexString())
      grad.addColorStop(0.5, '#' + col.getHexString())
      grad.addColorStop(1, '#' + col.clone().multiplyScalar(0.74).getHexString())
      for (const [ctx, style] of [[g, grad], [gb, null]]) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(k ? 0.6 : -0.6)
        if (!style) { const gg = ctx.createRadialGradient(0, 0, 1, 0, 0, cw * 0.5); gg.addColorStop(0, '#e8e8e8'); gg.addColorStop(1, '#3a3a3a'); ctx.fillStyle = gg } else ctx.fillStyle = style
        ctx.beginPath(); ctx.ellipse(0, 0, cw * 0.46, ch * 0.2, 0, 0, Math.PI * 2); ctx.fill()
        if (style) { ctx.strokeStyle = '#' + dark.getHexString(); ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.stroke() }
        ctx.restore()
      }
    }
  }
  const map = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(b)
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4 }
  map.colorSpace = THREE.SRGBColorSpace
  const out = { map, bump }
  texCache.set(key, out)
  return out
}

const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3(), _prevT = new THREE.Vector3(), _ax = new THREE.Vector3(), _v = new THREE.Vector3()

export class Rope {
  constructor({ color = 0xf4f1ea, radius = 0.006, flecks = 0xc8102e, radialSegments = 8, maxPoints = 256 } = {}) {
    this.radius = radius; this.rs = radialSegments; this.max = maxPoints; this.length = 0
    const ring = radialSegments + 1, nv = maxPoints * ring
    const geo = (this.geometry = new THREE.BufferGeometry())
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3); this.uv = new Float32Array(nv * 2)
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage))
    const idx = new (nv > 65535 ? Uint32Array : Uint16Array)((maxPoints - 1) * radialSegments * 6)
    let k = 0
    for (let i = 0; i < maxPoints - 1; i++) for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j, b = a + ring
      idx[k++] = a; idx[k++] = b; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1
    }
    geo.setIndex(new THREE.BufferAttribute(idx, 1))
    geo.setDrawRange(0, 0)
    const t = braidTexture(color, flecks)
    this.material = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 0.86, metalness: 0 })
    this.mesh = new THREE.Mesh(geo, this.material)
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    this.mesh.name = 'rope'
    this.curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)], false, 'centripetal')
  }
  setColor(color, flecks = null) { const t = braidTexture(color, flecks); this.material.map = t.map; this.material.bumpMap = t.bump; this.material.needsUpdate = true }
  glow(on, color = 0xffc640) { this.material.emissive.set(on ? color : 0x000000); this.material.emissiveIntensity = on ? 0.55 : 0 }
  setPath(points, { closed = false, tension = 0.5, samples, offset = 0 } = {}) {
    if (!points || points.length < 2) { this.geometry.setDrawRange(0, 0); return this }
    const c = this.curve
    c.points = points; c.closed = closed; c.tension = tension; c.curveType = points.length < 3 ? 'catmullrom' : 'centripetal'
    c.updateArcLengths?.(); c.needsUpdate = true
    const N = Math.min(this.max, Math.max(2, samples || (points.length < 3 ? 2 : points.length * 5)))
    const ring = this.rs + 1, r = this.radius, { pos, nor, uv } = this
    const circ = 2 * Math.PI * r
    let len = 0, havePrev = false
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1)
      c.getPoint(u, _v)
      if (i > 0) len += _v.distanceTo(_p)
      // tangent by finite difference (cheap and stable for centripetal splines)
      const u1 = Math.min(1, u + 0.5 / N), u0 = Math.max(0, u - 0.5 / N)
      c.getPoint(u1, _t); c.getPoint(u0, _b); _t.sub(_b)
      if (_t.lengthSq() < 1e-12) _t.copy(_prevT.lengthSq() ? _prevT : _ax.set(0, 0, 1)); else _t.normalize()
      if (!havePrev) {
        _ax.set(0, 1, 0); if (Math.abs(_t.y) > 0.9) _ax.set(1, 0, 0)
        _n.crossVectors(_t, _ax).normalize(); havePrev = true
      } else {
        // parallel transport of the normal
        _ax.crossVectors(_prevT, _t)
        const s = _ax.length()
        if (s > 1e-6) { _ax.divideScalar(s); _n.applyAxisAngle(_ax, Math.atan2(s, _prevT.dot(_t))) }
        _n.addScaledVector(_t, -_n.dot(_t)).normalize()
      }
      _b.crossVectors(_t, _n)
      _prevT.copy(_t); _p.copy(_v)
      for (let j = 0; j < ring; j++) {
        const a = (j / this.rs) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a)
        const nx = _n.x * cs + _b.x * sn, ny = _n.y * cs + _b.y * sn, nz = _n.z * cs + _b.z * sn
        const o = (i * ring + j) * 3
        pos[o] = _v.x + nx * r; pos[o + 1] = _v.y + ny * r; pos[o + 2] = _v.z + nz * r
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz
        const q = (i * ring + j) * 2
        uv[q] = (len + offset) / (circ * 1.6); uv[q + 1] = j / this.rs
      }
    }
    this.length = len
    const g = this.geometry
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.uv.needsUpdate = true
    g.setDrawRange(0, (N - 1) * this.rs * 6)
    return this
  }
  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose() }
}

/** Points of a line hanging between a and b. slack = extra length as a fraction of the span (0 = bar tight). */
export function sagPath(a, b, slack = 0.1, n = 12) {
  const d = a.distanceTo(b), drop = d * Math.sqrt(Math.max(0, slack) * 0.375) // parabola: L ≈ d(1 + 8/3 (h/d)^2)
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const p = new THREE.Vector3().lerpVectors(a, b, t)
    p.y -= 4 * drop * t * (1 - t)
    out.push(p)
  }
  return out
}
