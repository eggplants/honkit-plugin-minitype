import type { PageSize } from '@minitype/minitype'

/** What the plugin sends to the process that typesets the book. */
export interface TypesetInput {
  /** Absolute path of the book's source directory */
  root: string
  /** SUMMARY.md, relative to root */
  summaryFile: string
  title: string
  description?: string
  author?: string
  /** BCP 47 tag; "ja" picks the Japanese labels */
  language?: string
  size: PageSize
  /** Body text size in pt */
  fontSize: number
  cover: boolean
  toc: boolean
  /** Where to keep drawn SVGs between builds (default: a folder in the temp directory) */
  cacheDir?: string
}

export interface TypesetResult {
  pdf: Uint8Array
  pageCount: number
  /** Problems with the book's source */
  warnings: string[]
  /** Problems minitype found while typesetting, as JSON */
  diagnostics: string[]
}

/** The message to the typesetting process: the input and where to write the PDF. */
export interface WorkerRequest extends TypesetInput {
  outputFile: string
}

export type WorkerReply =
  | { ok: true; pageCount: number; warnings: string[]; diagnostics: string[] }
  | { ok: false; error: string }
