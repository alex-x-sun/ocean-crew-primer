// Things on the water, for the game. Each factory takes one options object and returns
//   { group, radius, update?(dt, t, game), dispose?(), solid?, wind?, speed?, heading?, kind }
// radius (m) is the collision circle; 0 = nothing to hit. A thing that sails itself (ferry, ship, fishing boat,
// squall, rival) sets its own `heading` and `speed` every frame for the game to move it (see docs/game.md); give it
// a `path: [{x,z}…]` and it follows it, turning round at the ends (`loop: true` joins the ends instead).
// Drawn in the primer's clean flat style; a handful of meshes each, materials shared.
import * as THREE from 'three'

const D2R = Math.PI / 180
const mats = new Map()
const M = (color, o = {}) => {
  const k = color + JSON.stringify(o)
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, flatShading: true, ...o }))
  return mats.get(k)
}
const B = (color, o = {}) => {
  const k = 'b' + color + JSON.stringify(o)
  if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color, ...o }))
  return mats.get(k)
}
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m }
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const sea = (game, g, t) => game?.world?.env?.seaHeight?.(g.position.x, g.position.z, t) ?? 0
const done = (group) => () => { group.traverse((o) => { if (o.geometry) o.geometry.dispose() }); group.removeFromParent() } // materials are shared: kept
/** One draw call for the still parts: the plain-painted meshes directly under `parent` become one mesh with vertex colours
 *  (same paint, same flat shading). Anything see-through, glowing, instanced or with children of its own is left alone. */
const fused = new Map()
const _fv = new THREE.Vector3()
function fuse(parent) {
  const buckets = new Map()
  for (const o of parent.children) {
    const m = o.material
    if (!o.isMesh || o.isInstancedMesh || o.children.length || !m?.isMeshStandardMaterial || m.map || !m.flatShading) continue
    const own = m.transparent || m.emissiveIntensity !== 1 || m.emissive.getHex() !== 0 // glass, lamps: merge only with the very same material
    const k = own ? 'm' + m.uuid : `${m.roughness}|${m.metalness}|${m.side}|${o.castShadow}`
    if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(o)
  }
  for (const [k, list] of buckets) {
    if (list.length < 2) continue
    const pos = [], col = []
    for (const o of list) {
      o.updateMatrix()
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position, c = o.material.color
      for (let i = 0; i < P.count; i++) { _fv.fromBufferAttribute(P, i).applyMatrix4(o.matrix); pos.push(_fv.x, _fv.y, _fv.z); col.push(c.r, c.g, c.b) }
      if (g !== o.geometry) g.dispose()
      o.geometry.dispose(); parent.remove(o)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals()
    const first = list[0].material
    if (k[0] !== 'm' && !fused.has(k)) fused.set(k, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: first.roughness, metalness: first.metalness, side: first.side }))
    const m = new THREE.Mesh(g, k[0] === 'm' ? first : fused.get(k)); m.castShadow = list[0].castShadow
    parent.add(m)
  }
  return parent
}
const angDiff = (a, b) => ((a - b + 540) % 360) - 180

// A floating thing rides the waves and rocks a little.
function floater(group, { lift = 0, roll = 0.08, rate = 1.1, seed = 0 } = {}) {
  return (dt, t, game) => {
    group.position.y = sea(game, group, t) + lift
    group.rotation.z = Math.sin(t * rate + seed) * roll
    group.rotation.x = Math.cos(t * rate * 0.83 + seed * 1.7) * roll * 0.8
  }
}
// Follow a path by setting heading/speed (the game moves the thing). Call from update.
function follow(thing, dt, h) {
  const p = thing.path; if (!p || p.length < 2) return
  const g = h || thing.group.position
  let i = thing._wp ?? 1, dir = thing._dir ?? 1
  const w = p[i], dx = w.x - g.x, dz = w.z - g.z
  if (dx * dx + dz * dz < (thing.radius + 25) ** 2) {
    if (thing.loop) i = (i + 1) % p.length
    else { if (i + dir < 0 || i + dir >= p.length) dir = -dir; i += dir }
    thing._wp = i; thing._dir = dir
  }
  const want = (Math.atan2(dx, -dz) / D2R + 360) % 360
  const cur = h ? h.heading : thing.heading ?? want
  const turn = Math.max(-1, Math.min(1, angDiff(want, cur) / 20)) * (thing.turnRate ?? 6) * dt
  thing.heading = (cur + turn + 360) % 360
  if (h) h.heading = thing.heading
  else thing.group.rotation.y = -thing.heading * D2R
}

