import { KNOTS, KnotDiagram } from '../src/shared/diagrams/Knots.jsx'
export default function G() {
  return <div style={{display:'flex',flexWrap:'wrap'}}>{KNOTS.map(k => <div key={k.id} style={{width:300,height:260,overflow:'hidden',border:'1px solid #ddd',margin:3}}><div style={{font:'bold 13px Arial'}}>{k.name}</div><KnotDiagram id={k.id} /></div>)}</div>
}
