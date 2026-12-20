// Generic UI + micro-interaction widgets used by every lesson.
import { useMemo, useState, useEffect } from 'react'
import { levels } from '../shared/tokens.js'
import { BRAND as B, appName } from '../brand.js'

export const cx = (...a) => a.filter(Boolean).join(' ')
export function shuffle(arr, seed = 1) {
  const a = [...arr]
  let s = seed * 9301 + 49297
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Answer order for choice questions: written with the right answer first, shown in a fixed shuffled order
// (the same every visit for the same question), so the position never gives the answer away.
const textOf = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' && 't' in x ? textOf(x.t) : x && x.props ? textOf(x.props.children) : Array.isArray(x) ? x.map(textOf).join('') : String(x ?? ''))
export function seedOf(...parts) {
  let h = 2166136261
  for (const ch of parts.map(textOf).join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return (h >>> 0) % 9973 + 1
}
export const answerOrder = (n, seed) => shuffle([...Array(n).keys()], seed)

export function LevelBadge({ level, long }) {
  const L = levels[level]
  if (!L) return null
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-bold text-ink border-[1.5px] border-ink/70" style={{ background: L.color + '2e' }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: L.color }} />
      {B.levels[level].name}{long && <span className="font-semibold opacity-90">· {B.levels[level].title}</span>}
      {!long && B.levels[level].short && <span className="font-semibold opacity-90">{B.levels[level].short}</span>}
    </span>
  )
}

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

export function Chip({ children, onClick, state, disabled }) {
  const st = state === 'ok' ? 'bg-emerald-600 text-white border-emerald-600' : state === 'bad' ? 'bg-alert text-white border-alert shake' : state === 'sel' ? 'bg-pop text-ink border-ink' : 'bg-white text-charcoal border-slate-300 hover:border-navy'
  return (
    <button disabled={disabled} onClick={onClick} className={cx('rounded-lg border-2 px-3 py-2 text-sm font-semibold text-left transition', st, disabled && 'opacity-60')}>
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

export function Done({ children = 'Nice work!' }) {
  return <div className="fade-in mt-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800">✓ {children}</div>
}

// ---------- Copy a score to share (open-source edition) ----------
export function ShareScore({ label, score, total, link }) {
  const [copied, setCopied] = useState(false)
  if (!B.shareScores) return null
  const text = `⚓ ${appName} — ${label}: ${score}/${total}${B.siteUrl ? ` | Test yourself: ${B.siteUrl}/${link ? '#/' + link : ''}` : ''}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(text) } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove()
    }
    setCopied(true); setTimeout(() => setCopied(false), 2500)
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Btn small kind="ghost" onClick={copy}>{copied ? '✓ Copied!' : '⧉ Copy score & challenge your crew'}</Btn>
    </div>
  )
}

// ---------- Multiple choice (single question) ----------
export function MCQ({ q, options, onDone, onMiss, hint }) {
  const [pick, setPick] = useState(null)
  const correct = pick != null && options[pick].ok
  const order = answerOrder(options.length, seedOf(q, ...options))
  return (
    <div>
      <div className="font-bold text-[0.9375rem] mb-2">{q}</div>
      <div className="grid gap-2">
        {order.map((i) => [options[i], i]).map(([o, i]) => (
          <Chip key={i} state={pick === i ? (o.ok ? 'ok' : 'bad') : correct && o.ok ? 'ok' : null} disabled={correct}
            onClick={() => { setPick(i); if (o.ok) onDone && onDone(); else onMiss && onMiss() }}>{o.t}</Chip>
        ))}
      </div>
      {pick != null && (
        <div className={cx('fade-in mt-2 text-sm rounded-lg px-3 py-2', correct ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>
          {correct ? '✓ ' : '✗ '}{options[pick].why || (correct ? 'Correct.' : 'Not quite — try again.')}
        </div>
      )}
      {hint && pick == null && <div className="text-xs text-slate-500 mt-2">{hint}</div>}
    </div>
  )
}

// ---------- A run of MCQs ----------
export function QuizSet({ questions, onDone }) {
  const [i, setI] = useState(0)
  const [ok, setOk] = useState(false)
  const q = questions[i]
  return (
    <div>
      <div className="text-xs font-bold text-slate-500 mb-2">Question {i + 1} of {questions.length}</div>
      <MCQ key={i} {...q} onDone={() => { setOk(true); if (i === questions.length - 1) onDone && onDone() }} />
      {ok && i < questions.length - 1 && <Btn small className="mt-3" onClick={() => { setI(i + 1); setOk(false) }}>Next question →</Btn>}
    </div>
  )
}

// ---------- Tap items in the right order ----------
export function Sequence({ prompt, items, onDone, wrongMsg, seed = 3 }) {
  const order = useMemo(() => shuffle(items.map((t, i) => ({ t, i })), seed), [items, seed])
  const [next, setNext] = useState(0)
  const [bad, setBad] = useState(null)
  const done = next >= items.length
  useEffect(() => { if (done) onDone && onDone() }, [done])
  return (
    <div>
      {prompt && <div className="font-bold text-[0.9375rem] mb-2">{prompt}</div>}
      <ol className="mb-3 space-y-1">
        {items.slice(0, next).map((t, i) => <li key={i} className="fade-in flex gap-2 text-sm font-semibold text-emerald-800"><span className="w-6 h-6 shrink-0 rounded-full bg-emerald-600 text-white grid place-items-center text-xs">{i + 1}</span>{typeof t === 'string' ? t : t.t}</li>)}
      </ol>
      {!done && <div className="grid gap-2 sm:grid-cols-2">
        {order.filter((o) => o.i >= next).map((o) => (
          <Chip key={o.i} state={bad === o.i ? 'bad' : null} onClick={() => { if (o.i === next) { setNext(next + 1); setBad(null) } else setBad(o.i) }}>{typeof o.t === 'string' ? o.t : o.t.t}</Chip>
        ))}
      </div>}
      {bad != null && !done && <div className="fade-in mt-2 text-sm rounded-lg px-3 py-2 bg-red-50 text-red-900">✗ {(typeof items[bad] !== 'string' && items[bad].why) || wrongMsg || 'Not yet — what has to happen before that?'}</div>}
      {done && <Done>Sequence locked in.</Done>}
    </div>
  )
}

// ---------- Sort items into buckets ----------
export function Sorter({ prompt, buckets, items, onDone, seed = 5 }) {
  const order = useMemo(() => shuffle(items, seed), [items, seed])
  const [placed, setPlaced] = useState({})
  const [bad, setBad] = useState(null)
  const done = Object.keys(placed).length === items.length
  useEffect(() => { if (done) onDone && onDone() }, [done])
  return (
    <div>
      {prompt && <div className="font-bold text-[0.9375rem] mb-2">{prompt}</div>}
      <div className="grid gap-2">
        {order.map((it) => {
          const p = placed[it.t]
          return (
            <div key={it.t} className={cx('rounded-lg border px-3 py-2 bg-white', p ? 'border-emerald-300' : 'border-slate-200', bad?.t === it.t && 'shake border-alert')}>
              <div className="text-sm font-semibold mb-1.5">{it.t}</div>
              {p ? <div className="text-xs font-bold text-emerald-700">✓ {buckets.find((b) => b.id === p).label}{it.why && <span className="font-normal text-slate-600"> — {it.why}</span>}</div> : (
                <div className="flex flex-wrap gap-1.5">
                  {buckets.map((b) => (
                    <button key={b.id} onClick={() => { if (b.id === it.b) { setPlaced({ ...placed, [it.t]: b.id }); setBad(null) } else setBad({ t: it.t, b: b.id }) }}
                      className="rounded-md px-2.5 py-1 text-xs font-bold border-2 hover:opacity-80" style={{ borderColor: b.color || '#14213D', color: b.color || '#14213D' }}>{b.label}</button>
                  ))}
                </div>
              )}
              {bad?.t === it.t && !p && <div className="text-xs text-red-800 mt-1">✗ {it.whyNot || 'Not there — think about who/where does this.'}</div>}
            </div>
          )
        })}
      </div>
      {done && <Done>All sorted.</Done>}
    </div>
  )
}

// ---------- Match pairs ----------
export function Matcher({ prompt, pairs, onDone, renderLeft, seed = 7 }) {
  const rights = useMemo(() => shuffle(pairs.map((p, i) => ({ t: p.right, i })), seed), [pairs, seed])
  const [sel, setSel] = useState(null)
  const [matched, setMatched] = useState({})
  const [bad, setBad] = useState(null)
  const done = Object.keys(matched).length === pairs.length
  useEffect(() => { if (done) onDone && onDone() }, [done])
  return (
    <div>
      {prompt && <div className="font-bold text-[0.9375rem] mb-2">{prompt}</div>}
      <div className="text-xs text-slate-500 mb-2">Tap an item on the left, then its match on the right.</div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="grid gap-2 content-start">
          {pairs.map((p, i) => (
            <Chip key={i} state={matched[i] != null ? 'ok' : sel === i ? 'sel' : null} disabled={matched[i] != null} onClick={() => { setSel(i); setBad(null) }}>
              {renderLeft ? renderLeft(p, i) : p.left}
            </Chip>
          ))}
        </div>
        <div className="grid gap-2 content-start">
          {rights.map((r) => {
            const used = Object.values(matched).includes(r.i)
            return (
              <Chip key={r.i} state={used ? 'ok' : bad === r.i ? 'bad' : null} disabled={used || sel == null}
                onClick={() => { if (sel === r.i || pairs[sel].right === r.t) { setMatched({ ...matched, [sel]: r.i }); setSel(null); setBad(null) } else setBad(r.i) }}>{r.t}</Chip>
            )
          })}
        </div>
      </div>
      {done && <Done>All matched.</Done>}
    </div>
  )
}

// ---------- Yes / No rapid fire ----------
export function YesNoDrill({ prompt, cards, yes = 'YES', no = 'NO', onDone }) {
  const [i, setI] = useState(0)
  const [ans, setAns] = useState(null)
  const [score, setScore] = useState(0)
  const c = cards[i]
  const finished = i >= cards.length
  useEffect(() => { if (finished) onDone && onDone() }, [finished])
  if (finished) return <Done>{score} / {cards.length} right first time. {score === cards.length ? 'Spot on!' : 'Review the ones you missed — when in doubt, SHOUT.'}</Done>
  return (
    <div>
      {prompt && <div className="font-bold text-[0.9375rem] mb-2">{prompt}</div>}
      <div className="text-xs font-bold text-slate-500 mb-1">{i + 1} / {cards.length}</div>
      <div className="rounded-xl bg-navy text-white p-4 min-h-24 text-[1rem] font-semibold fade-in" key={i}>{c.t}</div>
      {ans == null ? (
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Btn kind="red" onClick={() => { setAns(true); if (c.a) setScore(score + 1) }}>{yes}</Btn>
          <Btn kind="ghost" onClick={() => { setAns(false); if (!c.a) setScore(score + 1) }}>{no}</Btn>
        </div>
      ) : (
        <div className="fade-in mt-3">
          <div className={cx('rounded-lg px-3 py-2 text-sm', ans === c.a ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>
            {ans === c.a ? '✓ ' : '✗ '}<b>{c.a ? yes : no}.</b> {c.why}
          </div>
          <Btn small className="mt-2" onClick={() => { setI(i + 1); setAns(null) }}>Next →</Btn>
        </div>
      )}
    </div>
  )
}

// ---------- Visual step-through ----------
export function Stepper({ scenes, onDone }) {
  const [i, setI] = useState(0)
  const s = scenes[i]
  useEffect(() => { if (i === scenes.length - 1) onDone && onDone() }, [i])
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

// ---------- Info cards grid ----------
export function Cards({ cards }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 my-2">
      {cards.map((c, i) => (
        <div key={i} className={cx('rounded-xl border p-3 bg-white', c.tone === 'red' ? 'border-alert/40 border-l-4 border-l-alert' : 'border-slate-200')}>
          <div className={cx('font-extrabold text-sm mb-1 flex items-center gap-2', c.tone === 'red' ? 'text-alert' : 'text-navy')}>{c.title}{c.level && <LevelBadge level={c.level} />}</div>
          {Array.isArray(c.body) ? <ul className="text-[0.8438rem] space-y-1 list-disc pl-4">{c.body.map((b, k) => <li key={k}>{emph(b)}</li>)}</ul> : <div className="text-[0.8438rem] leading-snug">{c.body}</div>}
        </div>
      ))}
    </div>
  )
}

// ---------- Command call + role drill ----------
// calls: [{ call, meaning, actions: { [role]: { options:[...], answer: idx, why } } }]
export function CommandDrill({ calls, role, onDone, failure }) {
  const [i, setI] = useState(0)
  const [pick, setPick] = useState(null)
  const [fail, setFail] = useState(null)
  const finished = i >= calls.length
  useEffect(() => { if (finished) onDone && onDone() }, [finished])
  if (finished) return <Done>You played <b>{role}</b> through all {calls.length} calls.</Done>
  const c = calls[i]
  const a = c.actions[role]
  const ok = pick != null && pick === a.answer
  return (
    <div>
      <div className="flex gap-1 mb-2">{calls.map((k, n) => <div key={n} className={cx('flex-1 rounded-md px-1.5 py-1 text-[0.625rem] sm:text-[0.6875rem] font-bold text-center leading-tight', n < i ? 'bg-emerald-600 text-white' : n === i ? 'bg-navy text-white' : 'bg-slate-200 text-slate-500')}>{k.call}</div>)}</div>
      <div className="rounded-xl bg-navy text-white p-4 fade-in" key={i}>
        <div className="text-[0.6875rem] uppercase tracking-widest opacity-70">Watch leader calls</div>
        <div className="text-2xl font-black">“{c.call}”</div>
        {c.meaning && <div className="text-sm opacity-80 mt-1">{c.meaning}</div>}
      </div>
      <div className="font-bold text-sm mt-3 mb-2">You’re on <span className="text-l1">{role}</span>. What do you do?</div>
      <div className="grid gap-2">
        {answerOrder(a.options.length, seedOf(c.call, role, ...a.options)).map((k) => [a.options[k], k]).map(([o, k]) => (
          <Chip key={k} disabled={ok} state={pick === k ? (k === a.answer ? 'ok' : 'bad') : null}
            onClick={() => { setPick(k); if (failure && a.fail === k) setFail(failure) }}>{o}</Chip>
        ))}
      </div>
      {pick != null && (
        <div className={cx('fade-in mt-2 text-sm rounded-lg px-3 py-2', ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900')}>
          {ok ? '✓ ' + (a.why || 'Correct.') : '✗ ' + ((a.wrong && a.wrong[pick]) || 'Not at this call — listen for the command.')}
        </div>
      )}
      {fail && pick === a.fail && <div className="mt-2">{fail}</div>}
      {ok && <Btn small className="mt-3" onClick={() => { setI(i + 1); setPick(null); setFail(null) }}>{i === calls.length - 1 ? 'Finish' : 'Next call →'}</Btn>}
    </div>
  )
}
