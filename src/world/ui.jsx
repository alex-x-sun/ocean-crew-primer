// Controls a scene lays over the 3D canvas, in the page's own style (ink outlines, card colour, mono labels).
//   <Panel at="br|bl|tr|tl|bc|tc" title>…</Panel>      a card pinned to a corner of the stage
//   <Slider label value onChange min max step unit left right />
//   <Btn on onClick>…</Btn> · <Seg options={[{ id, label }] | ['a','b']} value onChange />
//   <Call who="Skipper" text="Ready about?" at="tc" tone="call|reply|alarm" />    a shouted call
//   <Readout label value unit tone /> · <Hint>one line telling what to do</Hint>
const cx = (...a) => a.filter(Boolean).join(' ')

export function Panel({ at = 'br', title, className, children, style }) {
  return (
    <div className={cx('w3d-panel', 'w3d-at-' + at, className)} style={style}>
      {title && <div className="w3d-panel-title">{title}</div>}
      {children}
    </div>
  )
}

export function Slider({ label, value, onChange, min = 0, max = 1, step = 0.01, unit = '', left, right, format }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <label className="w3d-slider">
      <span className="w3d-slider-top">
        <span className="w3d-lbl">{label}</span>
        <span className="w3d-slider-val">{format ? format(value) : Math.round(value * 100) / 100}{unit}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--pct': pct + '%' }}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
      {(left || right) && <span className="w3d-slider-ends"><span>{left}</span><span>{right}</span></span>}
    </label>
  )
}

export function Btn({ on, tone, className, children, ...rest }) {
  return <button type="button" className={cx('w3d-btn', on && 'on', tone && 'w3d-btn-' + tone, className)} {...rest}>{children}</button>
}

export function Seg({ options, value, onChange, label }) {
  const opts = options.map((o) => (typeof o === 'object' ? o : { id: o, label: String(o) }))
  return (
    <div className="w3d-seg-wrap">
      {label && <span className="w3d-lbl">{label}</span>}
      <div className="w3d-seg" role="group" aria-label={label}>
        {opts.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} className={cx(o.id === value && 'on')} onClick={() => onChange(o.id)}>{o.label}</button>)}
      </div>
    </div>
  )
}

export function Call({ who, text, at = 'tc', tone = 'call' }) {
  if (!text) return null
  return (
    <div key={text} className={cx('w3d-call', 'w3d-at-' + at, 'w3d-call-' + tone)} role="status">
      {who && <span className="w3d-call-who">{who}</span>}
      <span className="w3d-call-text">{text}</span>
    </div>
  )
}

export function Readout({ label, value, unit, tone }) {
  return (
    <div className={cx('w3d-readout', tone && 'w3d-tone-' + tone)}>
      <span className="w3d-lbl">{label}</span>
      <span className="w3d-readout-v">{value}{unit && <small>{unit}</small>}</span>
    </div>
  )
}

export function Hint({ at = 'tc', children }) {
  return <div className={cx('w3d-hint', 'w3d-at-' + at)}><span className="w3d-hint-dot" aria-hidden="true" />{children}</div>
}
