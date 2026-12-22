// Crew: stylised people about 1.75 m tall, in sailing jackets and lifejackets, who stand, sit, steer,
// grind, point and (in the water) wait to be picked up. Each one is a single skinned mesh (one draw call):
// the geometry is shared by all figures and a 16-texel palette texture carries the colourway.
//
//   install(world)                      → world.crew
//   const f = world.crew.add({ id, at, pose = 'stand', look, jacket = true, color = 0xd9482b, parent })
//       at:    'a_helm' (a boat anchor: the figure is then parented to the boat and heels with it) | THREE.Vector3 (world)
//       look:  degrees (0 = facing the bow / north, clockwise) | 'a_…' anchor | THREE.Vector3 to face
//       jacket: true (lifejacket worn, the default) | false | 'inflated'
//   f.to(at, { dur = 1.5, walk = true })      → Promise; walks (or slides) there, facing the way it goes
//   f.pose(name, { dur = 0.35 })              'stand' 'sit' 'helm' 'grind' 'tail' 'point' 'crouch' 'clipOn' 'swim' (= 'help') 'wave' 'fall' 'walk'
//   f.look(deg | anchor | Vector3)
//   f.point(target | null)                    world Vector3 (or an Object3D, tracked every frame); the right arm follows it
//   f.hands({ l, r } | null)                 put a hand on an anchor name / world Vector3 / Object3D (two-bone reach); also add({ hands })
//                                             'helm' finds the nearest wheel and 'grind' the nearest winch or grinder by itself
//   f.say(text, { secs = 3 })                 speech tag (world.spots.pin if there is one, else a sprite)
//   f.clip(anchorName | Vector3 | null)       tether drawn from the chest to the clip point
//   f.lifejacket(state)                       'off' | 'on' | 'belt' | 'strap' | 'inflated'   ·  f.hood(on)  ·  f.light(on)
//   f.object (THREE.Group, feet at its origin; for 'sit' the origin is the seat, for 'swim' the waterline) · f.chest(out) · f.head(out) world positions
//   f.remove()
//   world.crew.get(id) · world.crew.all · world.crew.clear() (= reset(), called by world.reset())
//   new Figure(world, opts) builds one without registering it (the lifejacket close-up does).
import * as THREE from 'three'
import { Rope, sagPath } from './rope.js'

const TAU = Math.PI * 2, HELMS = ['wheel', 'wheel_p', 'wheel_s', 'tiller']
const SKIN = 0xe9b48f
// joint angles (radians): torso, head, shoulders aL/aR, elbows eL/eR, thighs tL/tR, knees kL/kR; y = hip height
const P = (o) => ({ y: 0.9, lean: 0, torso: [0, 0, 0], head: [0, 0, 0], aL: [0.05, 0, -0.13], aR: [0.05, 0, 0.13], eL: [0.2, 0, 0], eR: [0.2, 0, 0], tL: [0, 0, -0.03], tR: [0, 0, 0.03], kL: [0, 0, 0], kR: [0, 0, 0], ...o })
const POSES = {
  stand: P({}),
  walk: P({}),
  sit: P({ y: 0.1, torso: [0.12, 0, 0], tL: [1.5, 0, -0.14], tR: [1.5, 0, 0.14], kL: [-1.45, 0, 0], kR: [-1.45, 0, 0], aL: [0.55, 0, -0.2], aR: [0.55, 0, 0.2], eL: [0.7, 0, 0], eR: [0.7, 0, 0] }),
  helm: P({ torso: [0.06, 0, 0], aL: [0.95, 0, -0.42], aR: [0.95, 0, 0.42], eL: [0.55, 0, 0], eR: [0.55, 0, 0], tL: [0.04, 0, -0.14], tR: [0.04, 0, 0.14] }),
  grind: P({ y: 0.84, torso: [0.5, 0, 0], head: [-0.3, 0, 0], aL: [0.45, 0, -0.1], aR: [0.45, 0, 0.1], eL: [0.75, 0, 0], eR: [0.75, 0, 0], tL: [0.35, 0, -0.2], tR: [0.1, 0, 0.2], kL: [-0.5, 0, 0], kR: [-0.25, 0, 0] }),
  tail: P({ torso: [0.18, 0, 0], aL: [1.05, 0, -0.1], aR: [0.7, 0, 0.1], eL: [0.5, 0, 0], eR: [1.2, 0, 0], tL: [0.2, 0, -0.16], tR: [-0.1, 0, 0.16], kL: [-0.25, 0, 0], kR: [-0.1, 0, 0] }),
  point: P({ aL: [0.1, 0, -0.16] }),
  crouch: P({ y: 0.36, torso: [0.55, 0, 0], head: [-0.35, 0, 0], tL: [1.75, 0, -0.2], tR: [1.75, 0, 0.2], kL: [-2.3, 0, 0], kR: [-2.3, 0, 0], aL: [0.9, 0, -0.2], aR: [0.9, 0, 0.2], eL: [0.4, 0, 0], eR: [0.4, 0, 0] }),
  clipOn: P({ y: 0.37, torso: [0.6, 0, 0.1], head: [-0.2, 0, 0], tL: [1.7, 0, -0.2], tR: [1.7, 0, 0.2], kL: [-2.25, 0, 0], kR: [-2.25, 0, 0], aL: [0.5, 0, -0.25], aR: [0.75, 0, 0.5], eL: [0.9, 0, 0], eR: [0.15, 0, 0] }),
  // HELP: heat escape lessening position, floating upright with the waterline at the collar bones
  swim: P({ y: -0.36, torso: [-0.22, 0, 0], head: [0.1, 0, 0], tL: [1.85, 0, -0.05], tR: [1.85, 0, 0.05], kL: [-2.1, 0, 0], kR: [-2.1, 0, 0], aL: [0.3, 0, 0.25], aR: [0.3, 0, -0.25], eL: [2.1, 0.6, 0], eR: [2.1, -0.6, 0] }),
  wave: P({ aL: [0, 0, -2.7], eL: [0.4, 0, 0] }),
  fall: P({ lean: 1.2, torso: [-0.3, 0, 0.2], aL: [0.3, 0, -2.2], aR: [-0.4, 0, 2.0], tL: [0.7, 0, -0.3], tR: [-0.3, 0, 0.3], kL: [-0.8, 0, 0], kR: [-0.4, 0, 0] }),
}
POSES.help = POSES.swim
const JOINTS = ['torso', 'head', 'aL', 'aR', 'eL', 'eR', 'tL', 'tR', 'kL', 'kR']

