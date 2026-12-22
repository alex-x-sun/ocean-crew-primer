// Shared bits for the bench models: tweens on the world's tick, materials, small geometry helpers.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const ease = {
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  back: (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
  spring: (t) => 1 - Math.cos(t * Math.PI * 3.5) * Math.exp(-t * 5),
  lin: (t) => t,
}

/** Tweens driven by world.onTick. `tw.to(obj, { a: 1 }, 0.4, ease.out)` → Promise; `tw.run(dur, fn(k))`; `tw.kill()`. */
export class Tweens {
  constructor(world) { this.list = new Set(); this.off = world.onTick((dt) => this.tick(dt)) }
  tick(dt) {
    for (const t of this.list) {
      t.t = Math.min(1, t.t + dt / t.dur)
      t.fn(t.ease(t.t), t.t)
      if (t.t >= 1) { this.list.delete(t); t.res() }
    }
  }
  run(dur, fn, e = ease.io) { return new Promise((res) => this.list.add({ t: 0, dur: Math.max(1e-3, dur), fn, ease: e, res })) }
  to(obj, target, dur = 0.4, e = ease.io) {
    const from = {}
    for (const k in target) from[k] = obj[k]
    return this.run(dur, (k) => { for (const key in target) obj[key] = from[key] + (target[key] - from[key]) * k }, e)
  }
  wait(s) { return this.run(s, () => {}) }
  kill() { this.list.clear() }
  dispose() { this.kill(); this.off() }
}

const M = {}
export const mat = {
  get chrome() { return (M.chrome ||= new THREE.MeshStandardMaterial({ color: 0xd9dde0, metalness: 1, roughness: 0.16 })) },
  get steel() { return (M.steel ||= new THREE.MeshStandardMaterial({ color: 0xbfc5c9, metalness: 1, roughness: 0.32 })) },
  get alu() { return (M.alu ||= new THREE.MeshStandardMaterial({ color: 0x8d949a, metalness: 0.9, roughness: 0.45 })) },
  get black() { return (M.black ||= new THREE.MeshStandardMaterial({ color: 0x18191b, metalness: 0.1, roughness: 0.5 })) },
  get rubber() { return (M.rubber ||= new THREE.MeshStandardMaterial({ color: 0x232426, metalness: 0, roughness: 0.85 })) },
  get grey() { return (M.grey ||= new THREE.MeshStandardMaterial({ color: 0x6b7075, metalness: 0.2, roughness: 0.6 })) },
  get gel() { return (M.gel ||= new THREE.MeshStandardMaterial({ color: 0xf3f0e8, metalness: 0, roughness: 0.35 })) },
  get teak() { return (M.teak ||= new THREE.MeshStandardMaterial({ color: 0xb98a5a, metalness: 0, roughness: 0.8 })) },
  get wood() { return (M.wood ||= new THREE.MeshStandardMaterial({ color: 0x9a7a58, metalness: 0, roughness: 0.85 })) },
  get red() { return (M.red ||= new THREE.MeshStandardMaterial({ color: 0xc8102e, metalness: 0, roughness: 0.6 })) },
  flat(color, rough = 0.7, metal = 0) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }) },
}

/** Mesh shorthand with shadows on. */
export function mesh(geo, material, parent, name) {
  const m = new THREE.Mesh(geo, material)
  m.castShadow = true; m.receiveShadow = true
  if (name) m.name = name
  parent?.add(m)
  return m
}
/** Lathe from [[r, y], ...]. */
export const lathe = (profile, seg = 48) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg)

/** Metals need something to reflect: give the scene a soft room if it has no environment yet. Returns an undo. */
export function ensureEnvironment(world) {
  if (world.scene.environment) return () => {}
  const pm = new THREE.PMREMGenerator(world.renderer)
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture
  world.scene.environment = tex
  world.scene.environmentIntensity = 0.75
  pm.dispose()
  return () => { if (world.scene.environment === tex) world.scene.environment = null; tex.dispose() }
}

/** Bench lighting for demos (and for worlds whose env has no 'studio' place yet): key light with soft shadows on a paper floor. */
export function benchLight(world, { size = 1.2, y = 0 } = {}) {
  const g = new THREE.Group(); g.name = 'benchLight'
  const sun = new THREE.DirectionalLight(0xfff4e2, 2.6)
  sun.position.set(-size * 1.2, size * 2.6, size * 1.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const c = sun.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 0.1; c.far = size * 8
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.012; sun.shadow.radius = 5
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8c8b0, 0.9)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size * 12, size * 12), new THREE.ShadowMaterial({ opacity: 0.22, color: 0x4a3a28 }))
  floor.rotation.x = -Math.PI / 2; floor.position.y = y; floor.receiveShadow = true
  g.add(sun, sun.target, hemi, floor)
  world.scene.add(g)
  return () => { g.removeFromParent(); sun.shadow.map?.dispose() }
}

/** A believable piece of boat for a bench model to stand on: a moulded gelcoat slab with radiused edges, its top at
 *  y = 0, with optional non-skid or teak panels let into it. `panels`: [{ x, z, w, d, kind: 'teak' | 'nonskid' }]. */
export function deckPiece(parent, { w = 1, d = 0.7, h = 0.09, radius = 0.035, x = 0, z = 0, panels = [] } = {}) {
  const g = new THREE.Group(); g.name = 'deckpiece'
  const slab = mesh(new RoundedBoxGeometry(w, h, d, 5, radius), mat.gel, g, 'coaming')
  slab.position.set(x, -h / 2, z)
  for (const p of panels) {
    const teak = p.kind === 'teak'
    const m = mesh(new RoundedBoxGeometry(p.w, 0.006, p.d, 2, 0.003), teak ? mat.teak : (M.nonskid ||= new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.95 })), g)
    m.position.set(p.x, 0.0012, p.z); m.castShadow = false
    if (teak) { // caulk lines along the planks
      const n = Math.max(1, Math.round(p.d / 0.055))
      for (let i = 1; i < n; i++) { const c = mesh(new THREE.BoxGeometry(p.w * 0.985, 0.0012, 0.0024), (M.caulk ||= new THREE.MeshStandardMaterial({ color: 0x4a3c2c, roughness: 0.9 })), g); c.position.set(p.x, 0.0046, p.z - p.d / 2 + (i * p.d) / n); c.castShadow = false }
    }
  }
  parent.add(g)
  return g
}
