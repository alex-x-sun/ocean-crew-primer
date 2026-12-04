import { PointsOfSail, SailAnatomy, TellTaleSail, Balance, HeelView } from '../src/shared/diagrams/SailDiagrams.jsx'
const box = { width: 300, display: 'inline-block', verticalAlign: 'top', border: '1px solid #ddd', margin: 4 }
export default function G() {
  return <div>
    <div style={box}><PointsOfSail /></div>
    <div style={box}><SailAnatomy /></div>
    <div style={box}><TellTaleSail ww={['stream','flutter','flutter']} lw={['stream','stream','flutter']} twist={0.8} car={0.8} /></div>
    <div style={box}><Balance mode="weather" /></div>
    <div style={box}><Balance mode="lee" /></div>
    <div style={box}><HeelView picked="high" /></div>
  </div>
}
