import { readdirSync } from 'node:fs'
import { join, posix, relative, resolve, sep } from 'node:path'
import { CharonError } from '@memomori-app/charon/errors'
import { withoutMarks } from './comments.ts'
import { ElysiumError } from './errors.ts'
import {
  frontmatterFields,
  findFrontmatter,
  textField as text,
} from '@memomori-app/charon/frontmatter'
import { createSyntax } from '@memomori-app/charon/parser'
import { extractToc } from '@memomori-app/charon/toc'
import {
  disk,
  memory,
  memoryPath,
  readText,
  type DocsFiles,
  type Source,
} from './source.ts'

export type Section = {
  title: string
  pages: string[]
  /** A word after the title, such as `Pro`, which its pages take too. */
  badge?: string
}

export type DocPage = {
  slug: string
  file: string
  path: string
  title: string
  nav?: string
  /** A word after the title and the sidebar link, such as `Pro`. */
  badge?: string
  description?: string
  order?: number
  template?: string
  /** Every field of the frontmatter, as written. */
  frontmatter: Record<string, unknown>
  hidden: boolean
  draft: boolean
  body: string
}

export type Site = {
  dir: string
  files: string[]
  base: string
  pages: Map<string, DocPage>
  sections: Section[]
  order: string[]
  slugs: string[]
}

export type SiteOptions = {
  /** The docs folder on disk, or in `files`, where it defaults to the top. */
  dir?: string
  /** The site's files in memory, by slash path, in place of a folder on disk. */
  files?: DocsFiles
  base?: string
  sections?: Section[]
  exclude?: string[]
}

/** `base` without trailing slashes; it must start with a slash. */
export function siteBase(base = ''): string {
  const trimmed = base.replace(/\/+$/, '')
  if (trimmed && !trimmed.startsWith('/'))
    throw new ElysiumError(`base must start with /, got ${base}`)
  return trimmed
}

/** `slug` as links write it, so a `#` or `"` in a name stays in the name. */
export function encodeSlug(slug: string): string {
  return slug.split('/').map(encodeURIComponent).join('/')
}

export function routeOf(base: string, slug: string): string {
  return slug ? `${base}/${slug}` : base || '/'
}

export function fileRouteOf(base: string, name: string): string {
  return `${base}/${name}`
}

export function themeRouteOf(base: string, name: string): string {
  return fileRouteOf(base, `_elysium/${name}`)
}

export function markdownRouteOf(base: string, slug: string): string {
  if (slug) return `${base}/${slug}.md`
  return base ? `${base}.md` : '/index.md'
}

export function imageRouteOf(base: string, slug: string): string {
  return slug ? `${base}/${slug}/og.png` : `${base}/og.png`
}

export function outputPathOf(route: string): string {
  return route === '/' ? 'index.html' : `${route.slice(1)}/index.html`
}

let syntax: ReturnType<typeof createSyntax> | undefined

function humanize(name: string): string {
  const words = name.replace(/[-_]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The h1 a page opens with, and the page after it. */
function openingTitle(
  body: string,
): { title: string; rest: string } | undefined {
  const [first] = extractToc(body)
  if (first?.level !== 1) return undefined
  const lines = body.split(/\r\n?|\n/)
  syntax ??= createSyntax()
  const [heading] = syntax.parse(lines.slice(0, first.line + 2).join('\n'), {})
  if (heading?.type !== 'heading_open' || heading.map![0] !== first.line)
    return undefined
  const rest = lines.slice(heading.map![1])
  return { title: first.text, rest: rest.length ? `\n${rest.join('\n')}` : '' }
}

export function parsePage(source: string, file: string, slug: string): DocPage {
  const frontmatter = findFrontmatter(source)
  let fields: Record<string, unknown>
  try {
    fields = frontmatterFields(source)
  } catch (error) {
    if (!(error instanceof CharonError)) throw error
    throw new ElysiumError(`${file}: ${error.message}`, {
      cause: error,
      path: file,
    })
  }
  let body = withoutMarks(
    frontmatter
      ? source
          .split('\n')
          .slice(frontmatter.endLine + 1)
          .join('\n')
      : source,
  )
  let title = text(fields.title)
  const opening = openingTitle(body)
  if (opening) {
    title ??= opening.title
    body = opening.rest
  }
  const order = fields.order
  return {
    slug,
    file,
    path: file,
    title: title ?? (slug ? humanize(slug.split('/').at(-1)!) : 'Home'),
    nav: text(fields.nav),
    badge: text(fields.badge),
    description: text(fields.description),
    order: typeof order === 'number' ? order : undefined,
    template: text(fields.template),
    frontmatter: fields,
    hidden: fields.hidden === true,
    draft: fields.draft === true,
    body,
  }
}

function slugOf(path: string): string {
  return path.replace(/\.md$/, '').replace(/(^|\/)index$/, '')
}

function relativePath(root: string, file: string): string {
  return relative(root, file).split(sep).join('/')
}

/** The files under `dir` but dotfiles, as sorted slash paths. */
export function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => relativePath(dir, join(entry.parentPath, entry.name)))
    .sort()
}

