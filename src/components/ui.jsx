// Generic UI + micro-interaction widgets used by every lesson.
import { useState } from 'react'

export const cx = (...a) => a.filter(Boolean).join(' ')
const textOf = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' && 't' in x ? textOf(x.t) : x && x.props ? textOf(x.props.children) : Array.isArray(x) ? x.map(textOf).join('') : String(x ?? ''))
export function Callout({ tone = 'info', title, children }) {
  const tones = {
    info: 'bg-[#e9f0f7] border-[#c3d6ea]',
    red: 'bg-[#fbebe7] border-[#ebbcb3]',
    tip: 'bg-[#e8efd9] border-[#c9d6b3]',
    ok: 'bg-[#e8efd9] border-[#c9d6b3]',
  }
  const head = { info: 'text-[#1f63a0]', red: 'text-[#a83a2c]', tip: 'text-[#24521c]', ok: 'text-[#24521c]' }
  const icon = { info: 'ℹ', red: '!', tip: '💡', ok: '✓' }
  return (
    <div className={cx('flex gap-2.5 rounded-[10px] border px-3 py-2.5 my-3 text-[0.8125rem]', tones[tone])}>
      <span className="shrink-0 w-7 h-7 rounded-md border-[1.5px] border-ink/70 bg-white/70 grid place-items-center text-[0.8125rem] font-black">{icon[tone]}</span>
      <div className="min-w-0">
        {title && <div className={cx('font-extrabold uppercase text-[0.6562rem] tracking-wider mb-0.5', head[tone])}>{title}</div>}
        <div className="leading-relaxed text-ink-2">{children}</div>
      </div>
    </div>
  )
}

export function Btn({ children, onClick, kind = 'primary', disabled, className = '', small }) {
  const k = {
    primary: 'pop bg-pop text-ink',
    ghost: 'soft text-ink hover:bg-white',
    red: 'pop bg-[#f6cfc7] text-ink',
    ok: 'pop bg-pop text-ink',
  }[kind]
  return (
    <button disabled={disabled} onClick={onClick} className={cx('rounded-lg font-bold disabled:opacity-40 disabled:cursor-not-allowed', small ? 'px-3 py-1.5 text-[0.8125rem]' : 'px-4 py-2.5 text-sm', k, className)}>
      {children}
    </button>
  )
}

// Light emphasis for plain-text lists, so long text isn't one even grey: a short lead-in before a colon,
// SHOUTED words, quoted calls and numbers with their units get the key-word style.
const EMPH = /(“[^”]{2,40}”|\b[A-Z][A-Z-]{1,}(?:\s+[A-Z][A-Z-]{1,})*\b|\b\d[\d,.]*(?:\s?[–-]\s?\d[\d,.]*)?\s?(?:ft|kt|knots?|kcal|min|minutes?|hours?|h|days?|miles?|m|L|°|%|turns?|lengths?)\b)/g
const SKIP = new Set(['OK', 'VHF', 'GPS', 'EPIRB', 'CCZ', 'RRS', 'MOB', 'AIS', 'L1', 'L2', 'L3'])
export function emph(text, lead_ = true) {
  if (typeof text !== 'string') return text
  let lead = null, rest = text
  const m = text.match(/^([^:.!?]{3,34}):\s/)
  if (lead_ && m && !/\d:\d/.test(m[0])) { lead = <b className="kw">{m[1]}:</b>; rest = text.slice(m[0].length - 1) }
  const out = []
  let last = 0, k = 0
  rest.replace(EMPH, (hit, _g, at) => {
    if (SKIP.has(hit)) return hit
    if (at > last) out.push(rest.slice(last, at))
    out.push(<b key={k++} className="kw">{hit}</b>)
    last = at + hit.length
    return hit
  })
  out.push(rest.slice(last))
  return <>{lead}{out}</>
}

export function Bullets({ items }) {
  return (
    <ul className="space-y-1.5 my-2">
      {items.map((t, i) => <li key={i} className="flex gap-2 text-[0.875rem] leading-snug"><span className="text-rust font-black">›</span><span>{emph(t)}</span></li>)}
    </ul>
  )
}

// ---------- Visual step-through ----------
export function Stepper({ scenes }) {
  const [i, setI] = useState(0)
  const s = scenes[i]
  return (
    <div>
      <div className="flex gap-1 mb-3">{scenes.map((_, k) => <div key={k} className={cx('h-1.5 flex-1 rounded-full', k <= i ? 'bg-l1' : 'bg-slate-200')} />)}</div>
      <div key={i} className="fade-in">
        <div className="text-xs font-bold text-slate-500">Step {i + 1} of {scenes.length}</div>
        <div className="font-extrabold text-lg text-navy mb-1">{s.title}</div>
        {s.visual && <div className="my-2">{s.visual}</div>}
        {s.body}
      </div>
      <div className="flex gap-2 mt-3">
        <Btn small kind="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>← Back</Btn>
        <Btn small disabled={i === scenes.length - 1} onClick={() => setI(i + 1)}>Next step →</Btn>
      </div>
    </div>
  )
}
