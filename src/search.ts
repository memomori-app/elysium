import MiniSearch from 'minisearch'
import type { SearchEntry } from './outputs.ts'
import {
  LINKED_HEADING_CLASS,
  HEADING_ANCHOR_CLASS,
} from '@memomori-app/charon/heading-links'
import { fillLabel, type SearchLabels } from './labels.ts'
import { recentVisits } from './recent.ts'

type Hit = SearchEntry & { terms: string[] }

const shown = 20
const recents = 5
const before = 24
const length = 200

const icon = (size: number, shapes: string) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`
const icons = {
  search: icon(16, '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  loading: icon(16, '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>'),
  page: icon(
    14,
    '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  ),
  section: icon(
    14,
    '<path d="M4 9h16"/><path d="M4 15h16"/><path d="M10 3 8 21"/><path d="M16 3l-2 18"/>',
  ),
}

type SearchState =
  | { kind: 'listed'; rows: HTMLAnchorElement[]; selected: number }
  | { kind: 'loading'; opens: boolean }
  | { kind: 'failed' }

let view: ReturnType<typeof build> | undefined

function load(url: string) {
  return fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`search index: ${response.status}`)
      return response.json()
    })
    .then(async (entries: SearchEntry[]) => {
      const engine = new MiniSearch<SearchEntry>({
        fields: ['heading', 'title', 'text'],
        storeFields: ['route', 'title', 'heading', 'text'],
        searchOptions: {
          boost: { heading: 3, title: 2 },
          prefix: true,
          fuzzy: (term) => (term.length > 4 ? 0.2 : false),
          combineWith: 'AND',
        },
      })
      await engine.addAllAsync(entries, { chunkSize: 100 })
      return engine
    })
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: (Node | string)[]
) {
  const node = document.createElement(tag)
  node.className = className
  node.append(...children)
  return node
}

function marked(text: string, pattern: RegExp | null): Node[] {
  if (!pattern) return [new Text(text)]
  return text.split(pattern).map((piece, i) => {
    if (i % 2 === 0) return new Text(piece)
    const mark = document.createElement('mark')
    mark.textContent = piece
    return mark
  })
}

function excerpt(text: string, pattern: RegExp | null): string {
  const at = pattern ? text.search(pattern) : -1
  const cut = at > before ? text.indexOf(' ', at - before) + 1 : 0
  return (cut ? '… ' : '') + text.slice(cut, cut + length)
}

function option(
  href: string,
  shape: string,
  name: Node[],
  context: string,
): HTMLAnchorElement {
  const kind = element('span', 'elysium-search-kind')
  kind.innerHTML = shape
  const link = element(
    'a',
    'elysium-search-row',
    element(
      'span',
      'elysium-search-title',
      kind,
      element('span', 'elysium-search-name', ...name),
      element('span', 'elysium-search-page', context),
    ),
  )
  link.href = href
  link.setAttribute('role', 'option')
  return link
}

function row(hit: Hit): HTMLAnchorElement {
  const words = [...hit.terms]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = words.length ? new RegExp(`(${words.join('|')})`, 'gi') : null
  const link = option(
    hit.route,
    hit.heading ? icons.section : icons.page,
    marked(hit.heading || hit.title, pattern),
    hit.heading ? hit.title : '',
  )
  if (hit.text)
    link.append(
      element(
        'span',
        'elysium-search-match',
        ...marked(excerpt(hit.text, pattern), pattern),
      ),
    )
  return link
}

function group(label: string, rows: HTMLAnchorElement[]): HTMLElement {
  const title = element('p', 'elysium-label', label)
  title.setAttribute('aria-hidden', 'true')
  const box = element('div', 'elysium-search-group', title, ...rows)
  box.setAttribute('role', 'group')
  box.setAttribute('aria-label', label)
  return box
}

function headingsOfPage(): { id: string; text: string; context: string }[] {
  let parent = ''
  return [
    ...document.querySelectorAll<HTMLElement>(`.${LINKED_HEADING_CLASS}[id]`),
  ].map((heading) => {
    const copy = heading.cloneNode(true) as HTMLElement
    copy.querySelector(`.${HEADING_ANCHOR_CLASS}`)?.remove()
    const text = copy.textContent!.trim()
    if (heading.tagName === 'H2') parent = text
    return {
      id: heading.id,
      text,
      context: heading.tagName === 'H2' ? '' : parent,
    }
  })
}

function suggestions(site: string, labels: SearchLabels) {
  const visited = recentVisits(site)
    .filter(({ route }) => route !== location.pathname)
    .slice(0, recents)
    .map(({ route, title }) => option(route, icons.page, [new Text(title)], ''))
  const headings = headingsOfPage().map(({ id, text, context }) =>
    option(`#${id}`, icons.section, [new Text(text)], context),
  )
  return {
    rows: [...visited, ...headings],
    groups: [
      ...(visited.length ? [group(labels.recent, visited)] : []),
      ...(headings.length ? [group(labels.onThisPage, headings)] : []),
    ],
  }
}