function bubbleSprite(text) {
  const c = document.createElement('canvas'), g = c.getContext('2d')
  g.font = '700 30px "JetBrains Mono", ui-monospace, monospace'
  const w = Math.ceil(g.measureText(text).width) + 44
  c.width = w; c.height = 76
  g.font = '700 30px "JetBrains Mono", ui-monospace, monospace'
  g.fillStyle = '#fbf6ee'; g.strokeStyle = '#1d1b18'; g.lineWidth = 4
  g.beginPath(); g.roundRect(3, 3, w - 6, 52, 14); g.fill(); g.stroke()
  g.beginPath(); g.moveTo(w / 2 - 10, 54); g.lineTo(w / 2, 72); g.lineTo(w / 2 + 10, 54); g.fillStyle = '#fbf6ee'; g.fill(); g.stroke()
  g.fillRect(w / 2 - 8, 50, 16, 6)
  g.fillStyle = '#1d1b18'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 30)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }))
  s.scale.set((w / 76) * 0.34, 0.34, 1); s.renderOrder = 50
  return s
}

// ---- one body, one draw call --------------------------------------------------------------------
// The whole person (and the lifejacket) is a single skinned mesh built here in code, in its bind pose:
// standing, arms hanging, facing -Z, feet at the origin. Colours come from a 16-texel palette texture, so
// every figure shares the geometry and only the tiny palette differs. Lifejacket states are bone scales.
const BONES = ['hips', 'torso', 'head', 'aL', 'eL', 'aR', 'eR', 'tL', 'kL', 'tR', 'kR', 'lj', 'flat', 'full', 'belt', 'strap']
const B = Object.fromEntries(BONES.map((n, i) => [n, i]))
const HIP = 0.9, TOR = 0.94, HEAD = 1.54, SH = 1.39, SHX = 0.2, UPPER = 0.29, FORE = 0.34 /* elbow to the grip of the hand */
// palette slots
const C = { jacket: 0, trousers: 1, skin: 2, boot: 3, hat: 4, yoke: 5, red: 6, yellow: 7, web: 8, metal: 9, orange: 10, tape: 11, sole: 12, lip: 13, hair: 14 }

class Build {
  constructor() { this.pos = []; this.uv = []; this.si = []; this.sw = []; this.idx = [] }
  vert(x, y, z, col, b) {
    this.pos.push(x, y, z); this.uv.push((col + 0.5) / 16, 0.5)
    const w = b.length > 2 ? b[2] : 0
    this.si.push(b[0], b.length > 1 ? b[1] : b[0], 0, 0); this.sw.push(1 - w, w, 0, 0)
    return this.pos.length / 3 - 1
  }
  tri(a, b, c, flip) { if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c) }
  /** rings: [{ p:[x,y,z], rx, rz, c, b:[bone] | [boneA, boneB, weightOfB] }]; the ring lies across `axis`. */
  tube(rings, { n = 14, axis = 'y', caps = [true, true] } = {}) {
    const P = this.pos, start = []
    for (const r of rings) {
      start.push(P.length / 3)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, u = Math.cos(a) * r.rx, v = Math.sin(a) * r.rz
        if (axis === 'y') this.vert(r.p[0] + u, r.p[1], r.p[2] + v, r.c, r.b); else this.vert(r.p[0] + u, r.p[1] + v, r.p[2], r.c, r.b)
      }
    }
    // which way round faces outwards: sum, over every quad, its normal against the direction away from its ring's centre
    let out = 0
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i += 2) {
      const A = start[k] + i, A1 = start[k] + ((i + 1) % n), Bq = start[k + 1] + i, c0 = rings[k].p
      const ax = P[A * 3], ay = P[A * 3 + 1], az = P[A * 3 + 2]
      const e1x = P[A1 * 3] - ax, e1y = P[A1 * 3 + 1] - ay, e1z = P[A1 * 3 + 2] - az, e2x = P[Bq * 3] - ax, e2y = P[Bq * 3 + 1] - ay, e2z = P[Bq * 3 + 2] - az
      out += (e1y * e2z - e1z * e2y) * (ax - c0[0]) + (e1z * e2x - e1x * e2z) * (ay - c0[1]) + (e1x * e2y - e1y * e2x) * (az - c0[2])
    }
    const flip = out < 0
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
      const a = start[k] + i, b = start[k] + ((i + 1) % n), c = start[k + 1] + i, d = start[k + 1] + ((i + 1) % n)
      this.tri(a, b, c, flip); this.tri(b, d, c, flip)
    }
    const cap = (k, fl) => { const r = rings[k], m = this.vert(r.p[0], r.p[1], r.p[2], r.c, r.b); for (let i = 0; i < n; i++) this.tri(m, start[k] + ((i + 1) % n), start[k] + i, fl) }
    if (caps[0]) cap(0, flip); if (caps[1]) cap(rings.length - 1, !flip)
  }
  /** Append any geometry, rigid on one bone. */
  add(geo, col, bone, m) {
    if (m) geo.applyMatrix4(m)
    const g = geo.index ? geo : geo.toNonIndexed(), p = g.attributes.position, base = this.pos.length / 3
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), col, [bone])
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i)
    geo.dispose()
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4))
    g.setIndex(this.idx); g.computeVertexNormals()
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.6, -1), new THREE.Vector3(1, 2.2, 1))
    return g
  }
}
const mx = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))

