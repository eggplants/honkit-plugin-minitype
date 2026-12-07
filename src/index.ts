import { fork } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { PageSize } from '@minitype/minitype'
import type { TypesetInput, WorkerReply, WorkerRequest } from './types.ts'

// HonKit loads a plugin with require, so this file is built to CommonJS (see pack in
// vite.config.ts) and imports nothing that is ESM only; minitype is used by worker.ts.

/** The part of the `this` of a HonKit hook that the plugin uses. */
interface HonkitContext {
  config: { get<T = unknown>(key: string): T | undefined }
  output: { name: string; writeFile(name: string, content: Buffer): Promise<void> }
  log: { warn: { ln(message: string): void }; info: { ln(message: string): void } }
  isMultilingual(): boolean
  isLanguageBook(): boolean
  resolve(file: string): string
}

interface Settings {
  languages: string[]
  filename: string
  size: PageSize
  fontSize: number
  cover: boolean
  toc: boolean
  button: boolean
}

const DEFAULTS: Settings = {
  languages: ['ja'],
  filename: 'book.pdf',
  size: 'A5',
  fontSize: 9,
  cover: true,
  toc: true,
  button: true,
}

type PluginsConfig = Record<string, unknown> & { minitype?: Partial<Settings> }

/** Settings of the plugin: book.json (pluginsConfig.minitype) over the defaults. */
function settings(pluginsConfig: PluginsConfig | undefined): Settings {
  return { ...DEFAULTS, ...pluginsConfig?.minitype }
}

/**
 * Whether this build writes a PDF. A multilingual book is built once per
 * language, and once more for the page that lists the languages, which has no
 * chapters.
 */
function willTypeset(book: HonkitContext, options: Settings): boolean {
  if (process.env.MINITYPE_PDF === '0') {
    return false
  }
  if (book.output.name !== 'website' || book.isMultilingual()) {
    return false
  }
  return (
    !book.isLanguageBook() || options.languages.includes(book.config.get<string>('language') ?? '')
  )
}

/** Where minitype keeps its font cache (about 80 MB) and the SVGs drawn for it. */
function cacheDir(): string {
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache')
  return path.join(base, 'honkit-plugin-minitype')
}

interface Typeset {
  pdf: Buffer
  pageCount: number
  warnings: string[]
  diagnostics: string[]
}

// The languages of a book are built at the same time, and each PDF takes a
// process and the font cache to itself
let queue: Promise<unknown> = Promise.resolve()

/** Typeset in a child process whose working directory is the cache directory. */
function typesetInChild(input: TypesetInput): Promise<Typeset> {
  const run = queue.then(
    () =>
      new Promise<Typeset>((resolve, reject) => {
        const dir = cacheDir()
        fs.mkdirSync(dir, { recursive: true })
        const outputFile = path.join(dir, `out-${process.pid}-${Date.now()}.pdf`)
        const child = fork(path.join(__dirname, 'worker.mjs'), [], {
          cwd: dir,
          // minitype reports its progress on stdout; keep what it says on stderr for the error
          stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
          // not the flags of the process that runs HonKit, a debugger's for one
          execArgv: [],
        })
        let stderr = ''
        child.stderr?.on('data', chunk => {
          stderr += chunk
        })
        let reply: WorkerReply | undefined
        child.once('message', message => {
          reply = message as WorkerReply
        })
        child.once('error', reject)
        child.once('exit', code => {
          try {
            if (!reply?.ok) {
              throw new Error(
                reply?.error ?? `the typesetting process stopped with code ${code}\n${stderr}`,
              )
            }
            const { ok: _ok, ...result } = reply
            resolve({ ...result, pdf: fs.readFileSync(outputFile) })
          } catch (error) {
            reject(error)
          } finally {
            fs.rmSync(outputFile, { force: true })
          }
        })
        const request: WorkerRequest = { ...input, cacheDir: dir, outputFile }
        child.send(request)
      }),
  )
  queue = run.catch(() => undefined)
  return run
}

interface Diagnostic {
  type: string
  char?: string
  actualInlineSize?: number
  expectedInlineSize?: number
}

/**
 * The warnings to show for what minitype found: one line per kind, not one
 * per place.
 *
 * @param diagnostics JSON of minitype's diagnostics
 */
function summarize(diagnostics: string[]): string[] {
  const counts = new Map<string, number>()
  const glyphs = new Set<string>()
  for (const text of diagnostics) {
    const diagnostic = JSON.parse(text) as Diagnostic
    if (diagnostic.type === 'overfull-line') {
      // A line a fraction of a millimetre too long is invisible
      const over = (diagnostic.actualInlineSize ?? 0) - (diagnostic.expectedInlineSize ?? 0)
      if (over < 1) {
        continue
      }
    }
    if (diagnostic.type === 'missing-glyph' && diagnostic.char !== undefined) {
      glyphs.add(diagnostic.char)
    }
    counts.set(diagnostic.type, (counts.get(diagnostic.type) ?? 0) + 1)
  }
  return [...counts].map(([type, count]) =>
    type === 'missing-glyph'
      ? `${count} missing glyph(s) in the fonts: ${[...glyphs].map(c => JSON.stringify(c)).join(' ')}`
      : `${count} × ${type}`,
  )
}

export default {
  website: {
    assets: './assets',
    js: ['minitype.js'],
  },
  hooks: {
    // Tell the browser where the PDF is, if this build writes one
    config(this: HonkitContext, config: { pluginsConfig: PluginsConfig }) {
      const options = settings(config.pluginsConfig)
      config.pluginsConfig.minitype = {
        ...config.pluginsConfig.minitype,
        pdf: options.button && willTypeset(this, options) ? options.filename : null,
      } as Partial<Settings>
      return config
    },

    async finish(this: HonkitContext) {
      const options = settings(this.config.get<PluginsConfig>('pluginsConfig'))
      if (!willTypeset(this, options)) {
        return
      }

      const started = Date.now()
      const result = await typesetInChild({
        root: this.resolve('.'),
        summaryFile: this.config.get<string>('structure.summary') || 'SUMMARY.md',
        title: this.config.get<string>('title') || '',
        description: this.config.get<string>('description') || undefined,
        author: this.config.get<string>('author') || undefined,
        language: this.config.get<string>('language') || undefined,
        size: options.size,
        fontSize: options.fontSize,
        cover: options.cover,
        toc: options.toc,
      })

      for (const warning of result.warnings) {
        this.log.warn.ln(`minitype: ${warning}`)
      }
      for (const line of summarize(result.diagnostics)) {
        this.log.warn.ln(`minitype: ${line}`)
      }
      await this.output.writeFile(options.filename, result.pdf)
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      this.log.info.ln(
        `minitype: wrote ${options.filename} (${result.pageCount} pages, ${seconds}s)`,
      )
    },
  },
}
