import { contentsGroups } from '@memomori-app/charon/contents'
import type { Heading } from '@memomori-app/charon/heading-links'
import { escapeHtml } from '@memomori-app/charon/html'
import { ElysiumError } from './errors.ts'
import { SEARCH_SHAPES, strokeIcon, SYSTEM_SHAPE } from './icons.ts'
import { searchLabels, type Labels } from './labels.ts'
import {
  encodeSlug,
  fileRouteOf,
  routeOf,
  themeRouteOf,
  type Site,
} from './site.ts'

function labelOf(site: Site, slug: string): string {
  const page = site.pages.get(slug)!
  return page.nav ?? page.title
}

function badgeHtml(badge: string | undefined): string {
  return badge ? ` <span class="elysium-badge">${escapeHtml(badge)}</span>` : ''
}

/** The badge of a page, or else of its section. */
export function badgeOf(site: Site, slug: string): string | undefined {
  return (
    site.pages.get(slug)!.badge ??
    site.sections.find(({ pages }) => pages.includes(slug))?.badge
  )
}

export function searchRouteOf(base: string): string {
  return fileRouteOf(base, 'search-index.json')
}

const MENU_ICON = strokeIcon(
  16,
  '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
)
const THEME_ICON = strokeIcon(
  16,
  '<g class="elysium-sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></g><path class="elysium-moon" d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>' +
    SYSTEM_SHAPE,
)

/** The icons a header link can name, with the label each has by default. */
const LINK_ICONS: Record<string, { label: string; svg: string }> = {
  github: {
    label: 'GitHub',
    svg: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>',
  },
}

export type HeaderLink = {
  href: string
  /** `github`, or `<svg>` markup of your own. */
  icon: string
  /** What the link opens, for screen readers; required for your own icon. */
  label?: string
}

export type Header = {
  /** The URL of a picture, or `<svg>` markup, beside the site name. */
  logo?: string
  /** Icon links beside the theme button, such as to the repository. */
  links?: HeaderLink[]
  /** Whether to show the light, dark and system button; default: true. */
  themeButton?: boolean
}

const isSvg = (text: string) => /^\s*<svg[\s/>]/i.test(text)

function searchAttributes(site: Site, labels: Labels): string {
  return `type="button" data-elysium-search="${searchRouteOf(site.base)}" data-elysium-labels="${escapeHtml(JSON.stringify(searchLabels(labels)))}"`
}

/** The search button that opens search and ⌘K, apart from the nav. */
export function searchHtml(site: Site, labels: Labels): string {
  return `<button ${searchAttributes(site, labels)} class="elysium-search-button">${strokeIcon(14, SEARCH_SHAPES)}<span>${escapeHtml(labels.search)}</span><kbd>⌘K</kbd></button>`
}

/** The search button as an icon, for a header. */
export function searchIconHtml(site: Site, labels: Labels): string {
  return `<button ${searchAttributes(site, labels)} aria-label="${escapeHtml(labels.search)}" class="elysium-icon-button">${strokeIcon(16, SEARCH_SHAPES)}</button>`
}

/** The page links under their section titles, for any `nav`. */
export function navPagesHtml(site: Site): string {
  return site.sections
    .map(({ title, pages, badge: shared }) => {
      const pageHtml = (slug: string) => {
        const { badge } = site.pages.get(slug)!
        const shown = title && badge === shared ? '' : badgeHtml(badge)
        return `<li><a href="${routeOf(site.base, encodeSlug(slug))}">${escapeHtml(labelOf(site, slug))}${shown}</a></li>`
      }
      return [
        '<div class="elysium-nav-group">',
        title
          ? `<p class="elysium-label">${escapeHtml(title)}${badgeHtml(shared)}</p>`
          : '',
        '<ul>',
        ...pages.map(pageHtml),
        '</ul>',
        '</div>',
      ].join('')
    })
    .join('')
}

export function navHtml(site: Site, labels: Labels): string {
  const groups = navPagesHtml(site)
  const search = searchHtml(site, labels)
  const docs = escapeHtml(labels.docs)
  return [
    '<div class="elysium-phone">',
    '<details class="elysium-menu">',
    `<summary>${escapeHtml(labels.menu)}</summary>`,
    `<nav aria-label="${docs}">${groups}</nav>`,
    '</details>',
    search,
    '</div>',
    `<div class="elysium-nav">${search}<nav aria-label="${docs}" class="elysium-nav-pages">${groups}</nav></div>`,
  ].join('')
}

function linkHtml({ href, icon, label }: HeaderLink): string {
  const known = Object.hasOwn(LINK_ICONS, icon) ? LINK_ICONS[icon] : undefined
  if (!known && !isSvg(icon ?? ''))
    throw new ElysiumError(
      `header link ${href}: no icon "${icon}"; use ${Object.keys(LINK_ICONS).join(', ')} or <svg> markup`,
    )
  const name = label ?? known?.label
  if (!name) throw new ElysiumError(`header link ${href} needs a label`)
  return `<a href="${escapeHtml(href)}" aria-label="${escapeHtml(name)}" class="elysium-icon-button" target="_blank" rel="noopener">${known?.svg ?? icon}</a>`
}

/**
 * The nav under a header with the logo, site name, links and theme button. On
 * narrow screens the header is a bar, and its menu button slides the nav in.
 */