let GEO = null
function bodyGeometry() {
  if (GEO) return GEO
  const g = new Build(), R = (x, y, z, rx, rz, c, b) => ({ p: [x, y, z], rx, rz, c, b })
  // legs: salopettes into sea boots
  const L = (x, y, z, rx, rz, c, b) => R(x, y, z, rx * 1.12, rz * 1.12, c, b)
  for (const [s, T, K] of [[-1, B.tL, B.kL], [1, B.tR, B.kR]]) {
    const x = s * 0.092, y = 0.88
    g.tube([
      L(x * 0.9, y + 0.05, 0, 0.07, 0.08, C.trousers, [B.hips]), L(x, y - 0.04, 0, 0.078, 0.09, C.trousers, [B.hips, T, 0.6]), L(x, y - 0.14, 0, 0.084, 0.09, C.trousers, [T]),
      L(x, y - 0.28, 0, 0.073, 0.078, C.trousers, [T]), L(x, y - 0.37, 0.004, 0.064, 0.068, C.trousers, [T, K, 0.25]), L(x, y - 0.42, 0.006, 0.061, 0.066, C.trousers, [T, K, 0.5]),
      L(x, y - 0.47, 0.006, 0.058, 0.064, C.trousers, [T, K, 0.8]), L(x, y - 0.58, 0.012, 0.058, 0.066, C.trousers, [K]), L(x, y - 0.68, 0.008, 0.054, 0.058, C.trousers, [K]),
      L(x, y - 0.69, 0.008, 0.059, 0.062, C.boot, [K]), L(x, y - 0.76, 0.006, 0.05, 0.054, C.boot, [K]), L(x, y - 0.82, 0.004, 0.046, 0.052, C.boot, [K]), L(x, y - 0.855, 0.004, 0.044, 0.05, C.boot, [K]),
    ], { caps: [true, true] })
    // the foot, toe forward (-Z)
    const fy = y - 0.845
    g.tube([
      R(x, fy + 0.004, 0.062, 0.03, 0.026, C.boot, [K]), R(x, fy, 0.035, 0.044, 0.04, C.boot, [K]), R(x, fy - 0.002, -0.03, 0.047, 0.042, C.boot, [K]),
      R(x, fy - 0.01, -0.1, 0.048, 0.033, C.boot, [K]), R(x, fy - 0.016, -0.15, 0.042, 0.027, C.boot, [K]), R(x, fy - 0.02, -0.178, 0.026, 0.018, C.boot, [K]),
    ], { axis: 'z', n: 12 })
    g.add(new THREE.BoxGeometry(0.086, 0.014, 0.225), C.sole, K, mx(x, 0.007, -0.055))
  }
  // trunk: seat of the salopettes, then the jacket from hem to a high collar, with a darker yoke across the shoulders
  const TH = [B.hips, B.torso, 0.5]
  g.tube([
    R(0, 0.8, 0.005, 0.06, 0.07, C.trousers, [B.hips]), R(0, 0.845, 0.008, 0.15, 0.11, C.trousers, [B.hips]), R(0, 0.87, 0.008, 0.16, 0.116, C.trousers, [B.hips]),
    R(0, 0.862, 0.008, 0.19, 0.136, C.jacket, [B.hips]), R(0, 0.93, 0.006, 0.182, 0.13, C.jacket, TH), R(0, 1.02, 0.004, 0.163, 0.116, C.jacket, [B.torso]),
    R(0, 1.12, 0, 0.168, 0.118, C.jacket, [B.torso]), R(0, 1.22, -0.004, 0.182, 0.128, C.jacket, [B.torso]), R(0, 1.3, -0.004, 0.19, 0.128, C.jacket, [B.torso]),
    R(0, 1.3, -0.004, 0.192, 0.13, C.yoke, [B.torso]), R(0, 1.35, 0, 0.184, 0.124, C.yoke, [B.torso]), R(0, 1.395, 0.004, 0.172, 0.114, C.yoke, [B.torso]), R(0, 1.428, 0.006, 0.126, 0.1, C.yoke, [B.torso]),
    R(0, 1.452, 0.008, 0.098, 0.09, C.yoke, [B.torso]), R(0, 1.47, 0.01, 0.082, 0.084, C.yoke, [B.torso]), R(0, 1.565, 0.012, 0.086, 0.09, C.yoke, [B.torso]),
    R(0, 1.57, 0.012, 0.074, 0.078, C.lip, [B.torso]), R(0, 1.52, 0.012, 0.06, 0.064, C.lip, [B.torso]),
  ], { n: 20 })
  // reflective flashes on the shoulders and a chest pocket flap: small things that say "offshore jacket"
  for (const s of [-1, 1]) g.add(new THREE.BoxGeometry(0.075, 0.01, 0.05), C.tape, B.torso, mx(s * 0.13, 1.418, 0, 1, 1, 1, 0, 0, -s * 0.42))
  g.add(new THREE.BoxGeometry(0.004, 0.36, 0.012), C.yoke, B.torso, mx(0, 1.11, -0.124)) // front zip flap
  // arms: sleeve with a cuff, then a mitten of a hand, palm to the body
  for (const [s, A, E] of [[-1, B.aL, B.eL], [1, B.aR, B.eR]]) {
    const x = s * SHX, y = SH
    g.tube([
      R(x - s * 0.03, y + 0.05, 0, 0.022, 0.03, C.yoke, [B.torso, A, 0.5]), R(x - s * 0.018, y + 0.04, 0, 0.046, 0.054, C.yoke, [B.torso, A, 0.6]), R(x - s * 0.006, y + 0.015, 0, 0.064, 0.07, C.yoke, [A]), R(x, y - 0.025, 0, 0.07, 0.075, C.yoke, [A]),
      R(x, y - 0.075, 0, 0.068, 0.072, C.yoke, [A]), R(x, y - 0.075, 0, 0.069, 0.073, C.jacket, [A]), R(x, y - 0.17, 0, 0.062, 0.066, C.jacket, [A]),
      R(x, y - 0.25, 0.003, 0.056, 0.059, C.jacket, [A, E, 0.25]), R(x, y - 0.29, 0.004, 0.054, 0.057, C.jacket, [A, E, 0.5]), R(x, y - 0.33, 0.003, 0.053, 0.056, C.jacket, [A, E, 0.8]),
      R(x, y - 0.44, 0, 0.049, 0.051, C.jacket, [E]), R(x, y - 0.535, 0, 0.044, 0.047, C.jacket, [E]), R(x, y - 0.55, 0, 0.047, 0.05, C.yoke, [E]), R(x, y - 0.565, 0, 0.04, 0.043, C.yoke, [E]),
    ], { n: 12 })
    g.tube([
      R(x, y - 0.56, 0, 0.022, 0.028, C.skin, [E]), R(x, y - 0.59, -0.004, 0.021, 0.042, C.skin, [E]), R(x, y - 0.635, -0.006, 0.021, 0.046, C.skin, [E]),
      R(x, y - 0.675, -0.008, 0.018, 0.04, C.skin, [E]), R(x, y - 0.7, -0.01, 0.012, 0.026, C.skin, [E]),
    ], { n: 10 })
    g.add(new THREE.SphereGeometry(0.017, 8, 6), C.skin, E, mx(x - s * 0.006, y - 0.61, -0.05, 1, 1.6, 1.1, 0.5)) // thumb
  }
  // neck and head: a jaw, a nose to show where they look, a rolled beanie
  g.tube([R(0, 1.49, 0.012, 0.047, 0.05, C.skin, [B.torso]), R(0, 1.53, 0.01, 0.045, 0.048, C.skin, [B.torso, B.head, 0.5]), R(0, 1.6, 0.006, 0.047, 0.05, C.skin, [B.head])], { n: 12, caps: [false, false] })
  const h = HEAD, HB = [B.head]
  g.tube([
    R(0, h + 0.028, -0.02, 0.03, 0.034, C.skin, HB), R(0, h + 0.048, -0.012, 0.056, 0.066, C.skin, HB), R(0, h + 0.085, -0.004, 0.073, 0.086, C.skin, HB),
    R(0, h + 0.125, 0, 0.079, 0.093, C.skin, HB), R(0, h + 0.165, 0.002, 0.079, 0.094, C.skin, HB), R(0, h + 0.2, 0.004, 0.07, 0.084, C.skin, HB), R(0, h + 0.228, 0.006, 0.045, 0.054, C.skin, HB),
  ], { n: 18 })
  g.add(new THREE.SphereGeometry(0.017, 10, 8), C.skin, B.head, mx(0, h + 0.105, -0.089, 0.85, 1.2, 1.05, 0.25)) // nose
  for (const s of [-1, 1]) g.add(new THREE.SphereGeometry(0.02, 8, 6), C.skin, B.head, mx(s * 0.079, h + 0.118, 0.008, 0.45, 1.15, 0.8)) // ears
  for (const s of [-1, 1]) g.add(new THREE.SphereGeometry(0.014, 8, 6), C.hair, B.head, mx(s * 0.034, h + 0.134, -0.083, 1.5, 0.32, 0.6, 0, -s * 0.35, s * 0.1)) // brows
  g.add(new THREE.SphereGeometry(0.08, 14, 10), C.hair, B.head, mx(0, h + 0.118, 0.022, 0.98, 0.72, 0.98)) // hair showing under the hat at the back
  g.tube([
    R(0, h + 0.142, 0.004, 0.081, 0.096, C.hat, HB), R(0, h + 0.138, 0.004, 0.09, 0.105, C.hat, HB), R(0, h + 0.176, 0.006, 0.091, 0.106, C.hat, HB), R(0, h + 0.184, 0.006, 0.084, 0.099, C.hat, HB),
    R(0, h + 0.22, 0.01, 0.073, 0.087, C.hat, HB), R(0, h + 0.245, 0.014, 0.05, 0.06, C.hat, HB), R(0, h + 0.258, 0.016, 0.022, 0.026, C.hat, HB),
  ], { n: 18, caps: [false, true] })
  // ---- lifejacket, in the torso's own frame (y = 0 at the waist joint, chest towards -Z); each piece rides its own bone ----
  const T = (geo, col, bone, m) => g.add(geo, col, bone, (m ? mx(0, TOR, 0).multiply(m) : mx(0, TOR, 0)))
  const horseshoe = (r, spread, fwd, drop, seg = 36, rad = 10) => {
    const pts = []
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, s = Math.abs(t - 0.5) * 2 // 0 at the back of the neck, 1 at the two ends on the chest
      const x = (t < 0.5 ? -1 : 1) * (0.09 + spread * s * (1 - s * 0.55)) * Math.min(1, s / 0.14)
      pts.push(new THREE.Vector3(x, 0.575 - drop * s * s - 0.02 * s, 0.112 - (0.112 + fwd) * Math.pow(s, 0.6)))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad)
  }
  T(horseshoe(0.043, 0.03, 0.158, 0.35), C.red, B.flat)
  for (const s of [-1, 1]) T(new THREE.BoxGeometry(0.05, 0.022, 0.006), C.tape, B.flat, mx(s * 0.105, 0.36, -0.176, 1, 1, 1, 0.5)) // reflective patches
  T(new THREE.SphereGeometry(0.014, 8, 6), C.yellow, B.flat, mx(-0.1, 0.16, -0.178, 1, 1.7, 1)); T(new THREE.CylinderGeometry(0.003, 0.003, 0.06, 5), C.web, B.flat, mx(-0.1, 0.2, -0.172)) // the pull toggle on its cord
  T(horseshoe(0.098, 0.085, 0.24, 0.33, 40, 12), C.yellow, B.full)
  T(new THREE.BoxGeometry(0.022, 0.055, 0.016), C.orange, B.full, mx(-0.09, 0.3, -0.262)) // whistle
  T(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8), C.red, B.full, mx(-0.105, 0.44, -0.25, 1, 1, 1, 0.5, 0, 0.25)) // oral inflation tube
  for (const s of [-1, 1]) T(new THREE.BoxGeometry(0.1, 0.03, 0.006), C.tape, B.full, mx(s * 0.13, 0.44, -0.275, 1, 1, 1, 0.55, 0, -s * 0.25))
  const belt = new THREE.TorusGeometry(0.168, 0.016, 6, 28); belt.rotateX(Math.PI / 2); belt.scale(1.1, 2.2, 0.82)
  T(belt, C.web, B.belt, mx(0, 0.2, 0.004))
  T(new THREE.BoxGeometry(0.062, 0.046, 0.02), C.metal, B.belt, mx(0, 0.2, -0.137)); T(new THREE.BoxGeometry(0.03, 0.03, 0.022), C.web, B.belt, mx(0, 0.2, -0.139))
  T(new THREE.TorusGeometry(0.019, 0.005, 6, 14), C.metal, B.belt, mx(0.045, 0.188, -0.15))
  const sp = [[0, 0.2, 0.128], [0, 0.02, 0.142], [0, -0.14, 0.065], [0, -0.175, -0.03], [0, -0.07, -0.125], [0.02, 0.19, -0.137]].map((p) => new THREE.Vector3(...p))
  const strap = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 20, 0.011, 5); strap.scale(1.8, 1, 1)
  T(strap, C.web, B.strap)
  return (GEO = g.geometry())
}

