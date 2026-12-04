import { SearchPattern, MooringLines, Cleat, WatchClock, DayShape, ROW, RowScenario, BlindSpots } from '../src/shared/diagrams/Misc.jsx'
import DeckMap from '../src/shared/diagrams/DeckMap.jsx'
const box = { width: 300, display: 'inline-block', verticalAlign: 'top', border: '1px solid #ddd', margin: 3 }
export default function G() {
  return <div>
    <div style={box}><SearchPattern kind="expanding" /></div>
    <div style={box}><SearchPattern kind="sector" /></div>
    <div style={box}><MooringLines /><Cleat /></div>
    <div style={box}><WatchClock hour={2} /></div>
    <div style={{...box, width: 100}}><DayShape kind="cylinder" /><DayShape kind="hourglass" /></div>
    {ROW.map(r => <div key={r.id} style={box}><RowScenario sc={r} reveal /></div>)}
    <div style={{...box, width: 200}}><DeckMap overlay={<BlindSpots />} /></div>
  </div>
}
