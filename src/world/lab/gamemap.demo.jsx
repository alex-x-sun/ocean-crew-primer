// The game's waters and the things on them, without the game: from above, and from the cockpit.
import { useEffect } from 'react'
import { useWorld } from '../Stage3D.jsx'
import { buildMap } from '../../game/map.js'
import * as T from '../../game/things.js'

function show(world, cam, boat = {}) {
  world.reset({ place: world.env.places?.open ? 'open' : 'sea', wind: { from: 300, kn: 13 }, boat: { heading: 0, sails: 'up', ...boat }, cam: { ...cam, frame: 'world', abs: true, rMin: 5, rMax: 9000 }, follow: false })
  world.camera.far = 20000; world.camera.updateProjectionMatrix()
  const map = buildMap(world); world.scene.add(map.group)
  const live = []
  const put = (thing, x, z, heading = 0) => { thing.group.position.set(x, 0, z); thing.heading = heading; thing.group.rotation.y = -heading * Math.PI / 180; world.scene.add(thing.group); live.push(thing); return thing }
  const P = map.places
  put(T.mark({ shape: 'sphere' }), P.fairway.x, P.fairway.z)
  put(T.mark({ shape: 'inflatable' }), P.outer.x, P.outer.z); put(T.mark({ shape: 'inflatable', colour: 'yellow' }), P.west.x, P.west.z)
  put(T.mark({ shape: 'can' }), -70, 830); put(T.mark({ shape: 'cone' }), -135, 830)
  put(T.mark({ shape: 'north' }), -147, -330); put(T.mark({ shape: 'south' }), -147, -170)
  put(T.ferry({ speed: 0 }), 960, 300, 0); put(T.ship({ speed: 0 }), 960, -500, 180); put(T.fishingBoat({ speed: 0 }), 500, 620, 250)
  put(T.rival({}), -60, 720, 20); put(T.rival({ hull: 0x7a2f3a, stripe: 0xf2c230 }), -140, 700, 340)
  put(T.squall({ speed: 0 }), -500, 100)
  ;[0, 1, 2].forEach((i) => put(T.crate({ seed: i }), -90 + i * 9, 770 - i * 6)); put(T.barrel({}), -110, 772); put(T.bottle({}), -98, 778)
  map.courses.rally.forEach((g) => g.forEach((p) => put(T.mark({ shape: 'post' }), p.x, p.z)))
  const ctx = { world }
  const off = world.onTick((dt, t) => { map.update(dt, t); for (const th of live) th.update?.(dt, t, ctx) })
  window.__map = map
  return () => { off(); live.forEach((t) => t.dispose?.()); map.dispose() }
}
const mk = (cam, boat) => function View() {
  const world = useWorld()
  useEffect(() => { if (world) return show(world, cam, boat) }, [world])
  return null
}
const demos = {
  above: mk({ pos: [0, 3400, 900], target: [0, 0, 60], fov: 50 }, { x: -102, z: 800 }),
  oblique: mk({ pos: [-900, 520, 1900], target: [0, 0, 200], fov: 45 }, { x: -102, z: 800 }),
  mouth: mk({ pos: [-102, 5, 700], target: [-100, 4, 900], fov: 55 }, { x: -102, z: 800 }),
  out: mk({ pos: [-102, 7, 830], target: [-60, 3, 300], fov: 55 }, { x: -102, z: 800 }),
  reef: mk({ pos: [-147, 9, -40], target: [-100, 0, -330], fov: 55 }, { x: -147, z: -80 }),
  lane: mk({ pos: [700, 14, 150], target: [960, 6, 100], fov: 50 }, { x: 700, z: 120, heading: 90 }),
  light: mk({ pos: [120, 8, -800], target: [200, 14, -1090], fov: 50 }, { x: 130, z: -850 }),
}
export default demos
