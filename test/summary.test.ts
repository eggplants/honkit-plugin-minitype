import { describe, expect, it } from 'vite-plus/test'
import { parseSummary } from '../src/summary.ts'

describe('parseSummary', () => {
  it('reads parts, articles and their depth', () => {
    const entries = parseSummary(`# Summary

- [はじめに](README.md)

## 第 1 部 準備

- [\`ghq\` の考え方](concept.md)
- [ひととおり](tour/README.md)
  - [\`ghq get\`: 取得](tour/get.md)
    - [深い](tour/deep.md)

## 第 2 部 取得

- [取得](get/README.md)
`)
    expect(entries).toEqual([
      { kind: 'article', title: 'はじめに', path: 'README.md', depth: 0 },
      { kind: 'part', title: '第 1 部 準備' },
      { kind: 'article', title: 'ghq の考え方', path: 'concept.md', depth: 0 },
      { kind: 'article', title: 'ひととおり', path: 'tour/README.md', depth: 0 },
      { kind: 'article', title: 'ghq get: 取得', path: 'tour/get.md', depth: 1 },
      { kind: 'article', title: '深い', path: 'tour/deep.md', depth: 2 },
      { kind: 'part', title: '第 2 部 取得' },
      { kind: 'article', title: '取得', path: 'get/README.md', depth: 0 },
    ])
  })

  it('does not take the title of the file for a part', () => {
    expect(parseSummary('# Summary\n\n* [A](a.md)\n')).toEqual([
      { kind: 'article', title: 'A', path: 'a.md', depth: 0 },
    ])
  })

  it('leaves out what has no page, and drops anchors and ./', () => {
    const entries = parseSummary(
      [
        '- [Site](https://example.com/x.md)',
        '- [Empty]()',
        '- [Dir](dir/)',
        '- [A](./a.md#top)',
      ].join('\n'),
    )
    expect(entries).toEqual([{ kind: 'article', title: 'A', path: 'a.md', depth: 0 }])
  })

  it('counts four columns for a tab and ignores code fences', () => {
    const entries = parseSummary(
      '- [A](a.md)\n\t- [B](b.md)\n```\n- [C](c.md)\n```\n    - [D](d.md)\n',
    )
    expect(entries.map(entry => entry.kind === 'article' && [entry.path, entry.depth])).toEqual([
      ['a.md', 0],
      ['b.md', 1],
      ['d.md', 1],
    ])
  })
})
