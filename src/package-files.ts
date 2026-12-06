import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CharonError } from '@memomori-app/charon/errors'

const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)

export function packagePath(name: string): string {
  return join(packageDir, name)
}

/**
 * A stylesheet with its imports inlined: `./` ones beside it, and Charon's
 * own by package path. Other imports, such as KaTeX's, are dropped.
 */
export function inlinedStylesheet(file: string): string {
  return readFileSync(file, 'utf8').replace(
    /^@import '([^']+)';\n/gm,
    (_, path: string) => {
      if (path.startsWith('./'))
        return inlinedStylesheet(resolve(dirname(file), path))
      if (path.startsWith('@memomori-app/charon/'))
        return inlinedStylesheet(require.resolve(path))
      return ''
    },
  )
}

/** A stylesheet from the package's assets/css, its imports inlined. */
export function stylesheet(name: string): string {
  return inlinedStylesheet(packagePath(join('assets/css', name)))
}

export function themeFonts(): string[] {
  return readdirSync(packagePath('assets/fonts')).filter((name) =>
    name.endsWith('.woff2'),
  )
}

export function themeFont(name: string): Uint8Array {
  return readFileSync(packagePath(join('assets/fonts', name)))
}

export function docsClient(): string {
  const file = packagePath('dist/docs.js')
  if (!existsSync(file))
    throw new CharonError(
      `${file} is missing: build Elysium with \`pnpm run build\` in its folder`,
    )
  return readFileSync(file, 'utf8')
}
