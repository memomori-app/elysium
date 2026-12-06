import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CharonError } from '@memomori-app/charon/errors'
import { inlineStylesheet } from '@memomori-app/charon/node'

const packageDir = join(dirname(fileURLToPath(import.meta.url)), '..')

export function packagePath(name: string): string {
  return join(packageDir, name)
}

/** A stylesheet from the package's assets/css, its imports inlined. */
export function stylesheet(name: string): string {
  return inlineStylesheet(packagePath(join('assets/css', name)))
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
