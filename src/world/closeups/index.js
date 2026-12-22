// Close-ups: bench models shown on their own (place: 'studio').
//
//   world.closeups.show('winch' | 'cleat' | 'clutch' | 'lifejacket', opts) → the model (see each class's header);
//       it is added to the scene at opts.at (default the origin), standing on the floor; the learner's boat is hidden
//       while a close-up is on show (opts.hideBoat: false keeps it). Use with world.reset({ place: 'studio', cam: model.view }).
//   world.closeups.current        the model on show, or null
//   world.closeups.reset()        remove it (world.reset() calls this)
//   world.closeups.light(on)      bench light and shadow floor, for worlds whose env has no 'studio' place
import { Winch } from './Winch.js'
import { Cleat } from './Cleat.js'
import { Clutch } from './Clutch.js'
import { LifeJacket } from './LifeJacket.js'
import { ensureEnvironment, benchLight } from './util.js'
import { disposeTree } from '../merge.js'

export { Winch, Cleat, Clutch, LifeJacket }
const KINDS = { winch: Winch, cleat: Cleat, clutch: Clutch, lifejacket: LifeJacket }

export function install(world) {
  let undoEnv = null, undoLight = null, hidBoat = false
  const api = {
    current: null,
    show(kind, opts = {}) {
      api.reset()
      undoEnv = ensureEnvironment(world)
      const m = new KINDS[kind](world, opts)
      if (opts.at) m.root.position.copy(opts.at)
      m.root.position.y += m.lift || 0 // each model stands on its own piece of deck: lift it so that sits on the floor
      if (world.boat?.inner && opts.hideBoat !== false) { world.boat.inner.visible = false; hidBoat = true }
      world.scene.add(m.root)
      api.current = m
      return m
    },
    light(on = true) { undoLight?.(); undoLight = on ? benchLight(world) : null },
    reset() { const old = api.current; old?.dispose(); if (old?.root) disposeTree(old.root) /* free the bench model's GPU buffers: 13 geometries a visit otherwise */; api.current = null; if (hidBoat) { world.boat.inner.visible = true; hidBoat = false } undoLight?.(); undoLight = null; undoEnv?.(); undoEnv = null },
  }
  world.closeups = api
  return api
}
