// The wind over the water: not one number for the whole sea, but a field.
//
//   const aero = new Aero(game, sailing)        made by the runtime; also reachable as game.aero
//   aero.windAt(x, z, t) → { from, kn, shadow: 0..1, gust: 0..1 }
//       the base wind (easing through any scripted shift) with its slow swing and breathing, the travelling gusts and lulls, squalls,
//       and the WIND SHADOW of the land: in the lee of an island the wind is cut off for some ten to twenty-five times the island's
//       height downwind, torn and puffy along the edges of that lee, and bent a little round the ends of the land.
//   aero.shadowAt(x, z, from = base wind) → 0..1   the shadow alone (cheap: kept on a 30 m grid for each 6° of wind direction)
//   aero.calms(x, z) → [{ x, z, r, s }]            the glassy patches near a point, for the sea (env.setGusts takes s < 0 as a calm)
//   windAt(x, z, t)                                 module-level: the same, from the running game (a steady 12 kn before one runs)
import { D2R } from '../world/const.js'
import { heightAt } from './map.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const wrap360 = (a) => ((a % 360) + 360) % 360

const CELL = 30, BUCKET = 6
const STEPS = [20, 40, 62, 86, 112, 140, 172, 208, 248, 292, 340, 394, 454, 520, 594, 676, 768, 870, 984, 1110]
const TREES = 7 // what grows and stands on the land counts too
const FULL = 4, REACH = 12 // dead calm to FULL heights downwind of the top, gone by REACH heights

/** How much of the wind the land upwind takes away along one line of sight (0..1). */
function ray(x, z, fromDeg) {
  const ux = Math.sin(fromDeg * D2R), uz = -Math.cos(fromDeg * D2R) // towards where the wind comes from
  let s = 0
  for (const d of STEPS) {
    const h = heightAt(x + ux * d, z + uz * d)
    if (h < 0.8) continue
    const H = h + TREES
    const k = (1 - smooth(FULL * H, REACH * H, d)) * smooth(0.8, 5, h)
    if (k > s) s = k
    if (s > 0.98) break
  }
  return s
}

let current = null
export function windAt(x, z, t) { return current ? current.windAt(x, z, t) : { from: 0, kn: 12, shadow: 0, gust: 0 } }

export class Aero {
  constructor(game, sailing) {
    this.game = game; this.sailing = sailing
    this._grid = new Map()
    this._calms = []; this._calmT = -9; this._calmAt = null
    current = this
  }
  dispose() { if (current === this) current = null; this._grid.clear() }

  /** One grid point: the shadow and which way round the land the wind is bending. */
  _cell(ix, iz, b) {
    const key = ix + ',' + iz + ',' + b
    let c = this._grid.get(key)
    if (c) return c
    if (this._grid.size > 6000) this._grid.clear()
    const x = ix * CELL, z = iz * CELL, from = b * BUCKET
    const m = ray(x, z, from), l = ray(x, z, from - 9), r = ray(x, z, from + 9)
    c = { s: 0.5 * m + 0.25 * (l + r), bend: l - r }
    this._grid.set(key, c)
    return c
  }
  _sample(x, z, from) {
    const b = Math.round(wrap360(from) / BUCKET) % (360 / BUCKET)
    const gx = x / CELL, gz = z / CELL, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz
    const a = this._cell(ix, iz, b), b2 = this._cell(ix + 1, iz, b), c = this._cell(ix, iz + 1, b), d = this._cell(ix + 1, iz + 1, b)
    const w = (k) => (a[k] * (1 - fx) + b2[k] * fx) * (1 - fz) + (c[k] * (1 - fx) + d[k] * fx) * fz
    return { s: w('s'), bend: w('bend') }
  }
  shadowAt(x, z, from = this.sailing.base.from) { return this._sample(x, z, from).s }

  windAt(x, z, t = this.game.t || 0) {
    const sl = this.sailing, b = sl.base
    // never steady: a slow swing of a few degrees and a breath of a knot or two, in long bands that travel with the wind
    const ph = (x * 0.004 - z * 0.003)
    let from = b.from + 4 * Math.sin(t * 0.05 + ph) + 2.5 * Math.sin(t * 0.13 + 1.7 + ph * 2)
    let kn = b.kn * (1 + 0.07 * Math.sin(t * 0.21 + ph * 3) + 0.05 * Math.sin(t * 0.47 + 2 + ph))
    let gust = 0
    for (const g of sl.gusts) { // a gust has kn > 0, a lull kn < 0
      const u = (t - g.t0) / g.secs
      if (u <= 0 || u >= 1) continue
      const inside = g.r ? clamp(1.3 - Math.hypot(x - g.x, z - g.z) / g.r, 0, 1) : 1
      const add = g.kn * Math.sin(Math.PI * u) ** 0.6 * inside
      kn += add; if (add > 0) gust = Math.max(gust, clamp(add / 8, 0, 1))
      if (g.veer) from += g.veer * Math.sin(Math.PI * u) * inside // a gust often comes from a little further aft or ahead
    }
    for (const h of this.game.handles || []) { // squalls carry their own wind
      const q = h.thing.wind
      if (!q || !h.alive) continue
      const k = clamp(1.25 - Math.hypot(x - h.x, z - h.z) / q.r, 0, 1)
      if (k > 0) { gust = Math.max(gust, k * clamp((q.kn - kn) / 10, 0, 1)); kn = kn + (q.kn - kn) * k; if (q.from != null) from += wrap180(q.from - from) * k }
    }
    // the lee of the land
    const { s, bend } = this._sample(x, z, b.from)
    let shadow = s
    if (s > 0.01 || Math.abs(bend) > 0.01) {
      const edge = 4 * s * (1 - s) // strongest half-way in: the torn edge of the lee, where puffs come through and the wind hunts about
      const puff = Math.sin(t * 0.9 + x * 0.045) * Math.sin(t * 0.53 + z * 0.06 + 1.3)
      shadow = clamp(s - 0.28 * edge * puff, 0, 1)
      from += bend * 22 * (1 - 0.5 * s) + edge * 14 * Math.sin(t * 0.37 + x * 0.02 + z * 0.017)
      kn *= 1 - 0.88 * shadow
      if (edge * puff > 0.35) gust = Math.max(gust, 0.4 * edge)
    }
    return { from: wrap360(from), kn: Math.max(0, kn), shadow, gust }
  }

  /** The calm patches within sight of (x, z): at most three, the deepest first. Looked for once a second. */
  calms(x, z) {
    const t = this.game.t || 0, at = this._calmAt
    if (t - this._calmT < 1 && at && Math.hypot(at.x - x, at.z - z) < 200) return this._calms
    this._calmT = t; this._calmAt = { x, z }
    const from = this.sailing.base.from, found = [], G = 120, N = 5
    const cx = Math.round(x / G) * G, cz = Math.round(z / G) * G
    for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
      const px = cx + i * G, pz = cz + j * G
      if (heightAt(px, pz) > -1) continue // dry land and the beach need no glass
      const s = this._sample(px, pz, from).s
      if (s > 0.45) found.push({ x: px, z: pz, s, d: Math.hypot(px - x, pz - z) })
    }
    found.sort((a, b) => b.s - 0.0006 * b.d - (a.s - 0.0006 * a.d))
    const out = []
    for (const f of found) {
      if (out.length >= 3) break
      if (out.some((o) => Math.hypot(o.x - f.x, o.z - f.z) < 300)) continue
      out.push({ x: f.x, z: f.z, r: 260, s: -clamp(f.s * 1.15, 0, 1) })
    }
    this._calms = out
    return out
  }
}
