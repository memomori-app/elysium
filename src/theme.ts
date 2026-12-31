import { mathFonts, mathStylesheet } from '@memomori-app/charon/node'
import {
  packagePath,
  stylesheet,
  themeFont,
  themeFonts,
} from './package-files.ts'
import { themeRouteOf } from './site.ts'
import { THEME_SCRIPT } from './theme-script.ts'

/**
 * The default theme as built files, by path under the output folder: the
 * stylesheet with its imports inlined, the browser scripts, KaTeX's stylesheet
 * and the fonts of both. The fonts sit beside the stylesheets, so the theme's
 * font URLs are rebased to them.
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
    [at('theme.js')]: THEME_SCRIPT,
    [at('katex.css')]: mathStylesheet(),
    ...Object.fromEntries(
      themeFonts().map((name) => [at(`fonts/${name}`), themeFont(name)]),
    ),
    ...Object.fromEntries(
      Object.entries(mathFonts()).map(([name, font]) => [
        at(`fonts/${name}`),
        font,
      ]),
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
