#!/usr/bin/env node
// Build the fixture book in test/fixtures/book with HonKit and this plugin.
//
//   node scripts/build-fixture.ts [out]    # out defaults to _book/
//
// The plugin is built first (vp pack), since HonKit loads dist/index.cjs.
//
// HonKit looks for a plugin with require.resolve from its own location, which
// finds the node_modules of the repository, so the repository is linked there
// under the name of the plugin (a handbook repository does the same with a
// link: dependency).

import { spawnSync } from 'node:child_process'
import type { SpawnSyncReturns } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** @param out Absolute path of the folder to build into */
export function buildFixture(out: string): SpawnSyncReturns<string> {
  const link = path.join(root, 'node_modules', 'honkit-plugin-minitype')
  if (!fs.existsSync(link)) {
    fs.symlinkSync(root, link, 'dir')
  }
  fs.rmSync(out, { recursive: true, force: true })

  return spawnSync(
    path.join(root, 'node_modules', '.bin', 'honkit'),
    ['build', path.join(root, 'test', 'fixtures', 'book'), out],
    {
      encoding: 'utf8',
      cwd: root,
      env: {
        ...process.env,
        // keeps the font cache of a test run out of ~/.cache
        XDG_CACHE_HOME: path.join(root, 'node_modules', '.cache', 'xdg'),
      },
    },
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = buildFixture(path.resolve(process.argv[2] ?? path.join(root, '_book')))
  process.stdout.write(result.stdout)
  process.stderr.write(result.stderr)
  process.exit(result.status ?? 1)
}
