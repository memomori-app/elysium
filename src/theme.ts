import {
  packagePath,
  stylesheet,
  themeFont,
  themeFonts,
} from './package-files.ts'
import { themeRouteOf } from './site.ts'

/**
 * The default theme as built files, by path under the output folder: the
 * stylesheet with its imports inlined, the browser script and its fonts. The
 * fonts sit beside the stylesheet, so its font URLs are rebased to them.
 */
export function builtTheme(
  base: string,
  client: string,
): Record<string, string | Uint8Array> {
  const at = (name: string) => themeRouteOf(base, name).slice(1)
  return {
    [at('index.css')]: stylesheet('docs-site.css').replaceAll(
      "url('../fonts/",
      "url('./fonts/",
    ),
    [at('index.js')]: client,
    ...Object.fromEntries(
      themeFonts().map((name) => [at(`fonts/${name}`), themeFont(name)]),
    ),
  }
}

/**
 * The default theme as sources a bundler builds, by route: the stylesheet
 * and `clientEntry`, the module that starts the browser script.
 */
export function themeSources(
  base: string,
  clientEntry: string,
): Record<string, string> {
  return {
    [themeRouteOf(base, 'index.js')]: clientEntry,
    [themeRouteOf(base, 'index.css')]: packagePath('assets/css/docs-site.css'),
  }
}
