// A soft line of foam where the hull meets the sea, so the boat sits IN the water instead of on it.
// Built once per model from the hull's own shape at the waterline: a ribbon round the boat, white at
// the hull and fading outwards, breathing a little with time.
import * as THREE from 'three'

const _v = new THREE.Vector3(), _m = new THREE.Matrix4()

export function makeWaterline(hull, frame) {
  // half-breadth of the hull at the waterline, per slice along the boat
  hull.updateWorldMatrix(true, true); frame.updateWorldMatrix(true, false)
  const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert()
  let z0 = Infinity, z1 = -Infinity
  const pts = []
  hull.traverse((o) => {
    const P = o.isMesh && o.geometry?.attributes?.position; if (!P) return
    _m.multiplyMatrices(inv, o.matrixWorld)
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(_m); if (Math.abs(_v.y) < 0.16) { pts.push(Math.abs(_v.x), _v.z); z0 = Math.min(z0, _v.z); z1 = Math.max(z1, _v.z) } }
  })
  if (pts.length < 40 || !(z1 > z0)) return null
  const N = 28, half = new Float32Array(N + 1)
  for (let i = 0; i < pts.length; i += 2) { const k = Math.round(((pts[i + 1] - z0) / (z1 - z0)) * N); half[k] = Math.max(half[k], pts[i]) }
  for (let k = 1; k < N; k++) if (!half[k]) half[k] = (half[k - 1] + (half[k + 1] || half[k - 1])) / 2
  // outline, clockwise from the bow down the starboard side, across the stern, back up the port side
  const line = []
  for (let k = 0; k <= N; k++) line.push([half[k], z0 + ((z1 - z0) * k) / N])
  for (let k = N; k >= 0; k--) line.push([-half[k], z0 + ((z1 - z0) * k) / N])
  const n = line.length, pos = new Float32Array(n * 2 * 3), a = new Float32Array(n * 2), idx = []
  for (let i = 0; i < n; i++) {
    const [x, z] = line[i], [px, pz] = line[(i + n - 1) % n], [qx, qz] = line[(i + 1) % n]
    let nx = qz - pz, nz = -(qx - px); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l
    const w = 0.22 + 0.2 * Math.abs(nz) // a little wider at the ends
    pos.set([x - nx * 0.06, 0, z - nz * 0.06, x + nx * w, 0, z + nz * w], i * 6)
    a[i * 2] = 1; a[i * 2 + 1] = 0
    const j = (i + 1) % n
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setIndex(idx)
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 0.5 } },
    vertexShader: 'attribute float a; varying float vA; varying vec2 vP; void main(){ vA = a; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uK; varying float vA; varying vec2 vP;
      void main(){ float n = 0.6 + 0.4 * sin(vP.y * 5.0 + uT * 1.7) * sin(vP.x * 7.0 - uT * 1.1 + vP.y * 2.3);
        float al = vA * vA * uK * n; gl_FragColor = vec4(vec3(1.0), al); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.name = 'waterline'; mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.raycast = () => {}
  mesh.position.y = 0.05
  return mesh
}
