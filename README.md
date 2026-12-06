# Elysium

Build a docs site from a folder of Markdown, rendered by
[Charon](https://github.com/memomori-app/charon).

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

**Read the docs at [elysium.memomori.app](https://elysium.memomori.app).**

## Develop

```sh
pnpm install
pnpm build    # once, before you build a site from this repo
pnpm verify
pnpm docs     # build the docs into site/
```

Until Charon 2 is on npm, `pnpm-workspace.yaml` links `../charon`: build it
there first (`pnpm build`), since type checks read its `dist/`.

The docs live in [`docs/`](docs).

## License

[MIT](LICENSE). See [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES) for the bundled
JetBrains Mono files.
