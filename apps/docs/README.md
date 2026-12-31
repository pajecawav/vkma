# @vkma.dev/docs

The [vkma.dev](https://vkma.dev) documentation site: a hand-built Astro 7 site (no
Starlight), ru (root locale) + en (`/en`), deployed to Cloudflare Workers static
assets via Workers Builds, or packaged in a [static container image](../../deploy/static/README.md).
Keep the asset headers in `public/_headers` and `deploy/static/Caddyfile` aligned.

`pnpm build` is `astro build --force` → `pagefind --site dist` → `scripts/ai-endpoints.mjs`,
which adds (`--force` clears the content cache, which does not watch the Markdown
plugins), byte-exact `.md` copies of every page plus `llms.txt` / `llms-full.txt`.
`tests/` pins that contract, the SEO head and the code chrome; run a build before
`pnpm test`.

Each article links to its Markdown source in the header and as a `text/markdown`
alternate in `<head>`. The footer links to the current locale's `llms.txt` and
`llms-full.txt`. `pnpm dev` serves these same files on demand. After a build,
use `pnpm preview` (Vite, port 4321) to serve `dist/` locally with UTF-8
headers for Markdown and text. Astro's built-in preview ignores `_headers`
and drops the Vite plugins that could set them. The [Caddy image](../../deploy/static/README.md)
also supports `Accept: text/markdown` on article URLs. Direct `.md` links
work on both deployment targets.

`PRODUCT.md` says who the site is for and what must not change; `DESIGN.md` records
the tokens, the frame and the code block.

## Layout

- `astro.config.mjs` — the Markdown pipeline (`unified()` plus the two in-house
  plugins below), the fonts, the sitemap, the `nested404` integration.
- `sections.mjs` — the package order; the sidebar and llms.txt both read it.
- `src/content.config.ts` — the `docs` collection: glob loader, frontmatter schema.
- `src/pages/[...slug].astro` — every page; `404.astro` and `en/404.astro` — the 404s.
- `src/layouts/Base.astro` — `<head>` (SEO, hreflang, the theme set before the first
  paint, the fonts with their preloads and metric-matched fallbacks) and the page
  script.
- `src/components/` — Header, Nav, Toc, Paginator, the search button and dialog,
  the mobile menu. Thin on purpose: `.astro` files are not type-checked in this
  repo, the logic lives in `src/lib`.
- `src/lib/` — navigation, UI strings, URL helpers, icons, hast helpers, and
  `state.ts`: the state that has to hold at the first paint.
- `src/plugins/` — `remarkCodeBlocks` renders each fenced block as a whole figure,
  Shiki included (`markdown.syntaxHighlight` is off for that reason), and closes
  a tab group with the inline script that shows the remembered package manager;
  `rehypeProse` adds the inline-code class, heading anchors, scrollable tables
  and turns the home page's package table into an index.
- `src/styles/` — `base.css` (tokens, prose, code chrome, shared chrome) and
  `shell.css` (the frame: a hairline header over one centred island of
  navigation · column · contents).
- `src/scripts/site.ts` — theme, copy, package-manager tabs, the overflow fades of
  wide code, contents scroll-spy, the drawer and the search dialog (Pagefind JS
  API).

## First paint

The page script is a deferred module, so nothing the reader sees at the first
paint may wait for it. The theme is set in `<head>`; the two remembered states —
the open navigation groups and the package manager — are applied by blocking
classic scripts inlined right after the markup they touch (`Nav.astro`, the
code-blocks plugin). Both scripts are the functions of `src/lib/state.ts`
stringified, so they must stay self-contained: globals only, no imports.
`tests/parity.test.ts` pins the scripts in place.

The frame follows the same rule. Both sticky columns hang from the header's
hairline (`top: 57px`, no margin): a sticky box can only move inside its row,
and the row is short while the article streams in, so a column's natural place
has to be where it sticks. `.island-nav` is a scroller (`max-height:
calc(100vh - 57px)`, `overflow-y: auto`): open and folded groups are remembered
across pages in the same tab, and a tree taller than the window scrolls inside
the column, with the wheel passing on to the page past either end. The script behind the markup
restores the sidebar's scroll offset before first paint: from the history
entry for Back/Forward, and from tab storage on a new page or reload. First
visits without a saved offset reveal the current page. The list is `--nav-w`
wide inside a box that reaches 16px into the gap before the article: a
scrollbar takes the gap, never the rows, and it keeps 6px from the rows while
the article keeps 20px from it (hence the 36px gap). The header's content is
as wide as the island through the same expression (`--island`). The
article's title, the first navigation row and the contents title share
`--doc-top`: the three columns begin on one line 48px under the header (the
navigation used to start 31px lower, a leftover of the air it once kept below
the header when stuck). The page's bottom air sits on `.main`, so the grid row
reaches the end of the page and the sticky columns do not drift there.
`html { overflow-y: scroll; scrollbar-gutter: stable }` keeps the scrollbar's
room from the first frame, so the centred island does not slide when the page
grows past the viewport, and the modal scroll lock must not pad it a second
time where the gutter is supported.

## Code blocks

The Markdown stays plain — the chrome is derived at build time from the content's
own conventions, so the `.md` endpoints and `llms-full.txt` read as before:

- a first comment line naming a file (`// vite.config.ts`, `# config.yaml`,
  `<!-- index.html -->`, or `/* styles.css */`, optionally with `— note`)
  becomes the block header and is removed from the code;
- `npm …` followed by `# или: pnpm add / yarn add / bun add` (`# or: …` in English)
  becomes a package-manager tab group: the choice is remembered across pages and
  the copy button copies the active tab;
- anything else stays a plain block.

`public/og.png` is rendered from `scripts/og.html` with takumi-js. `pnpm og` rewrites it, and
`tests/og.test.ts` fails when the committed image is not what the template renders.

## Screenshots

Put a lossless WebP from `public/screenshots/` in its own Markdown paragraph. For a
carousel, keep the images in one paragraph and give each a short title:

```md
![The timeline shows a successful response to VKWebAppInit.](/screenshots/en/timeline.webp "Timeline")
![VKWebAppStorageGet returned the saved high score.](/screenshots/en/execute.webp "Execute")
```

`rehypeProse` reads the WebP dimensions at build time. Keep the same aspect
ratio within each carousel. The titles label the controls; without JavaScript
the reader sees every image and can follow each link to the original WebP.

To refresh the images after a workspace build, run from the repository root:

```sh
pnpm --filter @vkma.dev/docs exec playwright install chromium
pnpm --filter @vkma.dev/docs screenshots
pnpm --filter @vkma.dev/docs build
pnpm --filter @vkma.dev/docs test
```

`scripts/screenshots/capture.mjs` builds the panel, extension overlay, inspector and
four temporary CLI scaffolds under `playground/` using workspace dependencies.
`connection.mjs` supplies sample events and clients; the capture script answers
Bridge requests locally. The inspector's peer runtime is replaced before
React mounts. No signaling server, VK account or installed extension is needed.
Only the explicit `screenshots` command regenerates the images. Review the
RU/EN panels and shared presets, then commit the WebP files. The normal docs
build and tests use the checked-in files without Chromium or re-encoding.
