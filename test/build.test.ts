import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'
import { buildFixture } from '../scripts/build-fixture.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'node_modules', '.cache', 'test-book')

describe('honkit build of the fixture book', () => {
  const result = buildFixture(out)

  it('succeeds and says what it did', () => {
    expect(result.status, result.stdout + result.stderr).toBe(0)
    expect(result.stdout).toContain('minitype: wrote book.pdf')
    // a page that is listed but cannot be drawn is reported, not silently dropped
    expect(result.stdout).toContain('image not found: missing.png')
  })

  it('writes a PDF for the Japanese book only', () => {
    const pdf = fs.readFileSync(path.join(out, 'ja', 'book.pdf'))
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(fs.existsSync(path.join(out, 'en', 'book.pdf'))).toBe(false)
    expect(fs.existsSync(path.join(out, 'book.pdf'))).toBe(false)
  })

  it('tells the browser of the PDF only where there is one', () => {
    const config = (lang: string) =>
      JSON.parse(
        /"minitype":(\{[^}]*\})/.exec(
          fs.readFileSync(path.join(out, lang, 'index.html'), 'utf8'),
        )?.[1] ?? 'null',
      )
    expect(config('ja').pdf).toBe('book.pdf')
    expect(config('en').pdf).toBeNull()
  })

  it('does nothing when MINITYPE_PDF=0', () => {
    const skipped = path.join(root, 'node_modules', '.cache', 'test-book-skipped')
    process.env.MINITYPE_PDF = '0'
    try {
      const skippedResult = buildFixture(skipped)
      expect(skippedResult.status, skippedResult.stdout + skippedResult.stderr).toBe(0)
    } finally {
      delete process.env.MINITYPE_PDF
    }
    expect(fs.existsSync(path.join(skipped, 'ja', 'book.pdf'))).toBe(false)
  })
})
