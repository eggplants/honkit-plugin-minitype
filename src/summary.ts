interface PartEntry {
  kind: 'part'
  title: string
}

interface ArticleEntry {
  kind: 'article'
  /** Text of the link in SUMMARY.md */
  title: string
  /** Path of the Markdown file, relative to the book root */
  path: string
  /** 0 for a top-level article, 1 for its children, and so on */
  depth: number
}

export type SummaryEntry = PartEntry | ArticleEntry

const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/
const ITEM = /^(\s*)[-*+]\s+\[(.*)\]\(([^)]*)\)\s*$/

/**
 * Read SUMMARY.md the way HonKit does: a heading starts a part, and the
 * nesting of the list decides the depth of an article. HonKit's plugin API
 * hides the parts, so the file is read again here.
 *
 * Items that point nowhere or outside the book (a URL) have no page to
 * typeset and are left out, but their children stay.
 */
export function parseSummary(markdown: string): SummaryEntry[] {
  const entries: SummaryEntry[] = []
  /** Indent width of each open list level */
  const indents: number[] = []
  let seenContent = false
  let inFence = false

  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) {
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      // "# Summary" on top is the title of the file, not a part
      if (seenContent || heading[1].length > 1) {
        entries.push({ kind: 'part', title: stripInline(heading[2]) })
        indents.length = 0
      }
      seenContent = true
      continue
    }

    const item = ITEM.exec(line)
    if (!item) {
      continue
    }
    seenContent = true

    const indent = measureIndent(item[1])
    while (indents.length && indents[indents.length - 1] > indent) {
      indents.pop()
    }
    if (!indents.length || indents[indents.length - 1] < indent) {
      indents.push(indent)
    }
    const depth = indents.length - 1

    const target = item[3].trim().replace(/#.*$/, '')
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || !/\.(md|markdown)$/i.test(target)) {
      continue
    }
    entries.push({
      kind: 'article',
      title: stripInline(item[2]),
      path: target.replace(/^\.\//, ''),
      depth,
    })
  }
  return entries
}

/** A tab counts as four columns, like in HonKit's list parser. */
function measureIndent(whitespace: string): number {
  return whitespace.replace(/\t/g, '    ').length
}

/** Plain text of a title that may carry inline Markdown such as `code`. */
function stripInline(text: string): string {
  return text.replace(/`([^`]*)`/g, '$1').trim()
}
