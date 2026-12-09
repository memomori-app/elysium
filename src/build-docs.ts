import { resolve } from 'node:path'
import { createDocs, type DocsOptions } from './build.ts'
import { docsClient } from './package-files.ts'
import { siteBase, themeRouteOf } from './site.ts'
import { builtTheme } from './theme.ts'
import { writeDocs } from './write.ts'

export type BuildDocsOptions = DocsOptions & {
  /** The folder to write the site to, from `root`; default: `site`. */
  out?: string
}

export type BuiltDocs = {
  /** The folder the site went to, as an absolute path. */
  out: string
  /** How many pages it wrote. */
  pages: number
}

/**
 * Builds and writes a whole site, as `elysium build` does: every page and
 * file, plus the default theme's stylesheet, script and fonts, and KaTeX's
 * stylesheet and fonts, which pages with math link. Throws an `ElysiumError` that
 * lists every broken link, and writes nothing, when the site has any.
 */
export function buildDocs(options: BuildDocsOptions): Promise<BuiltDocs> {
  return buildDocsWith(options, docsClient)
}

/**
 * The default theme as built files, by path under the output folder, as
 * `buildDocs` writes them: `_elysium/index.css`, `_elysium/index.js`,
 * `_elysium/katex.css` and the fonts. For a server that renders pages with `createDocs` and serves the
 * theme itself. `base` is the URL path the site lives under, such as `/docs`.
 */
export function themeFiles(base = ''): Record<string, string | Uint8Array> {
  return builtTheme(siteBase(base), docsClient())
}

/** `buildDocs`, with the browser script from `client`. */
export async function buildDocsWith(
  { out = 'site', ...options }: BuildDocsOptions,
  client: () => string,
): Promise<BuiltDocs> {
  const folder = resolve(options.root ?? '', out)
  const docs = createDocs({
    ...options,
    mathStylesheet:
      options.mathStylesheet ??
      themeRouteOf(siteBase(options.base), 'katex.css'),
  })
  const pages = await writeDocs(docs, {
    out: folder,
    extras: builtTheme(docs.base, client()),
  })
  return { out: folder, pages }
}
