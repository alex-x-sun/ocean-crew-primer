// Progress persisted in localStorage (no login, no backend).
import { useEffect, useState, useCallback } from 'react'
import { BRAND as B } from './brand.js'
const KEY = `${B.storageKey}:v1`
const empty = { lessons: {}, capstone: null, showL3: true }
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
  const setCapstone = useCallback((c) => save({ ...state, capstone: c }), [])
  const setShowL3 = useCallback((v) => save({ ...state, showL3: v }), [])
  const reset = useCallback(() => save({ ...empty }), [])
  return { ...s, completeLesson, setCapstone, setShowL3, reset }
}
