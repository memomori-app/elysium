---
title: Elysium
nav: Overview
description: Turn a folder of Markdown into a docs site with search.
---

Elysium builds a static docs site from a folder of Markdown.
[Charon](https://charon.zerousers.com) renders every page, so Elysium reads
everything Charon reads: GFM, math, callouts, wikilinks, embeds, highlighted
code and Mermaid diagrams.

## Build a site

```sh
npx @memomori-app/elysium build docs -o site
```

Every `.md` file under `docs/` becomes a page with a sidebar, search, anchor
links and a Markdown copy. See [Build a docs site](docs/build.md).

To add Elysium to a project, see [Install](docs/install.md).

## Or inside Vite

```ts
import { docs } from '@memomori-app/elysium/vite'

export default { plugins: [docs()] }
```

See [Build with Vite](docs/vite.md).

## The look

Elysium follows [Shade](https://shade.zerousers.com), the design system of
MemoMori, but uses no React. To change the look, see
[Labels and styles](docs/labels.md).

## Related projects

Elysium builds the docs of [MemoMori](https://memomori.app), a Markdown-based
digital garden, and of [Charon](https://charon.zerousers.com) and
[Obol](https://obol.zerousers.com). Charon renders the pages, and Obol fills
the page templates.

## License

MIT.
