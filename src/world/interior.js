// The inside of the boat, for the lessons that happen below (fire, flooding): the model has no interior, so the deck is
// ghosted and simple, readable gear is stood inside the hull.
//
//   install(world) → world.interior
//   interior.show({ ghost = 0.16, parts = [...] })     the deck, coachroof and what stands on them go see-through
//   interior.add(kind, at /* [x, y, z] boat frame, metres */, { id, scale }) → Object3D
//       kinds: 'stove' 'valve' 'engine' 'extinguisher' 'blanket' 'seacock' 'pump' 'radio' 'bag' 'flares' 'bung' 'sole'
//   interior.get(id) · interior.flame(at, size) → { object, size (set it), out() } an animated fire
//   interior.spray(at) → { object, remove() } water coming in · interior.water(level 0..1) the bilge filling
//   interior.reset()   (world.reset calls it): everything back, deck solid again
import * as THREE from 'three'

const M = (color, rough = 0.6, metal = 0, extra) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra })
const GHOST = ['deck', 'companionway', 'sprayhood', 'hatch_fore', 'hatch_roof', 'windows', 'cockpit_table', 'handrails', 'organisers', 'instruments', 'liferaft_cover']
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m }

const KINDS = {
  stove(g) { mesh(g, new THREE.BoxGeometry(0.5, 0.42, 0.45), M(0xb9bec4, 0.35, 0.8), 0, 0.21, 0); mesh(g, new THREE.CylinderGeometry(0.13, 0.11, 0.09, 16), M(0x2b2f36, 0.4, 0.6), 0, 0.47, 0); mesh(g, new THREE.BoxGeometry(0.22, 0.025, 0.03), M(0x2b2f36), 0.2, 0.5, 0) },
  valve(g) { mesh(g, new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), M(0xc9a23a, 0.4, 0.7)); const h = mesh(g, new THREE.BoxGeometry(0.22, 0.035, 0.05), M(0xf2c230, 0.5), 0.08, 0.05, 0); h.name = 'lever' },
  engine(g) { mesh(g, new THREE.BoxGeometry(0.55, 0.5, 0.85), M(0x4c7a5a, 0.5, 0.3), 0, 0.25, 0); mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.3, 12), M(0x2b2f36, 0.4, 0.6), 0.12, 0.6, -0.2); mesh(g, new THREE.BoxGeometry(0.3, 0.12, 0.3), M(0x2b2f36), -0.08, 0.56, 0.15) },
  extinguisher(g) { mesh(g, new THREE.CylinderGeometry(0.075, 0.075, 0.36, 14), M(0xc8102e, 0.35, 0.2), 0, 0.18, 0); mesh(g, new THREE.CylinderGeometry(0.03, 0.05, 0.08, 10), M(0x1d1b18), 0, 0.4, 0); mesh(g, new THREE.BoxGeometry(0.12, 0.02, 0.03), M(0x1d1b18), 0.05, 0.45, 0) },
  blanket(g) { mesh(g, new THREE.BoxGeometry(0.3, 0.36, 0.05), M(0xc8102e, 0.8), 0, 0.18, 0); mesh(g, new THREE.BoxGeometry(0.2, 0.05, 0.055), M(0xfbf6ee), 0, 0.02, 0) },
  seacock(g) { mesh(g, new THREE.CylinderGeometry(0.05, 0.06, 0.22, 12), M(0xb8873a, 0.4, 0.8), 0, 0.11, 0); const h = mesh(g, new THREE.BoxGeometry(0.24, 0.03, 0.045), M(0xc8102e, 0.5), 0, 0.24, 0); h.name = 'lever'; h.rotation.y = Math.PI / 2 },
  pump(g) { mesh(g, new THREE.CylinderGeometry(0.11, 0.11, 0.1, 16), M(0x2b2f36, 0.5), 0, 0.05, 0).rotation.z = Math.PI / 2; const h = mesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8), M(0xb9bec4, 0.3, 0.9), 0, 0.3, 0); h.name = 'lever'; h.geometry.translate(0, 0.02, 0) },
  radio(g) { mesh(g, new THREE.BoxGeometry(0.24, 0.12, 0.16), M(0x1d1b18, 0.5), 0, 0.06, 0); mesh(g, new THREE.BoxGeometry(0.1, 0.05, 0.01), M(0x79d7e8, 0.3, 0, { emissive: 0x2a8fa8, emissiveIntensity: 0.8 }), -0.04, 0.07, 0.085); mesh(g, new THREE.BoxGeometry(0.05, 0.1, 0.035), M(0x2b2f36), 0.17, 0.05, 0.03) },
  bag(g) { mesh(g, new THREE.CapsuleGeometry(0.13, 0.26, 4, 12), M(0xf2a81d, 0.8), 0, 0.14, 0).rotation.z = Math.PI / 2; mesh(g, new THREE.TorusGeometry(0.08, 0.012, 6, 14, Math.PI), M(0x1d1b18), 0, 0.26, 0) },
  flares(g) { mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.3, 14), M(0xe8722a, 0.6), 0, 0.15, 0); mesh(g, new THREE.CylinderGeometry(0.105, 0.105, 0.05, 14), M(0x1d1b18), 0, 0.31, 0) },
  bung(g) { mesh(g, new THREE.ConeGeometry(0.05, 0.18, 12), M(0xc9a26b, 0.9), 0, 0.09, 0).rotation.x = Math.PI },
}

