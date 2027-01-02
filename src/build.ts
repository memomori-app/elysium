import { posix, resolve, sep } from 'node:path'
import { folderImages } from '@memomori-app/charon/assets'
import { decodePath } from '@memomori-app/charon/syntax'
import type { Containers } from '@memomori-app/charon/containers'
import type { DiagramOptions } from '@memomori-app/charon/diagrams'
import { contentsHtml } from '@memomori-app/charon/contents'
import { fileWithoutComments, hidingComments } from './comments.ts'
import { ElysiumError } from './errors.ts'
import { escapeHtml } from '@memomori-app/charon/html'
import type { Heading } from '@memomori-app/charon/heading-links'
import { createRenderer } from '@memomori-app/charon/parser'
import type { Fences } from '@memomori-app/charon/render-code'
import { renderStaticPage } from '@memomori-app/charon/static-page'
import { extractToc, type TocEntry } from '@memomori-app/charon/toc'
import { DEFAULT_LABELS, fillLabel, type Labels } from './labels.ts'
import {
  loadFonts,
  ogImage,
  type OgCard,
  type OgFont,
  type OgOptions,
} from './og.ts'
import {
  brokenLinks,
  llmsIndex,
  mapLimited,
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
  markCurrent,
  markdownLinkHtml,
  badgeOf,
  navHtml,
  navPagesHtml,
  searchHtml,
  searchIconHtml,
  searchRouteOf,
  sidebarHtml,
  stepsHtml,
  themeScriptHtml,
  updatedHtml,
  type Header,
} from './page.ts'
import {
  encodeSlug,
  fileRouteOf,
  siteBase,
  imageRouteOf,
  markdownRouteOf,
  outputPathOf,
  routeOf,
  themeRouteOf,
  type Section,
  type Site,
} from './site.ts'
import { gitDates, type PageDates } from './dates.ts'
import {
  disk,
  memory,
  memoryPath,
  readText,
  sourceAssets,
  type DocsFiles,
} from './source.ts'
import { loadSiteFrom } from './site.ts'
import { pageTemplates, type Placeholder } from './templates.ts'

type Target =
  | { kind: 'search' | 'llms' | 'llms-full' | 'sitemap' }
  | { kind: 'markdown' | 'card'; slug: string }
  | { kind: 'own'; path: string }
  | { kind: 'asset'; path: string }

type Index = {
  site: Site
  nav: string
  navPages: string
  sidebar: string
  pageOfRoute: Map<string, string>
  fileOfRoute: Map<string, Target>
  slugOfPath: Map<string, string>
  slugOfLower: Map<string, string>
  slugsOfName: Map<string, Set<string>>
  tocOfSlug: Map<string, TocEntry[]>
  files: Set<string>
  rendered: Map<string, Promise<Rendered>>
}

export type { DocsFiles } from './source.ts'
export type { Header, HeaderLink } from './page.ts'

export type DocsFont = { family?: string; stylesheet?: string }

export type DocsOptions = {
  /** The folder relative paths resolve from; default: the working folder. */
  root?: string
  /**
   * The docs folder. With `files`, a folder in them; default: their top.
   * Without, a folder on disk, and required.
   */
  dir?: string
  /**
   * The site's files in memory, by slash path, such as
   * `{ 'index.md': '# Home', '_assets/boat.svg': svg }`, in place of a folder
   * on disk. `dir`, `template` and `assets` then name paths in them.
   */
  files?: DocsFiles
  /**
   * A page template, or a folder of them that pages pick from; default:
   * `<dir>/_templates` if it exists, else Elysium's own.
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
  /** The logo, links and theme button beside the site name. */
  header?: Header
  /**
   * The colors a page opens in: the reader's system setting, or always light or
   * dark. A choice made with the theme button wins; default: `system`.
   */
  theme?: Theme
  lang?: string
  labels?: Partial<Labels>
  contents?: { minHeadings?: number }
  /**
   * Whether a link to another page of the site opens it without a page load;
   * default: true.
   */
  instantPages?: boolean
  fences?: Fences
  /** `::: name` blocks to add to Charon's own, replace or turn off. */
  containers?: Containers
  /** URLs of more stylesheets and module scripts for every page. */
  stylesheets?: string[]
  scripts?: string[]
  exclude?: string[]
  updated?: (path: string) => string | undefined
}

