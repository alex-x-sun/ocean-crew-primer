// Draw-call diet for the boat model. A model is ~150 small meshes (one per part and material), which is
// what picking and highlighting want, but ~300 draw calls a frame with the shadow pass. StaticBatch draws
// every mesh that does not move as ONE mesh per material, and leaves the originals in the scene graph on
// layer 1: the camera (layer 0) skips them, the tap raycaster (spots.js enables layer 1) still finds them,
// and highlight shells added as their children (layer 0) still draw.
//
// A scene may still hide a part, move it or give it another material: the batch watches a cheap signature
// of every mesh (visible up the chain, local transforms, material) and rebuilds itself, or hands a part
// that started moving back to normal drawing.
import * as THREE from 'three'

export const HIDDEN_LAYER = 1
// Nodes that move (or are routinely moved by lessons): never batched, nor anything under them.
const MOVING = /^(boom|mizzen_boom|rudder|rudder_[ps]|wheel|wheel_[ps]|tiller|tiller_ext|swim_platform|traveller_car|winch_primary_[ps]|winch_halyard_s|grinder_\d.*)$/
// Too thin to throw a shadow worth a draw call.
const NO_SHADOW = /^(forestay|backstay|shrouds|mizzen_shrouds|guardwires|innerforestay|runner_[ps]|jackstay_[ps]|instruments|light_.*|bridle)$/

const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }) // draws nothing in the picture
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _inv = new THREE.Matrix4()

export class StaticBatch {
  constructor(root) {
    this.root = root
    this.group = new THREE.Group(); this.group.name = 'batch'
    root.add(this.group)
    this.items = [] // { mesh, chain: [nodes from mesh up to root), dynamic }
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData._hl || !o.geometry?.attributes?.position) return
      const chain = []
      let moving = false, thin = false
      for (let p = o; p && p !== root; p = p.parent) { chain.push(p); if (MOVING.test(p.name)) moving = true; if (NO_SHADOW.test(p.name)) thin = true }
      if (o.material?.transparent && o.material.opacity < 1) moving = true // glass and such keep their own sorting
      if (thin) o.castShadow = false
      if (/^(rudder|rudder_[ps]|traveller_car|propeller|centreboard)$/.test(chain[chain.length - 1]?.name)) o.castShadow = false // under water, or tiny
      if (moving) return
      this.items.push({ mesh: o, chain, thin, dynamic: false, rest: chain.map((c) => c.matrix.clone()) })
    })
    this._sig = 0
    this.build()
  }

  // A number that changes when any batched mesh is hidden, shown or given another material; a mesh whose
  // node (or a parent) has moved is handed back to normal drawing on the spot.
  _signature() {
    let h = 7
    for (const it of this.items) {
      if (it.dynamic) { h = (h * 31 + 1) | 0; continue }
      let vis = 1
      for (let i = 0; i < it.chain.length; i++) {
        const c = it.chain[i]
        if (!c.visible) { vis = 0; break }
        if (c.matrixAutoUpdate) c.updateMatrix()
        if (!c.matrix.equals(it.rest[i])) { it.dynamic = true; it.mesh.layers.set(0); break }
      }
      h = (h * 31 + (it.dynamic ? 1 : vis ? it.mesh.material.id + 2 : 0)) | 0
    }
    return h
  }

  /** Call every frame: rebuilds only when something changed. */
  update() {
    const s = this._signature()
    if (s !== this._sig) this.build(s)
  }

  build(sig) {
    this._sig = sig ?? this._signature()
    for (const m of this.group.children.slice()) { m.geometry.dispose(); this.group.remove(m) }
    const root = this.root
    root.updateMatrixWorld(true)
    _inv.copy(root.matrixWorld).invert()
    const byMat = new Map(), shadowPos = [], shadowIdx = []
    for (const it of this.items) {
      if (it.dynamic) continue
      it.mesh.layers.set(HIDDEN_LAYER)
      if (!it.chain.every((c) => c.visible)) continue
      const key = it.mesh.material.uuid + (it.thin ? ':t' : '')
      if (!byMat.has(key)) byMat.set(key, { material: it.mesh.material, thin: it.thin, list: [] })
      byMat.get(key).list.push(it.mesh)
    }
    for (const { material, thin, list } of byMat.values()) {
      let nv = 0, ni = 0
      for (const m of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count }
      const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4).fill(255)
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
      let v0 = 0, i0 = 0, anyUv = false, anyCol = false
      for (const m of list) {
        const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color
        _m.multiplyMatrices(_inv, m.matrixWorld); _n.getNormalMatrix(_m)
        for (let i = 0; i < P.count; i++) {
          _v.fromBufferAttribute(P, i).applyMatrix4(_m); pos[(v0 + i) * 3] = _v.x; pos[(v0 + i) * 3 + 1] = _v.y; pos[(v0 + i) * 3 + 2] = _v.z
          if (N) { _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); nor[(v0 + i) * 4] = _v.x * 127; nor[(v0 + i) * 4 + 1] = _v.y * 127; nor[(v0 + i) * 4 + 2] = _v.z * 127 }
          if (U) { uv[(v0 + i) * 2] = U.getX(i); uv[(v0 + i) * 2 + 1] = U.getY(i); anyUv = true }
          if (C) { col[(v0 + i) * 4] = C.getX(i) * 255; col[(v0 + i) * 4 + 1] = C.getY(i) * 255; col[(v0 + i) * 4 + 2] = C.getZ(i) * 255; anyCol = true }
        }
        if (g.index) { const I = g.index; for (let i = 0; i < I.count; i++) idx[i0 + i] = I.getX(i) + v0; i0 += I.count }
        else { for (let i = 0; i < P.count; i++) idx[i0 + i] = v0 + i; i0 += P.count }
        v0 += P.count
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
      if (anyUv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      if (anyCol || material.vertexColors) g.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
      g.setIndex(new THREE.BufferAttribute(idx, 1))
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'batch:' + (material.name || '')
      mesh.castShadow = false; mesh.receiveShadow = true
      mesh.raycast = () => {} // taps go to the real parts underneath
      this.group.add(mesh)
      if (!thin) { shadowPos.push(pos); shadowIdx.push(idx) }
    }
    // everything that throws a shadow, as one mesh that only the shadow pass draws
    let nv = 0, ni = 0
    for (let k = 0; k < shadowPos.length; k++) { nv += shadowPos[k].length / 3; ni += shadowIdx[k].length }
    if (nv) {
      const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni)
      let v0 = 0, i0 = 0
      for (let k = 0; k < shadowPos.length; k++) {
        pos.set(shadowPos[k], v0 * 3)
        const I = shadowIdx[k]; for (let i = 0; i < I.length; i++) idx[i0 + i] = I[i] + v0
        v0 += shadowPos[k].length / 3; i0 += I.length
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1))
      const sh = new THREE.Mesh(g, SHADOW_ONLY)
      sh.name = 'batch:shadow'; sh.castShadow = true; sh.raycast = () => {}; sh.renderOrder = -5
      // drawn in the shadow pass only: in the picture itself its draw range is empty, so it costs no vertices there
      g.setDrawRange(0, 0)
      sh.onBeforeShadow = () => g.setDrawRange(0, Infinity)
      sh.onAfterShadow = () => g.setDrawRange(0, 0)
      sh.frustumCulled = false
      this.group.add(sh)
    }
  }

  dispose() {
    for (const m of this.group.children.slice()) m.geometry.dispose()
    this.group.removeFromParent()
    for (const it of this.items) it.mesh.layers.set(0)
  }
}

