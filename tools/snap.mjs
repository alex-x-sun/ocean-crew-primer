// Dev helper: render a JSX module's named export to static HTML and screenshot it with headless Chrome.
// usage: node tools/snap.mjs <module> <exportName> <out.png> [width] [height] [propsJSON]
import { createServer } from 'vite'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
const [mod, exp = 'default', out = '/tmp/snap.png', w = '600', h = '900', props = '{}'] = process.argv.slice(2)
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
  const React = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const m = await server.ssrLoadModule(path.resolve(mod))
  const html = renderToStaticMarkup(React.createElement(m[exp], JSON.parse(props)))
  const file = '/tmp/snap.html'
  writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:Inter,Arial,sans-serif}svg{width:100%;height:auto;display:block}</style></head><body>${html}</body></html>`)
  execFileSync('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--window-size=${w},${h}`, `--screenshot=${out}`, 'file://' + file], { stdio: 'ignore' })
  console.log('wrote', out)
} finally { await server.close() }
