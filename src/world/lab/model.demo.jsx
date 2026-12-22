import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useWorld } from '../Stage3D.jsx'

// Model viewer for the boat files in public/models: #/lab/model/<boat>?v=<view>
// (e.g. #/lab/model/cruiser?v=cockpit). Plain lights, no sea: it shows the model as exported.
const VIEWS = { // [camera position, target] as multiples of the boat's length
  hero: [[0.75, 0.42, 0.85], [0, 0.1, 0]], side: [[2.7, 0.75, 0], [0, 0.72, 0]], hull: [[1.5, 0.1, 0], [0, 0.06, 0]], top: [[0.001, 1.8, 0], [0, 0, 0]], q: [[-0.9, 0.25, -1.0], [0, 0.08, 0]],
  stern: [[0.25, 0.32, 0.95], [0, 0.08, 0.1]], bow: [[0.4, 0.3, -1.0], [0, 0.1, -0.2]],
  cockpit: [[0.16, 0.3, 0.62], [0, 0.09, 0.28]], cockpit2: [[-0.2, 0.2, 0.2], [0.02, 0.1, 0.33]], foredeck: [[0.18, 0.28, -0.72], [0, 0.1, -0.3]],
  helm: [[0, 0.19, 0.44], [0, 0.12, 0]], under: [[0.9, -0.12, 0.6], [0, 0, 0]], mast: [[0.22, 0.24, -0.02], [0, 0.13, -0.1]],
  winch: [[0.17, 0.17, 0.36], [0.1, 0.105, 0.3]], roof: [[0.14, 0.22, 0.26], [0.03, 0.13, 0.14]],
}
function Viewer({ boat }) {
  const world = useWorld()
  const [info, setInfo] = useState('loading…')
  useEffect(() => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '')
    const g = new THREE.Group()
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8b0a0, 1.6)
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.6)
    sun.position.set(8, 16, 10)
    world.scene.add(g, hemi, sun)
    let dead = false
    Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/models/${boat}.glb?${Date.now()}`), fetch(`/models/${boat}.json?${Date.now()}`).then((r) => r.json())]).then(([gltf, meta]) => {
      if (dead) return
      g.add(gltf.scene)
      if (q.get('hide')) q.get('hide').split(',').forEach((n) => { const o = gltf.scene.getObjectByName(n); if (o) o.visible = false })
      if (q.get('axes')) gltf.scene.traverse((o) => { if (o.name.startsWith('a_')) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xff00aa, depthTest: false })); o.add(m) } })
      const L = meta.hullLength
      const [p, t] = VIEWS[q.get('v') || 'hero'] || VIEWS.hero
      world.camera.fov = +(q.get('fov') || 32); world.camera.near = 0.05; world.camera.updateProjectionMatrix()
      world.camera.position.set(p[0] * L, p[1] * L, p[2] * L)
      world.camera.lookAt(t[0] * L, t[1] * L, t[2] * L)
      let tris = 0, n = 0, a = 0
      gltf.scene.traverse((o) => { if (o.isMesh) { n++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 } if (o.name.startsWith('a_')) a++ })
      setInfo(`${boat}: ${Math.round(tris)} triangles, ${n} meshes, ${a} anchors`)
      world.renderOnce?.(0)
    })
    return () => { dead = true; world.scene.remove(g, hemi, sun) }
  }, [world, boat])
  return <div className="w3d-panel" style={{ position: 'absolute', left: 12, bottom: 12 }}>{info}</div>
}
export default { cruiser: () => <Viewer boat="cruiser" />, ocean: () => <Viewer boat="ocean" />, keelboat: () => <Viewer boat="keelboat" /> }
