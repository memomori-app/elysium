import { copyButtons } from '@memomori-app/charon/copy-buttons'
import { pageColorScheme } from '@memomori-app/charon/map-style'
import {
  layoutControls,
  revealInLayouts,
} from '@memomori-app/charon/layout-controls'
import { PAGE_EVENT, startInstantPages } from './instant-pages.ts'
import type { SearchLabels } from './labels.ts'
import { rememberVisit } from './recent.ts'
import { THEME_KEY } from './theme-script.ts'

export type DocsClientOptions = {
  arrowKeys?: boolean
  searchKey?: boolean
  /** Opens the site's pages without a page load; default: true. */
  instantPages?: boolean
}

function scrollsSideways(target: EventTarget | null): boolean {
  for (
    let at = target instanceof Element ? target : null;
    at;
    at = at.parentElement
  )
    if (
      at.scrollWidth > at.clientWidth &&
      getComputedStyle(at).overflowX !== 'visible'
    )
      return true
  return false
}

export function startDocs({
  arrowKeys = true,
  searchKey = true,
  instantPages = true,
}: DocsClientOptions = {}): () => void {
  const controller = new AbortController()
  const { signal } = controller
  const on = (
    target: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions,
  ) => {
    target.addEventListener(type, listener, { ...options, signal })
  }

  const nav = document.querySelector<HTMLElement>('.elysium-nav-pages')
  if (nav) {
    nav.scrollTo({
      top: Number(sessionStorage.getItem('docs-nav-scroll')),
      behavior: 'instant',
    })
    on(
      nav,
      'scroll',
      () => sessionStorage.setItem('docs-nav-scroll', String(nav.scrollTop)),
      { passive: true },
    )
  }

  const layouts = layoutControls()
  signal.addEventListener('abort', () => layouts.stop())

  function revealHash() {
    const id = decodeURIComponent(location.hash.slice(1))
    const target = id && document.getElementById(id)
    if (!target || !target.closest('.layout')) return
    revealInLayouts(target)
    target.scrollIntoView()
  }

  on(window, 'hashchange', revealHash)
  on(document, 'click', (event) => {
    const link =
      event.target instanceof Element && event.target.closest('a[href]')
    if (link && (link as HTMLAnchorElement).hash === location.hash)
      setTimeout(revealHash)
  })

  type Spy = { link: HTMLAnchorElement; heading: HTMLElement | null }
  let spies: Spy[] = []
  let marked: Spy | undefined

  function findSections() {
    spies = [
      ...document.querySelectorAll<HTMLAnchorElement>('a[data-elysium-spy]'),
    ].map((link) => ({
      link,
      heading: document.getElementById(link.getAttribute('href')!.slice(1)),
    }))
    marked = undefined
    markSection()
  }

  function markSection() {
    const atEnd =
      window.scrollY > 0 &&
      window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2
    const current = atEnd
      ? spies.at(-1)
      : (spies
          .filter(
            ({ heading }) =>
              heading && heading.getBoundingClientRect().top <= 96,
          )
          .at(-1) ?? spies[0])
    if (current === marked) return
    marked = current
    for (const spy of spies) {
      if (spy === current) spy.link.setAttribute('aria-current', 'location')
      else spy.link.removeAttribute('aria-current')
    }
    if (current) revealInContents(current.link)
  }

  function revealInContents(link: HTMLElement) {
    const list = link.closest('nav')
    if (!list) return
    const box = list.getBoundingClientRect()
    const item = link.getBoundingClientRect()
    if (item.top < box.top) list.scrollTop += item.top - box.top
    else if (item.bottom > box.bottom)
      list.scrollTop += item.bottom - box.bottom
  }

  let queued = false
  on(
    window,
    'scroll',
    () => {
      if (queued || !spies.length) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        if (!signal.aborted) markSection()
      })
    },
    { passive: true },
  )

  if (arrowKeys)
    on(window, 'keydown', (event) => {
      const keyEvent = event as KeyboardEvent
      const step = { ArrowLeft: 'previous', ArrowRight: 'next' }[keyEvent.key]
      if (
        !step ||
        keyEvent.altKey ||
        keyEvent.ctrlKey ||
        keyEvent.metaKey ||
        keyEvent.shiftKey
      )
        return
      if (
        scrollsSideways(keyEvent.target) ||
        scrollsSideways(document.activeElement)
      )
        return
      if (!document.getSelection()?.isCollapsed) return
      if (
        keyEvent.target instanceof Element &&
        keyEvent.target.closest(
          'input, textarea, select, dialog, [contenteditable], [role="tab"]',
        )
      )
        return
      document
        .querySelector<HTMLAnchorElement>(`a[data-elysium-step="${step}"]`)
        ?.click()
    })

  const searchButton = document.querySelector<HTMLElement>(
    '[data-elysium-search]',
  )
  const index = searchButton?.dataset.elysiumSearch ?? ''
  const mac = /mac|iphone|ipad/i.test(
    (navigator as { userAgentData?: { platform: string } }).userAgentData
      ?.platform ?? navigator.userAgent,
  )

  function labelSearchKeys() {
    for (const key of document.querySelectorAll('[data-elysium-search] kbd')) {
      if (!searchKey) key.remove()
      else if (!mac) key.textContent = 'Ctrl K'
    }
  }

  function remember() {
    rememberVisit(index, {
      route: location.pathname,
      title:
        document.querySelector('h1')?.textContent?.trim() || document.title,
    })
  }

  if (searchButton) {
    const search = async () => {
      const { openSearch } = await import('./search.ts')
      if (signal.aborted) return
      openSearch(
        index,
        JSON.parse(searchButton.dataset.elysiumLabels ?? '{}') as SearchLabels,
      )
    }
    on(document, 'click', ({ target }) => {
      if (target instanceof Element && target.closest('[data-elysium-search]'))
        search()
    })
    if (searchKey)
      on(window, 'keydown', (event) => {
        const keyEvent = event as KeyboardEvent
        if (
          keyEvent.key.toLowerCase() !== 'k' ||
          keyEvent.altKey ||
          keyEvent.shiftKey
        )
          return
        if (mac ? !keyEvent.metaKey : !keyEvent.ctrlKey) return
        keyEvent.preventDefault()
        search()
      })
  }

  if (document.querySelector('[data-elysium-theme]')) {
    const root = document.documentElement
    on(document, 'click', ({ target }) => {
      if (
        !(target instanceof Element) ||
        !target.closest('[data-elysium-theme]')
      )
        return
      const theme = pageColorScheme(root) === 'dark' ? 'light' : 'dark'
      root.style.colorScheme = theme
      try {
        localStorage.setItem(THEME_KEY, theme)
      } catch {}
    })
    on(window, 'storage', (event) => {
      const { key, newValue } = event as StorageEvent
      if (key === THEME_KEY) root.style.colorScheme = newValue ?? ''
    })
  }

  signal.addEventListener('abort', copyButtons(document))

  /** What each page needs, the first one and those swapped in. */
  function startPage() {
    layouts.reset()
    layouts.take()
    revealHash()
    findSections()
    if (!searchButton) return
    labelSearchKeys()
    remember()
  }
  startPage()
  on(document, PAGE_EVENT, startPage)

  const off = document.querySelector(
    'meta[name="elysium-instant-pages"][content="off"]',
  )
  if (instantPages && index && !off)
    startInstantPages(index.replace(/\/[^/]*$/, ''), signal)
  return () => controller.abort()
}
