import { RotateCcw } from 'lucide-react'
import Button from '../common/Button'
import { colors, defaults } from './document'

const ranges = [
  ['size', 'Font size', 9, 14, 1, ' pt'],
  ['heading', 'Heading size', 12, 22, 1, ' pt'],
  ['line', 'Line spacing', 1.15, 1.8, .05, ''],
  ['spacing', 'Section spacing', 4, 28, 1, ' px'],
  ['margin', 'Page margins', 10, 28, 1, ' mm'],
]

export default function Design({ template, design, change }) {
  return (
    <section className="design-panel fields">
      <h2>Typography and layout</h2>
      <label>Font family
        <select aria-label="Font family" value={design.font} onChange={event => change({ ...design, font: event.target.value })}>
          {['Arial', 'Georgia', 'Times New Roman', 'Verdana'].map(font => <option key={font}>{font}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>Accent color</legend>
        {Object.entries(colors).map(([color, name]) => (
          <button key={color} aria-label={name} title={name} style={{ backgroundColor: color }}
            aria-pressed={design.accent === color} onClick={() => change({ ...design, accent: color })} />
        ))}
      </fieldset>
      {ranges.map(([key, label, min, max, step, unit]) => (
        <label key={key}>{label}<span aria-hidden="true">{design[key]}{unit}</span>
          <input type="range" aria-label={label} min={min} max={max} step={step} value={design[key]}
            onChange={event => change({ ...design, [key]: Number(event.target.value) })} />
        </label>
      ))}
      <Button variant="outline" onClick={() => change(defaults(template))}><RotateCcw size={16} />Reset design</Button>
    </section>
  )
}
