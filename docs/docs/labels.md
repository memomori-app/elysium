---
title: Labels and styles
description: Translate the words Elysium writes around a page, restyle the docs theme and change its font.
---

## Labels

`labels` replaces any of the words Elysium writes around a page. Set `lang`
beside it, for the `lang` attribute and the date format:

```json
{
  "lang": "ja",
  "labels": {
    "onThisPage": "このページ",
    "previous": "← 前へ",
    "next": "次へ →",
    "results": "{count} 件"
  }
}
```

Elysium fills in `{heading}` and `{count}`:

| Key                         | Default                                           |
| --------------------------- | ------------------------------------------------- |
| `docs`                      | `Docs`, the sidebar's label                       |
| `menu`                      | `Docs menu`                                       |
| `theme`                     | `Switch between light, dark and system`           |
| `moreDocs`                  | `More docs`, the previous and next links' label   |
| `onThisPage`                | `On this page`                                    |
| `previous`, `next`          | `← Previous`, `Next →`                            |
| `lastUpdated`               | `Last updated`                                    |
| `viewMarkdown`              | `View as Markdown`                                |
| `linkTo`                    | `Link to {heading}`                               |
| `search`, `searchDocs`      | `Search`, `Search docs`                           |
| `recent`                    | `Recent`, empty search's visited pages            |
| `navigate`, `open`, `close` | `navigate`, `open`, `close`: the search key hints |
| `oneResult`, `results`      | `1 result`, `{count} results`                     |
| `noMatches`                 | `No matches found.`                               |
| `searchFailed`              | `Search failed. Try again in a moment.`           |

`DEFAULT_LABELS` from `@memomori-app/elysium/labels` holds them all. A
template prints one as `{{.labels.search}}`.

## Styles

The default theme follows [Shade](https://shade.zerousers.com), the design system
of MemoMori, in plain CSS.

`docs-site.css` is the whole default theme: Charon's page styles, the module
styles, `docs.css` and `docs-layout.css`.

- `docs.css` styles the title row, the sidebar, "On this page", previous and
  next, and the search dialog, all from the `--charon-*`
  [tokens](https://charon.zerousers.com/docs/styles#colors).
- `docs-layout.css` lays out the three columns, and sets the font and Shade's grays.
- `fonts.css` declares JetBrains Mono, which Elysium ships.

The sidebar shows from 64rem, and from 46.5rem on a screen at least 37.5rem
high, such as a tablet. A layout of your own needs the same breakpoint.

Change colors through the tokens, as on any Charon page. The sidebar and the
search dialog take tokens of their own, each with a fallback:

| Token                      | Used for                                       | Fallback                         |
| -------------------------- | ---------------------------------------------- | -------------------------------- |
| `--elysium-text`           | page text and links in the sidebar             | `--charon-body`, a little paler  |
| `--elysium-active`         | background of the current link, paler on hover | a gray from `--charon-body`      |
| `--elysium-surface`        | dialog, sheet and button background            | white, or a lighter background   |
| `--elysium-surface-subtle` | dialog footer                                  | none                             |
| `--elysium-faint`          | icons and secondary text                       | `--charon-captions`, close to it |
| `--elysium-highlight`      | matched words                                  | a pale yellow                    |

To restyle the CLI's site, give it a [template](template.md) that links your
own stylesheet after `_elysium/index.css`.

## Light and dark

The default theme ships light and dark colors and shows the one the reader's
system asks for. `docs-layout.css` sets `color-scheme: light dark` on the root,
and every color is a
[`light-dark()` pair](https://charon.zerousers.com/docs/styles#dark-mode). Code
blocks and maps follow it too.

When the system states no preference, or the browser is too old for
`light-dark()`, the page is light.

The button in the [header](build.md#header) has three steps: system, light and
dark. Its icon shows the current one: a screen, a sun or a moon. The browser
remembers the choice under `elysium-theme` in `localStorage`.

Set `theme` to pick the colors a page opens in:

- `system` follows the reader's system. This is the default.
- `light` and `dark` open every page in that one, until the reader clicks the
  button. Its system step then follows the reader's system.

To keep every reader on your choice, remove the button too:

```json
{ "theme": "dark", "header": { "themeButton": false } }
```

In a [template](template.md) of your own, give a button the attribute
`data-elysium-theme` and Elysium's script does the same. Put `{{.themeScript}}`
in the `head`, after your stylesheets, so the saved choice applies before the
page paints. To draw the choice, style on `data-elysium-colors` of the root, which
is `system`, `light` or `dark`.

The [MemoMori docs](https://memomori.app/docs) use their own button in a header
above the sidebar.

## Font

The default theme sets every page, code included, in JetBrains Mono. Elysium
ships the font: four variable WOFF2 files, Latin and Latin Extended, upright
and italic, about 115 KB in all. A browser fetches only the ones a page uses,
and nothing loads from a font host.

- `elysium build` writes them to `_elysium/fonts/`.
- The Vite plugin bundles them like any other asset.

Code turns off the font's ligatures, so `==`, `~~` and `->` show as typed.

To use another font, give `font` its family and, if the browser needs to
fetch it, a stylesheet that declares it:

```json
{
  "font": {
    "family": "'Inter', system-ui, sans-serif",
    "stylesheet": "/fonts/inter.css"
  }
}
```

Each page links the stylesheet and sets `--elysium-font` to the family.
Both keys are optional. The family goes into the page's CSS as written, so
give it as you would in a `font-family` rule.

> [!NOTE] Content Security Policy
> Under a policy without `style-src 'unsafe-inline'`, leave out `family` and set
> `--elysium-font` on `:root` in the stylesheet itself.

Elysium doesn't fetch the stylesheet or its font files: serve them yourself, or
put them in the docs folder. Elysium serves a file there under the site's base,
so with `--base /docs`, `fonts/inter.css` in the docs folder is
`/docs/fonts/inter.css`.

To use JetBrains Mono in your own template, import
`@memomori-app/elysium/fonts.css` and set `font-family: 'JetBrains Mono'`.

JetBrains Mono is under the SIL Open Font License 1.1; the package's
`THIRD-PARTY-NOTICES` holds the text.
