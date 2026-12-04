import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// SINGLEFILE=1 builds one self-contained index.html (used for the hosted preview).
const single = process.env.SINGLEFILE === '1'

// v2 (default) = nautical theme. VITE_THEME=classic builds the v1 look.
const theme = process.env.VITE_THEME || 'nautical'
const nautical = theme === 'nautical'

export default defineConfig({
  base: './',
  resolve: { alias: { 'theme-extra.css': new URL(nautical ? './src/themes/nautical.css' : './src/themes/none.css', import.meta.url).pathname } },
  define: { 'import.meta.env.VITE_THEME': JSON.stringify(theme) },
  plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
})