// ---- marks ---------------------------------------------------------------------------------------------------
const COLOURS = { red: 0xc9342c, green: 0x2f8f57, yellow: 0xf2c230, orange: 0xe8742c, black: 0x23262b, white: 0xf4efe2 }
/** A navigation or racing mark.
 *  shape: 'can' (port, red) | 'cone' (starboard, green) | 'pillar' | 'sphere' (fairway) | 'inflatable' (racing) | 'post' (gate) | 'north' 'south' 'east' 'west' (cardinals)
 *  colour: a name from COLOURS or a hex; lit: true gives it a lamp that flashes (dusk passages) */
export function mark({ shape = 'pillar', colour, lit = false, flash = 2.5, seed = 0, flag = false } = {}) {
  const group = new THREE.Group(); const body = new THREE.Group(); group.add(body)
  const col = (c) => (typeof c === 'string' ? COLOURS[c] ?? 0xf2c230 : c)
  let radius = 1.6, top = 3
  const card = { north: ['black', 'yellow'], south: ['yellow', 'black'], east: ['black', 'yellow', 'black'], west: ['yellow', 'black', 'yellow'] }[shape]
  if (shape === 'inflatable') {
    const c = col(colour ?? 'orange')
    body.add(mesh(new THREE.CylinderGeometry(1.0, 1.25, 2.6, 10), M(c, { roughness: 0.5 }), 0, 1.2, 0)); body.add(mesh(new THREE.ConeGeometry(1.0, 1.0, 10), M(c, { roughness: 0.5 }), 0, 3.0, 0))
    radius = 1.6; top = 3.6
  } else if (shape === 'post') {
    const c = col(colour ?? 'orange')
    body.add(mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.2, 8), M(c), 0, 0.3, 0)); body.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 5), M(0x2b2f36), 0, 2.6, 0))
    const fl = mesh(new THREE.PlaneGeometry(1.5, 0.9), M(c, { side: THREE.DoubleSide }), 0.78, 4.3, 0); body.add(fl)
    radius = 1.0; top = 4.9
  } else if (shape === 'sphere') { // safe water: red and white
    body.add(mesh(new THREE.SphereGeometry(1.5, 12, 8, 0, Math.PI), M(0xc9342c), 0, 1.1, 0)); const w = mesh(new THREE.SphereGeometry(1.5, 12, 8, 0, Math.PI), M(0xf4efe2), 0, 1.1, 0); w.rotation.y = Math.PI; body.add(w)
    body.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), M(0x2b2f36), 0, 3.4, 0)); body.add(mesh(new THREE.SphereGeometry(0.35, 8, 6), M(0xc9342c), 0, 4.6, 0))
    radius = 1.8; top = 4.9
  } else {
    const main = card ? card : [colour ?? (shape === 'can' ? 'red' : shape === 'cone' ? 'green' : 'yellow')]
    const hgt = 3.4, each = hgt / main.length
    main.forEach((c, i) => body.add(mesh(new THREE.CylinderGeometry(0.75 - 0.12 * ((i + 1) / main.length), 0.9 - 0.12 * (i / main.length), each, 10), M(col(c)), 0, hgt - each * (i + 0.5) + 0.2, 0)))
    body.add(mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.7, 12), M(0x3a3f47), 0, 0.15, 0)) // float collar
    body.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 5), M(0x2b2f36), 0, 4.3, 0))
    const tm = M(card ? 0x23262b : col(main[0]))
    if (shape === 'can') body.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.8, 8), tm, 0, 5.2, 0))
    else if (shape === 'cone') body.add(mesh(new THREE.ConeGeometry(0.55, 0.9, 8), tm, 0, 5.2, 0))
    else if (card) { // two cones: N both up, S both down, E base to base, W point to point
      const up = { north: [1, 1], south: [-1, -1], east: [-1, 1], west: [1, -1] }[shape]
      up.forEach((u, i) => { const c = mesh(new THREE.ConeGeometry(0.5, 0.8, 8), tm, 0, 5.0 + i * 0.95, 0); if (u < 0) c.rotation.x = Math.PI; body.add(c) })
    } else if (flag) body.add(mesh(new THREE.PlaneGeometry(1.3, 0.8), M(col(main[0]), { side: THREE.DoubleSide }), 0.7, 5, 0))
    radius = 1.7; top = card ? 6.4 : 5.6
  }
  fuse(body)
  let lamp = null
  if (lit) {
    const lc = shape === 'can' ? 0xff4a3c : shape === 'cone' ? 0x4cff8a : 0xfff2c4
    lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), B(lc, { transparent: true })); lamp.position.y = top + 0.2; body.add(lamp)
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ color: lc, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })); lamp.add(glow); lamp.userData.glow = glow
  }
  const bob = floater(body, { roll: 0.09, rate: 1.2, seed })
  return {
    kind: 'mark', group, radius, top,
    update(dt, t, game) { body.position.x = group.position.x; body.position.z = group.position.z; bob(dt, t, game); body.position.x = 0; body.position.z = 0; if (lamp) { const on = (t % flash) < 0.5; lamp.visible = on } },
    dispose() { if (lamp) lamp.userData.glow.material.dispose(); done(group)() },
  }
}

