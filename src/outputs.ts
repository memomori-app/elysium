import { decodeHTML } from 'entities'
import { findExamples } from '@memomori-app/charon/examples'
import { HEADING_ANCHOR_CLASS } from '@memomori-app/charon/heading-links'
import { elements, escapeHtml } from '@memomori-app/charon/html'
import { decodePath } from '@memomori-app/charon/syntax'
import { withoutComments } from './comments.ts'
import type { DocPage } from './site.ts'

export type SearchSection = { anchor: string; heading: string; text: string }

export type SearchEntry = {
  id: number
  route: string
  title: string
  heading: string
  text: string
}

export type Listed = {
  title: string
  description?: string
  url: string
  markdown: string
  updated?: string
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function swapLinks(
  text: string,
  links: Record<string, string>,
  open: string,
) {
  const prefixes = Object.keys(links)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|')
  if (!prefixes) return text
  return text.replace(
    new RegExp(`(?<=${escapeRegExp(open)})(?:${prefixes})`, 'g'),
    (from) => links[from]!,
  )
}

export function markdownOf(
  page: DocPage,
  links: Record<string, string>,
): string {
  const lines = withoutComments(page.body).split('\n')
  for (const { start, fence } of findExamples(lines))
    lines[start] = `${fence}md`
  const body = lines.join('\n')
  return `# ${page.title}\n\n${swapLinks(body, links, '](').trimStart()}`
}

function textOf(html: string): string {
  return html
    .replace(/<(svg|math|button|style|script)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(
      new RegExp(`<a [^>]*class="${HEADING_ANCHOR_CLASS}"[^>]*>#</a>`, 'g'),
      '',
    )
    .replace(
      /<\/?(p|div|li|ul|ol|h[1-6]|pre|table|tr|td|th|blockquote|br|hr|dl|dt|dd|details|summary|figure|img)\b[^>]*>/g,
      ' ',
    )
    .replace(/<[^>]+>/g, '')
    .replace(/&[#\w]+;/g, (entity) => decodeHTML(entity))
    .replace(/\s+/g, ' ')
    .trim()
}

export function searchSections(html: string): SearchSection[] {
  const sections: SearchSection[] = []
  let section = { anchor: '', heading: '' }
  let from = 0
  const close = (to: number) =>
    sections.push({ ...section, text: textOf(html.slice(from, to)) })
  for (const { attributes, inner, index, whole } of elements(html, 'h2|h3')) {
    if (!attributes.id) continue
    close(index)
    section = { anchor: attributes.id, heading: textOf(inner) }
    from = index + whole.length
  }
  close(html.length)
  return sections
}

export function brokenLinks(
  pages: Map<string, string>,
  base: string,
  exists: (path: string) => boolean,
): string[] {
  const broken: string[] = []
  const idsOfPage = new Map<string, Set<string>>()
  const idsOf = (route: string, html: string) => {
    let ids = idsOfPage.get(route)
    if (!ids) {
      ids = new Set(Array.from(html.matchAll(/ id="([^"]*)"/g), (m) => m[1]!))
      idsOfPage.set(route, ids)
    }
    return ids
  }
  const inside = (href: string) =>
    href.startsWith('#') ||
    (base
      ? href === base ||
        href.startsWith(`${base}/`) ||
        href.startsWith(`${base}#`) ||
        href.startsWith(`${base}.md`)
      : href.startsWith('/') && !href.startsWith('//'))
  for (const [route, html] of pages)
    for (const [, href] of html.matchAll(/href="([^"]*)"/g)) {
      if (!inside(href!)) continue
      const [path = '', anchor] = href!.split('#')
      const page =
        [path || route, decodePath(path)].find((at) => pages.has(at)) ?? path
      const target = pages.get(page)
      const ids = target === undefined ? undefined : idsOf(page, target)
      const found = ids
        ? !anchor || ids.has(anchor) || ids.has(decodePath(anchor))
        : !anchor && exists(path)
      if (!found) broken.push(`${route}: broken link ${href}`)
    }
  return broken
}

export function llmsIndex(
  name: string,
  groups: { title: string; pages: Listed[] }[],
): string {
  return [
    `# ${name}`,
    ...groups.map(({ title, pages }) =>
      [
        ...(title ? [`## ${title}`, ''] : []),
        ...pages.map(
          (page) =>
            `- [${page.title}](${page.markdown})${page.description ? `: ${page.description}` : ''}`,
        ),
      ].join('\n'),
    ),
  ]
    .join('\n\n')
    .concat('\n')
}

export function sitemapXml(pages: Pick<Listed, 'url' | 'updated'>[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(
      ({ url, updated }) =>
        `  <url><loc>${escapeHtml(url)}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ''}</url>`,
    ),
    '</urlset>',
    '',
  ].join('\n')
}

/**
 * Run `task` over `items` with at most `limit` concurrent promises, keeping order.
 * Once a task rejects, so does the result, and no further task starts.
 */
export async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = Array.from<R>({ length: items.length })
  let next = 0
  let failed = false
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++
      try {
        results[i] = await task(items[i]!, i)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  )
  return results
}