function defaultSections(pages: Map<string, DocPage>): Section[] {
  const slugs = [...pages.keys()]
  const keyOf = (slug: string) => {
    const first = slug.split('/')[0]!
    const folder =
      slug.includes('/') || slugs.some((other) => other.startsWith(`${slug}/`))
    return folder ? first : ''
  }
  const rank = (slug: string) => pages.get(slug)?.order ?? Infinity
  const titleOf = (slug: string) => pages.get(slug)?.title ?? humanize(slug)
  const leadingWith = (first: string) => (a: string, b: string) =>
    a === first
      ? -1
      : b === first
        ? 1
        : rank(a) - rank(b) || titleOf(a).localeCompare(titleOf(b))
  const groups = new Map<string, string[]>()
  for (const slug of slugs) {
    const key = keyOf(slug)
    groups.set(key, [...(groups.get(key) ?? []), slug])
  }
  return [...groups.keys()].sort(leadingWith('')).map((key) => ({
    title: key ? titleOf(key) : '',
    pages: groups.get(key)!.sort(leadingWith(key)),
  }))
}

/** Folders and files a site leaves out: drafts in `_`, and node_modules. */
function leftOut(name: string): boolean {
  return name.startsWith('_') || name === 'node_modules'
}

export function loadSite({ dir, files, ...options }: SiteOptions): Site {
  if (files) return loadSiteFrom(memory(files), { dir: dir ?? '', ...options })
  if (dir === undefined) throw new ElysiumError('give a dir or files')
  return loadSiteFrom(disk, { dir, ...options })
}

/** `loadSite`, reading from `source`; Elysium's own. */
export function loadSiteFrom(
  source: Source,
  { dir, base = '', sections, exclude = [] }: SiteOptions & { dir: string },
): Site {
  const at = source.memory ? memoryPath : (path: string) => resolve(path)
  const root = at(dir)
  const shown = source.memory && !root ? 'files' : dir
  if (source.kind(root) !== 'folder')
    throw new ElysiumError(
      !source.memory
        ? `no folder ${dir}`
        : root
          ? `no folder ${dir} in files`
          : 'no files',
    )
  const excluded = new Set(
    exclude.flatMap((path) => source.within(root, at(path)) ?? []),
  )
  const found = source
    .list(
      root,
      (folder) => leftOut(posix.basename(folder)) || excluded.has(folder),
    )
    .filter(
      (path) =>
        path !== 'elysium.json' &&
        !leftOut(posix.basename(path)) &&
        !excluded.has(path),
    )
  const pages = new Map<string, DocPage>()
  const files: string[] = []
  for (const path of found) {
    const file = source.join(root, path)
    if (!file.endsWith('.md')) {
      files.push(path)
      continue
    }
    const slug = slugOf(path)
    const taken = pages.get(slug)
    if (taken)
      throw new ElysiumError(
        `${taken.path} and ${path} are both "${routeOf(base, slug)}"`,
        { path },
      )
    const page = parsePage(readText(source, file)!, path, slug)
    if (!page.draft) pages.set(slug, { ...page, file })
  }
  if (!pages.size) throw new ElysiumError(`no Markdown files in ${shown}`)
  const listed = new Map([...pages].filter(([, page]) => !page.hidden))
  const chosen = sections ?? defaultSections(listed)
  const order = chosen.flatMap((section) => section.pages)
  const ordered = new Set<string>()
  for (const slug of order) {
    if (ordered.has(slug))
      throw new ElysiumError(`"${slug}" is in sections twice`)
    ordered.add(slug)
    if (!pages.has(slug))
      throw new ElysiumError(`no page "${slug}" in ${shown}`)
    if (pages.get(slug)!.hidden)
      throw new ElysiumError(`"${slug}" is hidden, so it cannot be in sections`)
  }
  for (const slug of listed.keys())
    if (!ordered.has(slug))
      throw new ElysiumError(
        `add "${slug}" to sections, or set hidden: true in its frontmatter`,
      )
  const hidden = [...pages.keys()].filter((slug) => pages.get(slug)!.hidden)
  return {
    dir: root,
    base,
    pages,
    files,
    sections: chosen,
    order,
    slugs: [...order, ...hidden],
  }
}
