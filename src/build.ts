import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, posix, relative, resolve, sep } from 'node:path'
import { folderImages } from '@memomori-app/charon/assets'
import type { DiagramOptions } from '@memomori-app/charon/diagrams'
import { contentsHtml } from '@memomori-app/charon/contents'
import { CharonError } from '@memomori-app/charon/errors'
import { escapeHtml } from '@memomori-app/charon/html'
import type { Heading } from '@memomori-app/charon/heading-links'
import { assetFolder } from '@memomori-app/charon/node'
import { createRenderer } from '@memomori-app/charon/parser'
import type { Fences } from '@memomori-app/charon/render-code'
import { renderStaticPage } from '@memomori-app/charon/static-page'
import { extractToc } from '@memomori-app/charon/toc'
import { DEFAULT_LABELS, fillLabel, type Labels } from './labels.ts'
import { loadFonts, ogImage, type OgOptions } from './og.ts'
import {
  brokenLinks,
  llmsIndex,
  markdownOf,
  searchSections,
  sitemapXml,
  swapLinks,
  type Listed,
  type SearchEntry,
  type SearchSection,
} from './outputs.ts'
import {
  contentsAsideHtml,
  markdownLinkHtml,
  navHtml,
  searchHtml,
  searchRouteOf,
  stepsHtml,
  updatedHtml,
} from './page.ts'
import {
  fileRouteOf,
  siteBase,
  imageRouteOf,
  loadSite,
  markdownRouteOf,
  filesUnder,
  routeOf,
  type Section,
  type Site,
} from './site.ts'
import { gitDates, type PageDates } from './dates.ts'
import { pageTemplates, type Placeholder } from './templates.ts'

type Target =
  | { kind: 'search' | 'llms' | 'llms-full' | 'sitemap' }
  | { kind: 'markdown' | 'card'; slug: string }
  | { kind: 'own'; path: string }
  | { kind: 'asset'; path: string }

type Index = {
  site: Site
  pageOfRoute: Map<string, string>
  fileOfRoute: Map<string, Target>
  slugOfPath: Map<string, string>
  slugOfLower: Map<string, string>
  slugsOfName: Map<string, Set<string>>
  files: Set<string>
}

export type DocsFont = { family?: string; stylesheet?: string }

export type DocsOptions = {
  /** The folder relative paths resolve from; default: the working folder. */
  root?: string
  dir: string
  /**
   * A page template, or a folder of them that pages pick from; default:
   * `<dir>/_templates` if it exists, else Charon's own.
   */
  template?: string
  base?: string
  name?: string
  siteUrl?: string
  sections?: Section[]
  /**
   * Images and notes the pages embed, served at `<base>/_assets`; default:
   * `<dir>/_assets`.
   */
  assets?: string
  links?: Record<string, string>
  diagrams?: DiagramOptions
  mathStylesheet?: string
  font?: DocsFont
  og?: true | OgOptions
  icon?: string
  lang?: string
  labels?: Partial<Labels>
  contents?: { minHeadings?: number }
  fences?: Fences
  exclude?: string[]
  updated?: (path: string) => string | undefined
}

export type DocsFile = { type: string; body: string | Uint8Array }

/** What a URL names: a page by its route, or a file by its route. */
export type Served = { page: string } | { file: string }

type Rendered = {
  content: string
  contentsInline: string
  contents: string
  headings: Heading[]
  sections: SearchSection[]
  broken: string[]
}

export type Docs = ReturnType<typeof createDocs>

function fontHead({ family, stylesheet }: DocsFont = {}): string {
  const link = stylesheet
    ? `<link rel="stylesheet" href="${escapeHtml(stylesheet)}">`
    : ''
  const style = family
    ? `<style>:root{--charon-docs-font:${family.replaceAll('<', '\\3c ')}}</style>`
    : ''
  return link + style
}

