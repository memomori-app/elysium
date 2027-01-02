---
title: Modules
description: Every import path in the package and what it holds.
---

`@memomori-app/elysium` holds `buildDocs`, `createDocs`, `writeDocs`,
`themeFiles`, `DEFAULT_LABELS` and `ElysiumError`.
Import everything else by its own path, such as `@memomori-app/elysium/vite`.

| Path           | Holds                                                              |
| -------------- | ------------------------------------------------------------------ |
| `site`         | find pages, read frontmatter, order sections, routes (Node)        |
| `page`         | the nav, search button, previous and next, and contents            |
| `templates`    | `pageTemplates`: load, pick and fill page templates (Node)         |
| `outputs`      | Markdown copies, search sections, `llms.txt`, sitemap, link checks |
| `build`        | `createDocs`: every page and file by route, plus `check` (Node)    |
| `write`        | `writeDocs`: write a built site to a folder (Node)                 |
| `vite`         | the [Vite plugin](vite.md)                                         |
| `og`           | [social cards](social-cards.md) with Satori                        |
| `client`       | `startDocs`, the browser script                                    |
| `theme-button` | `switchTheme` and `markTheme`, the steps of the theme button       |
| `labels`       | `DEFAULT_LABELS` and the `Labels` type                             |
| `errors`       | `ElysiumError`, for a problem in the site                          |

Each piece has its own path, so you can build a different kind of site from
them.

## Build from code

`buildDocs` does what `elysium build` does, in one call:

```ts
import { buildDocs } from '@memomori-app/elysium'

const { out, pages } = await buildDocs({
  dir: 'docs',
  out: 'site',
  name: 'Acme Docs',
})
```

It takes the Vite plugin's options, with `base` in place of `route`, plus
`out`, which defaults to `site`. `dir`, `out`, `template` and `assets` resolve
from `root`, the working folder unless you give one. It checks the site first
and throws an `ElysiumError` listing anything broken, so a broken site writes
nothing.

To serve pages yourself or write them somewhere else, take the steps apart:

```ts
import { createDocs } from '@memomori-app/elysium/build'
import { writeDocs } from '@memomori-app/elysium/write'

const docs = createDocs({ dir: 'docs', name: 'Acme Docs' })
await docs.page('/guide') // the HTML of one page
await docs.file('/search-index.json') // { type, body }
docs.at('/guide/?from=home') // { page: '/guide' }, { file } or undefined
await writeDocs(docs, { out: 'site' })
```

`writeDocs` checks the site and writes every page and file, `_assets`
included, but not the default theme's CSS and script, which `buildDocs` adds.
`themeFiles(base)` returns those files by path, `_elysium/index.css`, KaTeX's
stylesheet and the rest, for a server that serves pages from `createDocs` itself.
A file that copies one on disk, from the docs folder or `_assets`, names it in
`source`.

## Files in memory

Pass `files` in place of `dir` to build a site no folder holds, such as one
from a database or a request:

```ts
const docs = createDocs({
  files: {
    'index.md': '# Home\n\nSee [[Ferry]].',
    'ferry.md': '# Ferry',
    '_assets/boat.svg': svg,
  },
  updated: (path) => dates[path],
})
```

Each key is a slash path and each value its text or bytes. The keys follow the
folder's rules: `_assets` and `_templates` work as they do on disk, and paths
starting with `_` or `.` are no pages. `dir`, `template` and `assets` name
paths among the keys, so `dir: 'docs'` builds from the keys under `docs/`.

Git cannot date files in memory, so give `updated` for "Last updated". Change
the object and call `docs.invalidate()` to read it again. `buildDocs` takes
`files` too, and still writes to `out` on disk.

## Errors

An `ElysiumError` is a problem in the site, such as bad frontmatter or a
broken link. When it is in one file, `path` names it, relative to the docs
folder. For a template that fails, `path` names the template file at fault,
such as `_templates/_base.html`, and the message names the page too. A template
outside the docs folder gets no `path`:

```ts
import { buildDocs, ElysiumError } from '@memomori-app/elysium'

try {
  await buildDocs({ dir: 'docs' })
} catch (error) {
  if (error instanceof ElysiumError && error.path) point(error.path)
  throw error
}
```

## Stylesheets and templates

| Path                     | Holds                                                 |
| ------------------------ | ----------------------------------------------------- |
| `docs.css`               | the docs chrome                                       |
| `docs-layout.css`        | the default theme's layout                            |
| `docs-site.css`          | the whole default theme, Charon's styles included     |
| `fonts.css`              | JetBrains Mono, from the shipped `assets/fonts/`      |
| `scrollbars.css`         | thin scrollbars that show on hover                    |
| `templates/elysium.html` | the default page template, which other templates call |