// ---- flotsam -------------------------------------------------------------------------------------------------
export function crate({ seed = 0, size = 1.1 } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body)
  body.add(mesh(new THREE.BoxGeometry(size, size * 0.8, size), M(0xb98b55), 0, 0.1, 0))
  body.add(mesh(new THREE.BoxGeometry(size * 1.04, size * 0.12, size * 1.04), M(0x8a6238), 0, 0.3, 0))
  body.add(mesh(new THREE.BoxGeometry(size * 1.04, size * 0.12, size * 1.04), M(0x8a6238), 0, -0.12, 0))
  fuse(body); body.rotation.y = seed * 2.3
  const bob = floater(group, { lift: 0.05, roll: 0.16, rate: 1.5, seed })
  return { kind: 'crate', group, radius: 0, pick: 9, update: bob, dispose: done(group) } // radius 0: you sail over it to pick it up (within `pick` m)
}
export function barrel({ seed = 0 } = {}) {
  const group = new THREE.Group()
  const b = mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 10), M(0x9a5b36)); b.rotation.z = Math.PI / 2; group.add(b)
  for (const x of [-0.35, 0.35]) { const h = mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 10), M(0x3a3f47), x, 0, 0); h.rotation.z = Math.PI / 2; group.add(h) }
  fuse(group)
  const bob = floater(group, { lift: 0.1, roll: 0.3, rate: 1.3, seed })
  return { kind: 'barrel', group, radius: 0, pick: 9, update: bob, dispose: done(group) }
}
/** A message in a bottle: `text` is the one line of sea lore inside. */
export function bottle({ seed = 0, text = '' } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body)
  body.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.55, 8), M(0x5fae8a, { transparent: true, opacity: 0.8, roughness: 0.2 }), 0, 0, 0))
  body.add(mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.25, 8), M(0x5fae8a, { transparent: true, opacity: 0.8, roughness: 0.2 }), 0, 0.38, 0))
  body.add(mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 6), M(0xb98b55), 0, 0.54, 0))
  fuse(body); body.rotation.z = 0.9; body.scale.setScalar(1.6)
  // a glint you can spot from a distance
  const glint = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.9, depthWrite: false })); glint.position.y = 1.6; group.add(glint)
  const bob = floater(group, { lift: 0.05, roll: 0.25, rate: 1.7, seed })
  return { kind: 'bottle', group, radius: 0, pick: 8, text, update(dt, t, game) { bob(dt, t, game); const cam = game?.world?.camera?.position; if (cam) body.visible = Math.abs(cam.x - group.position.x) + Math.abs(cam.z - group.position.z) < 400; glint.rotation.y = t * 2; glint.scale.setScalar(0.8 + 0.35 * Math.sin(t * 3 + seed)) }, dispose() { glint.material.dispose(); done(group)() } }
}