function escapedData(value: unknown): unknown {
  if (typeof value === 'string') return escapeHtml(value)
  if (Array.isArray(value)) return value.map(escapedData)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, field]) => [key, escapedData(field)]),
    )
  return value
}

const TYPES: Record<string, string> = {
  apng: 'image/apng',
  avif: 'image/avif',
  bmp: 'image/bmp',
  css: 'text/css; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  gif: 'image/gif',
  html: 'text/html; charset=utf-8',
  ico: 'image/x-icon',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  m4a: 'audio/mp4',
  map: 'application/json',
  md: 'text/markdown; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  ogv: 'video/ogg',
  otf: 'font/otf',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  ttf: 'font/ttf',
  txt: 'text/plain; charset=utf-8',
  wasm: 'application/wasm',
  wav: 'audio/wav',
  webm: 'video/webm',
  webmanifest: 'application/manifest+json',
  webp: 'image/webp',
  woff: 'font/woff',
  woff2: 'font/woff2',
  xml: 'application/xml',
  zip: 'application/zip',
}

function typeOf(name: string): string {
  return (
    TYPES[name.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream'
  )
}

export function createDocs(options: DocsOptions) {
  const fromRoot = (path: string) => resolve(options.root ?? '', path)
  const dir = fromRoot(options.dir)
  const base = siteBase(options.base)
  const name = options.name ?? 'Docs'
  const siteUrl = (options.siteUrl ?? '').replace(/\/+$/, '')
  const links = options.links ?? {}
  const lang = options.lang ?? 'en'
  const labels: Labels = { ...DEFAULT_LABELS, ...options.labels }
  const renderer = createRenderer({ fences: options.fences })
  const assetsDir = options.assets
    ? fromRoot(options.assets)
    : join(dir, '_assets')
  const template = options.template && fromRoot(options.template)
  const dates: PageDates = options.updated ?? gitDates(dir)
  const templates = pageTemplates({ dir, template })
  const sources = [options.assets && assetsDir, template].filter(
    (path) => path !== undefined,
  )
  const assets = assetFolder(assetsDir, fileRouteOf(base, '_assets'))
  const inAssets = folderImages(assets)
  const ogOptions = options.og === true ? {} : options.og
  const og = ogOptions && {
    ...ogOptions,
    fonts: loadFonts(
      ogOptions.fonts?.map((font) =>
        font.path === undefined ? font : { ...font, path: fromRoot(font.path) },
      ),
    ),
  }
  let index: Index | undefined
  const rendered = new Map<string, Promise<Rendered>>()

  const indexOf = (site: Site): Index => {
    const fileOfRoute = new Map<string, Target>([
      [searchRouteOf(base), { kind: 'search' }],
      [fileRouteOf(base, 'llms.txt'), { kind: 'llms' }],
      [fileRouteOf(base, 'llms-full.txt'), { kind: 'llms-full' }],
    ])
    if (siteUrl)
      fileOfRoute.set(fileRouteOf(base, 'sitemap.xml'), { kind: 'sitemap' })
    for (const slug of site.slugs)
      fileOfRoute.set(markdownRouteOf(base, slug), { kind: 'markdown', slug })
    if (og)
      for (const slug of site.slugs)
        fileOfRoute.set(imageRouteOf(base, slug), { kind: 'card', slug })
    for (const path of site.files)
      fileOfRoute.set(fileRouteOf(base, path), { kind: 'own', path })
    for (const path of assetFiles())
      fileOfRoute.set(`${assets.url}/${path}`, { kind: 'asset', path })
    const slugsOfName = new Map<string, Set<string>>()
    const named = (key: string, slug: string) =>
      slugsOfName.set(key, (slugsOfName.get(key) ?? new Set()).add(slug))
    for (const page of site.pages.values()) {
      named(page.slug.split('/').at(-1)!.toLowerCase(), page.slug)
      named(page.title.toLowerCase(), page.slug)
    }
    return {
      site,
      pageOfRoute: new Map(
        site.slugs.map((slug) => [routeOf(base, slug), slug]),
      ),
      fileOfRoute,
      slugOfPath: new Map(
        [...site.pages.values()].map((page) => [page.path, page.slug]),
      ),
      slugOfLower: new Map(
        [...site.pages.keys()]
          .reverse()
          .map((slug) => [slug.toLowerCase(), slug]),
      ),
      slugsOfName,
      files: new Set(site.files),
    }
  }

  const assetFiles = (): string[] => {
    if (!existsSync(assetsDir)) {
      if (options.assets !== undefined)
        throw new CharonError(`no folder ${options.assets}`)
      return []
    }
    return filesUnder(assetsDir)
  }

  const current = () =>
    (index ??= indexOf(
      loadSite({
        dir,
        base,
        sections: options.sections,
        exclude: [...sources, ...(options.exclude ?? [])],
      }),
    ))
  const pageOf = (slug: string) => current().site.pages.get(slug)!
  const updatedOf = (slug: string) => dates(pageOf(slug).path)

  /** The page `[[target]]` names: by slug, else by a name only one page has. */
  const slugOfWiki = (target: string): string | undefined => {
    const { slugOfLower, slugsOfName } = current()
    const wanted = target.replace(/\.md$/, '').toLowerCase()
    const exact = slugOfLower.get(wanted)
    if (exact !== undefined) return exact
    const named = slugsOfName.get(wanted)
    return named?.size === 1 ? [...named][0]! : undefined
  }

  const resolverFor = (slug: string) => {
    const { slugOfPath, files } = current()
    const from = posix.dirname(pageOf(slug).path)
    return {
      image: (raw: string) => {
        const found = inAssets?.(raw)
        if (found !== undefined || raw.startsWith('/')) return found
        const target = posix.normalize(
          posix.join(from, decodeURIComponent(raw)),
        )
        const asset = relative(assetsDir, join(dir, target))
        if (!asset.startsWith('..') && !isAbsolute(asset)) {
          const name = asset.split(sep).join('/')
          return assets.has(name)
            ? encodeURI(`${assets.url}/${name}`)
            : undefined
        }
        if (target.startsWith('../'))
          throw new CharonError(`image ${raw} is outside the docs folder`)
        return files.has(target)
          ? encodeURI(fileRouteOf(base, target))
          : undefined
      },
      file: (path: string) => {
        const target = path.startsWith('/')
          ? path.slice(1)
          : posix.normalize(posix.join(from, path))
        const found = slugOfPath.get(target)
        return found === undefined ? undefined : routeOf(base, found)
      },
      wiki: (target: string) => {
        const found = slugOfWiki(target)
        return found === undefined ? undefined : routeOf(base, found)
      },
      heading: (target: string, heading: string) => {
        const found = slugOfWiki(target)
        if (found === undefined) return undefined
        const wanted = heading.toLowerCase()
        return extractToc(pageOf(found).body).find(
          (entry) => entry.text.toLowerCase() === wanted,
        )?.id
      },
    }
  }

  const render = (slug: string) => {
    let page = rendered.get(slug)
    if (!page) {
      page = (async () => {
        const doc = pageOf(slug)
        const { image, ...pageLinks } = resolverFor(slug)
        let result
        try {
          result = await renderStaticPage(doc.body, {
            renderer,
            headings: {
              levels: [2, 3],
              anchorLabel: (text) =>
                fillLabel(labels.linkTo, { heading: text }),
            },
            examples: true,
            assets,
            images: image,
            diagrams: options.diagrams ?? true,
            links: pageLinks,
          })
        } catch (error) {
          throw new CharonError(`${doc.path}: ${(error as Error).message}`)
        }
        const { html, searchHtml, headings, broken } = result
        const minHeadings = options.contents?.minHeadings
        return {
          content: swapLinks(html, links, 'href="'),
          contentsInline: contentsHtml(headings, {
            label: labels.onThisPage,
            minHeadings,
          }),
          contents: contentsAsideHtml(headings, labels, minHeadings),
          headings,
          sections: searchSections(searchHtml),
          broken,
        }
      })()
      rendered.set(slug, page)
    }
    return page
  }

  const listed = (slug: string): Listed => {
    const { title, description } = pageOf(slug)
    return {
      title,
      description,
      url: siteUrl + routeOf(base, slug),
      markdown: siteUrl + markdownRouteOf(base, slug),
      updated: updatedOf(slug),
    }
  }

  const isName = (title: string) => title.toLowerCase() === name.toLowerCase()

  const documentTitle = (title: string) =>
    isName(title) ? title : `${title} — ${name}`

  const metaTags = (
    title: string,
    description: string | undefined,
    route: string,
    slug: string,
  ) => {
    const alt = escapeHtml(documentTitle(title))
    return [
      ...(options.icon
        ? [`<link rel="icon" href="${escapeHtml(options.icon)}">`]
        : []),
      ...(description
        ? [
            `<meta name="description" content="${escapeHtml(description)}">`,
            `<meta property="og:description" content="${escapeHtml(description)}">`,
          ]
        : []),
      '<meta property="og:type" content="website">',
      `<meta property="og:site_name" content="${escapeHtml(name)}">`,
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      ...(siteUrl
        ? [`<meta property="og:url" content="${siteUrl}${route}">`]
        : []),
      ...(og
        ? [
            `<meta property="og:image" content="${siteUrl}${imageRouteOf(base, slug)}">`,
            '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">',
            `<meta property="og:image:alt" content="${alt}">`,
            '<meta name="twitter:card" content="summary_large_image">',
            `<meta name="twitter:image:alt" content="${alt}">`,
          ]
        : ['<meta name="twitter:card" content="summary">']),
    ].join('\n')
  }

  const page = async (route: string): Promise<string | undefined> => {
    const slug = current().pageOfRoute.get(route)
    if (slug === undefined) return undefined
    const doc = pageOf(slug)
    const { content, contentsInline, contents } = await render(slug)
    const math =
      options.mathStylesheet && content.includes('class="katex')
        ? `<link rel="stylesheet" href="${options.mathStylesheet}">`
        : ''
    const values: Record<Placeholder, unknown> = {
      lang: escapeHtml(lang),
      name: escapeHtml(name),
      title: escapeHtml(doc.title),
      documentTitle: escapeHtml(documentTitle(doc.title)),
      description: escapeHtml(doc.description ?? ''),
      url: siteUrl + route,
      home: routeOf(base, ''),
      base,
      markdown: markdownRouteOf(base, slug),
      markdownLink: markdownLinkHtml(markdownRouteOf(base, slug), labels),
      image: og ? siteUrl + imageRouteOf(base, slug) : '',
      updated: updatedHtml(updatedOf(slug), labels, lang),
      nav: navHtml(current().site, slug, labels),
      search: searchHtml(current().site, labels),
      content,
      contentsInline,
      contents,
      footer: stepsHtml(current().site, slug, labels),
      head: fontHead(options.font) + math,
      meta: metaTags(doc.title, doc.description, route, slug),
      frontmatter: escapedData(doc.frontmatter),
      labels: escapedData(labels),
    }
    return templates.fill(doc, values)
  }

  const invalidate = () => {
    index = undefined
    templates.reload()
    rendered.clear()
    dates.reload?.()
  }

  const within = (file: string, path: string | undefined) => {
    if (path === undefined) return false
    const at = resolve(path)
    return file === at || file.startsWith(at + sep)
  }

  const searchIndex = async () => {
    const entries: SearchEntry[] = []
    for (const slug of current().site.order) {
      const doc = pageOf(slug)
      for (const { anchor, heading, text } of (await render(slug)).sections)
        entries.push({
          id: entries.length,
          route: routeOf(base, slug) + (anchor ? `#${anchor}` : ''),
          title: doc.title,
          heading,
          text: anchor ? text : `${doc.description ?? ''} ${text}`.trim(),
        })
    }
    return JSON.stringify(entries)
  }

  const fileBody = async (target: Target): Promise<DocsFile> => {
    const { order, sections, dir } = current().site
    const text = (body: string, type = 'text/plain; charset=utf-8') => ({
      type,
      body,
    })
    switch (target.kind) {
      case 'search':
        return text(await searchIndex(), 'application/json')
      case 'llms':
        return text(
          llmsIndex(
            name,
            sections.map(({ title, pages }) => ({
              title,
              pages: pages.map(listed),
            })),
          ),
        )
      case 'llms-full':
        return text(
          order.map((slug) => markdownOf(pageOf(slug), links)).join('\n\n'),
        )
      case 'sitemap':
        return text(sitemapXml(order.map(listed)), 'application/xml')
      case 'markdown':
        return text(
          markdownOf(pageOf(target.slug), links),
          'text/markdown; charset=utf-8',
        )
      case 'card': {
        const { title, description } = pageOf(target.slug)
        return {
          type: 'image/png',
          body: await ogImage(
            {
              name: isName(title) ? '' : name,
              title,
              description: description ?? '',
              address: (siteUrl + routeOf(base, target.slug)).replace(
                /^https?:\/\//,
                '',
              ),
            },
            og!,
          ),
        }
      }
      case 'own':
        return {
          type: typeOf(target.path),
          body: readFileSync(join(dir, target.path)),
        }
      case 'asset':
        return {
          type: typeOf(target.path),
          body: readFileSync(join(assetsDir, target.path)),
        }
    }
  }

  const fileRoutes = () => [...current().fileOfRoute.keys()]

  /**
   * The page or file the site serves at `url`, a path as a browser asks for
   * it: percent-encoded or not, with a query, a hash, a trailing slash or
   * `/index.html`.
   */
  const at = (url: string): Served | undefined => {
    const { pageOfRoute, fileOfRoute } = current()
    const path = url.split(/[?#]/)[0]!
    let decoded = path
    try {
      decoded = decodeURIComponent(path)
    } catch {}
    for (const candidate of new Set([path, decoded])) {
      const page = candidate.replace(/(\/index\.html|\/)$/, '') || '/'
      if (pageOfRoute.has(page)) return { page }
      if (fileOfRoute.has(candidate)) return { file: candidate }
    }
    return undefined
  }

  const file = async (route: string): Promise<DocsFile | undefined> => {
    const target = current().fileOfRoute.get(route)
    return target && fileBody(target)
  }

  const check = async (): Promise<string[]> => {
    const { site } = current()
    const contents = new Map<string, string>()
    const problems = templates.problems(site.slugs.map(pageOf))
    for (const slug of site.slugs) {
      const { content, contentsInline, broken } = await render(slug)
      contents.set(routeOf(base, slug), contentsInline + content)
      for (const problem of broken)
        problems.push(`${routeOf(base, slug)}: broken ${problem}`)
    }
    return [
      ...problems,
      ...brokenLinks(contents, base, (path) => at(path) !== undefined),
    ]
  }

  return {
    /** The URL path the site lives under, such as `/docs`, or empty. */
    base,
    site: () => current().site,
    pageRoutes: () => [...current().pageOfRoute.keys()],
    fileRoutes,
    at,
    page,
    file,
    check,
    invalidate,
    /** The files and folders the site is built from. */
    inputs: () => [dir, ...sources],
    /**
     * Drops what `file` changed, keeping the rendered pages when only a
     * template did. False when the site does not read `file`.
     */
    changed: (file: string): boolean => {
      if (templates.changed(file)) return true
      if (!within(file, dir) && !within(file, assetsDir)) return false
      invalidate()
      return true
    },
  }
}
