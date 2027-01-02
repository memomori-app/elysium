---
title: Build with Vite
nav: Vite
description: Render docs pages inside your own Vite site with the Elysium Vite plugin.
---

```ts
import { defineConfig } from 'vite'
import { docs } from '@memomori-app/elysium/vite'

export default defineConfig({
  plugins: [docs({ siteUrl: 'https://acme.dev' })],
})
```

That is a whole site in Elysium's default theme, served at `/docs` from the
`docs/` folder. It needs no HTML file per page: each page is a Vite entry made
from its Markdown, so your other plugins' `transformIndexHtml` hooks run on it.

In dev, and under `vite build --watch`, it re-renders when a page, an asset or
a template changes. In dev, a problem in the docs fails only the docs' own URLs,
so the rest of your app still runs.

## Options

| Option         | Default                                          | Means                                                                                               |
| -------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `dir`          | `docs`                                           | content folder, from the Vite root                                                                  |
| `route`        | `/<dir>`                                         | where the site is served; `/` for the whole site                                                    |
| `template`     | `<dir>/_templates`, if there, else Elysium's own | a page template, or a [folder](template.md#a-template-per-page) pages pick from, from the Vite root |
| `assets`       | `<dir>/_assets`                                  | images and notes that pages embed, from the Vite root                                               |
| `sections`     | one per folder                                   | sidebar groups; their order sets previous and next                                                  |
| `siteUrl`      |                                                  | origin for canonical URLs and the sitemap                                                           |
| `name`         | `Docs`                                           | heading of `llms.txt` and label on the social cards                                                 |
| `links`        | `{}`                                             | link prefixes to swap, such as `{ 'app:/': '…' }`                                                   |
| `diagrams`     |                                                  | diagram settings, such as `{ fontFamily }`                                                          |
| `og`           |                                                  | turns on [social cards](social-cards.md)                                                            |
| `icon`         |                                                  | URL of the favicon                                                                                  |
| `header`       | the name and a theme button                      | the logo, links and theme button; see [Header](build.md#header)                                     |
| `theme`        | `system`                                         | the colors a page opens in: `system`, `light` or `dark`                                             |
| `font`         | JetBrains Mono                                   | the family every page uses, and its stylesheet; see [Font](labels.md#font)                          |
| `lang`         | `en`                                             | `{{.lang}}` and the date format                                                                     |
| `labels`       | English                                          | the words around each page; see [Labels](labels.md)                                                 |
| `contents`     | `{ minHeadings: 3 }`                             | how many `h2`s a page needs for "On this page"                                                      |
| `instantPages` | `true`                                           | opens a link to another page [without a page load](search.md#instant-pages)                         |
| `fences`       |                                                  | [custom fence renderers](https://charon.zerousers.com/docs/fences)                                  |
| `containers`   |                                                  | [`:::` blocks to add, replace or turn off](#containers)                                             |
| `stylesheets`  | `[]`                                             | URLs of more stylesheets for every page                                                             |
| `scripts`      | `[]`                                             | URLs of more module scripts for every page                                                          |

These match the keys of `elysium.json`; see [Build a docs site](build.md). The
plugin also takes `updated`, a function that [dates pages](search.md#last-updated).

> [!NOTE]
> Unlike the CLI, the plugin reads no `elysium.json`. Pass the options to
> `docs()`.

## Your own page

Pass a `template` to wrap each page in your own HTML, then bring the styles
and script yourself:

```ts
docs({ template: 'docs-template.html' })
```

```css
@import '@memomori-app/charon/styles.css';
@import '@memomori-app/charon/heading-links.css';
@import '@memomori-app/charon/examples.css';
@import '@memomori-app/charon/assets.css';
@import '@memomori-app/elysium/docs.css';
```

```ts
import { startDocs } from '@memomori-app/elysium/client'

startDocs()
```

[Template](template.md) lists the placeholders, and [Client](search.md#client)
what `startDocs` does.

## Custom fences

```ts
import { base64FromUtf8 } from '@memomori-app/charon/base64'

docs({
  fences: {
    chart: (block) =>
      `<div class="chart" data-spec="${base64FromUtf8(block.value)}"></div>`,
  },
})
```

The plugin renders every page, example and embed with your fences. See
[Custom fences](https://charon.zerousers.com/docs/fences).

## Containers

```ts
docs({
  containers: {
    card: { draw: () => ({ attributes: { class: 'card' } }) },
  },
  stylesheets: ['/src/cards.css'],
  scripts: ['/src/cards.ts'],
})
```

Every page, example and embed can now use `::: card`, beside the
[blocks Charon has](https://charon.zerousers.com/docs/syntax#layouts). See
[Containers](https://charon.zerousers.com/docs/containers). A script that sets
up blocks should do it again on `elysium:page`, which comes after each page
opened [without a page load](search.md).
