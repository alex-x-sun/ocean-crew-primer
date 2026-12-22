import { lazy } from 'react'

// A chapter names its scenes without loading them: `const kit = scenes(() => import('./scenes/kit.jsx'))`,
// then `scene: kit.LifeJacket`. The scene file (and three.js behind it) is fetched when a step that uses
// it is first shown, so the cover and the contents page stay light. `Scene.preload()` fetches it early.
// A scene file that will not load usually means the site was updated while this page was open (the old
// file names are gone). Reload once to pick up the new version; never loop.
function staleReload() {
  try {
    if (!navigator.onLine) return
    const k = 'ocean-crew-primer:reloaded', last = +sessionStorage.getItem(k) || 0
    if (Date.now() - last < 60000) return
    sessionStorage.setItem(k, String(Date.now()))
    location.reload()
  } catch { /* no storage: leave the page as it is */ }
}

export function scenes(load) {
  const made = {}
  return new Proxy({}, {
    get(_, name) {
      if (typeof name !== 'string') return undefined
      if (!made[name]) {
        made[name] = lazy(() => load().then((m) => {
          if (!m[name]) throw new Error('No scene called ' + name)
          return { default: m[name] }
        }, (err) => { staleReload(); throw err }))
        made[name].preload = () => { load().catch(() => {}) }
      }
      return made[name]
    },
  })
}