// ---- hard things ---------------------------------------------------------------------------------------------
/** A rock awash, with a collar of white water. r: radius (m). */
export function rock({ r = 5, seed = 0 } = {}) {
  const group = new THREE.Group()
  const s = mesh(new THREE.DodecahedronGeometry(r, 0), M(seed % 2 ? 0x5f5d5b : 0x4d4f52), 0, -r * 0.45, 0); s.scale.y = 0.55; s.rotation.y = seed; group.add(s)
  const foam = new THREE.Mesh(new THREE.RingGeometry(r * 0.75, r * 1.45, 18), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); foam.rotation.x = -Math.PI / 2; foam.position.y = 0.06; group.add(foam)
  return { kind: 'rock', group, radius: r * 0.9, update(dt, t, game) { foam.position.y = sea(game, group, t) + 0.05; const k = 1 + 0.08 * Math.sin(t * 1.4 + seed); foam.scale.set(k, k, 1); foam.material.opacity = 0.35 + 0.2 * Math.sin(t * 1.4 + seed + 1) }, dispose() { foam.material.dispose(); done(group)() } }
}
/** The wreck on the reef: a hull on her side, ribs showing, one mast standing. A landmark, and a warning. */
export function wreck() {
  const group = new THREE.Group()
  const hull = mesh(new THREE.CapsuleGeometry(3.2, 16, 3, 8), M(0x5a4a3c), 0, -0.6, 0); hull.rotation.set(Math.PI / 2, 0, 0.9); hull.scale.z = 0.55; group.add(hull)
  for (let i = -3; i <= 3; i++) { const rib = mesh(new THREE.TorusGeometry(2.6, 0.14, 4, 8, Math.PI), M(0x3e342b), 0.8, 0.2, i * 2.2); rib.rotation.set(0, Math.PI / 2, 0.55); group.add(rib) }
  const mast = mesh(new THREE.CylinderGeometry(0.16, 0.24, 13, 6), M(0x4a3f34), 1.5, 5, -2); mast.rotation.z = -0.5; group.add(mast)
  const yard = mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 5), M(0x4a3f34), 3.6, 8.6, -2); yard.rotation.set(Math.PI / 2, 0, 0.3); group.add(yard)
  fuse(group)
  return { kind: 'wreck', group, radius: 11, floats: false, update() {}, dispose: done(group) }
}
/** A lighthouse, for the map or a quest to stand on a rock. Its beam turns; at dusk it is what you steer by. */
export function lighthouse({ height = 26, period = 8, colour = 0xfff2c4 } = {}) {
  const group = new THREE.Group()
  const bands = 5, h = height / bands
  for (let i = 0; i < bands; i++) { const r0 = 3.4 - (i * 1.5) / bands, r1 = 3.4 - ((i + 1) * 1.5) / bands; group.add(mesh(new THREE.CylinderGeometry(r1, r0, h, 12), M(i % 2 ? 0xc9342c : 0xf4efe2), 0, h * (i + 0.5), 0)) }
  group.add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.4, 12), M(0x2b2f36), 0, height + 0.2, 0))
  group.add(mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 10), M(0xfff6d8, { emissive: colour, emissiveIntensity: 0.9, roughness: 0.3 }), 0, height + 1.6, 0))
  group.add(mesh(new THREE.ConeGeometry(2.0, 1.8, 10), M(0x2b2f36), 0, height + 3.7, 0))
  group.add(mesh(new THREE.BoxGeometry(9, 4.5, 6), M(0xf4efe2), -7, 2.2, 0)); const rf = mesh(new THREE.ConeGeometry(6.4, 2.6, 4), M(0xb5533c), -7, 5.7, 0); rf.rotation.y = Math.PI / 4; rf.scale.z = 0.7; group.add(rf) // keeper's house
  fuse(group)
  const beam = new THREE.Group(); beam.position.y = height + 1.6; group.add(beam)
  const bm = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(7, 140, 10, 1, true), bm); c.rotation.z = s * Math.PI / 2; c.position.x = -s * 70; beam.add(c) }
  return { kind: 'lighthouse', group, radius: 0, solid: false, floats: false, fixedRotation: true, beam, update(dt, t, game) { beam.rotation.y = (t / period) * Math.PI * 2; bm.opacity = game?.world?.env?.time === 'dusk' || game?.world?.env?.time === 'night' ? 0.3 : 0.07 }, dispose() { bm.dispose(); done(group)() } }
}
/** A short pier on piles, length along −Z from the origin. */
export function pier({ length = 30, width = 4 } = {}) {
  const group = new THREE.Group()
  group.add(mesh(new THREE.BoxGeometry(width, 0.4, length), M(0xb48a5a), 0, 1.5, -length / 2))
  for (let s = 0; s <= length; s += 7) for (const x of [-1, 1]) group.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 6, 6), M(0x6b5138), x * width * 0.42, -1, -s))
  fuse(group)
  return { kind: 'pier', group, radius: 0, solid: false, floats: false, update() {}, dispose: done(group) }
}
/** A cluster of cottages (the map already has its own towns; this is for quests that want one more). */
export function village({ n = 6, spread = 30, seed = 1 } = {}) {
  const group = new THREE.Group()
  for (let i = 0; i < n; i++) {
    const x = (hash(seed, i) - 0.5) * spread * 2, z = (hash(i, seed) - 0.5) * spread, w = 7 + hash(i, 5) * 4, ht = 4.5 + hash(i, 7) * 3
    group.add(mesh(new THREE.BoxGeometry(w, ht, 7), M([0xf3ead8, 0xe8d9bd, 0xf7f3ea][i % 3]), x, ht / 2, z))
    const r = mesh(new THREE.ConeGeometry(w * 0.72, 3, 4), M([0xb5533c, 0x6c7b8b][i % 2]), x, ht + 1.5, z); r.rotation.y = Math.PI / 4; group.add(r)
  }
  fuse(group)
  return { kind: 'village', group, radius: 0, solid: false, floats: false, update() {}, dispose: done(group) }
}

