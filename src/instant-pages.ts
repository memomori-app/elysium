/** The parts of a page that change. Everything around them must match. */
const REGIONS =
  '.elysium-main, .elysium-contents-aside, .elysium-contents-empty'
const CURRENT = 'aria-current'
const HOVER_MS = 50
const FRESH_MS = 60_000
const SLOW_MS = 300

const PAGE_EVENT = 'elysium:page'

// TypeScript 5's DOM library lacks the Navigation API.
type NavigateEvent = Event & {
  canIntercept: boolean
  navigationType: 'push' | 'replace' | 'reload' | 'traverse'
  destination: { url: string; key: string; sameDocument: boolean }
  info: unknown
  signal: AbortSignal
  intercept(options: { handler: () => Promise<void> }): void
  scroll(): void
}
type Navigation = EventTarget & {
  currentEntry: { key: string } | null
  navigate(
    url: string,
    options: { info: unknown },
  ): { committed: Promise<unknown>; finished: Promise<unknown> }
}

type Page = {
  /** Its address after redirects, without a hash. */
  url: URL
  document: Document
  /** The page without what may change, to compare with another page's. */
  shell: string
  scripts: string
}

const pathOf = ({ pathname, search }: URL | Location) => pathname + search

const withoutCurrent = (html: string) =>
  html.replaceAll(` ${CURRENT}="page"`, '')

function shellOf(node: Element): string {
  if (node.matches(REGIONS)) return '<!--page-->'
  if (!node.querySelector(REGIONS)) return withoutCurrent(node.outerHTML)
  const children = Array.from(node.childNodes, (child) =>
    child instanceof Element ? shellOf(child) : child.textContent!.trim(),
  )
  return (node.cloneNode() as Element).outerHTML + children.join('')
}

const isScript = (node: Element) =>
  node.matches('script:not([type="application/ld+json"])')
const isStylesheet = (node: Element) =>
  node.matches('style, link[rel~="stylesheet"]')

const headOf = (page: Document) =>
  [...page.head.children].filter(
    (node) => !isScript(node) && node.tagName !== 'TITLE',
  )

function pageOf(html: string, address: string): Page | undefined {
  const page = new DOMParser().parseFromString(html, 'text/html')
  const regions = [...page.querySelectorAll(REGIONS)]
  // A script in the content only runs when the browser loads the page.
  if (
    !regions.length ||
    regions.some((region) => region.querySelector('script'))
  )
    return undefined
  const url = new URL(address)
  url.hash = ''
  return {
    url,
    document: page,
    shell: shellOf(page.body),
    scripts: [...page.head.children]
      .filter(isScript)
      .map((script) => script.outerHTML)
      .join(),
  }
}

/**
 * Opens the site's own links without a page load: it fetches the next page,
 * from when the reader points at its link, and swaps in only the parts that
 * differ. A page whose other parts differ, or that does not arrive, loads as
 * usual. So does every page in a browser without the Navigation API, which
 * keeps the scroll position and focus right.
 */