function hint(label: string, ...keys: string[]) {
  return element(
    'span',
    'elysium-search-hint',
    ...keys.map((key) => element('kbd', '', key)),
    label,
  )
}

function build(url: string, labels: SearchLabels) {
  const glyph = element('span', 'elysium-search-icon')
  glyph.innerHTML = icons.search + icons.loading
  const input = element('input', '')
  input.enterKeyHint = 'search'
  input.placeholder = labels.searchDocs
  input.autocomplete = 'off'
  input.spellcheck = false
  input.setAttribute('aria-label', labels.searchDocs)
  const list = element('div', 'elysium-search-list')
  list.setAttribute('role', 'listbox')
  list.hidden = true
  const count = element('span', 'elysium-search-count')
  const dialog = element(
    'dialog',
    'elysium-search',
    element('label', 'elysium-search-field', glyph, input),
    list,
    element(
      'footer',
      'elysium-search-footer',
      element(
        'span',
        'elysium-search-hints',
        hint(labels.navigate, '↑', '↓'),
        hint(labels.open, '↵'),
        hint(labels.close, 'esc'),
      ),
      count,
    ),
  )
  dialog.setAttribute('aria-label', labels.searchDocs)
  document.body.append(dialog)

  // One index per URL, loading from the start. A load that fails is dropped,
  // so the next search fetches the index again instead of failing for good.
  let engine: ReturnType<typeof load> | undefined
  const index = () => {
    if (engine) return engine
    const loading: ReturnType<typeof load> = load(url).catch(
      (error: unknown) => {
        if (engine === loading) engine = undefined
        throw error
      },
    )
    return (engine = loading)
  }
  index().catch(() => {})
  let defaults = suggestions(url, labels)
  let state: SearchState = { kind: 'listed', rows: [], selected: 0 }

  const select = (index: number, reveal: boolean) => {
    if (state.kind !== 'listed' || !state.rows.length) return
    const { rows } = state
    const selected = (index + rows.length) % rows.length
    state = { kind: 'listed', rows, selected }
    for (const [i, item] of rows.entries())
      item.setAttribute('aria-selected', String(i === selected))
    if (reveal) rows[selected]!.scrollIntoView({ block: 'nearest' })
  }

  const show = (
    found: HTMLAnchorElement[],
    nodes: Node[] = found,
    total = found.length,
  ) => {
    state = { kind: 'listed', rows: found, selected: 0 }
    list.replaceChildren(...nodes)
    count.textContent = total
      ? total === 1
        ? labels.oneResult
        : fillLabel(labels.results, { count: String(total) })
      : ''
    for (const [i, item] of found.entries()) {
      item.addEventListener('pointermove', () => select(i, false))
      item.addEventListener('focus', () => select(i, false))
    }
    select(0, true)
  }

  const run = async () => {
    const query = input.value.trim()
    if (!query) {
      delete dialog.dataset.loading
      list.hidden = !defaults.rows.length
      return show(defaults.rows, defaults.groups, 0)
    }
    list.hidden = false
    dialog.dataset.loading = ''
    const loading: SearchState = { kind: 'loading', opens: false }
    state = loading
    let hits: Hit[] | undefined
    try {
      hits = (await index()).search(query).slice(0, shown) as unknown as Hit[]
    } catch {}
    if (state !== loading) return
    delete dialog.dataset.loading
    if (!hits) {
      const note = element('p', 'elysium-search-note', labels.searchFailed)
      note.setAttribute('role', 'alert')
      show([], [note])
      state = { kind: 'failed' }
      return
    }
    if (!hits.length)
      return show([], [element('p', 'elysium-search-note', labels.noMatches)])
    const found = hits.map(row)
    show(found)
    if (loading.opens && dialog.open) found[0]!.click()
  }

  input.addEventListener('input', run)
  input.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step) {
      event.preventDefault()
      if (state.kind === 'listed') select(state.selected + step, true)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (state.kind === 'loading') state.opens = true
      else if (state.kind === 'listed') state.rows[state.selected]?.click()
    }
  })
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || (event.target as Element).closest('a'))
      dialog.close()
  })
  dialog.addEventListener('close', () => {
    if (state.kind === 'loading') state.opens = false
  })

  const refresh = (nextUrl: string, nextLabels: SearchLabels) => {
    labels = nextLabels
    const moved = nextUrl !== url
    if (moved) {
      url = nextUrl
      engine = undefined
      index().catch(() => {})
    }
    defaults = suggestions(url, labels)
    // Another site's index: what is typed is searched again in it.
    if (moved || state.kind === 'failed' || !input.value.trim()) void run()
  }

  run()

  return { dialog, input, refresh }
}

export function openSearch(url: string, labels: SearchLabels) {
  if (!view || !view.dialog.isConnected) view = build(url, labels)
  else view.refresh(url, labels)
  if (!view.dialog.open) view.dialog.showModal()
  view.input.select()
}
