import { useEffect, useState } from 'react'
import Stage3D from '../Stage3D.jsx'

// Development bench: #/lab lists the demo files; #/lab/<file>/<name> runs one scene full-window.
// A demo file is src/world/lab/<file>.demo.jsx exporting default { name: SceneComponent, ... }.
// Files load on demand, so a broken demo does not take the others down.
const files = import.meta.glob('./*.demo.jsx')
const fileOf = (f) => files[`./${f}.demo.jsx`]

export default function Lab({ file, name }) {
  const [mod, setMod] = useState(null)
  useEffect(() => { setMod(null); fileOf(file)?.().then((m) => setMod(m.default)) }, [file])
  const Demo = mod && (mod[name] || Object.values(mod)[0])
  if (!fileOf(file)) return (
    <div className="p-6 text-[0.875rem]">
      <h1 className="font-extrabold mb-3">3D lab</h1>
      <ul className="space-y-1">{Object.keys(files).sort().map((k) => { const f = k.slice(2, -9); return <li key={k}><a className="underline" href={'#/lab/' + f}>{f}</a></li> })}</ul>
    </div>
  )
  if (!Demo) return null
  return (
    <div className="paper" style={{ position: 'fixed', inset: 0 }}>
      <Stage3D className="w3d-fill"><Demo /></Stage3D>
      {mod && Object.keys(mod).length > 1 && <div style={{ position: 'fixed', top: 6, left: 8, fontSize: 11 }}>{Object.keys(mod).map((k) => <a key={k} className="underline mr-2" href={`#/lab/${file}/${k}`}>{k}</a>)}</div>}
    </div>
  )
}
