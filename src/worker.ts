import fs from 'node:fs'
import type { WorkerReply, WorkerRequest } from './types.ts'
import { typesetBook } from './typeset.ts'

// Runs in a child process of the plugin (see index.ts). minitype opens its
// font cache relative to the current directory, which the parent sets for the
// child without touching its own, and a crash in a native module stays here.

process.once('message', async (message: WorkerRequest) => {
  let reply: WorkerReply
  try {
    const { outputFile, ...input } = message
    const result = await typesetBook(input)
    fs.writeFileSync(outputFile, result.pdf)
    reply = {
      ok: true,
      pageCount: result.pageCount,
      warnings: result.warnings,
      diagnostics: result.diagnostics,
    }
  } catch (error) {
    reply = {
      ok: false,
      error: error instanceof Error ? (error.stack ?? error.message) : String(error),
    }
  }
  process.send?.(reply, () => process.exit(0))
})
