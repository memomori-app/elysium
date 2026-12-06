import type { SearchLabels } from './labels.ts'
import { rememberVisit } from './recent.ts'

export type DocsClientOptions = {
  arrowKeys?: boolean
  searchKey?: boolean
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
}: DocsClientOptions = {}) {
  const nav = document.querySelector<HTMLElement>('.charon-docs-nav-pages')
  if (nav) {
    nav.scrollTo({
      top: Number(sessionStorage.getItem('docs-nav-scroll')),
      behavior: 'instant',
    })
    nav.addEventListener(
      'scroll',
      () => sessionStorage.setItem('docs-nav-scroll', String(nav.scrollTop)),
      { passive: true },
    )
  }

  const spies = [
    ...document.querySelectorAll<HTMLAnchorElement>('a[data-charon-docs-spy]'),
  ].map((link) => ({
    link,
    heading: document.getElementById(decodeURIComponent(link.hash.slice(1))),
  }))

  let marked: (typeof spies)[number] | undefined

  function markSection() {
    const atEnd =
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

  if (spies.length) {
    let queued = false
    window.addEventListener(
      'scroll',
      () => {
        if (queued) return
        queued = true
        requestAnimationFrame(() => {
          queued = false
          markSection()
        })
      },
      { passive: true },
    )
    markSection()
  }

  if (arrowKeys)
    window.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: 'previous', ArrowRight: 'next' }[event.key]
      if (
        !step ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return
      if (
        scrollsSideways(event.target) ||
        scrollsSideways(document.activeElement)
      )
        return
      if (!document.getSelection()?.isCollapsed) return
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, dialog, [contenteditable], [role="tab"]',
        )
      )
        return
      document
        .querySelector<HTMLAnchorElement>(`a[data-charon-docs-step="${step}"]`)
        ?.click()
    })

  const searchButton = document.querySelector<HTMLElement>(
    '[data-charon-docs-search]',
  )

  if (searchButton) {
    rememberVisit(searchButton.dataset.charonDocsSearch ?? '', {
      route: location.pathname,
      title:
        document.querySelector('h1')?.textContent?.trim() || document.title,
    })
    const search = async () => {
      const { openSearch } = await import('./search.ts')
      openSearch(
        searchButton.dataset.charonDocsSearch ?? '',
        JSON.parse(
          searchButton.dataset.charonDocsLabels ?? '{}',
        ) as SearchLabels,
      )
    }
    const mac = /mac|iphone|ipad/i.test(
      (navigator as { userAgentData?: { platform: string } }).userAgentData
        ?.platform ?? navigator.userAgent,
    )
    for (const button of document.querySelectorAll(
      '[data-charon-docs-search]',
    )) {
      button.addEventListener('click', search)
      const key = button.querySelector('kbd')
      if (key && !searchKey) key.remove()
      else if (key && !mac) key.textContent = 'Ctrl K'
    }
    if (searchKey)
      window.addEventListener('keydown', (event) => {
        if (event.key.toLowerCase() !== 'k' || event.altKey || event.shiftKey)
          return
        if (mac ? !event.metaKey : !event.ctrlKey) return
        event.preventDefault()
        search()
      })
  }

  for (const button of document.querySelectorAll<HTMLButtonElement>(
    'button[data-copy], button.copy-button',
  )) {
    const label = button.getAttribute('aria-label') ?? ''
    let timer: ReturnType<typeof setTimeout> | undefined
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(
        button.dataset.copy ??
          button.parentElement
            ?.querySelector('code')
            ?.textContent?.replace(/\n$/, '') ??
          '',
      )
      button.dataset.copied = ''
      button.setAttribute('aria-label', 'Copied')
      clearTimeout(timer)
      timer = setTimeout(() => {
        delete button.dataset.copied
        button.setAttribute('aria-label', label)
      }, 2000)
    })
  }
}