export function sidebarHtml(
  site: Site,
  labels: Labels,
  name: string,
  { logo, links = [], themeButton = true }: Header = {},
): string {
  const groups = navPagesHtml(site)
  const docs = escapeHtml(labels.docs)
  const mark =
    logo === undefined
      ? ''
      : isSvg(logo)
        ? `<span aria-hidden="true" class="elysium-logo">${logo}</span>`
        : `<img src="${escapeHtml(logo)}" alt="" class="elysium-logo">`
  const home = `<a class="elysium-home" href="${routeOf(site.base, '')}">${mark}<span>${escapeHtml(name)}</span></a>`
  const tools = [
    '<div class="elysium-tools">',
    ...links.map(linkHtml),
    themeButton
      ? `<button type="button" data-elysium-theme aria-label="${escapeHtml(labels.theme)}" class="elysium-icon-button">${THEME_ICON}</button>`
      : '',
    '</div>',
  ].join('')
  return [
    '<div class="elysium-bar">',
    `<button type="button" popovertarget="elysium-sheet" aria-label="${escapeHtml(labels.menu)}" class="elysium-icon-button">${MENU_ICON}</button>`,
    home,
    searchIconHtml(site, labels),
    tools,
    '</div>',
    `<nav popover id="elysium-sheet" aria-label="${docs}" class="elysium-sheet">${groups}</nav>`,
    '<div class="elysium-nav">',
    `<div class="elysium-header">${home}${tools}</div>`,
    searchHtml(site, labels),
    `<nav aria-label="${docs}" class="elysium-nav-pages">${groups}</nav>`,
    '</div>',
  ].join('')
}

/** The tag that applies the reader's saved theme before the page paints. */
export function themeScriptHtml(
  base: string,
  { themeButton = true }: Header = {},
) {
  return themeButton
    ? `<script src="${themeRouteOf(base, 'theme.js')}"></script>`
    : ''
}

export function markCurrent(nav: string, route: string): string {
  const link = `<a href="${route}"`
  return nav.replaceAll(`${link}>`, () => `${link} aria-current="page">`)
}

export function stepsHtml(site: Site, current: string, labels: Labels): string {
  const at = site.order.indexOf(current)
  if (at < 0) return ''
  const step = (slug: string | undefined, label: string, name: string) =>
    slug === undefined
      ? '<span></span>'
      : `<a href="${routeOf(site.base, encodeSlug(slug))}" data-elysium-step="${name}" class="elysium-step"><span class="elysium-label">${escapeHtml(label)}</span><span class="elysium-step-title">${escapeHtml(labelOf(site, slug))}</span></a>`
  return [
    `<nav aria-label="${escapeHtml(labels.moreDocs)}" class="elysium-steps">`,
    step(site.order[at - 1], labels.previous, 'previous'),
    step(site.order[at + 1], labels.next, 'next'),
    '</nav>',
  ].join('')
}

/**
 * The "On this page" sidebar, which marks the section in view, or an empty
 * placeholder that keeps the column when the page has too few sections.
 * Charon's `contentsHtml` draws the list after the h1.
 */
export function contentsAsideHtml(
  headings: Heading[],
  labels: Labels,
  minHeadings?: number,
): string {
  const groups = contentsGroups(headings, minHeadings)
  if (!groups.length) return '<div class="elysium-contents-empty"></div>'
  const spy = ({ id, html }: Heading) =>
    `<a href="#${escapeHtml(id)}" data-elysium-spy>${html}</a>`
  const label = escapeHtml(labels.onThisPage)
  const stacked = groups.map(
    ({ top, subs }) =>
      `<li>${spy(top)}${subs.length ? `<ul>${subs.map((sub) => `<li>${spy(sub)}</li>`).join('')}</ul>` : ''}</li>`,
  )
  return [
    `<nav aria-label="${label}" class="elysium-contents elysium-contents-aside">`,
    `<p class="elysium-label">${label}</p>`,
    `<ul>${stacked.join('')}</ul>`,
    '</nav>',
  ].join('')
}

const dateFormats = new Map<string, Intl.DateTimeFormat>()

function dateFormat(lang: string): Intl.DateTimeFormat {
  let format = dateFormats.get(lang)
  if (!format) {
    format = new Intl.DateTimeFormat(lang, {
      dateStyle: 'long',
      timeZone: 'UTC',
    })
    dateFormats.set(lang, format)
  }
  return format
}

export function updatedHtml(
  updated: string | undefined,
  labels: Labels,
  lang: string,
): string {
  if (!updated) return ''
  const shown = dateFormat(lang).format(new Date(`${updated}T00:00:00Z`))
  return `<p class="elysium-updated">${escapeHtml(labels.lastUpdated)} <time datetime="${updated}">${shown}</time></p>`
}

const MARKDOWN_ICON =
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M22.27 19.385H1.73A1.73 1.73 0 0 1 0 17.655V6.345a1.73 1.73 0 0 1 1.73-1.73h20.54A1.73 1.73 0 0 1 24 6.345v11.308a1.73 1.73 0 0 1-1.73 1.731zM5.769 15.923v-4.5l2.308 2.885 2.307-2.885v4.5h2.308V8.078h-2.308l-2.307 2.885-2.308-2.885H3.46v7.847zM21.232 12h-2.309V8.077h-2.307V12h-2.308l3.461 4.039z"/></svg>'

export function markdownLinkHtml(href: string, labels: Labels): string {
  return `<a href="${escapeHtml(href)}" class="elysium-markdown not-prose" target="_blank" rel="noopener">${MARKDOWN_ICON}${escapeHtml(labels.viewMarkdown)}</a>`
}
