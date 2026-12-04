// Build the printable pocket guide from the built site:
//   npm run build && node scripts/build-guide.mjs
// Writes public/pocket-guide-a5.pdf (one A5 page per sheet) and
// public/pocket-guide-booklet-a4.pdf (A4 landscape, 2-up in booklet order: print double-sided,
// flip on the short edge, fold and staple). Rebuild the site afterwards so dist/ carries the PDFs.
// Needs a Chromium: set CHROME_PATH, or have Google Chrome installed.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { writeFile } from 'node:fs/promises'

const server = await preview({ preview: { port: 4399, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:4399/#/print')
  await page.waitForFunction(() => window.__guideReady === true, null, { timeout: 20000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  const a5 = await page.pdf({ preferCSSPageSize: true, printBackground: true })
  await writeFile('public/pocket-guide-a5.pdf', a5)

  // Booklet imposition: pad to a multiple of 4, then pair pages for saddle stitching.
  const src = await PDFDocument.load(a5)
  const n = src.getPageCount()
  const total = Math.ceil(n / 4) * 4
  const out = await PDFDocument.create()
  const [w, h] = [841.89, 595.28] // A4 landscape, points
  const embedded = await out.embedPages(src.getPages())
  const at = (i) => (i < n ? embedded[i] : null)
  for (let s = 0; s < total / 2; s++) {
    const left = s % 2 === 0 ? total - 1 - s : s
    const right = s % 2 === 0 ? s : total - 1 - s
    const sheet = out.addPage([w, h])
    for (const [idx, x] of [[left, 0], [right, w / 2]]) {
      const p = at(idx)
      if (!p) continue
      const k = Math.min(w / 2 / p.width, h / p.height)
      sheet.drawPage(p, { x: x + (w / 2 - p.width * k) / 2, y: (h - p.height * k) / 2, width: p.width * k, height: p.height * k })
    }
  }
  await writeFile('public/pocket-guide-booklet-a4.pdf', await out.save())
  console.log(`pocket guide: ${n} A5 pages, booklet ${total / 2} A4 sides`)
} finally {
  await browser.close()
  await new Promise((r) => server.httpServer.close(r))
}
