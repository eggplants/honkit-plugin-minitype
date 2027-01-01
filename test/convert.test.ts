import { describe, expect, it } from 'vite-plus/test'
import { normalizeMarkdown, pageId } from '../src/convert.ts'

describe('normalizeMarkdown', () => {
  it('turns <code> into a code span, and escapes | in a table row', () => {
    expect(normalizeMarkdown('a <code>x</code> b')).toBe('a `x` b')
    expect(normalizeMarkdown('| <code>a|b</code> | c |')).toBe('| `a\\|b` | c |')
  })

  it('keeps a backtick inside a code span', () => {
    expect(normalizeMarkdown('<code>`x`</code>')).toBe('`` `x` ``')
  })

  it('decodes the entities a <code> holds', () => {
    expect(normalizeMarkdown('<code>a &lt;b&gt; &amp;</code>')).toBe('`a <b> &`')
  })

  it('leaves fenced code alone', () => {
    const fenced = '```html\n<code>x</code>\n> not a quote\n```'
    expect(normalizeMarkdown(fenced)).toBe(fenced)
  })

  it('wraps a quotation in a container and drops comments', () => {
    expect(normalizeMarkdown('before\n> one\n> two\nafter <!-- note -->')).toBe(
      'before\n:::quote\none\ntwo\n:::\n\nafter ',
    )
  })
})

describe('pageId', () => {
  it('is the same for the page and for a link to it', () => {
    expect(pageId('get/hosts.md')).toBe('page:get/hosts.md')
  })
})
