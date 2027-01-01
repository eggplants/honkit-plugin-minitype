# AGENTS.md

## Toolchain

This project uses **Vite+** (`vp` CLI), a unified toolchain wrapping Vite, Rolldown, Oxlint, Oxfmt, and Vitest. It is distinct from plain Vite. Docs: `node_modules/vite-plus/docs` or https://viteplus.dev/guide/

Packages are installed with **pnpm** (`pnpm install`). `pnpm-workspace.yaml` sets `minimumReleaseAge`, so a version published within the last 7 days is not installed; `packageManager` in `package.json` has to be a pnpm version that is older than that too.

## Commands

```bash
pnpm install          # install dependencies (run after pulling)
vp check --fix        # oxfmt + oxlint + type check, fixing what it can
vp pack               # build the plugin into dist/ (index.cjs for HonKit, worker.mjs for the child process)
vp test               # builds the plugin first (test/global-setup.ts), then unit tests and a HonKit build of test/fixtures/book
pnpm build:demo       # build the plugin and the fixture book (default _book/) to look at the PDF
mise run ghalint      # lint GitHub Actions workflows (ghalint)
mise run pre-commit   # ghalint + vp check --fix + knip

mise run renovate-validate  # check .github/renovate.json
mise run renovate-dry-run   # report what Renovate would raise, changing nothing
```

Renovate (`.github/renovate.json`) raises the action digests and the tools in `mise.toml` once a month, and refreshes `pnpm-lock.yaml` then; a range in `package.json` changes only when a release falls outside it. It leaves a tool set to `latest` alone, so `mise.toml` names a version for each.

`vp check` must pass (0 errors, 0 warnings) before committing.

## Architecture

A HonKit plugin (`honkit-plugin-minitype`, config key `minitype`) that typesets a book into one PDF with minitype. The source is TypeScript; `vp pack` (tsdown, the `pack` block in `vite.config.ts`) builds it. HonKit loads plugins with `require`, so `src/index.ts` is built to CommonJS (`dist/index.cjs`, the `main` of the package) and must not import `@minitype/minitype` (ESM only) at run time. Everything that does is behind `src/worker.ts`, built to ESM (`dist/worker.mjs`) and started as a child process. Node does not strip types from files under `node_modules`, so the package ships `dist/`, not the `.ts` files; `prepack` builds it.

- `src/index.ts` — the hooks. `config` tells the browser the PDF's file name (`pluginsConfig.minitype.pdf`, `null` for a book without a PDF), `finish` has the PDF made and writes it with `this.output.writeFile`. `willTypeset` decides which of the builds of a multilingual book get one.
- `src/worker.ts` — the child process. minitype opens `./font-caches.db` (about 80 MB) in the current directory, so the PDF is made in a child whose `cwd` is `$XDG_CACHE_HOME/honkit-plugin-minitype`; the parent never changes its own cwd. The parent runs one child at a time.
- `src/typeset.ts` — builds the document: cover, table of contents, the pages in the order of `SUMMARY.md`, the pillar and the page number. Returns the PDF, warnings about the source, and minitype's diagnostics.
- `src/summary.ts` — reads `SUMMARY.md` itself, because HonKit's plugin API hides the parts.
- `src/convert.ts` — Markdown to minitype blocks (`mdString` with a mapping): heading levels shifted by the depth in `SUMMARY.md`, code boxes, links between pages (destination links to `page:<path>`), images, quotations (as `:::quote` containers), `<code>` in table cells.
- `src/svg.ts` — draws SVGs to PNG with resvg and the fonts of minitype. minitype itself fails on an SVG whose `width`/`height` have no unit and drops the glyphs its fonts lack.
- `src/style.ts` — fonts, sizes, gaps and the look of code and quotations.
- `assets/minitype.js` — the toolbar button; runs in the browser (HonKit's AMD loader), not in Node.

## Things that cost time before

- HonKit finds a plugin with `require.resolve` from **its own location**, not from the book or the current directory. A test or a repository that uses the plugin needs it in the `node_modules` that holds honkit (`scripts/build-fixture.ts` links the repository there).
- `pageSizeToSize` returns `{ width, height }`; `lineHeight` takes a number as mm, so use `em(1.7)` for a ratio. A `NaN` anywhere in the style stops the PDF with `unsupported number: NaN` from pdfkit.
- Only the languages of lowlight's `common` set are known to minitype's code highlighting; any other language name stops the whole PDF. `src/convert.ts` falls back to `plaintext`.
- `code` styles have no background or padding: wrap the block in a `box` (`codeBoxStyle`).
- The fonts that come with minitype lack many symbols (`✔`, `⎈`, braille); they are reported as `missing-glyph` diagnostics.
- `vite-plus` and the `vite` alias in the catalog of `pnpm-workspace.yaml` are one release: `npm view vite-plus@<version> dependencies.vite` names the alias. With one moved and not the other, `vp pack` (so `vp test` too) stops with `Expected @voidzero-dev/vite-plus-core@…, but found …`. Both are exact, so Renovate moves them in one pull request and refreshing the lockfile moves neither. A pull request that moves only one (a security update does) is put right with `vp migrate --no-interactive` on its branch; take out the `minimumReleaseAgeExclude` it adds to `pnpm-workspace.yaml`.
- Tests import from `vite-plus/test`, not `vitest`: Vitest comes with `vite-plus` and is not a dependency of its own. `knip.json` ignores `vite` (only the alias needs it) and `@vitest/coverage-v8` (named by `test.coverage` in `vite.config.ts`, not installed, so `vp test --coverage` does not run).

## Dependencies and license

`@minitype/minitype` is PolyForm Noncommercial; keep the notice in the README. The plugin itself is MIT.
