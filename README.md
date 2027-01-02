# Elysium

Turn a folder of Markdown into a docs site with search. Pages are rendered by
[Charon](https://github.com/memomori-app/charon), and look like
[Shade](https://shade.zerousers.com), the design system of MemoMori.

[![npm](https://img.shields.io/npm/v/@memomori-app/elysium)](https://www.npmjs.com/package/@memomori-app/elysium)
[![license](https://img.shields.io/npm/l/@memomori-app/elysium)](LICENSE)

```sh
npm install @memomori-app/elysium
```

```sh
elysium build docs -o site
```

```ts
import { docs } from '@memomori-app/elysium/vite'
```

**Read the docs at [elysium.zerousers.com](https://elysium.zerousers.com).**

## Develop

```sh
pnpm install
pnpm build    # once, before you build a site from this repo
pnpm verify
pnpm docs     # build the docs into site/
```

The docs live in [`docs/`](docs).

## Contributions

This repository does not accept contributions. Please
[open an issue](https://github.com/memomori-app/elysium/issues) instead of a pull request.

It is a copy: the source lives in MemoMori's own repository.

## License

[MIT](LICENSE). See [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES) for the bundled
JetBrains Mono files.
