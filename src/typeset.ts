import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  em,
  fill,
  gray,
  headingInPage,
  minitype,
  newpage,
  p,
  page,
  pt,
  skipOnHeading,
  text,
  toc,
  vspace,
} from '@minitype/minitype'
import type { Block, BlockExtender, Flow, Group, HeadingLevel } from '@minitype/minitype'
import { convertPage } from './convert.ts'
import { BODY_FONT, createDocumentStyle, HEADING_FONT, SANS_FONT } from './style.ts'
import { parseSummary } from './summary.ts'
import { createSvgRasterizer } from './svg.ts'
import type { TypesetInput, TypesetResult } from './types.ts'

const LABELS = {
  ja: { contents: '目次' },
  en: { contents: 'Contents' },
}

/** The fonts that come with minitype, found through the package itself. */
function bundledFontDir(): string {
  const entry = fileURLToPath(import.meta.resolve('@minitype/minitype'))
  return path.resolve(path.dirname(entry), '..', 'fonts')
}

/**
 * Typeset the pages that SUMMARY.md lists into one PDF.
 *
 * minitype opens its font cache (font-caches.db) in the current directory,
 * so run this where that is fine: the plugin runs it in a child process.
 */
export async function typesetBook(input: TypesetInput): Promise<TypesetResult> {
  const warnings: string[] = []
  const warn = (message: string) => warnings.push(message)
  const labels = input.language?.toLowerCase().startsWith('ja') ? LABELS.ja : LABELS.en

  const fontDir = bundledFontDir()
  const rasterizeSvg = createSvgRasterizer({
    fontDir,
    cacheDir: input.cacheDir ?? path.join(os.tmpdir(), 'honkit-plugin-minitype'),
  })

  const summary = parseSummary(fs.readFileSync(path.join(input.root, input.summaryFile), 'utf8'))
  const articles = summary.filter(entry => entry.kind === 'article')
  const pages = new Set(articles.map(entry => entry.path))
  const hasParts = summary.some(entry => entry.kind === 'part')
  // Parts take the first level, so that chapters start one level down
  const chapterLevel: HeadingLevel = hasParts ? 2 : 1

  const body: (Block | BlockExtender)[] = []
  let started = false
  for (const entry of summary) {
    if (entry.kind === 'part') {
      if (started) {
        body.push(newpage())
      }
      started = true
      body.push(text('h1', [[entry.title]]))
      continue
    }
    const file = path.join(input.root, entry.path)
    if (!fs.existsSync(file)) {
      warn(`${entry.path}: listed in ${input.summaryFile} but not found`)
      continue
    }
    // A chapter starts a page, its sections follow on
    if (entry.depth === 0 && started) {
      body.push(newpage())
    }
    started = true
    body.push(
      ...convertPage({
        markdown: fs.readFileSync(file, 'utf8'),
        file: entry.path,
        root: input.root,
        shift: (hasParts ? 1 : 0) + entry.depth,
        pages,
        rasterizeSvg,
        warn,
      }),
    )
  }

  const runningHead = {
    size: pt(input.fontSize * 0.8),
    font: SANS_FONT,
    align: 'left',
  } as const
  const flows: Flow[] = [
    {
      type: 'flow',
      position: 'pillar',
      // The pillar is drawn from the top edge of the text area down, so lift it into the margin
      blockOffset: -input.fontSize * 1.1,
      blocks: [
        p([[headingInPage({ level: chapterLevel, select: 'first', fallback: true })]], {
          ...runningHead,
          effects: [fill(gray(45))],
        }),
      ],
      // no pillar where a part or a chapter opens
      page: (pageIndex, labelMap) =>
        pageIndex > 0 &&
        ([1, 2] as const)
          .filter(level => level <= chapterLevel)
          .every(level => skipOnHeading({ level })(pageIndex, labelMap)),
    },
    {
      type: 'flow',
      position: 'nombre',
      blocks: [p([[page]], { ...runningHead, align: 'center', effects: [fill(gray(45))] })],
      page: pageIndex => pageIndex > 0,
    },
  ]

  const groups: Group[] = []
  if (input.cover) {
    groups.push({ body: coverBlocks(input) })
  }
  const main: (Block | BlockExtender | Flow)[] = [...flows]
  if (input.toc) {
    main.push(
      p([[labels.contents]], { font: HEADING_FONT, size: pt(input.fontSize * 1.6), align: 'left' }),
      toc({
        filter: level => level <= chapterLevel + 1,
        levelSpaceBefore: { 1: hasParts ? 4 : 2.2, 2: 1.2, 3: 0.4 },
        levelStyles: tocStyles(input.fontSize, hasParts),
      }),
      newpage(),
    )
  }
  main.push(...body)
  groups.push({ body: main })

  const document = minitype(
    groups,
    createDocumentStyle({ size: input.size, fontSize: input.fontSize }),
    {
      fontDir,
      metadata: { title: input.title, author: input.author, subject: input.description },
    },
  )
  const pdf = await document.toPdf()
  const diagnostics = (await document.getDiagnostics()).map(diagnostic =>
    JSON.stringify(diagnostic),
  )
  return { pdf, pageCount: await document.getPageCount(), warnings, diagnostics }
}

/**
 * Entries of the table of contents: the top level in bold, the next ones
 * indented and lighter, so that the parts and chapters stand out.
 */
function tocStyles(fontSize: number, hasParts: boolean) {
  const size = pt(fontSize)
  const top = { font: HEADING_FONT, size, align: 'left' } as const
  const mid = { font: hasParts ? BODY_FONT : SANS_FONT, size, indent: em(hasParts ? 0.5 : 1) }
  const low = { font: BODY_FONT, size: pt(fontSize * 0.92), indent: em(hasParts ? 1.5 : 2) }
  return { 1: top, 2: hasParts ? mid : { ...mid, indent: em(1) }, 3: low }
}

function coverBlocks(input: TypesetInput): Block[] {
  const blocks: Block[] = [
    vspace(input.size === 'A4' ? 70 : 45),
    text('paragraph', [[input.title]], {
      font: HEADING_FONT,
      size: pt(input.fontSize * 2.8),
      lineHeight: em(1.3),
      align: 'left',
    }),
  ]
  if (input.description) {
    blocks.push(
      vspace(8),
      text('paragraph', [[input.description]], { size: pt(input.fontSize * 1.15), align: 'left' }),
    )
  }
  if (input.author) {
    blocks.push(
      vspace(18),
      text('paragraph', [[input.author]], {
        font: SANS_FONT,
        size: pt(input.fontSize),
        align: 'left',
      }),
    )
  }
  return blocks
}
