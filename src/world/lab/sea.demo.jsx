import { useEffect } from 'react'
import { useWorld } from '../Stage3D.jsx'

// Bench for the water and the sky. #/lab/sea/<name>[@az,el,r,ty]   e.g. #/lab/sea/day16@200,12,34
const SCENES = {
  day8: { time: 'day', kn: 8 }, day16: { time: 'day', kn: 16 }, day25: { time: 'day', kn: 25, reef: 1 },
  dusk12: { time: 'dusk', kn: 12 }, night12: { time: 'night', kn: 12 },
  shoal: { time: 'day', kn: 12, shoal: true }, gust: { time: 'day', kn: 10, gust: true },
  lesson: { time: 'day', kn: 12, place: 'sea' },
}
function Bench({ name }) {
  const world = useWorld()
  useEffect(() => {
    const [key, c] = name.split('@')
    const sc = SCENES[key] || SCENES.day16
    const [az = 205, el = 11, r = 36, ty = 3] = (c || '').split(',').filter(Boolean).map(Number)
    world.reset({ place: sc.place || 'open', time: sc.time, wind: { from: 0, kn: sc.kn }, boat: { heading: 70, sails: 'up', reef: sc.reef || 0 }, sim: true, cam: { az, el, r, target: [0, ty, 0], frame: 'boat' } })
    world.boat.moving = true
    // an island of sand 160 m off the starboard bow: 0 m at its middle, shelving to deep over 140 m
    if (sc.shoal) world.env.setDepth((x, z) => { const d = Math.hypot(x - 150, z + 60); return Math.min(40, Math.max(-1, (d - 28) * 0.11)) }, { size: 1600, res: 256 })
    let off = () => {}
    if (sc.gust) off = world.onTick((dt, t) => { const b = world.boat.group.position; world.env.setGusts([{ x: b.x + 60 - ((t * 5) % 160), z: b.z - 70 + ((t * 5) % 160), r: 55, s: 1 }, { x: b.x - 90, z: b.z - 40 - ((t * 4) % 90), r: 38, s: 0.8 }]) })
    if (world.still) world.boat.ready.then(() => world.renderOnce(6))
    return () => off()
  }, [world, name])
  return null
}
const all = {}
// the lab falls back to the first entry when the name carries '@camera', so every entry reads the address itself
for (const k of Object.keys(SCENES)) all[k] = () => <Bench name={decodeURIComponent(location.hash.split('/')[3] || k)} />
export default all
