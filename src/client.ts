import { copyButtons } from '@memomori-app/charon/copy-buttons'
import { startInstantPages } from './instant-pages.ts'
import type { SearchLabels } from './labels.ts'
import { rememberVisit } from './recent.ts'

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
      : spies
          .filter(
            ({ heading }) =>
              heading && heading.getBoundingClientRect().top <= 96,
          )
          .at(-1)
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
  findSections()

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

  function remember() {
    rememberVisit(searchButton?.dataset.elysiumSearch ?? '', {
      route: location.pathname,
      title:
        document.querySelector('h1')?.textContent?.trim() || document.title,
    })
  }

  if (searchButton) {
    remember()
    const search = async () => {
      const { openSearch } = await import('./search.ts')
      if (signal.aborted) return
      openSearch(
        searchButton.dataset.elysiumSearch ?? '',
        JSON.parse(searchButton.dataset.elysiumLabels ?? '{}') as SearchLabels,
      )
    }
    const mac = /mac|iphone|ipad/i.test(
      (navigator as { userAgentData?: { platform: string } }).userAgentData
        ?.platform ?? navigator.userAgent,
    )
    for (const button of document.querySelectorAll('[data-elysium-search]')) {
      on(button, 'click', search)
      const key = button.querySelector('kbd')
      if (key && !searchKey) key.remove()
      else if (key && !mac) key.textContent = 'Ctrl K'
    }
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

  signal.addEventListener('abort', copyButtons(document))

  const index = searchButton?.dataset.elysiumSearch
  const off = document.querySelector(
    'meta[name="elysium-instant-pages"][content="off"]',
  )
  if (instantPages && index && !off)
    startInstantPages(index.replace(/\/[^/]*$/, ''), signal, () => {
      findSections()
      remember()
    })
  return () => controller.abort()
}
