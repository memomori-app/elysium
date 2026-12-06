---
title: Install
description: Add Elysium to a project, plus the optional packages social cards need.
---

```sh
npm install @memomori-app/elysium
```

Elysium needs Node 22.18 or later. It ships as ES modules, and installs
[Charon](https://charon.memomori.app), which renders every page.

## Optional packages

| Package                        | Needed by                        |
| ------------------------------ | -------------------------------- |
| `satori` and `@resvg/resvg-js` | [social cards](social-cards.md)  |
| `pele`                         | Mermaid diagrams, through Charon |
| `vite`                         | the [Vite plugin](vite.md)       |

Without one, the module that needs it throws a `CharonError` that names the
package.

## From Charon 1

Charon 1 built docs sites itself. In Charon 2 that moved here:

| Charon 1                                                          | Elysium                                       |
| ----------------------------------------------------------------- | --------------------------------------------- |
| `charon build docs`                                               | `elysium build docs`                          |
| `@memomori-app/charon/docs/<module>`                              | `@memomori-app/elysium/<module>`              |
| `@memomori-app/charon/docs.css`                                   | `@memomori-app/elysium/docs.css`              |
| `docs-site.css`, `docs-layout.css`, `fonts.css`, `scrollbars.css` | the same names under `@memomori-app/elysium/` |
| `templates/charon.html`, `templates/top.html`                     | the same names under `@memomori-app/elysium/` |

Everything else stays the same: `charon.json` still works beside
`elysium.json`, templates still call `{{template "charon" .}}`, the theme still
lives under `_charon/`, and its classes keep their `charon-docs-` names.
