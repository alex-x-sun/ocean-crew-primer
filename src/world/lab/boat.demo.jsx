import { useEffect, useState } from 'react'
import { useWorld } from '../Stage3D.jsx'

// Bench for the boat, its sails and the sailing model. #/lab/boat/<name>[@camera]  e.g. #/lab/boat/close@stern
const SCENES = {
  dock: { place: 'dock', boat: { heading: 0, sails: 'down' }, sim: false },
  close: { boat: { heading: 45, sails: 'up' } },
  closeport: { boat: { heading: 315, sails: 'up' } },
  reach: { boat: { heading: 90, sails: 'up' } },
  broad: { boat: { heading: 135, sails: 'up' } },
  run: { boat: { heading: 172, sails: 'up' } },
  irons: { boat: { heading: 8, sails: 'up' } },
  luff: { boat: { heading: 60, sails: 'up', mainsheet: 0.35, jibsheet: 0.3 }, sim: { autoTrim: false } },
  over: { boat: { heading: 90, sails: 'up', mainsheet: 1, jibsheet: 1 }, sim: { autoTrim: false }, flow: true },
  reef: { boat: { heading: 50, sails: 'up', reef: 2, jib: 0.6 }, wind: { from: 0, kn: 24 } },
  halfluff: { boat: { heading: 60, sails: 'up', mainsheet: 0.6, jibsheet: 0.55 }, sim: { autoTrim: false } },
  furl: { boat: { heading: 60, main: 1, jib: 0.5 } },
  ocean: { boatId: 'ocean', boat: { heading: 50, sails: 'up' } },
  keelboat: { boatId: 'keelboat', boat: { heading: 50, sails: 'up' } },
  backed: { boat: { heading: 325, sails: 'up', jibSide: 's', jibsheet: 0.95, mainsheet: 0.9 }, sim: { autoTrim: false } },
  hoist: { boat: { heading: 0, main: 0.45, jib: 0, boom: 0 }, sim: false },
  flow: { boat: { heading: 50, sails: 'up' }, flow: true, forces: true },
  wing: { boat: { heading: 50, sails: 'up' }, sim: { heel: 0 }, flow: true, forces: true, cam: 'top' },
  wingstall: { boat: { heading: 80, sails: 'up', mainsheet: 1, jibsheet: 1 }, sim: { heel: 0, autoTrim: false }, flow: true, forces: true, cam: 'top' },
  flowtop: { boat: { heading: 50, sails: 'up' }, flow: true, cam: 'top' },
  glow: { boat: { heading: 60, sails: 'up' }, glow: true, stripes: true },
  tack: { boat: { heading: 45, sails: 'up' }, sim: { autoTrim: true, autoHelm: 45 }, tack: true },
}
// '@az,el,r,ty,tz' = a free view in metres and degrees; '@p:x,y,z:x,y,z' = eye and target in the boat frame
const view = (c) => { if (!c || !c.includes(',')) return c; if (c.startsWith('p:')) { const [, a, b] = c.split(':'); return { pos: a.split(',').map(Number), target: b.split(',').map(Number), frame: 'boat', fov: 50 } } const [az, el, r, ty = 3, tz = 0] = c.split(',').map(Number); return { az, el, r, target: [0, ty, tz], frame: 'boat' } }
function Bench({ name }) {
  // (the lab passes only the scene name; '@camera' is read from the address)
  const world = useWorld()
  const [out, setOut] = useState('')
  useEffect(() => {
    const [key, camName] = name.split('@')
    const sc = SCENES[key] || SCENES.close
    const { boat, sim } = world
    world.reset({ place: sc.place || 'sea', wind: { from: 0, kn: 12, ...(sc.wind || {}) }, boat: sc.boat, sim: sc.sim === false ? null : sc.sim || true, cam: view(camName) || sc.cam || 'hero' })
    if (sc.boatId) boat.load(sc.boatId)
    boat.moving = sc.sim !== false
    boat.airflow(!!sc.flow); boat.forces(!!sc.forces)
    if (sc.glow) { boat.sailGlow('jib', 'leech'); boat.lineGlow('jibsheet_p') }
    boat.sailStripes(!!sc.stripes)
    let off2 = () => {}
    if (sc.tack) { const id = setInterval(() => { sim.course = sim.course === 45 ? 315 : 45 }, 9000); off2 = () => clearInterval(id) }
    const id = setInterval(() => { const o = sim.out; setOut(sim.active ? `${o.pointOfSail} · ${o.tack} tack · twa ${o.twa.toFixed(0)}° awa ${o.awa.toFixed(0)}° · ${o.speed.toFixed(1)} kn · heel ${o.heel.toFixed(0)}° · luff ${o.luffing.toFixed(2)} stall ${o.stalled.toFixed(2)} · boom ${boat.state.boom.toFixed(0)}°` : 'sim off') }, 300)
    if (world.still) boat.ready.then(() => world.renderOnce(3))
    return () => { clearInterval(id); off2() }
  }, [world, name])
  return <div className="w3d-panel" style={{ position: 'absolute', left: 12, bottom: 12, fontSize: 11 }}>{name} · {out}</div>
}
// one entry per scene; the camera comes from the hash after '@'
const all = {}
for (const k of Object.keys(SCENES)) all[k] = () => <Bench name={k + (location.hash.includes('@') ? '@' + location.hash.split('@')[1] : '')} />
export default all
