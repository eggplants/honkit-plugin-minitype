import fs from 'node:fs'
import path from 'node:path'
import { box, caption, code, command, image, mdString, ratio, url } from '@minitype/minitype'
import type {
  Block,
  BlockExtender,
  InlineOrExtender,
  MarkdownMapping,
  Text,
} from '@minitype/minitype'
import { common, createLowlight } from 'lowlight'
import { codeBoxStyle, codeSpanStyle, quoteBoxStyle } from './style.ts'

// The languages minitype can colour are those of lowlight's common set, and it stops on any other
const lowlight = createLowlight(common)

/** The info string of a fenced code block */
function highlightLanguage(lang: string | undefined): string {
  const name = lang?.trim().split(/\s+/)[0]
  // Without a language minitype would guess one, and colour console output like code
  return name && lowlight.registered(name) ? name : 'plaintext'
}

const REMOTE = /^[a-z][a-z0-9+.-]*:/i
const HEADINGS = ['h1', 'h2', 'h3', 'h4'] as const

/**
 * Identifier that links to a page use as their destination.
 *
 * @param file Page, relative to the root of the book
 */
export function pageId(file: string): string {
  return `page:${file.replace(/\\/g, '/')}`
}

/**
 * Smooth over what the book's Markdown has and minitype's Markdown does not:
 * inline `<code>` (HonKit books use it where a table cell has to show a `|`),
 * quotations, and comments. Fenced code is left alone.
 */
export function normalizeMarkdown(markdown: string): string {
  const out: string[] = []
  let fence: string | null = null
  let quoting = false
  for (const line of markdown.split(/\r?\n/)) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) {
        fence = null
      }
      out.push(line)
      continue
    }
    // minitype's Markdown has no quotation, but it has containers
    const quoted = /^ {0,3}>\s?(.*)$/.exec(line)
    if (quoted && !marker) {
      if (!quoting) {
        out.push(':::quote')
        quoting = true
      }
      out.push(quoted[1])
      continue
    }
    if (quoting) {
      out.push(':::', '')
      quoting = false
    }
    if (marker) {
      fence = marker
      out.push(line)
      continue
    }
    const inTable = /^\s*\|/.test(line)
    out.push(
      line
        .replace(/<!--.*?-->/g, '')
        .replace(/<code>(.*?)<\/code>/g, (_, body: string) =>
          toCodeSpan(decodeEntities(body), inTable),
        ),
    )
  }
  if (quoting) {
    out.push(':::')
  }
  return out.join('\n')
}

// Marks that command output often prints, with a look-alike that the fonts of minitype have
const LOOKALIKES = new Map([
  ['✔', '✓'], // ✔ -> ✓
  ['✗', '×'], // ✗ -> ×
  ['✘', '×'], // ✘ -> ×
  ['⇢', '→'], // ⇢ -> →
  ['➜', '→'], // ➜ -> →
  ['❯', '›'], // ❯ -> ›
])

function useAvailableGlyphs(text: string): string {
  return text.replace(/[✔✗✘⇢➜❯]/g, char => LOOKALIKES.get(char) ?? char)
}

/** The font of code has no glyph for a tab, so a tab becomes the spaces up to the next multiple of four. */
function expandTabs(source: string): string {
  return source
    .split('\n')
    .map(line => {
      let column = 0
      let expanded = ''
      for (const char of line) {
        if (char === '\t') {
          const width = 4 - (column % 4)
          expanded += ' '.repeat(width)
          column += width
        } else {
          expanded += char
          column += 1
        }
      }
      return expanded
    })
    .join('\n')
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

/** A Markdown code span that holds `text`, with the `|` of a table cell escaped. */
function toCodeSpan(text: string, inTable: boolean): string {
  const body = inTable ? text.replace(/\|/g, '\\|') : text
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length))
  const fence = '`'.repeat(longest + 1)
  const pad = body.startsWith('`') || body.endsWith('`') ? ' ' : ''
  return `${fence}${pad}${body}${pad}${fence}`
}

interface PageOptions {
  /** Absolute path of the book's source directory */
  root: string
  /** Page being converted, relative to root */
  file: string
  /** Levels to push the page's headings down by */
  shift: number
  /** Pages that are in the PDF, relative to root */
  pages: ReadonlySet<string>
  rasterizeSvg: (svgFile: string) => string
  warn: (message: string) => void
}

function createMapping({
  root,
  file,
  shift,
  pages,
  rasterizeSvg,
  warn,
}: PageOptions): MarkdownMapping {
  const dir = path.posix.dirname(file)
  const heading =
    (level: number) =>
    (inlines: InlineOrExtender[]): Text => ({
      type: 'text',
      textType: HEADINGS[Math.min(4, level + shift) - 1],
      lines: [inlines],
    })

  return {
    h1: heading(1),
    h2: heading(2),
    h3: heading(3),
    h4: heading(4),
    code: (source, lang) =>
      box(
        [code(useAvailableGlyphs(expandTabs(source.replace(/\n+$/, ''))), highlightLanguage(lang))],
        codeBoxStyle(),
      ),
    containers: { quote: blocks => box(blocks, quoteBoxStyle()) },
    codespan: text => command(useAvailableGlyphs(text), { name: 'code', style: codeSpanStyle() }),
    link: (href, inlines) => {
      if (/^(https?|mailto):/i.test(href)) {
        return url(href, inlines)
      }
      if (REMOTE.test(href) || href.startsWith('#')) {
        return inlines
      }
      const target = path.posix.normalize(path.posix.join(dir, decodeURI(href.replace(/#.*$/, ''))))
      if (pages.has(target)) {
        return {
          ...command(inlines, { name: 'xref' }),
          link: { type: 'destination', destination: pageId(target) },
        }
      }
      return inlines
    },
    image: (src, alt) => {
      if (REMOTE.test(src)) {
        warn(`${file}: a remote image is left out of the PDF: ${src}`)
        return []
      }
      const absolute = path.resolve(root, dir, decodeURI(src.replace(/[?#].*$/, '')))
      if (!fs.existsSync(absolute)) {
        warn(`${file}: image not found: ${src}`)
        return []
      }
      let source = absolute
      if (/\.svg$/i.test(absolute)) {
        try {
          source = rasterizeSvg(absolute)
        } catch (error) {
          warn(
            `${file}: could not draw ${src}: ${error instanceof Error ? error.message : String(error)}`,
          )
          return []
        }
      }
      return [
        image(source, { width: ratio(0.92), align: 'center' }),
        ...(alt ? [caption([[alt]])] : []),
      ]
    },
  }
}

/**
 * Turn the Markdown of one page into blocks. The first heading carries the
 * page's identifier so that other pages can link to it.
 */
export function convertPage({
  markdown,
  ...options
}: PageOptions & { markdown: string }): (Block | BlockExtender)[] {
  const { blocks } = mdString(normalizeMarkdown(markdown), createMapping(options))
  const first = blocks.find(block => block.type === 'text' && /^h[1-4]$/.test(block.textType))
  if (first?.type === 'text') {
    first.id = pageId(options.file)
  }
  return blocks
}