/** Free every geometry, material and texture under an object (a boat model that is being replaced). */
export function disposeTree(obj) {
  const mats = new Set()
  obj.traverse((o) => {
    o.geometry?.dispose?.()
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) mats.add(m)
  })
  for (const m of mats) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose() }
}

/**
 * Scenery that never moves and is never tapped (the marina): every mesh under `group` is replaced by a few
 * merged ones. Plain-coloured materials become vertex colours on one shared material per finish, so thirty
 * differently painted things are one draw call; textured materials merge per texture.
 */
export function bakeStatic(group) {
  group.updateMatrixWorld(true)
  _inv.copy(group.matrixWorld).invert()
  const buckets = new Map(), old = []
  group.traverse((o) => {
    if (!o.isMesh) return
    old.push(o)
    const g = o.geometry, mats = Array.isArray(o.material) ? o.material : [o.material]
    const groups = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : g.attributes.position.count, materialIndex: 0 }]
    for (const gr of groups) {
      const mat = mats[gr.materialIndex]
      if (!mat) continue
      const plain = !mat.map && !mat.transparent && mat.isMeshStandardMaterial
      const key = (plain ? `c:${mat.roughness.toFixed(1)}:${mat.metalness.toFixed(1)}:${mat.side}` : 'm:' + mat.uuid) + (o.castShadow ? ':s' : '')
      if (!buckets.has(key)) buckets.set(key, { mat, plain, cast: o.castShadow, parts: [] })
      buckets.get(key).parts.push({ o, gr, mat })
    }
  })
  const made = []
  for (const { mat, plain, cast, parts } of buckets.values()) {
    const pos = [], nor = [], uv = [], col = []
    for (const { o, gr, mat: m } of parts) {
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index
      _m.multiplyMatrices(_inv, o.matrixWorld); _n.getNormalMatrix(_m)
      for (let k = gr.start; k < gr.start + gr.count; k++) {
        const i = I ? I.getX(k) : k
        _v.fromBufferAttribute(P, i).applyMatrix4(_m); pos.push(_v.x, _v.y, _v.z)
        if (N) { _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); nor.push(_v.x, _v.y, _v.z) } else nor.push(0, 1, 0)
        uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0)
        col.push(m.color.r, m.color.g, m.color.b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    let material = mat
    if (plain) { g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: mat.roughness, metalness: mat.metalness, side: mat.side }) }
    else g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    const mesh = new THREE.Mesh(g, material)
    mesh.castShadow = cast; mesh.receiveShadow = true
    made.push(mesh)
  }
  for (const o of old) { o.geometry.dispose(); o.removeFromParent() }
  for (const m of made) group.add(m)
  return group
}
