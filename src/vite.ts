import { extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin, ViteDevServer } from 'vite'
import { replaceOpeningTags } from '@memomori-app/charon/html'
import { createDocs, type Docs, type DocsOptions } from './build.ts'
import { mapLimited } from './outputs.ts'
import { themeScriptHtml } from './page.ts'
import { outputPathOf, siteBase } from './site.ts'
import { THEME_SCRIPT } from './theme-script.ts'
import { themeSources } from './theme.ts'

export type DocsPluginOptions = Omit<
  DocsOptions,
  'dir' | 'files' | 'base' | 'mathStylesheet' | 'exclude'
> & {
  /** The content folder, from the Vite root; default: `docs`. */
  dir?: string
  /** Where the site is served; default: `/<dir>`. */
  route?: string
}

const clientEntry = fileURLToPath(
  new URL(`./client-entry${extname(import.meta.url)}`, import.meta.url),
)

const ADDRESS_RELS = new Set(['canonical', 'alternate'])

/**
 * Marks the addresses Vite must leave alone: the page's own URLs, and the
 * files Elysium serves and emits itself, such as `_assets`.
 */
function leftToElysium(html: string, docs: Docs): string {
  const served = (url: string) => {
    const found = docs.at(url)
    return found !== undefined && 'file' in found
  }
  return replaceOpeningTags(
    html,
    'link|meta|img|source|video|audio',
    (tag, attributes, whole) => {
      const url = attributes.src ?? attributes.href
      return ADDRESS_RELS.has(attributes.rel ?? '') ||
        attributes.property?.startsWith('og:') ||
        (url !== undefined && served(url))
        ? `<${tag} vite-ignore${whole.slice(tag.length + 1)}`
        : undefined
    },
  )
}

export function docs(options: DocsPluginOptions = {}): Plugin {
  const dir = options.dir ?? 'docs'
  const route = siteBase(options.route ?? `/${dir}`)
  const theme = themeSources(route, clientEntry)
  let root = process.cwd()
  let built: Docs | undefined
  let routes: Map<string, string> | undefined
  let given = new Set<string>()
  const seen = new Set<string>()

  const start = (at: string) => {
    root = at
    const { route: _route, ...rest } = options
    built = createDocs({ ...rest, root, dir, base: route, mathStylesheet: '' })
    routes = undefined
  }
  const docsOf = () => built!
  const entryOf = (page: string) => resolve(root, outputPathOf(page))
  /** The route of each page, by the entry file Vite builds it as. */
  const routesOf = () =>
    (routes ??= new Map(
      docsOf()
        .pageRoutes()
        .map((page) => [entryOf(page), page]),
    ))
  const routeOfEntry = (id: string) =>
    built &&
    id.startsWith(resolve(root, route.slice(1))) &&
    id.endsWith('index.html')
      ? routesOf().get(id)
      : undefined
  // Vite can't bundle a script that must run before the page paints.
  const pageHtml = async (page: string) =>
    leftToElysium((await docsOf().page(page))!, docsOf()).replace(
      themeScriptHtml(route),
      `<script>${THEME_SCRIPT}</script>`,
    )

  return {
    name: 'elysium',
    enforce: 'pre',
    config(config, env) {
      const at = config.root ? resolve(config.root) : process.cwd()
      start(at)
      if (env.command !== 'build') return undefined
      return {
        build: {
          rollupOptions: { input: [...(given = new Set(routesOf().keys()))] },
        },
      }
    },
    options(options) {
      const { input } = options
      if (!built || !Array.isArray(input)) return null
      const others = input.filter((entry) => !given.has(entry))
      for (const entry of routesOf().keys()) seen.add(entry)
      return { ...options, input: [...others, ...routesOf().keys()] }
    },
    resolveId(id) {
      const path = id.split('?')[0]!
      if (path in theme) return theme[path]
      return routeOfEntry(id) === undefined ? null : id
    },
    async load(id) {
      const page = routeOfEntry(id)
      return page === undefined ? null : pageHtml(page)
    },
    buildStart() {
      if (this.meta.watchMode)
        for (const input of docsOf().inputs()) this.addWatchFile(input)
    },
    watchChange(id) {
      if (docsOf().changed(id)) routes = undefined
    },
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        // In watch mode Vite writes each page it ever built, gone ones too.
        for (const entry of seen)
          if (!routesOf().has(entry))
            delete bundle[relative(root, entry).replaceAll('\\', '/')]
        const files = docsOf().fileRoutes()
        const bodies = await mapLimited(files, 8, (file) => docsOf().file(file))
        for (const [i, file] of files.entries()) {
          const found = bodies[i]
          if (found)
            this.emitFile({
              type: 'asset',
              fileName: file.slice(1),
              source: found.body,
            })
        }
        const broken = await docsOf().check()
        if (broken.length) this.error(broken.join('\n'))
      },
    },
    configureServer(server: ViteDevServer) {
      server.watcher.add(docsOf().inputs())
      const reload = (file: string) => {
        if (docsOf().changed(file)) {
          routes = undefined
          server.ws.send({ type: 'full-reload' })
        }
      }
      for (const event of ['add', 'change', 'unlink', 'addDir', 'unlinkDir'])
        server.watcher.on(event, reload)
      server.middlewares.use(async (req, res, next) => {
        try {
          const { pathname } = new URL(req.url ?? '/', 'http://site')
          if (
            pathname !== route &&
            pathname !== `${route}.md` &&
            !pathname.startsWith(`${route}/`)
          )
            return next()
          const served = docsOf().at(pathname)
          if (!served) return next()
          if ('page' in served) {
            const html = await pageHtml(served.page)
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(
              await server.transformIndexHtml(pathname, html, req.originalUrl),
            )
            return
          }
          const found = (await docsOf().file(served.file))!
          res.setHeader('Content-Type', found.type)
          res.end(found.body)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}
