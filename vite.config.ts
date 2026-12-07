import { defineConfig } from 'vite-plus'

export default defineConfig({
  // HonKit loads a plugin with require, so the entry is CommonJS. The process that typesets the
  // book is ESM, as minitype is, and is started by path (see src/index.ts), so it is an entry too.
  pack: [
    {
      entry: { index: 'src/index.ts' },
      format: 'cjs',
      platform: 'node',
      target: 'node22',
      clean: true,
    },
    {
      entry: { worker: 'src/worker.ts' },
      format: 'esm',
      platform: 'node',
      target: 'node22',
      clean: false,
    },
  ],
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    // the HonKit build of the fixture book loads minitype and its fonts
    testTimeout: 120_000,
    coverage: {
      provider: 'v8',
      reporter: process.env.CI ? ['text', 'json-summary'] : ['html'],
    },
  },
  fmt: {
    arrowParens: 'avoid',
    bracketSameLine: true,
    bracketSpacing: true,
    endOfLine: 'lf',
    ignorePatterns: ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'test/fixtures/**'],
    insertFinalNewline: true,
    objectWrap: 'preserve',
    printWidth: 100,
    semi: false,
    singleQuote: true,
    sortImports: {
      newlinesBetween: false,
    },
    sortPackageJson: true,
    tabWidth: 2,
    trailingComma: 'all',
    useTabs: false,
  },
  lint: {
    jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
    options: { typeAware: true, typeCheck: true },
    ignorePatterns: ['test/fixtures/**', 'dist/**'],
  },
})