// ---- vessels -------------------------------------------------------------------------------------------------
function wash(len, beam) { // a V of white water astern, drawn flat on the sea
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -len * 0.5, -beam * 0.6, 0, len * 0.6, beam * 0.6, 0, len * 0.6, -beam * 0.6, 0, len * 0.6, -beam * 2.2, 0, len * 2.4, beam * 2.2, 0, len * 2.4, -beam * 0.6, 0, len * 0.6, beam * 2.2, 0, len * 2.4, beam * 0.6, 0, len * 0.6], 3))
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }))
  m.position.y = 0.12; m.renderOrder = 2
  return m
}
function hullShape(len, beam, depth, colour, sheer = 0.25) { // bow towards −Z
  const s = new THREE.Shape()
  s.moveTo(0, -len / 2); s.quadraticCurveTo(beam / 2, -len * 0.28, beam / 2, 0); s.lineTo(beam * 0.46, len / 2); s.lineTo(-beam * 0.46, len / 2); s.lineTo(-beam / 2, 0); s.quadraticCurveTo(-beam / 2, -len * 0.28, 0, -len / 2)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }); g.rotateX(Math.PI / 2); g.translate(0, depth * (1 - sheer), 0) // shape y → world z
  return mesh(g, M(colour))
}
function vessel(group, thing, { lenWash, beam }) {
  const w = wash(lenWash, beam); group.add(w)
  return (dt, t, game, h) => {
    follow(thing, dt, h); if (h) thing.speed = h.speed
    group.position.y = sea(game, group, t) * 0.25
    group.rotation.z = Math.sin(t * 0.6 + lenWash) * 0.012
    w.material.opacity = Math.min(0.32, (thing.speed || 0) * 0.03); w.scale.z = 0.6 + (thing.speed || 0) * 0.05
  }
}
/** The island ferry: white, slab-sided, busy. Runs her `path` to and fro at `speed` knots. Sound signal: one long blast when you are close ahead of her. */
export function ferry({ path, speed = 11, loop = false, name = 'Holm Ferry' } = {}) {
  const group = new THREE.Group()
  group.add(hullShape(46, 12, 4.5, 0x1f3552)); group.add(mesh(new THREE.BoxGeometry(11.6, 0.5, 44), M(0xf4efe2), 0, 3.6, 1))
  group.add(mesh(new THREE.BoxGeometry(10, 3.2, 26), M(0xf4efe2), 0, 5.4, 3)); group.add(mesh(new THREE.BoxGeometry(10.2, 0.9, 26.2), M(0x2a5c8a), 0, 5.6, 3))
  group.add(mesh(new THREE.BoxGeometry(8, 2.6, 7), M(0xf4efe2), 0, 8.3, -6)); group.add(mesh(new THREE.BoxGeometry(8.2, 0.8, 7.2), M(0x23262b), 0, 8.6, -6))
  group.add(mesh(new THREE.CylinderGeometry(1.3, 1.6, 4, 8), M(0xc9342c), 0, 9.6, 6)); group.add(mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.8, 8), M(0x23262b), 0, 11.6, 6))
  fuse(group)
  const thing = { kind: 'ferry', name, group, radius: 22, hull: { len: 46, beam: 12 }, path, loop, speed, turnRate: 5, power: true }
  thing.update = vessel(group, thing, { lenWash: 46, beam: 12 }); thing.dispose = done(group)
  return thing
}
/** A cargo ship in the lane: big, fast for her size, and she will not (cannot) get out of your way. */
export function ship({ path, speed = 14, loop = false, hull = 0x8a2f2a, name = 'cargo ship' } = {}) {
  const group = new THREE.Group()
  group.add(hullShape(150, 24, 12, hull, 0.4)); group.add(mesh(new THREE.BoxGeometry(23.6, 0.6, 146), M(0x6e6a64), 0, 7.3, 1))
  const cols = [0x2a5c8a, 0xd9a23a, 0x9a3b34, 0x3f7f5a, 0xb9b3a6]
  for (let r = 0; r < 7; r++) for (let c = 0; c < 3; c++) { const hgt = 5 + ((r * 3 + c * 5) % 3) * 2.6; group.add(mesh(new THREE.BoxGeometry(6.6, hgt, 13), M(cols[(r + c * 2) % cols.length]), (c - 1) * 7.2, 7.6 + hgt / 2, -56 + r * 14.5)) }
  group.add(mesh(new THREE.BoxGeometry(20, 16, 12), M(0xf4efe2), 0, 15.5, 58)); group.add(mesh(new THREE.BoxGeometry(22, 2.4, 8), M(0x23262b), 0, 22, 56))
  group.add(mesh(new THREE.CylinderGeometry(2.2, 2.6, 7, 8), M(0x23262b), 0, 26, 62))
  fuse(group)
  const thing = { kind: 'ship', name, group, radius: 62, hull: { len: 150, beam: 24 }, path, loop, speed, turnRate: 1.5, power: true }
  thing.update = vessel(group, thing, { lenWash: 150, beam: 24 }); thing.dispose = done(group)
  return thing
}
/** A fishing boat hauling a net: a line of floats trails astern (`thing.net` = how far, m). Keep clear of her stern. */
export function fishingBoat({ path, speed = 3.5, loop = true, net = 90, hull = 0x2f6f8f } = {}) {
  const group = new THREE.Group()
  group.add(hullShape(14, 4.6, 2.6, hull)); group.add(mesh(new THREE.BoxGeometry(4.3, 0.25, 13.4), M(0xcbb893), 0, 2.0, 0.2))
  group.add(mesh(new THREE.BoxGeometry(3, 2.4, 3.2), M(0xf4efe2), 0, 3.3, -2.5)); group.add(mesh(new THREE.BoxGeometry(3.3, 0.3, 3.6), M(0xc9342c), 0, 4.6, -2.5))
  group.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 6, 5), M(0x3a3f47), 0, 5.4, 1.5)); const gantry = mesh(new THREE.BoxGeometry(3.6, 0.2, 0.2), M(0x3a3f47), 0, 4.6, 5.5); group.add(gantry)
  for (const x of [-1.7, 1.7]) group.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 5), M(0x3a3f47), x, 3.3, 5.5))
  // two cones point to point: "fishing" by day
  const c1 = mesh(new THREE.ConeGeometry(0.4, 0.6, 6), M(0x23262b), 0, 8.2, 1.5), c2 = mesh(new THREE.ConeGeometry(0.4, 0.6, 6), M(0x23262b), 0, 7.6, 1.5); c1.rotation.x = Math.PI; group.add(c1, c2)
  const floats = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 6, 5), M(0xe8742c), Math.max(1, Math.floor(net / 6)))
  const m4 = new THREE.Matrix4()
  for (let i = 0; i < floats.count; i++) { m4.makeTranslation(Math.sin(i * 0.7) * 0.8, 0.1, 9 + i * 6); floats.setMatrixAt(i, m4) }
  group.add(floats)
  fuse(group)
  const thing = { kind: 'fishing', name: 'fishing boat', group, radius: 7, path, loop, speed, turnRate: 4, power: true, net }
  /** Is the point (x,z) over her net? (a strip `net` m long, 8 m wide, straight astern) */
  thing.overNet = (x, z) => { const h = (thing.heading || 0) * D2R, dx = x - group.position.x, dz = z - group.position.z; const along = -(dx * Math.sin(h) - dz * Math.cos(h)), across = dx * Math.cos(h) + dz * Math.sin(h); return along > 8 && along < 9 + net && Math.abs(across) < 4.5 }
  thing.update = vessel(group, thing, { lenWash: 14, beam: 4.6 }); thing.dispose = done(group)
  return thing
}
/** A rival yacht for the races: a simple sloop whose sails set to the side the game tells her (`thing.tack` = 'port' | 'starboard', `thing.heel` in degrees).
 *  The race runtime sails her (sets heading/speed/tack); on her own she follows `path` like any other vessel. */
