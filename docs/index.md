---
title: Elysium
nav: Overview
template: top
start: docs/install
description: Turn a folder of Markdown into a docs site, rendered by Charon.
---

Elysium builds a static docs site from a folder of Markdown. Every page is
rendered by [Charon](https://charon.memomori.app), so it reads everything
Charon reads: GFM, math, callouts, wikilinks, embeds, highlighted code and
Mermaid diagrams.

## Build a site

```sh
npx @memomori-app/elysium build docs -o site
```

Every `.md` file under `docs/` becomes a page with a sidebar, search, anchor
links and a Markdown copy. See [Build a docs site](docs/build.md).

## Or inside Vite

```ts
import { docs } from '@memomori-app/elysium/vite'

export default { plugins: [docs()] }
```

See [Build with Vite](docs/vite.md).

## Related projects

Elysium builds the docs of [MemoMori](https://memomori.app), a Markdown notes
app, and of [Charon](https://charon.memomori.app) and
[Obol](https://obol.memomori.app). Charon renders the pages, and Obol fills
the page templates.

## License

MIT.