export function startInstantPages(
  base: string,
  signal: AbortSignal,
  onPage: () => void,
) {
  const { navigation } = window as { navigation?: Navigation }
  if (!navigation || !('NavigateEvent' in window)) return
  const root = document.documentElement
  const pages = new Map<
    string,
    { at: number; page: Promise<Page | undefined> }
  >()
  const scrolled = new Map<string, number>()
  let shown = pathOf(location)
  let latest = 0

  const announcer = document.createElement('p')
  announcer.setAttribute('aria-live', 'polite')
  announcer.style.cssText =
    'position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap'
  document.body.append(announcer)
  signal.addEventListener('abort', () => announcer.remove())

  function read(path: string, maxAge = FRESH_MS, cache?: RequestCache) {
    const known = pages.get(path)
    if (known && Date.now() - known.at < maxAge) return known.page
    const page = fetch(path, { cache })
      .then(async (response) => {
        const type = response.headers.get('Content-Type') ?? ''
        if (!response.ok || !type.startsWith('text/html')) return undefined
        return pageOf(await response.text(), response.url)
      })
      .catch(() => undefined)
    const entry = { at: Date.now(), page }
    pages.set(path, entry)
    void page.then((found) => {
      if (found) pages.set(pathOf(found.url), entry)
      else if (pages.get(path) === entry) pages.delete(path)
    })
    return page
  }

  /** The page on screen as the server sent it, before scripts changed it. */
  const current = () => read(shown, Infinity, 'force-cache')

  /** Where `link` leads, if that is another page of this site. */
  function pageLink(target: EventTarget | null): URL | undefined {
    const link = target instanceof Element ? target.closest('a[href]') : null
    if (!(link instanceof HTMLAnchorElement)) return undefined
    if (
      (link.target && link.target !== '_self') ||
      link.hasAttribute('download')
    )
      return undefined
    const url = new URL(link.href)
    const { origin, pathname, href } = url
    if (origin !== location.origin) return undefined
    if (pathname !== base && !pathname.startsWith(`${base}/`)) return undefined
    if (/\.(?!html$)[^./]+$/.test(pathname)) return undefined
    if (href.includes('#') && pathOf(url) === pathOf(location)) return undefined
    return url
  }

  const inHead = (node: Element) =>
    [...document.head.children].find(
      ({ outerHTML }) => outerHTML === node.outerHTML,
    )

  function addToHead(node: Element): Element {
    const known = inHead(node)
    if (known) return known
    const copy = document.importNode(node, true)
    let before = node.previousElementSibling
    let place: Element | undefined
    while (before && !(place = inHead(before)))
      before = before.previousElementSibling
    if (place) place.after(copy)
    else document.head.append(copy)
    return copy
  }

  /** The page to swap in, its stylesheets loaded, if it fits around this one. */
  async function ready(path: string, maxAge?: number) {
    const [from, to] = await Promise.all([current(), read(path, maxAge)])
    if (!from || !to) return undefined
    if (from.shell !== to.shell || from.scripts !== to.scripts) return undefined
    const loads = headOf(to.document)
      .filter((node) => isStylesheet(node) && !inHead(node))
      .map(addToHead)
      .filter((node) => node instanceof HTMLLinkElement)
      .map(
        (link) =>
          new Promise((done) => {
            link.onload = link.onerror = done
          }),
      )
    await Promise.all(loads)
    return { from, to }
  }

  function show({ from, to }: { from: Page; to: Page }) {
    const next = [...to.document.querySelectorAll(REGIONS)]
    const regions = [...document.querySelectorAll(REGIONS)]
    if (regions.length !== next.length) return false

    const head = headOf(to.document)
    const kept = new Set(head.map((node) => node.outerHTML))
    for (const node of headOf(from.document))
      if (!kept.has(node.outerHTML)) inHead(node)?.remove()
    head.forEach(addToHead)
    document.title = to.document.title

    const marked = `a[${CURRENT}="page"]`
    const inside = (link: Element) => link.closest(REGIONS)
    const hrefs = new Set(
      [...to.document.querySelectorAll(marked)]
        .filter((link) => !inside(link))
        .map((link) => link.getAttribute('href')),
    )
    for (const link of document.querySelectorAll('a[href]')) {
      if (inside(link)) continue
      if (hrefs.has(link.getAttribute('href')))
        link.setAttribute(CURRENT, 'page')
      else if (link.matches(marked)) link.removeAttribute(CURRENT)
    }

    regions.forEach((region, i) =>
      region.replaceWith(document.importNode(next[i]!, true)),
    )
    for (const menu of document.querySelectorAll('.elysium-menu[open]'))
      menu.removeAttribute('open')
    shown = pathOf(to.url)
    announcer.textContent = document.title
    return true
  }

  async function open(url: URL) {
    const attempt = ++latest
    const slow = setTimeout(() => {
      root.dataset.elysiumLoading = ''
    }, SLOW_MS)
    const page = await ready(pathOf(url))
    clearTimeout(slow)
    if (attempt !== latest || signal.aborted) return
    delete root.dataset.elysiumLoading
    if (!page) {
      location.assign(url)
      return
    }
    const { committed, finished } = navigation!.navigate(
      page.to.url.href + url.hash,
      { info: page },
    )
    // A navigation that a newer one replaces rejects both.
    committed.catch(() => {})
    finished.catch(() => {})
  }

  document.addEventListener(
    'click',
    (event) => {
      if (event.defaultPrevented || event.button) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return
      const url = pageLink(event.target)
      if (!url) return
      event.preventDefault()
      void open(url)
    },
    { signal },
  )

  const prefetch = (url: URL) => {
    void current()
    void read(pathOf(url))
  }
  let hovered: string | undefined
  let hover: ReturnType<typeof setTimeout> | undefined
  document.addEventListener(
    'pointerover',
    (event) => {
      const { connection } = navigator as { connection?: { saveData: boolean } }
      if (event.pointerType !== 'mouse' || connection?.saveData) return
      const url = pageLink(event.target)
      if (url?.href === hovered) return
      hovered = url?.href
      clearTimeout(hover)
      if (url) hover = setTimeout(prefetch, HOVER_MS, url)
    },
    { signal, passive: true },
  )
  document.addEventListener(
    'pointerdown',
    (event) => {
      const url = event.button ? undefined : pageLink(event.target)
      if (url) prefetch(url)
    },
    { signal, passive: true },
  )

  navigation.addEventListener(
    'navigate',
    (navigate) => {
      const event = navigate as NavigateEvent
      latest++
      delete root.dataset.elysiumLoading
      root.style.removeProperty('scroll-behavior')
      scrolled.set(navigation.currentEntry?.key ?? '', window.scrollY)
      if (!event.canIntercept) return
      const to = pathOf(new URL(event.destination.url))
      const { info } = event
      const page =
        info && typeof info === 'object' && 'from' in info && 'to' in info
          ? (info as { from: Page; to: Page })
          : undefined
      const back =
        event.navigationType === 'traverse' &&
        event.destination.sameDocument &&
        to !== shown
      if (!page && !back) return
      event.intercept({
        handler: async () => {
          const next = page ?? (await ready(to, Infinity))
          if (event.signal.aborted) return
          if (!next || !show(next)) {
            location.reload()
            return
          }
          // The browser goes back to where the reader was a few frames late, so
          // go there now, and keep it from animating its own scroll.
          root.style.scrollBehavior = 'auto'
          void getComputedStyle(root).scrollBehavior
          event.scroll()
          const top = back && scrolled.get(event.destination.key)
          if (top) window.scrollTo(0, top)
          onPage()
          document.dispatchEvent(new Event(PAGE_EVENT))
        },
      })
    },
    { signal },
  )
}