export function rival({ hull = 0x1c2f4f, sail = 0xf4efe2, stripe = 0xc9342c, name = 'rival', path, speed = 0 } = {}) {
  const group = new THREE.Group(), lean = new THREE.Group(); group.add(lean)
  lean.add(hullShape(11.5, 3.5, 1.7, hull)); lean.add(mesh(new THREE.BoxGeometry(3.2, 0.14, 11), M(0xe9e2d0), 0, 1.3, 0.2)); lean.add(mesh(new THREE.BoxGeometry(2.1, 0.6, 3.6), M(0xf4efe2), 0, 1.65, -0.3))
  lean.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 15, 6), M(0xd8d8d8), 0, 8.8, -1.2))
  fuse(lean)
  const rig = new THREE.Group(); rig.position.set(0, 0, -1.2); lean.add(rig)
  const tri = (pts, colour) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return mesh(g, M(colour, { side: THREE.DoubleSide, roughness: 0.9 })) }
  const main = tri([0, 2.2, 0, 0, 16, 0, 0, 2.4, 5.2], sail); rig.add(main)
  const band = tri([0, 12.5, 0, 0, 13.6, 0, 0, 12.5 - 0.0, 1.35, 0, 13.6, 0, 0, 13.6, 0.95, 0, 12.5, 1.35], stripe); band.position.x = 0.02; main.add(band)
  const jib = tri([0, 1.6, -4.4, 0, 14, 0, 0, 1.8, 0.6], sail); jib.position.z = 0; rig.add(jib)
  const thing = { kind: 'rival', name, group, radius: 5, path, speed, turnRate: 14, tack: 'starboard', heel: 0, loop: true }
  const w = wash(11, 3.5); group.add(w)
  thing.update = (dt, t, game, h) => {
    if (thing.path) follow(thing, dt, h); if (h) { thing.speed = h.speed; thing.heading = h.heading }
    const side = thing.tack === 'port' ? 1 : -1 // wind over port → sails out to starboard (+x)
    const want = side * 0.42
    main.rotation.y += (want - main.rotation.y) * Math.min(1, dt * 4); jib.rotation.y += (want * 1.15 - jib.rotation.y) * Math.min(1, dt * 4)
    const heel = (thing.heel || Math.min(22, (thing.speed || 0) * 3)) * D2R * -side
    lean.rotation.z += (heel - lean.rotation.z) * Math.min(1, dt * 2)
    group.position.y = sea(game, group, t) * 0.6
    lean.rotation.x = Math.sin(t * 1.1 + hull) * 0.03
    w.material.opacity = Math.min(0.3, (thing.speed || 0) * 0.045)
  }
  thing.dispose = done(group)
  return thing
}

