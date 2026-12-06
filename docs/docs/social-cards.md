---
title: Social cards
description: Draw a 1200 × 630 card image for each page, for links shared on social sites and chats.
---

Turn on `og` and the build draws a 1200 × 630 PNG at `<route>/og.png` for each
page. The card shows the site name, the page title, its description and its
address, set in JetBrains Mono, which Elysium ships.

A page titled like the site, such as a home page, leaves out the name. Set a
site URL too, since crawlers need the card's full address.

Cards need `satori` and `@resvg/resvg-js`:

```sh
npm install satori @resvg/resvg-js
```

## From the CLI

```sh
elysium build docs --site-url https://acme.dev --og
```

Or set it in `elysium.json`:

```json
{ "og": true }
```

## From Vite

```ts
docs({ siteUrl: 'https://acme.dev', og: true })
```

## Your own font and colors

Pass an object instead of `true`. From the CLI, give a font, and a second one
for a bold title:

```sh
elysium build docs --site-url https://acme.dev \
  --og-font fonts/inter-400.woff --og-font fonts/inter-700.woff
```

Or put them in `elysium.json`, with colors:

```json
{
  "og": {
    "fonts": [
      { "path": "fonts/inter-400.woff" },
      { "path": "fonts/inter-700.woff" }
    ],
    "background": "#0a0a0a",
    "foreground": "#f5f5f5",
    "muted": "#8a8a8a"
  }
}
```

In Vite, give each font a `path` from the Vite root, or its `data`:

```ts
import { readFileSync } from 'node:fs'

docs({
  name: 'Acme Docs',
  siteUrl: 'https://acme.dev',
  og: {
    fonts: [
      {
        name: 'Inter',
        weight: 400,
        data: readFileSync('fonts/inter-400.woff'),
      },
      { name: 'Inter', weight: 700, path: 'fonts/inter-700.woff' },
    ],
    background: '#0a0a0a',
  },
})
```

Leave out `fonts` to keep JetBrains Mono and change only the colors.

## Fonts

- Use TTF, OTF or WOFF. Satori cannot read WOFF2, so the build refuses it.
- The first font sets the family. Without a `weight`, the first font is 400 and
  the rest are 700.
- Add a 700 weight for a bold title.
- The shipped JetBrains Mono covers Latin only. For titles in other scripts,
  pass a font that has them.

From code, `fonts` can also be a function that gets each card's `name`,
`title`, `description` and `address`, and returns its fonts. Use it to load a
large font only for the cards that need it:

```ts
import { readFileSync } from 'node:fs'
import { DEFAULT_CARD_FONTS, type OgFont } from '@memomori-app/elysium/og'

const japanese: OgFont = {
  name: 'Noto Sans JP',
  weight: 400,
  data: readFileSync('fonts/noto-sans-jp-400.woff'),
}

docs({
  og: {
    fonts: (card) =>
      /\p{Script=Han}/u.test(card.title + card.description)
        ? [...DEFAULT_CARD_FONTS, japanese]
        : DEFAULT_CARD_FONTS,
  },
})
```

Elysium reads a font's `path` for each card it draws, so give `data` when many
cards share a large font.

## Options

| Key          | Sets                                 | Default        |
| ------------ | ------------------------------------ | -------------- |
| `fonts`      | the fonts, or a function of the card | JetBrains Mono |
| `background` | the background                       | `#0a0a0a`      |
| `foreground` | the title                            | `#f5f5f5`      |
| `muted`      | the rest of the text                 | `#8a8a8a`      |

## In your template

The default template puts the card in `{{.meta}}`. In your own, use `{{.meta}}`
or write the tag yourself:

```html
<meta property="og:image" content="{{.image}}" />
```
