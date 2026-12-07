import { em, fill, gray, left, pageSizeToSize, physical, pt, rgb, solid } from '@minitype/minitype'
import type {
  BoxStyle,
  CommandStyle,
  DocumentStyle,
  Gap,
  PageSize,
  TextStyle,
} from '@minitype/minitype'

// Fonts that minitype ships in its fonts/ directory, named without the extension
export const BODY_FONT = 'SourceHanSerifJP-Regular'
export const HEADING_FONT = 'SourceHanSansJP-Bold'
export const SANS_FONT = 'SourceHanSansJP-Regular'
const CODE_FONT = 'NOTONOTO35HS-Regular'

const TEXT_COLOR = gray(12)
const MUTED_COLOR = gray(45)
const RULE_COLOR = gray(75)
const CODE_BACKGROUND = rgb(243, 244, 246)
const ACCENT = rgb(30, 90, 160)

/** The look of `code` in running text. */
export function codeSpanStyle(): Partial<CommandStyle> {
  return {
    font: CODE_FONT,
    scale: em(0.92),
    background: [fill(CODE_BACKGROUND)],
  }
}

/** The panel that a code block sits in; the block's own style has no room for a background. */
export function codeBoxStyle(): Partial<BoxStyle> {
  return {
    padding: physical(2.2, 3, 2.2, 3),
    background: [fill(CODE_BACKGROUND)],
    borderRadius: 1,
    splitable: true,
    gapRole: 'code',
  }
}

/** The bar and the indent that mark a quotation. */
export function quoteBoxStyle(): Partial<BoxStyle> {
  return {
    padding: physical(0.4, 0, 0.4, 3.5),
    border: left(solid(0.6, RULE_COLOR)),
    splitable: true,
    gapRole: 'paragraph',
  }
}

/**
 * Room between blocks, in mm. A heading has more above it than below, so that
 * it sits with the text it introduces.
 */
function gaps(): Gap[] {
  const body = [
    'paragraph',
    'code',
    'li1',
    'li2',
    'li3',
    'ol1',
    'ol2',
    'ol3',
    'table',
    'image',
    'box',
  ]
  const above = { h2: 7, h3: 5.5, h4: 4 }
  const below = { h1: 5, h2: 3, h3: 2.4, h4: 2 }
  const table = new Map<string, Gap>()
  const set = (before: string, after: string, mm: number) =>
    table.set(`${before}\0${after}`, [before, after, mm])

  for (const type of body) {
    for (const [heading, mm] of Object.entries(above)) {
      set(type, heading, mm)
    }
    for (const [heading, mm] of Object.entries(below)) {
      set(heading, type, mm)
    }
  }
  const pairs: [string, string, number][] = [
    ['h1', 'h2', 6],
    ['h2', 'h3', 3],
    ['h3', 'h4', 2],
    ['paragraph', 'paragraph', 2.2],
    ['paragraph', 'code', 2.4],
    ['code', 'paragraph', 2.8],
    ['paragraph', 'li1', 1.6],
    ['paragraph', 'ol1', 1.6],
    ['li1', 'paragraph', 2.4],
    ['ol1', 'paragraph', 2.4],
    ['li1', 'li1', 0.8],
    ['ol1', 'ol1', 0.8],
    ['li1', 'li2', 0.6],
    ['li2', 'li2', 0.6],
    ['li2', 'li1', 0.8],
    ['ol1', 'ol2', 0.6],
    ['ol2', 'ol2', 0.6],
    ['ol2', 'ol1', 0.8],
    ['paragraph', 'image', 3],
    ['image', 'caption', 1.2],
    ['caption', 'paragraph', 4],
    ['paragraph', 'table', 3],
    ['table', 'paragraph', 4],
  ]
  for (const [before, after, mm] of pairs) {
    set(before, after, mm)
  }
  return [...table.values()]
}

/**
 * Margins that follow the width of the paper, so that the same proportions
 * hold from A6 to A4.
 */
function pagePadding(size: PageSize) {
  const { width } = pageSizeToSize(size)
  const side = width * 0.115
  return physical(width * 0.13, side, width * 0.14, side)
}

/**
 * @param options.size Paper
 * @param options.fontSize Body text size in pt
 */
export function createDocumentStyle({
  size,
  fontSize,
}: {
  size: PageSize
  fontSize: number
}): Partial<DocumentStyle> {
  const base = {
    font: BODY_FONT,
    effects: [fill(TEXT_COLOR)],
  }
  const heading = (scale: number): Partial<TextStyle> => ({
    ...base,
    font: HEADING_FONT,
    size: pt(fontSize * scale),
    lineHeight: em(1.35),
    align: 'left',
    headingNumberFormat: () => '',
    splitable: false,
    needspace: pt(fontSize * 4),
  })

  const h1 = heading(2.1)
  const h2 = heading(1.6)
  const h3 = heading(1.25)
  const h4 = heading(1.05)

  return {
    size,
    padding: pagePadding(size),
    writingMode: 'horizontal',
    block: {
      paragraph: {
        ...base,
        size: pt(fontSize),
        lineHeight: em(1.75),
        align: 'justify',
      },
      h1,
      h2: { ...h2, effects: [fill(ACCENT)] },
      h3,
      h4,
      code: {
        ...base,
        font: CODE_FONT,
        size: pt(fontSize * 0.85),
        lineHeight: em(1.45),
        align: 'left',
        splitable: true,
      },
      li1: { ...base, size: pt(fontSize), lineHeight: em(1.7) },
      ol1: { ...base, size: pt(fontSize), lineHeight: em(1.7) },
      caption: {
        ...base,
        font: SANS_FONT,
        size: pt(fontSize * 0.85),
        lineHeight: em(1.5),
        align: 'center',
        effects: [fill(MUTED_COLOR)],
      },
      table: {
        splitable: true,
        horizontalBorders: row => solid(row === 0 ? 0.35 : 0.15, RULE_COLOR),
        background: row => (row === 0 ? gray(94) : undefined),
        textStyle: { size: pt(fontSize * 0.88), lineHeight: em(1.55), align: 'left' },
      },
    },
    command: {
      xref: {},
    },
    gaps: gaps(),
  }
}