export class Interior {
  constructor(world) {
    this.world = world; this.group = null; this._ghosted = []; this._items = new Map(); this._fx = []
    world.onTick((dt, t) => { for (const f of this._fx) f.tick(dt, t) })
  }
  _g() {
    if (!this.group) { this.group = new THREE.Group(); this.group.name = 'interior'; (this.world.boat?.inner || this.world.scene).add(this.group) }
    return this.group
  }
  show({ ghost = 0.16, parts = GHOST } = {}) {
    const b = this.world.boat
    if (!b || this._ghosted.length) return
    for (const name of parts) b.part(name)?.traverse((o) => {
      if (!o.isMesh) return
      this._ghosted.push([o, o.material, o.castShadow])
      const ms = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => { const c = m.clone(); c.transparent = true; c.opacity = ghost; c.depthWrite = false; return c })
      o.material = Array.isArray(o.material) ? ms : ms[0]; o.castShadow = false; o.renderOrder = 5
    })
    // a cabin sole the shape of the waterline, so the gear stands on something and the sea does not show inside her
    const sole = mesh(this._g(), this._plan(0.05), M(0xc79a68, 0.85), 0, 0.03, 0); sole.receiveShadow = true; sole.castShadow = false
  }
  // The inside of the hull seen from above, as a slab `h` thick with its underside at y = 0.
  _plan(h) {
    const d = this.world.boat?.dims || {}, L = d.loa || 12, B = d.beam || 4
    const half = [[-0.455, 0.0], [-0.4, 0.09], [-0.3, 0.2], [-0.15, 0.32], [0.05, 0.4], [0.25, 0.42], [0.4, 0.4], [0.455, 0.37]] // [z / loa, x / beam]
    const sh = new THREE.Shape()
    half.forEach(([z, x], i) => (i ? sh.lineTo(x * B, -z * L) : sh.moveTo(x * B, -z * L)))
    for (let i = half.length - 1; i >= 0; i--) sh.lineTo(-half[i][1] * B, -half[i][0] * L)
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false })
    g.rotateX(-Math.PI / 2) // shape y → -z, extrusion → up
    return g
  }
  add(kind, at, { id, scale = 1.6 } = {}) {
    const g = new THREE.Group(); g.name = 'gear:' + (id || kind)
    ;(KINDS[kind] || KINDS.bag)(g)
    g.position.set(at[0], at[1], at[2]); g.scale.setScalar(scale)
    this._g().add(g); this._items.set(id || kind, g)
    return g
  }
  get(id) { return this._items.get(id) }
  flame(at, size = 1) {
    const g = new THREE.Group(); g.position.set(at[0], at[1], at[2]); this._g().add(g)
    const mats = [0xffe07a, 0xff9a2a, 0xe8481c].map((c, i) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92 - i * 0.14, depthWrite: false }))
    const tongues = []
    for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.1 + (i % 3) * 0.035, 0.42 + (i % 4) * 0.12, 7), mats[i % 3]); c.geometry.translate(0, 0.25, 0); c.position.set(Math.sin(i * 2.4) * 0.11, 0, Math.cos(i * 2.4) * 0.11); c.renderOrder = 8; g.add(c); tongues.push(c) }
    const light = new THREE.PointLight(0xff8a2a, 0, 6, 2); light.position.y = 0.4; g.add(light)
    const smoke = []
    const sm = new THREE.MeshBasicMaterial({ color: 0x4a4540, transparent: true, opacity: 0.22, depthWrite: false })
    for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), sm); s.renderOrder = 9; g.add(s); smoke.push(s) }
    const h = { object: g, size, _s: 0, out() { h.size = 0 },
      tick: (dt, t) => {
        h._s += (h.size - h._s) * Math.min(1, dt * 3)
        const s = h._s
        g.visible = s > 0.02
        tongues.forEach((c, i) => { const k = 0.75 + 0.35 * Math.sin(t * (9 + i * 1.7) + i); c.scale.set(s, s * k, s); c.rotation.z = 0.14 * Math.sin(t * 5 + i * 2) })
        smoke.forEach((m, i) => { const u = (t * 0.35 + i / 6) % 1; m.position.set(Math.sin(i * 1.9 + u * 3) * 0.15 * s, (0.5 + u * 2.4) * s, Math.cos(i * 2.3) * 0.12 * s); m.scale.setScalar((0.5 + u * 1.6) * s); m.visible = s > 0.05 })
        light.intensity = s * (5 + Math.sin(t * 17) * 1.2)
      } }
    this._fx.push(h)
    return h
  }
  spray(at) {
    const g = new THREE.Group(); g.position.set(at[0], at[1], at[2]); this._g().add(g)
    const mat = new THREE.MeshBasicMaterial({ color: 0xdff3fb, transparent: true, opacity: 0.85, depthWrite: false })
    const drops = []
    for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), mat); d.renderOrder = 8; g.add(d); drops.push(d) }
    const h = { object: g, tick: (dt, t) => drops.forEach((d, i) => { const u = (t * 1.6 + i / 14) % 1, a = i * 2.39; d.position.set(Math.sin(a) * u * 0.45, u * 1.1 - u * u * 0.9, Math.cos(a) * u * 0.45); d.scale.setScalar(1.4 - u) }), remove: () => { g.removeFromParent(); this._fx.splice(this._fx.indexOf(h), 1) } }
    this._fx.push(h)
    return h
  }
  water(level) {
    if (!this._water) {
      this._water = mesh(this._g(), this._plan(1), new THREE.MeshStandardMaterial({ color: 0x2f86ce, roughness: 0.15, transparent: true, opacity: 0.6, depthWrite: false }), 0, 0.08, 0)
      this._water.castShadow = false; this._water.renderOrder = 6
    }
    this._water.visible = level > 0.005
    this._water.scale.y = Math.max(0.001, level) * 1.05
  }
  reset() {
    for (const [o, m, c] of this._ghosted) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => x.dispose()); o.material = m; o.castShadow = c; o.renderOrder = 0 }
    this._ghosted = []; this._fx.length = 0; this._items.clear(); this._water = null
    if (this.group) {
      this.group.traverse((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()) })
      this.group.removeFromParent(); this.group = null
    }
  }
}
export function install(world) { world.interior = new Interior(world) }