const MATS = new Map()
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
function bodyMaterial(jacket, trousers, hat) {
  const key = jacket + '/' + trousers + '/' + hat
  if (MATS.has(key)) return MATS.get(key)
  const j = new THREE.Color(jacket), yoke = lum(j) < 0.12 ? new THREE.Color(0x8a96a3) : new THREE.Color(0x232c3a)
  const cols = { [C.jacket]: j, [C.trousers]: new THREE.Color(trousers), [C.skin]: new THREE.Color(SKIN), [C.boot]: new THREE.Color(0x20242b), [C.hat]: new THREE.Color(hat), [C.yoke]: yoke,
    [C.red]: new THREE.Color(0xc8102e), [C.yellow]: new THREE.Color(0xf5c518), [C.web]: new THREE.Color(0x1b1d21), [C.metal]: new THREE.Color(0xb9c0c6), [C.orange]: new THREE.Color(0xff7a1a),
    [C.tape]: new THREE.Color(0xe6eaec), [C.sole]: new THREE.Color(0xe9e4d8), [C.lip]: j.clone().multiplyScalar(0.72), [C.hair]: new THREE.Color(0x3d2c20) }
  const px = new Uint8Array(16 * 4)
  for (let i = 0; i < 16; i++) { const c = cols[i] || j; px[i * 4] = Math.round(c.r ** (1 / 2.2) * 255); px[i * 4 + 1] = Math.round(c.g ** (1 / 2.2) * 255); px[i * 4 + 2] = Math.round(c.b ** (1 / 2.2) * 255); px[i * 4 + 3] = 255 }
  const tex = new THREE.DataTexture(px, 16, 1, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.74, metalness: 0 })
  MATS.set(key, m)
  return m
}
let INV = null, LAMP_GEO = null, HOOD_GEO = null, HOOD_MAT = null

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3()
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _box = new THREE.Box3()
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0)

