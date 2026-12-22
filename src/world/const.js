// Shared constants of the 3D world (see docs/3d.md for the conventions).
import * as THREE from 'three'

export const PAPER = 0xf1ece1 // the page colour: the scene fades into it, so the canvas has no visible edge
export const D2R = Math.PI / 180
/** Unit vector pointing where a compass bearing points (0 = north = -Z, 90 = east = +X). */
export const bearingVec = (deg, out = new THREE.Vector3()) => out.set(Math.sin(deg * D2R), 0, -Math.cos(deg * D2R))
// Tick order: lower runs first. The sailing model and the boat use the default (0); the camera follows
// the boat, labels follow the camera.
export const ORDER = { env: -10, sim: 0, cam: 50, fx: 55, spots: 60 }
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Signed shortest difference between two angles in degrees, -180..180. */
export const angDiff = (a, b) => ((a - b + 540) % 360) - 180