export type DocsFile = {
  /** The Content-Type to serve it with. */
  type: string
  body: string | Uint8Array
  /**
   * Where the file it copies as is came from, for the docs folder's own files
   * and assets: its absolute path on disk, or its path in `files`. None for a
   * file Elysium makes, such as the search index.
   */
  source?: string
}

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

/** A docs site, read from its folder when first asked and kept until it changes. */
export interface Docs {
  /** The URL path the site lives under, such as `/docs`, or empty. */
  readonly base: string
  /** The pages, their order and the sections of the sidebar. */
  site(): Site
  /** The route of every page, such as `/docs/guide`. */
  pageRoutes(): string[]
  /** The route of every file: Markdown copies, search, assets and the rest. */
  fileRoutes(): string[]
  /**
   * The page or file the site serves at `url`, a path as a browser asks for
   * it: percent-encoded or not, with a query, a hash, a trailing slash or
   * `/index.html`.
   */
  at(url: string): Served | undefined
  /** The HTML of the page at `route`, or none when no page has it. */
  page(route: string): Promise<string | undefined>
  /** The file at `route`, or none when no file has it. */
  file(route: string): Promise<DocsFile | undefined>
  /** Every broken link, embed, image and template problem, one per line. */
  check(): Promise<string[]>
  /** Reads the whole site again next time. */
  invalidate(): void
  /** The files and folders the site is built from, for a watcher. */
  inputs(): string[]
  /**
   * The file on disk behind each route a build copies: as it is, or without
   * its comments when it is Markdown.
   */
  copied(): Map<string, string>
  /**
   * Drops what `file` changed, keeping the rendered pages when only a
   * template did. False when the site does not read `file`.
   */
  changed(file: string): boolean
}

function fontHead({ family, stylesheet }: DocsFont = {}): string {
  const link = stylesheet
    ? `<link rel="stylesheet" href="${escapeHtml(stylesheet)}">`
    : ''
  const style = family
    ? `<style>:root{--elysium-font:${family.replaceAll('<', '\\3c ')}}</style>`
    : ''
  return link + style
}

const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/** Browsers without light-dark() only have the light colors, so they stay light. */
function themeHead(theme: Theme = 'system'): string {
  if (!THEMES.includes(theme))
    throw new ElysiumError(`no theme "${theme}"; use ${THEMES.join(', ')}`)
  return theme === 'system'
    ? ''
    : `<style>@supports (color:light-dark(#000,#fff)){:root{color-scheme:${theme}}}</style>`
}

const assetsHead = ({ stylesheets = [], scripts = [] }: DocsOptions): string =>
  [
    ...stylesheets.map(
      (url) => `<link rel="stylesheet" href="${escapeHtml(url)}">`,
    ),
    ...scripts.map(
      (url) => `<script type="module" src="${escapeHtml(url)}"></script>`,
    ),
  ].join('')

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
  heic: 'image/heic',
  heif: 'image/heif',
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

/** Whether a copy of file `name` leaves its comments out. */
export function isMarkdown(name: string): boolean {
  return /\.md$/i.test(name)
}

