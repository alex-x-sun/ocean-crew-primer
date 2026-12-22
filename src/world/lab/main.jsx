// Entry of lab.html: the 3D bench on its own, without the course (dev only; not part of the build).
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../index.css'
import '../../study.css'
import Lab from './index.jsx'

function Root() {
  const read = () => location.hash.replace(/^#\/?(lab\/?)?/, '').split('/')
  const [r, setR] = useState(read)
  useEffect(() => { const f = () => setR(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return <div className="study"><Lab file={r[0]} name={r[1]} /></div>
}
createRoot(document.getElementById('root')).render(<Root />)
