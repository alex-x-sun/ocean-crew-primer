// list crossings of a knot: node tools/xings.mjs <id>
import { createServer } from 'vite'
import path from 'node:path'
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const m = await server.ssrLoadModule(path.resolve('src/shared/diagrams/KnotArt.jsx'))
const k = m.ART[process.argv[2]]
const S = m.SAMPLES_PER
const samp = k.ropes.map((r) => m.samplePtsX(r.pts))
const segX = (a, b, c, d) => { const r = [b[0]-a[0], b[1]-a[1]], s = [d[0]-c[0], d[1]-c[1]]; const den = r[0]*s[1]-r[1]*s[0]; if (Math.abs(den) < 1e-9) return null; const t = ((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/den, u = ((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den; return t>=0&&t<=1&&u>=0&&u<=1 ? [a[0]+t*r[0], a[1]+t*r[1], t, u] : null }
for (let a = 0; a < samp.length; a++) for (let b = a; b < samp.length; b++) {
  const A = samp[a], B = samp[b]
  for (let i = 0; i < A.length-1; i++) for (let j = a===b ? i+3 : 0; j < B.length-1; j++) {
    const x = segX(A[i], A[i+1], B[j], B[j+1]); if (!x) continue
    const za = A[i][2]+(A[i+1][2]-A[i][2])*x[2], zb = B[j][2]+(B[j+1][2]-B[j][2])*x[3]
    console.log(`at (${x[0].toFixed(0)},${x[1].toFixed(0)})  r${a}@${(i/S).toFixed(2)} z=${za.toFixed(2)}  vs  r${b}@${(j/S).toFixed(2)} z=${zb.toFixed(2)}  -> top r${za>zb||(za===zb&&(a!==b?a>b:i>j))?a+'@'+(i/S).toFixed(1):b+'@'+(j/S).toFixed(1)}`)
  }
}
await server.close()