function typeOf(name: string): string {
  return (
    TYPES[name.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream'
  )
}

export function createDocs(options: DocsOptions): Docs {
  const source = options.files ? memory(options.files) : disk
  const fromRoot = (path: string) =>
    source.memory ? memoryPath(path) : resolve(options.root ?? '', path)
  if (options.dir === undefined && !source.memory)
    throw new ElysiumError('give a dir or files')
  const dir = fromRoot(options.dir ?? '')
  const base = siteBase(options.base)
  const name = options.name ?? 'Docs'
  const siteUrl = (options.siteUrl ?? '').replace(/\/+$/, '')
  const links = options.links ?? {}
  const lang = options.lang ?? 'en'
  const labels: Labels = { ...DEFAULT_LABELS, ...options.labels }
  const { containers, fences } = options
  const renderer = hidingComments(createRenderer({ containers, fences }))
  const assetsDir = options.assets
    ? fromRoot(options.assets)
    : source.join(dir, '_assets')
  const template = options.template && fromRoot(options.template)
  const dates: PageDates =
    options.updated ?? (source.memory ? () => undefined : gitDates(dir))
  const templates = pageTemplates({ dir, template, files: options.files })
  const sources = [options.assets && assetsDir, template].filter(
    (path) => path !== undefined,
  )
  const assets = sourceAssets(source, assetsDir, fileRouteOf(base, '_assets'))
  const inAssets = folderImages(assets)
  const ogOptions = options.og === true ? {} : options.og
  // Fonts sit on disk even when the pages are in memory.
  const fontFromRoot = (font: OgFont): OgFont =>
    font.path === undefined
      ? font
      : { ...font, path: resolve(options.root ?? '', font.path) }
  const ogFonts = ogOptions?.fonts
  const og = ogOptions && {
    ...ogOptions,
    fonts:
      typeof ogFonts === 'function'
        ? (card: OgCard) => ogFonts(card).map(fontFromRoot)
        : loadFonts(ogFonts?.map(fontFromRoot)),
  }
  const mathStylesheet =
    options.mathStylesheet ?? themeRouteOf(base, 'katex.css')
  let index: Index | undefined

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
    const pageAt = new Map(
      [...site.pages.values()].flatMap(({ slug, path }) => {
        const route = routeOf(base, slug)
        return [
          [route, path],
          [`/${outputPathOf(route)}`, path],
        ] as const
      }),
    )
    for (const path of site.files) {
      const page = pageAt.get(fileRouteOf(base, path))
      if (page !== undefined)
        throw new ElysiumError(`${page} and ${path} both write ${path}`, {
          path,
        })
    }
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
      nav: navHtml(site, labels),
      navPages: navPagesHtml(site),
      sidebar: sidebarHtml(site, labels, name, options.header),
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
      tocOfSlug: new Map(),
      files: new Set(site.files),
      rendered: new Map(),
    }
  }

  const assetFiles = (): string[] => {
    if (source.kind(assetsDir) !== 'folder') {
      if (options.assets !== undefined)
        throw new ElysiumError(`no folder ${options.assets}`)
      return []
    }
    return source.list(assetsDir)
  }

  const current = () =>
    (index ??= indexOf(
      loadSiteFrom(source, {
        dir,
        base,
        sections: options.sections,
        exclude: [...sources, ...(options.exclude ?? [])],
      }),
    ))
  const pageOf = (now: Index, slug: string) => now.site.pages.get(slug)!
  const updatedOf = (now: Index, slug: string) => dates(pageOf(now, slug).path)

  /** The page `[[target]]` names: by slug, else by a name only one page has. */
  const slugOfWiki = (now: Index, target: string): string | undefined => {
    const { slugOfLower, slugsOfName } = now
    const wanted = target.replace(/\.md$/, '').toLowerCase()
    const exact = slugOfLower.get(wanted)
    if (exact !== undefined) return exact
    const named = slugsOfName.get(wanted)
    return named?.size === 1 ? [...named][0]! : undefined
  }

  const resolverFor = (now: Index, slug: string) => {
    const { slugOfPath, files } = now
    const from = posix.dirname(pageOf(now, slug).path)
    return {
      image: async (raw: string) => {
        const found = await inAssets(raw)
        if (found !== undefined || raw.startsWith('/')) return found
        const target = posix.normalize(posix.join(from, decodePath(raw)))
        const name = source.within(assetsDir, source.join(dir, target))
        if (name !== undefined) {
          return (await assets.has(name))
            ? encodeURI(`${assets.url}/${name}`)
            : undefined
        }
        if (target.startsWith('../'))
          throw new ElysiumError(`image ${raw} is outside the docs folder`)
        return files.has(target)
          ? encodeURI(fileRouteOf(base, target))
          : undefined
      },
      file: (path: string, embed?: string) => {
        const target =
          embed !== undefined
            ? source.within(
                dir,
                source.join(source.join(assetsDir, posix.dirname(embed)), path),
              )
            : path.startsWith('/')
              ? path.slice(1)
              : posix.normalize(posix.join(from, path))
        if (target === undefined) return undefined
        const found = slugOfPath.get(target)
        return found === undefined
          ? undefined
          : routeOf(base, encodeSlug(found))
      },
      wiki: (target: string) => {
        const found = slugOfWiki(now, target)
        return found === undefined
          ? undefined
          : routeOf(base, encodeSlug(found))
      },
      heading: (target: string, heading: string) => {
        const found = slugOfWiki(now, target)
        if (found === undefined) return undefined
        const { tocOfSlug } = now
        let toc = tocOfSlug.get(found)
        if (!toc) {
          toc = extractToc(pageOf(now, found).body, { containers })
          tocOfSlug.set(found, toc)
        }
        const wanted = heading.toLowerCase()
        return toc.find((entry) => entry.text.toLowerCase() === wanted)?.id
      },
    }
  }

  const render = (now: Index, slug: string) => {
    let page = now.rendered.get(slug)
    if (!page) {
      page = (async () => {
        const doc = pageOf(now, slug)
        const { image, ...pageLinks } = resolverFor(now, slug)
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
          throw new ElysiumError(`${doc.path}: ${(error as Error).message}`, {
            cause: error,
            path: doc.path,
          })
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
      now.rendered.set(slug, page)
    }
    return page
  }

  const listed = (now: Index, slug: string): Listed => {
    const { title, description } = pageOf(now, slug)
    return {
      title,
      description,
      url: siteUrl + routeOf(base, encodeSlug(slug)),
      markdown: siteUrl + markdownRouteOf(base, encodeSlug(slug)),
      updated: updatedOf(now, slug),
    }
  }

  const isName = (title: string) => title.toLowerCase() === name.toLowerCase()

  const documentTitle = (title: string) =>
    isName(title) ? title : `${title} — ${name}`

  const metaTags = (
    title: string,
    description: string | undefined,
    address: string,
    image: string,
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
        ? [`<meta property="og:url" content="${escapeHtml(address)}">`]
        : []),
      ...(og
        ? [
            `<meta property="og:image" content="${escapeHtml(image)}">`,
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
    const now = current()
    const slug = now.pageOfRoute.get(route)
    if (slug === undefined) return undefined
    const doc = pageOf(now, slug)
    const written = encodeSlug(slug)
    const address = routeOf(base, written)
    const markdown = markdownRouteOf(base, written)
    const image = og ? siteUrl + imageRouteOf(base, written) : ''
    const { content, contentsInline, contents } = await render(now, slug)
    const math =
      mathStylesheet && content.includes('class="katex')
        ? `<link rel="stylesheet" href="${escapeHtml(mathStylesheet)}">`
        : ''
    const values: Record<Placeholder, unknown> = {
      lang: escapeHtml(lang),
      name: escapeHtml(name),
      title: escapeHtml(doc.title),
      badge: escapeHtml(badgeOf(now.site, slug) ?? ''),
      documentTitle: escapeHtml(documentTitle(doc.title)),
      description: escapeHtml(doc.description ?? ''),
      url: siteUrl + address,
      home: routeOf(base, ''),
      base,
      markdown,
      markdownLink: markdownLinkHtml(markdown, labels),
      image,
      updated: updatedHtml(updatedOf(now, slug), labels, lang),
      nav: markCurrent(now.nav, address),
      navPages: markCurrent(now.navPages, address),
      sidebar: markCurrent(now.sidebar, address),
      themeScript: themeScriptHtml(base, options.header),
      search: searchHtml(now.site, labels),
      searchIcon: searchIconHtml(now.site, labels),
      content,
      contentsInline,
      contents,
      footer: stepsHtml(now.site, slug, labels),
      head:
        fontHead(options.font) +
        themeHead(options.theme) +
        assetsHead(options) +
        math +
        (options.instantPages === false
          ? '<meta name="elysium-instant-pages" content="off">'
          : ''),
      meta: metaTags(doc.title, doc.description, siteUrl + address, image),
      frontmatter: escapedData(doc.frontmatter),
      labels: escapedData(labels),
    }
    return templates.fill(doc, values)
  }

  const invalidate = () => {
    index = undefined
    source.reload?.()
    templates.reload()
    dates.reload?.()
  }

  const within = (file: string, path: string | undefined) => {
    if (path === undefined) return false
    const at = resolve(path)
    return file === at || file.startsWith(at + sep)
  }

  const searchIndex = async (now: Index) => {
    const entries: SearchEntry[] = []
    for (const slug of now.site.order) {
      const doc = pageOf(now, slug)
      for (const { anchor, heading, text } of (await render(now, slug))
        .sections)
        entries.push({
          id: entries.length,
          route: routeOf(base, encodeSlug(slug)) + (anchor ? `#${anchor}` : ''),
          title: doc.title,
          heading,
          text: anchor ? text : `${doc.description ?? ''} ${text}`.trim(),
        })
    }
    return JSON.stringify(entries)
  }

  const diskPathOf = ({ kind, path }: Target & { kind: 'own' | 'asset' }) =>
    source.join(kind === 'own' ? dir : assetsDir, path)

  const fileBody = async (now: Index, target: Target): Promise<DocsFile> => {
    const { order, sections } = now.site
    const text = (body: string, type = 'text/plain; charset=utf-8') => ({
      type,
      body,
    })
    switch (target.kind) {
      case 'search':
        return text(await searchIndex(now), 'application/json')
      case 'llms':
        return text(
          llmsIndex(
            name,
            sections.map(({ title, pages }) => ({
              title,
              pages: pages.map((slug) => listed(now, slug)),
            })),
          ),
        )
      case 'llms-full':
        return text(
          order
            .map((slug) => markdownOf(pageOf(now, slug), links))
            .join('\n\n'),
        )
      case 'sitemap':
        return text(
          sitemapXml(order.map((slug) => listed(now, slug))),
          'application/xml',
        )
      case 'markdown':
        return text(
          markdownOf(pageOf(now, target.slug), links),
          'text/markdown; charset=utf-8',
        )
      case 'card': {
        const { title, description } = pageOf(now, target.slug)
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
      case 'asset': {
        const path = diskPathOf(target)
        if (isMarkdown(path))
          return text(
            fileWithoutComments(readText(source, path)!),
            typeOf(target.path),
          )
        return {
          type: typeOf(target.path),
          body: source.read(path)!,
          source: path,
        }
      }
    }
  }

  const fileRoutes = () => [...current().fileOfRoute.keys()]

  const at = (url: string, now = current()): Served | undefined => {
    const { pageOfRoute, fileOfRoute } = now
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
    const now = current()
    const target = now.fileOfRoute.get(route)
    return target && fileBody(now, target)
  }

  const check = async (): Promise<string[]> => {
    const now = current()
    const { site } = now
    const contents = new Map<string, string>()
    const problems = templates.problems(
      site.slugs.map((slug) => pageOf(now, slug)),
    )
    const results = await mapLimited(site.slugs, 8, (slug) => render(now, slug))
    site.slugs.forEach((slug, i) => {
      const { content, contentsInline, broken } = results[i]!
      contents.set(routeOf(base, slug), contentsInline + content)
      for (const problem of broken)
        problems.push(`${routeOf(base, slug)}: broken ${problem}`)
    })
    return [
      ...problems,
      ...brokenLinks(contents, base, (path) => at(path, now) !== undefined),
    ]
  }

  return {
    base,
    site: () => current().site,
    pageRoutes: () => [...current().pageOfRoute.keys()],
    fileRoutes,
    at: (url) => at(url),
    page,
    file,
    check,
    invalidate,
    inputs: () => (source.memory ? [] : [dir, ...sources]),
    copied: () =>
      new Map(
        source.memory
          ? []
          : [...current().fileOfRoute].flatMap(([route, target]) =>
              target.kind === 'own' || target.kind === 'asset'
                ? [[route, diskPathOf(target)] as const]
                : [],
            ),
      ),
    changed: (file: string): boolean => {
      if (source.memory) return false
      const isTemplate = templates.changed(file)
      const ownTemplates = template ?? source.join(dir, '_templates')
      const templatesOnly =
        within(ownTemplates, dir) &&
        ownTemplates !== dir &&
        within(file, ownTemplates)
      const isContent =
        within(file, assetsDir) || (within(file, dir) && !templatesOnly)
      if (isContent) invalidate()
      return isTemplate || isContent
    },
  }
}
