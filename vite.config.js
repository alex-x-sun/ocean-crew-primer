import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'

// Writes the offline file list into dist/sw.js: every built file except the 3D boat models, plus a hash
// of them all (models included) as the cache version. A model is saved the first time its boat is shown,
// so nobody downloads boats they never pick.
function precacheManifest() {
  let outDir
  return {
    name: 'precache-manifest',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const swPath = join(outDir, 'sw.js')
      try { statSync(swPath) } catch { return }
      const skip = /(^|\/)(sw\.js|og-image\.png|\.DS_Store)$/
      const files = []
      const walk = (d) => readdirSync(d).forEach((f) => {
        const p = join(d, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (!skip.test(relative(outDir, p))) files.push(p)
      })
      walk(outDir)
      const h = createHash('sha256')
      const urls = files.sort().map((p) => { h.update(readFileSync(p)); return './' + relative(outDir, p).split('\\').join('/') })
        .filter((u) => !u.startsWith('./models/'))
      urls.unshift('./')
      const sw = readFileSync(swPath, 'utf8')
        .replace('__SW_VERSION__', h.digest('hex').slice(0, 12))
        .replace('self.__PRECACHE__ || []', JSON.stringify(urls))
      writeFileSync(swPath, sw)
    },
  }
}

// v2 (default) = nautical theme. VITE_THEME=classic builds the v1 look.
const theme = process.env.VITE_THEME || 'nautical'
const nautical = theme === 'nautical'

export default defineConfig({
  base: './',
  resolve: { alias: { 'theme-extra.css': new URL(nautical ? './src/themes/nautical.css' : './src/themes/none.css', import.meta.url).pathname } },
  define: { 'import.meta.env.VITE_THEME': JSON.stringify(theme) },
  plugins: [react(), tailwindcss(), precacheManifest()],
  // three.js in a chunk of its own: it changes far less often than the lessons, so returning visitors keep it cached
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } } },
})