// ---- weather and wildlife ------------------------------------------------------------------------------------
/** A squall: a dark patch of wind and rain that marches across the water. Inside `r` the wind is `kn` knots (not "more": that many),
 *  from `from` degrees if given. You see it coming: dark water, a grey curtain, a hard edge. Spawn it with heading/speed, or give it a path. */
/** The chart look sets this: weather then shows as ink on the water, not as volumes in the sky. */
export const lookFlags = { chart: false }
export function squall({ r = 220, kn = 28, from, heading = 180, speed = 9, path } = {}) {
  const group = new THREE.Group()
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x0d2233, transparent: true, opacity: 0.38, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.35; shadow.renderOrder = 1; group.add(shadow)
  const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.96, r * 1.03, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.4; group.add(rim)
  const curtain = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.92, 260, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x5b6b7a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: true })); curtain.position.y = 130; curtain.visible = !lookFlags.chart; group.add(curtain)
  const cloud = new THREE.Group(); cloud.position.y = 270; cloud.visible = !lookFlags.chart; group.add(cloud)
  const cm = new THREE.MeshBasicMaterial({ color: 0x66727e, transparent: true, opacity: 0.82, fog: true, depthWrite: false })
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, d = i ? r * 0.55 : 0; const c = new THREE.Mesh(new THREE.SphereGeometry(r * (0.42 + hash(i, 3) * 0.2), 7, 5), cm); c.position.set(Math.cos(a) * d, hash(i, 5) * 30, Math.sin(a) * d); c.scale.y = 0.38; cloud.add(c) }
  // rain streaks: short lines falling inside the curtain
  const N = 260, rp = new Float32Array(N * 6)
  const seedDrop = (i) => { const a = hash(i, 1) * 6.283, d = Math.sqrt(hash(i, 2)) * r * 0.85; return [Math.cos(a) * d, hash(i, 3) * 120, Math.sin(a) * d] }
  const drops = Array.from({ length: N }, (_, i) => seedDrop(i))
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3))
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.45, depthWrite: false })); rain.frustumCulled = false; group.add(rain)
  const thing = { kind: 'squall', name: 'squall', group, radius: 0, solid: false, floats: false, wind: { r, kn, from }, heading, speed, path, turnRate: 3, loop: true }
  /** 0 outside, rising to 1 well inside: how much of the squall the point feels. */
  thing.at = (x, z) => { const d = Math.hypot(x - group.position.x, z - group.position.z); return d >= r ? 0 : Math.min(1, (r - d) / (r * 0.3)) }
  thing.update = (dt, t, game, h) => {
    if (thing.path) follow(thing, dt, h)
    group.rotation.y = 0
    for (let i = 0; i < N; i++) { const d = drops[i]; d[1] -= 46 * dt; if (d[1] < 0) d[1] = 120; rp[i * 6] = d[0]; rp[i * 6 + 1] = d[1]; rp[i * 6 + 2] = d[2]; rp[i * 6 + 3] = d[0] + 1.2; rp[i * 6 + 4] = d[1] - 5; rp[i * 6 + 5] = d[2] }
    rg.attributes.position.needsUpdate = true
    rim.material.opacity = 0.16 + 0.08 * Math.sin(t * 2)
  }
  thing.dispose = () => { [shadow, rim, curtain, rain].forEach((m) => m.material.dispose()); cm.dispose(); done(group)() }
  return thing
}
/** Gulls wheeling over something: sailors read them as "shoal here" (they are working the shallows). r: circle radius, n: birds. */
export function gulls({ n = 9, r = 26, height = 16 } = {}) {
  const group = new THREE.Group()
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1.5, 0.25, 0.2, 0, 0, -0.35, 0, 0, 0.45, 1.5, 0.25, 0.2, 0, 0, 0.45, 0, 0, -0.35], 3)); g.computeVertexNormals()
  const im = new THREE.InstancedMesh(g, M(0xf7f5ef, { side: THREE.DoubleSide }), n); im.frustumCulled = false; group.add(im)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3()
  return {
    kind: 'gulls', group, radius: 0, solid: false, floats: false,
    update(dt, t) {
      for (let i = 0; i < n; i++) {
        const a = t * (0.35 + hash(i, 1) * 0.25) * (i % 2 ? 1 : -1) + i * 2.1, rr = r * (0.5 + hash(i, 2) * 0.7)
        p.set(Math.cos(a) * rr, height + Math.sin(t * 0.7 + i) * 4 + hash(i, 4) * 8, Math.sin(a) * rr)
        e.set(0, -a + (i % 2 ? Math.PI : 0), (i % 2 ? -1 : 1) * 0.45); q.setFromEuler(e)
        const flap = 1 + 0.25 * Math.sin(t * 7 + i * 3); s.set(1.3, flap * 1.3, 1.3)
        m4.compose(p, q, s); im.setMatrixAt(i, m4)
      }
      im.instanceMatrix.needsUpdate = true
    },
    dispose: done(group),
  }
}
/** Dolphins: they come to the bow when you are going well (the game parents them near the boat; they leap in an arc along −Z). */
export function dolphin({ n = 3 } = {}) {
  const group = new THREE.Group(), fish = []
  for (let i = 0; i < n; i++) {
    const d = new THREE.Group()
    const body = mesh(new THREE.CapsuleGeometry(0.28, 1.5, 3, 8), M(0x5f7486, { roughness: 0.4 })); body.rotation.x = Math.PI / 2; d.add(body)
    const fin = mesh(new THREE.ConeGeometry(0.16, 0.45, 4), M(0x4f6272), 0, 0.36, 0.05); fin.rotation.x = -0.5; d.add(fin)
    const tail = mesh(new THREE.BoxGeometry(0.7, 0.05, 0.3), M(0x4f6272), 0, 0, 1.05); d.add(tail)
    d.userData = { ph: i * 1.9, x: (i - (n - 1) / 2) * 2.4 }
    group.add(d); fish.push(d)
  }
  return {
    kind: 'dolphin', group, radius: 0, solid: false,
    update(dt, t, game) {
      for (const d of fish) {
        const u = ((t * 0.55 + d.userData.ph) % 2.2) / 1.1 // 0..2: the first half is a leap, the second under water
        const leap = u < 1 ? Math.sin(u * Math.PI) : -0.4
        d.position.set(d.userData.x, sea(game, group, t) + leap * 1.5 - 0.35, -u * 5 + 3)
        d.rotation.x = u < 1 ? Math.cos(u * Math.PI) * 0.75 : 0
        d.visible = u < 1.05
      }
    },
    dispose: done(group),
  }
}

export const things = { mark, crate, barrel, bottle, rock, wreck, lighthouse, pier, village, ferry, ship, fishingBoat, rival, squall, gulls, dolphin }
