import { createServer } from 'vite'
import path from 'node:path'
const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const React = (await import('react')).default
const { renderToStaticMarkup } = await import('react-dom/server')
const { MODULES } = await server.ssrLoadModule(path.resolve('src/content/course.js'))
for (const m of MODULES) for (const l of m.lessons) { console.log(`== ${l.id} ${l.title}`); l.steps.forEach((s, i) => {
  let b = ''; try { b = s.body ? renderToStaticMarkup(s.body) : '' } catch (e) { b = 'ERR' }
  console.log(`  ${i+1} ${s.kind} | ${s.title} | body:${b ? b.length : 0}${b.includes('<svg') ? ' SVG' : ''} render:${!!s.render}${s.free ? ' free' : ''}`) }) }
await server.close()
