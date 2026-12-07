import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// HonKit loads dist/index.cjs, so the build test needs a fresh build of the plugin
export default function setup() {
  execFileSync(path.join(root, 'node_modules', '.bin', 'vp'), ['pack'], {
    cwd: root,
    stdio: 'inherit',
  })
}
