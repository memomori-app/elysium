---
title: Install
description: Add Elysium to a project, plus the optional packages social cards need.
---

```sh
npm install @memomori-app/elysium
```

Elysium needs Node 22.18 or later. It ships as ES modules, and installs
[Charon](https://charon.zerousers.com), which renders every page.

## Optional packages

| Package                        | Needed by                        |
| ------------------------------ | -------------------------------- |
| `satori` and `@resvg/resvg-js` | [social cards](social-cards.md)  |
| `pele`                         | Mermaid diagrams, through Charon |
| `vite`                         | the [Vite plugin](vite.md)       |

Without one, the module that needs it throws an error that names the package.
