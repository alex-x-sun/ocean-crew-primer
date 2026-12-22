// Progress persisted in localStorage (no login, no backend): just which lessons have been visited.
import { useEffect, useState, useCallback } from 'react'
import { BRAND as B } from './brand.js'
const KEY = `${B.storageKey}:v2`
const empty = { lessons: {} }
function load() {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return { ...empty } }
}
let state = typeof localStorage !== 'undefined' ? load() : { ...empty }
const subs = new Set()
function save(next) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode */ }
  subs.forEach((f) => f(state))
}
export function useProgress() {
  const [s, setS] = useState(state)
  useEffect(() => { subs.add(setS); return () => subs.delete(setS) }, [])
  const completeLesson = useCallback((id) => save({ ...state, lessons: { ...state.lessons, [id]: Date.now() } }), [])
  const reset = useCallback(() => save({ ...empty }), [])
  return { ...s, completeLesson, reset }
}
