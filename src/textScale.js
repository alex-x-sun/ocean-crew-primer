// Text size chosen in the top bar, shared with diagrams that size their own label boxes.
import { useSyncExternalStore } from 'react'
let k = 1.125
const subs = new Set()
export const setTextScale = (v) => { k = v; document.documentElement.style.setProperty('--tk', String(v)); subs.forEach((f) => f()) }
export const useTextScale = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => k, () => k)
