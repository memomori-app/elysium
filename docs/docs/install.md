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

Without one, the module that needs it throws an error that names the package.

## From Charon 1

Charon 1 built docs sites itself. In Charon 2 that moved here, and every name
that said `charon` now says `elysium`:

| Charon 1                                                  | Elysium                                              |
| --------------------------------------------------------- | ---------------------------------------------------- |
| `charon build docs`                                       | `elysium build docs`                                 |
| `charon.json`                                             | `elysium.json`                                       |
| `@memomori-app/charon/docs/<module>`                      | `@memomori-app/elysium/<module>`                     |
| `@memomori-app/charon/docs.css` and the other theme files | `@memomori-app/elysium/docs.css` and so on           |
| `templates/charon.html`, `{{template "charon" .}}`        | `templates/elysium.html`, `{{template "elysium" .}}` |
| the `charon-head` and `charon-body` blocks                | `elysium-head` and `elysium-body`                    |
| `charon-docs-*` classes, `data-charon-docs-*`             | `elysium-*`, `data-elysium-*`                        |
| `--charon-docs-*` properties                              | `--elysium-*`                                        |
| `_charon/`                                                | `_elysium/`                                          |
| `CharonError` from the build                              | `ElysiumError`                                       |

The "On this page" list after the h1 comes from Charon, as `charon-contents`.