export class Figure {
  constructor(world, { id, color = 0xd9482b, trousers = 0x1c2f4f, jacket = true, hat = 0x1c2f4f, hands } = {}) {
    this.world = world; this.id = id
    const root = (this.object = new THREE.Group()); root.name = 'crew:' + (id || '')
    const J = (this.j = {}), bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; return b })
    const bone = (n, parent, x, y, z) => { const b = bones[B[n]]; b.position.set(x, y, z); parent.add(b); return b }
    const body = (this.body = bone('hips', root, 0, HIP, 0)) // moves up and down with the pose (hip height), leans
    J.torso = bone('torso', body, 0, TOR - HIP, 0); J.head = bone('head', J.torso, 0, HEAD - TOR, 0)
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      J['a' + k] = bone('a' + k, J.torso, s * SHX, SH - TOR, 0); J['e' + k] = bone('e' + k, J['a' + k], 0, -UPPER, 0)
      J['t' + k] = bone('t' + k, body, s * 0.085, 0.88 - HIP, 0); J['k' + k] = bone('k' + k, J['t' + k], 0, -0.42, 0)
    }
    this.ljObj = bone('lj', J.torso, 0, 0, 0)
    this.ljFlat = bone('flat', this.ljObj, 0, 0, 0); this.ljFull = bone('full', this.ljObj, 0, 0, 0); this.ljBelt = bone('belt', this.ljObj, 0, 0, 0); this.ljStrap = bone('strap', this.ljObj, 0, 0, 0)
    root.updateMatrixWorld(true)
    const skel = (this.skeleton = new THREE.Skeleton(bones, INV ? INV.map((m) => m.clone()) : undefined))
    if (!INV) INV = skel.boneInverses.map((m) => m.clone())
    const mesh = (this.mesh = new THREE.SkinnedMesh(bodyGeometry(), bodyMaterial(color, trousers, hat)))
    mesh.name = 'crew-body'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true
    root.add(mesh); mesh.bind(skel, new THREE.Matrix4())
    J.head.scale.setScalar(1.1) // a slightly big head reads better at deck distance
    // the only separate pieces: the flashing light and the see-through spray hood (both only show once inflated)
    LAMP_GEO ||= new THREE.SphereGeometry(0.02, 10, 8)
    this.ljLamp = new THREE.Mesh(LAMP_GEO, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0 })); this.ljLamp.position.set(0.11, 0.5, -0.215); this.ljLamp.visible = false; J.torso.add(this.ljLamp)
    HOOD_GEO ||= new THREE.SphereGeometry(0.21, 20, 14, 0, TAU, 0, Math.PI * 0.62)
    HOOD_MAT ||= new THREE.MeshPhysicalMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.38, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false })
    this.ljHood = new THREE.Mesh(HOOD_GEO, HOOD_MAT); this.ljHood.position.set(0, 0.7, -0.05); this.ljHood.scale.set(1, 1.2, 1.25); this.ljHood.rotation.x = -0.25; this.ljHood.visible = false; J.torso.add(this.ljHood)
    this.cur = structuredClone(POSES.stand); this.from = this.cur; this.target = POSES.stand; this.k = 1; this.kDur = 0.35
    this.poseName = 'stand'; this.phase = Math.random() * 10; this.walkPh = 0
    this.heading = 0; this.pointAt = null; this.rope = null; this.clipAt = null; this.bubble = null
    this.ik = { l: null, r: null }; this.grip = null; this._last = new THREE.Vector3(); this._tl = new THREE.Vector3(); this._tr = new THREE.Vector3()
    if (hands) this.hands(hands)
    this.lj = { state: 'on', on: 1, belt: 1, strap: 1, inflate: 0, hood: 0 }
    this.lifejacket(jacket === 'inflated' ? 'inflated' : jacket ? 'strap' : 'off', 0)
    this._apply(0)
  }

  /** 'off' | 'on' (hanging loose) | 'belt' (belt tight) | 'strap' (crotch strap fastened: fully worn) | 'inflated' */
  lifejacket(state, dur = 0.5) {
    const L = this.lj, to = { off: [0, 0, 0, 0], on: [1, 0, 0, 0], belt: [1, 1, 0, 0], strap: [1, 1, 1, 0], inflated: [1, 1, 1, 1] }[state]
    if (!to) return
    const from = [L.on, L.belt, L.strap, L.inflate]
    L.state = state; L.t = 0; L.dur = dur; L.from = from; L.to = to
    if (!dur) { [L.on, L.belt, L.strap, L.inflate] = to; L.from = null; this._jacket() }
    return this
  }
  hood(on) { this.lj.hood = on ? 1 : 0; this._jacket(); return this }
  light(on) { this.lj.lamp = !!on; return this }
  _jacket(dt = 0) {
    const L = this.lj
    if (L.from) {
      L.t = Math.min(1, L.t + dt / L.dur)
      const e = 1 - Math.pow(1 - L.t, 3), sp = 1 - Math.cos(L.t * Math.PI * 3.5) * Math.exp(-L.t * 5)
      L.on = L.from[0] + (L.to[0] - L.from[0]) * e; L.belt = L.from[1] + (L.to[1] - L.from[1]) * sp
      L.strap = L.from[2] + (L.to[2] - L.from[2]) * e; L.inflate = L.from[3] + (L.to[3] - L.from[3]) * sp
      if (L.t >= 1) L.from = null
    }
    const Z = 1e-4, g = this.ljObj, inf = L.inflate
    // putting it on: it comes down over the head and settles
    g.position.set(0, (1 - L.on) * 0.5, 0); g.scale.setScalar(L.on > 0.01 ? 0.6 + 0.4 * L.on : Z)
    this.ljFlat.scale.setScalar(inf < 0.5 ? 1 : Z)
    const fs = 0.45 + 0.55 * Math.min(1.15, inf)
    this.ljFull.scale.setScalar(inf >= 0.05 ? fs : Z); this.ljFull.position.set(0, 0.56 * (1 - fs), 0)
    const loose = 1 - L.belt
    this.ljBelt.scale.set(1 + loose * 0.15, 1, 1 + loose * 0.18); this.ljBelt.position.y = -loose * 0.035; this.ljBelt.rotation.z = loose * 0.1
    const sy = 0.3 + 0.7 * L.strap
    if (L.strap > 0.02) { this.ljStrap.scale.set(1, sy, 1); this.ljStrap.position.y = 0.2 * (1 - sy) } else this.ljStrap.scale.setScalar(Z)
    this.ljLamp.visible = inf > 0.5 && L.on > 0.5
    this.ljLamp.material.emissiveIntensity = L.lamp && Math.sin(this.world.time * 9) > 0.2 ? 4 : 0
    this.ljHood.visible = L.hood > 0 && inf > 0.5
  }

  // ---- posing ----
  pose(name, { dur = 0.35 } = {}) {
    if (!POSES[name]) name = 'stand'
    this.grip = null
    if (name === this.poseName && this.k >= 1) return this
    this.from = structuredClone(this.cur); this.target = POSES[name]; this.k = 0; this.kDur = Math.max(1e-3, dur); this.poseName = name
    if (name === 'swim' || name === 'help') { if (this.lj.on > 0.5 && this.lj.state !== 'inflated') this.lifejacket('inflated', 0.6) }
    return this
  }
  look(t) {
    if (typeof t === 'number') { this.heading = t; this.lookTarget = null } else this.lookTarget = this.world.crew?._resolve(t) || t
    return this
  }
  point(target) { this.pointAt = target || null; if (target && this.poseName !== 'point' && this.poseName !== 'swim') this.pose('point'); if (!target && this.poseName === 'point') this.pose('stand'); return this }
  /** Put one or both hands on something: { l, r } each an anchor name, a world Vector3, an Object3D, or null to let go. */
  hands(h) { this.ik.l = h?.l ?? null; this.ik.r = h?.r ?? null; return this }
  chest(out = new THREE.Vector3()) { return this.j.torso.localToWorld(out.set(0.045, 0.19, -0.15)) }
  head(out = new THREE.Vector3()) { return this.j.head.localToWorld(out.set(0, 0.3, 0)) }
  _where(t, out) {
    if (!t) return null
    if (t.isVector3) return out.copy(t)
    if (t.isObject3D) return t.getWorldPosition(out)
    if (typeof t === 'string') { const p = this.world.boat?.anchor?.(t, out); return p ? out.copy(p) : null }
    return null
  }
  // Two-bone reach: shoulder and elbow turn so that the hand lands on a world point (elbow kept low, out and back).
  _reach(k, target) {
    const J = this.j, A = J['a' + k], E = J['e' + k], s = k === 'L' ? -1 : 1
    const t = J.torso.worldToLocal(_v.copy(target)).sub(A.position)
    const d = THREE.MathUtils.clamp(t.length(), 0.08, UPPER + FORE - 0.004)
    t.normalize()
    const ca = THREE.MathUtils.clamp((UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d), -1, 1)
    _n.crossVectors(t, _w.set(s * 0.55, -0.75, 0.6)).normalize()
    _u.copy(t).applyAxisAngle(_n, Math.acos(ca)) // the upper arm, swung off the line to the target towards the pole
    A.quaternion.setFromUnitVectors(DOWN, _u)
    _w.copy(t).multiplyScalar(d).addScaledVector(_u, -UPPER).normalize() // elbow to hand
    E.quaternion.setFromUnitVectors(DOWN, _w.applyQuaternion(_q2.copy(A.quaternion).invert()))
  }
  // What a helm or a grinder has their hands on: the nearest wheel, winch or grinder pedestal within reach.
  _findGrip() {
    const boat = this.world.boat, n = this.poseName
    this.grip = { kind: 'none' }
    if (!boat?.part || this.object.parent === this.world.scene) return
    this.object.getWorldPosition(_a)
    const names = n === 'helm' ? HELMS : (boat._grinds ||= Object.keys(boat.nodes || {}).filter((x) => /^(winch_(?!handle)|grinder_\d+$)/.test(x)))
    let best = null, bd = n === 'helm' ? 1.5 : 1.05
    for (const name of names) {
      const o = boat.part(name); if (!o) continue
      const d = o.getWorldPosition(_b).setY(_a.y).distanceTo(_a)
      if (d < bd) { bd = d; best = o }
    }
    if (!best) return
    const size = _box.setFromObject(best).getSize(_b), sc = best.getWorldScale(_v).x || 1
    if (best.name === 'tiller') {
      // the free end of the tiller: the far end of its box from the pivot, in its own frame
      const g = { kind: 'tiller', obj: best, end: new THREE.Vector3() }
      best.updateWorldMatrix(true, false); _q.copy(best.quaternion); best.quaternion.identity(); best.updateWorldMatrix(false, true)
      _box.setFromObject(best); best.worldToLocal(_box.min); best.worldToLocal(_box.max)
      best.quaternion.copy(_q); best.updateWorldMatrix(false, true)
      const ax = ['x', 'y', 'z'].reduce((m, k) => (Math.abs(_box.max[k] - _box.min[k]) > Math.abs(_box.max[m] - _box.min[m]) ? k : m), 'x')
      _box.getCenter(g.end); g.end[ax] = Math.abs(_box.max[ax]) > Math.abs(_box.min[ax]) ? _box.max[ax] : _box.min[ax]; g.end[ax] *= 0.9
      this.grip = g
    } else if (n === 'helm') this.grip = { kind: 'wheel', obj: best, r: (Math.max(size.x, size.y) / 2) * 0.93 / sc }
    else if (best.name.startsWith('grinder')) this.grip = { kind: 'grinder', obj: boat.part(best.name + '_crank') || best, r: 0.17, h: boat.part(best.name + '_crank') ? 0 : size.y / sc }
    else this.grip = { kind: 'winch', obj: best, r: 0.2, h: size.y / sc + 0.1 }
  }
  _grip(t) {
    if (!this.grip) this._findGrip()
    const g = this.grip, L = this._tl, R = this._tr
    if (g.kind === 'none' || !g.obj.parent) return false
    if (g.kind === 'tiller') {
      g.obj.localToWorld(R.copy(g.end)); this.j.torso.worldToLocal(_a.copy(R))
      if (_a.x < 0) { L.copy(R); this._one = 'L' } else this._one = 'R'
      return true
    }
    this._one = null
    if (g.kind === 'wheel') {
      const spin = g.obj.rotation.z, turn = THREE.MathUtils.clamp((this.world.boat.state?.rudder || 0) / 30, -1, 1) * 0.6
      // a point on the rim, in the wheel's frame with its spin taken back out: the hands shuffle, they do not go round with it
      const at = (out, phi) => g.obj.localToWorld(out.set(Math.cos(phi - spin) * g.r, Math.sin(phi - spin) * g.r, 0))
      at(L, Math.PI / 2 + 1.15 - turn); at(R, Math.PI / 2 - 1.15 - turn)
      // the wheel's own X may point either way: keep the left hand on the figure's left
      this.j.torso.worldToLocal(_a.copy(L)); this.j.torso.worldToLocal(_b.copy(R))
      if (_a.x > _b.x) { _v.copy(L); L.copy(R); R.copy(_v) }
    } else if (g.kind === 'grinder') {
      const a = t * 7.5
      g.obj.localToWorld(L.set(-0.24, g.h + Math.cos(a) * g.r, Math.sin(a) * g.r)); g.obj.localToWorld(R.set(0.24, g.h - Math.cos(a) * g.r, -Math.sin(a) * g.r))
      this.j.torso.worldToLocal(_a.copy(L)); this.j.torso.worldToLocal(_b.copy(R))
      if (_a.x > _b.x) { _v.copy(L); L.copy(R); R.copy(_v) }
    } else {
      const a = -t * 7.5 // clockwise seen from above
      g.obj.localToWorld(R.set(Math.cos(a) * g.r, g.h, Math.sin(a) * g.r)); g.obj.localToWorld(L.set(Math.cos(a) * g.r * 0.9, g.h + 0.06, Math.sin(a) * g.r * 0.9))
    }
    return true
  }
  _apply(dt) {
    const t = (this.phase += dt), c = this.cur
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / this.kDur)
      const e = this.k < 0.5 ? 2 * this.k * this.k : 1 - Math.pow(-2 * this.k + 2, 2) / 2
      c.y = this.from.y + (this.target.y - this.from.y) * e; c.lean = this.from.lean + (this.target.lean - this.from.lean) * e
      for (const j of JOINTS) for (let i = 0; i < 3; i++) c[j][i] = this.from[j][i] + (this.target[j][i] - this.from[j][i]) * e
    }
    const J = this.j
    for (const j of JOINTS) J[j].rotation.set(c[j][0], c[j][1], c[j][2])
    this.body.position.y = c.y; this.body.rotation.set(0, 0, c.lean)
    // living loops on top of the pose: everybody breathes, shifts their weight and looks about a little
    const n = this.poseName, still = n === 'stand' || n === 'sit' || n === 'helm' || n === 'point'
    J.torso.rotation.x += Math.sin(t * 1.7) * 0.012
    J.aL.rotation.z -= Math.sin(t * 1.7) * 0.008; J.aR.rotation.z += Math.sin(t * 1.7) * 0.008
    if (still) {
      const sway = Math.sin(t * 0.43) * 0.022
      this.body.rotation.z += sway; J.torso.rotation.z -= sway * 0.7
      if (n === 'stand') { J.tL.rotation.z -= sway; J.tR.rotation.z -= sway }
      if (!this.pointAt) { J.head.rotation.y += Math.sin(t * 0.31) * 0.16 + Math.sin(t * 0.83) * 0.05; J.head.rotation.x += Math.sin(t * 0.47) * 0.04 }
    }
    if (n === 'grind') {
      const a = t * 7.5
      J.aR.rotation.x += Math.sin(a) * 0.32; J.eR.rotation.x += Math.cos(a) * 0.45 + 0.2
      J.aL.rotation.x += Math.sin(a + Math.PI) * 0.32; J.eL.rotation.x += Math.cos(a + Math.PI) * 0.45 + 0.2
      J.torso.rotation.x += Math.sin(a * 2) * 0.03; J.torso.rotation.y = Math.sin(a) * 0.1
    } else if (n === 'tail') {
      const a = t * 5
      J.aL.rotation.x += Math.sin(a) * 0.4; J.eL.rotation.x += 0.4 - Math.sin(a) * 0.45
      J.aR.rotation.x += Math.sin(a + Math.PI) * 0.4 + 0.3; J.eR.rotation.x += -0.3 - Math.sin(a + Math.PI) * 0.45
      J.torso.rotation.y = Math.sin(a) * 0.14; J.torso.rotation.x += Math.cos(a * 2) * 0.03
    } else if (n === 'walk') {
      const a = this.walkPh
      J.tL.rotation.x += Math.sin(a) * 0.48; J.tR.rotation.x -= Math.sin(a) * 0.48
      J.kL.rotation.x -= Math.max(0, Math.cos(a)) * 0.75 + 0.06; J.kR.rotation.x -= Math.max(0, -Math.cos(a)) * 0.75 + 0.06
      J.aL.rotation.x -= Math.sin(a) * 0.32; J.aR.rotation.x += Math.sin(a) * 0.32
      J.eL.rotation.x += 0.25 + Math.max(0, -Math.sin(a)) * 0.3; J.eR.rotation.x += 0.25 + Math.max(0, Math.sin(a)) * 0.3
      J.torso.rotation.y = Math.sin(a) * 0.07; J.torso.rotation.x += 0.05
      this.body.position.y += Math.abs(Math.cos(a)) * 0.022 - 0.02
    } else if (n === 'wave') {
      J.aL.rotation.z += Math.sin(t * 9) * 0.3; J.eL.rotation.z = Math.sin(t * 9 + 0.6) * 0.35
    } else if (n === 'helm') {
      const s = Math.sin(t * 0.9) * 0.06
      J.aL.rotation.x += s; J.aR.rotation.x -= s
    } else if (n === 'swim' || n === 'help') {
      J.head.rotation.z = Math.sin(t * 0.8) * 0.05
    } else if (n === 'fall') {
      J.aL.rotation.x += Math.sin(t * 11) * 0.5; J.aR.rotation.x += Math.cos(t * 12) * 0.5; J.tL.rotation.x += Math.sin(t * 9) * 0.4; J.tR.rotation.x += Math.cos(t * 10) * 0.35
    }
    // heading: a number of degrees in the parent's frame (0 = facing -Z), or a point to face
    const o = this.object
    if (this.lookTarget) {
      const tv = this.lookTarget.isObject3D ? this.lookTarget.getWorldPosition(_v) : _v.copy(this.lookTarget)
      o.parent?.worldToLocal(tv)
      this.heading = Math.atan2(tv.x - o.position.x, -(tv.z - o.position.z)) / (Math.PI / 180)
    }
    const want = -this.heading * (Math.PI / 180)
    let d = want - o.rotation.y; d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI
    o.rotation.y += d * Math.min(1, dt * 8 + (dt === 0 ? 1 : 0))
    // on a heeled deck the legs stay square to it and the body stays upright
    const upright = n !== 'swim' && n !== 'help' && n !== 'fall' && n !== 'crouch' && n !== 'clipOn' && !this.afloat
    if (upright && o.parent && o.parent !== this.world.scene) {
      this.body.getWorldQuaternion(_q); _w.copy(UP).applyQuaternion(_q.invert())
      if (_w.y > 0.3) { J.torso.rotation.x += Math.atan2(_w.z, _w.y) * 0.8; J.torso.rotation.z -= Math.atan2(_w.x, _w.y) * 0.8 }
    }
    // hands on something: given targets first, else the wheel or winch this pose works
    const hl = this.ik.l, hr = this.ik.r
    if (hl || hr || ((n === 'helm' || n === 'grind') && this.k >= 0.5)) {
      J.torso.updateWorldMatrix(true, false)
      let L = hl ? this._where(hl, this._tl) : null, R = hr ? this._where(hr, this._tr) : null
      if (!hl && !hr && this._grip(t)) { L = this._one === 'R' ? null : this._tl; R = this._one === 'L' ? null : this._tr }
      if (L) this._reach('L', L)
      if (R && !this.pointAt) this._reach('R', R)
    }
    // clipping on: the right hand takes the hook to the strong point, the left steadies the tether at the harness ring
    if (n === 'clipOn' && this.clipAt && this.k >= 0.5 && !hl && !hr) {
      J.torso.updateWorldMatrix(true, false)
      if (this.clipAt.isObject3D) this.clipAt.getWorldPosition(this._tr); else this._tr.copy(this.clipAt)
      this._tr.y += 0.05
      this._reach('R', this._tr); this._reach('L', J.torso.localToWorld(this._tl.set(-0.03, 0.17, -0.2)))
    }
    // pointing arm: aim the right shoulder at the target
    if (this.pointAt) {
      const tv = this.pointAt.isObject3D ? this.pointAt.getWorldPosition(_v) : _v.copy(this.pointAt)
      J.torso.updateWorldMatrix(true, false)
      J.torso.worldToLocal(tv).sub(J.aR.position).normalize()
      _q.setFromUnitVectors(DOWN, tv)
      J.aR.quaternion.copy(_q); J.eR.rotation.set(0.05, 0, 0)
      J.head.rotation.y = THREE.MathUtils.clamp(Math.atan2(-tv.x, -tv.z), -1.1, 1.1) * 0.9
    }
    this._jacket(dt)
  }
  _tick(dt, time) {
    const o = this.object, env = this.world.env
    if (this.move) {
      const m = this.move
      m.t = Math.min(1, m.t + dt / m.dur)
      const e = m.t < 0.5 ? 2 * m.t * m.t : 1 - Math.pow(-2 * m.t + 2, 2) / 2
      this._last.copy(o.position)
      o.position.lerpVectors(m.a, m.b, e)
      this.walkPh += o.position.distanceTo(this._last) * 4.6 // one stride (two steps) is about 1.35 m
      if (m.t >= 1) { this.move = null; if (m.walk) this.pose(m.after); m.res() }
    } else if (this.poseName === 'walk') this.walkPh += dt * 6
    if (this.afloat) {
      const h = typeof env?.seaHeight === 'function' ? env.seaHeight(o.position.x, o.position.z, time) : Math.sin(time * 1.3 + o.position.x * 0.3) * 0.12
      o.position.y = h + Math.sin(time * 2.1) * 0.03
      o.rotation.z = Math.sin(time * 1.1) * 0.08; o.rotation.x = Math.cos(time * 0.9) * 0.06
    }
    this._apply(dt)
    if (this.rope) {
      o.updateWorldMatrix(true, true)
      const a = this.chest(_a), b = this.clipAt.isObject3D ? this.clipAt.getWorldPosition(_b) : _b.copy(this.clipAt)
      const slack = Math.max(0.01, 1.8 / Math.max(0.3, a.distanceTo(b)) - 1) * 0.6
      const floor = Math.min(a.y, b.y) + 0.012, pts = sagPath(a, b, Math.min(1.2, slack), 10)
      for (const p of pts) if (p.y < floor) p.y = floor
      this.rope.setPath(pts)
      this.hook.position.copy(b); this.hook2.position.copy(a)
    }
    if (this.bubble && !this.bubble.pin) { this.head(this.bubble.position); this.bubble.position.y += 0.12 }
  }

  // ---- placing ----
  _place(at) {
    const crew = this.world.crew, w = this.world
    const r = crew ? crew._where(at) : { pos: at.clone ? at.clone() : new THREE.Vector3(), parent: w.scene }
    return r
  }
  to(at, { dur = 1.5, walk = true } = {}) {
    const r = this._place(at), o = this.object
    if (r.parent !== o.parent) { r.parent.attach(o) }
    const b = r.pos, a = o.position.clone()
    const after = this.poseName === 'walk' ? 'stand' : this.poseName
    if (walk && a.distanceTo(b) > 0.05) { this.heading = Math.atan2(b.x - a.x, -(b.z - a.z)) / (Math.PI / 180); this.lookTarget = null; this.pose('walk', { dur: 0.15 }) }
    return new Promise((res) => { this.move?.res(); this.move = { a, b, t: 0, dur: Math.max(1e-3, dur), walk, after, res } })
  }
  clip(at) {
    if (!at) { this.rope?.dispose(); this.rope = null; this.hook?.removeFromParent(); this.hook2?.removeFromParent(); this.clipAt = null; return this }
    const w = this.world
    this.clipAt = typeof at === 'string' ? (w.boat?.part?.(at) || w.crew?._resolve(at)) : at
    if (!this.clipAt) return this
    if (!this.rope) {
      this.rope = new Rope({ color: 0xf2c230, flecks: 0x1d1b18, radius: 0.011, radialSegments: 6, maxPoints: 48 })
      w.scene.add(this.rope.mesh)
      this.hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 14), new THREE.MeshStandardMaterial({ color: 0xcfd4d8, metalness: 1, roughness: 0.3 }))
      this.hook.scale.set(0.7, 1.3, 1); w.scene.add(this.hook)
      this.hook2 = new THREE.Mesh(this.hook.geometry, this.hook.material); this.hook2.scale.set(0.5, 0.9, 0.7); w.scene.add(this.hook2) // the hook at the harness end
    }
    return this
  }
  say(text, { secs = 3 } = {}) {
    const w = this.world
    this._unsay()
    if (!text) return this
    if (w.spots?.pin) { const id = 'say:' + (this.id || this.object.id); w.spots.pin(id, this.j.head, text); this.bubble = { pin: id } } else { this.bubble = bubbleSprite(text); w.scene.add(this.bubble) }
    clearTimeout(this._sayT)
    if (secs) this._sayT = setTimeout(() => this._unsay(), secs * 1000)
    return this
  }
  _unsay() {
    const b = this.bubble
    if (!b) return
    if (b.pin) this.world.spots?.unpin?.(b.pin) ?? this.world.spots?.pin?.(b.pin, null, null); else { b.removeFromParent(); b.material.map.dispose(); b.material.dispose() }
    this.bubble = null
  }
  remove() {
    this.clip(null); this._unsay(); clearTimeout(this._sayT); this.move?.res(); this.move = null
    this.object.removeFromParent()
    this.skeleton.dispose(); this.ljLamp.material.dispose() // the body geometry and palette are shared: they stay
    this.world.crew?._drop(this)
  }
}

export function install(world) {
  const all = new Map()
  const boatRoot = () => { const b = world.boat; return b && (b.inner || b.group || b.root || b.object) || null }
  const api = {
    get all() { return [...all.values()] },
    get: (id) => all.get(id),
    /** world position of an anchor name / vector / object */
    _resolve(at) {
      if (!at) return null
      if (at.isVector3) return at
      if (at.isObject3D) return at.getWorldPosition(new THREE.Vector3())
      if (typeof at === 'string') { const p = world.boat?.anchor?.(at); return p ? (p.isVector3 ? p.clone() : new THREE.Vector3().copy(p)) : null }
      if (Array.isArray(at)) return new THREE.Vector3(...at)
      return null
    },
    /** where a figure goes: local position and the parent it belongs to (the boat for anchors, the scene otherwise) */
    _where(at) {
      const p = api._resolve(at) || new THREE.Vector3()
      const parent = typeof at === 'string' && boatRoot() ? boatRoot() : world.scene
      parent.updateWorldMatrix(true, false)
      return { pos: parent.worldToLocal(p.clone()), parent }
    },
    add({ id, at, pose = 'stand', look, jacket = true, color, trousers, hat, parent, hands } = {}) {
      id = id || 'crew' + (all.size + 1)
      all.get(id)?.remove()
      const f = new Figure(world, { id, color, trousers, hat, jacket, hands })
      const r = api._where(at)
      ;(parent || r.parent).add(f.object)
      f.object.position.copy(r.pos)
      if (pose === 'swim' || pose === 'help' || pose === 'mob') { pose = 'swim'; f.afloat = true }
      f.pose(pose, { dur: 0 }); f.k = 1; f.cur = structuredClone(POSES[pose] || POSES.stand)
      if (look != null) f.look(look)
      f._apply(0)
      all.set(id, f)
      return f
    },
    _drop(f) { if (all.get(f.id) === f) all.delete(f.id) },
    clear() { for (const f of [...all.values()]) f.remove() },
    reset() { api.clear() },
  }
  world.onTick((dt, t) => { for (const f of all.values()) f._tick(dt, t) })
  world.crew = api
  return api
}
