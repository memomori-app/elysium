import { expect, test, vi } from 'vitest'
import { DEFAULT_LABELS, searchLabels } from './labels.ts'
import { rememberVisit } from './recent.ts'
import { openSearch } from './search.ts'
import type { SearchEntry } from './outputs.ts'

const labels = searchLabels(DEFAULT_LABELS)
const pages = (...titles: string[]): SearchEntry[] =>
  titles.map((title, id) => ({
    id,
    route: `/${id}`,
    title,
    heading: '',
    text: '',
  }))
const opened = () => {
  const dialog = document.querySelector('dialog')!
  const input = dialog.querySelector('input')!
  return {
    type: (value: string) => {
      input.value = value
      input.dispatchEvent(new Event('input'))
    },
    names: () =>
      [...dialog.querySelectorAll('.elysium-search-name')].map(
        (n) => n.textContent,
      ),
    note: () => dialog.querySelector('.elysium-search-note')?.textContent,
  }
}

test('an empty search lists the pages read before that the site still has, then the sections of this page', async () => {
  const site = '/empty-search/search-index.json'
  rememberVisit(site, { route: '/docs/tables/', title: 'Old name' })
  rememberVisit(site, { route: '/docs/deleted', title: 'Deleted' })
  rememberVisit(site, { route: "/docs/it's-%E8%A1%A8", title: '表' })
  rememberVisit(site, { route: location.pathname, title: 'This page' })
  rememberVisit(site, { route: '/docs/links', title: 'Links' })
  document.body.innerHTML = `
    <article class="charon">
      <h1>This page</h1>
      <h2 id="setup" class="charon-heading">Setup <a href="#setup" class="charon-anchor">#</a></h2>
      <h3 id="keys" class="charon-heading">Keys <a href="#keys" class="charon-anchor">#</a></h3>
    </article>`
  let answer!: (response: Response) => void
  vi.stubGlobal('fetch', () => new Promise<Response>((done) => (answer = done)))
  openSearch(site, searchLabels(DEFAULT_LABELS))

  const dialog = document.querySelector('dialog')!
  const input = dialog.querySelector('input')!
  const type = (value: string) => {
    input.value = value
    input.dispatchEvent(new Event('input'))
  }
  const rows = () =>
    [...dialog.querySelectorAll('[role="option"]')].map((row) => [
      row.querySelector('.elysium-search-name')!.textContent,
      row.getAttribute('href'),
      row.querySelector('.elysium-search-page')!.textContent,
    ])
  const defaults = [
    ['Links', '/docs/links', ''],
    ['表', '/docs/it%27s-%E8%A1%A8', ''],
    ['Tables', '/docs/tables', ''],
    ['Setup', '#setup', ''],
    ['Keys', '#keys', 'Setup'],
  ]

  expect(rows()).toEqual([])
  answer(
    Response.json(
      [
        ['/docs/links', 'Links'],
        ['/docs/tables', 'Tables'],
        ['/docs/tables#rows', 'Tables'],
        ['/docs/it%27s-%E8%A1%A8', '表'],
        [location.pathname, 'This page'],
      ].map(([route, title], id) => ({
        id,
        route,
        title,
        heading: '',
        text: '',
      })),
    ),
  )
  await vi.waitFor(() => expect(rows()).toEqual(defaults))
  expect(
    [...dialog.querySelectorAll('[role="group"]')].map((group) =>
      group.getAttribute('aria-label'),
    ),
  ).toEqual(['Recent', 'On this page'])
  expect(dialog.querySelector('[aria-selected="true"]')!.textContent).toBe(
    'Links',
  )
  expect(dialog.querySelector('.elysium-search-count')!.textContent).toBe('')

  type('tab')
  expect(dialog.dataset.loading).toBe('')
  type('')
  await vi.waitFor(() => expect(rows()).toEqual(defaults))
  expect(dialog.dataset.loading).toBeUndefined()

  vi.unstubAllGlobals()
})

test('reopening search rebuilds if the dialog was detached and refreshes page headings', () => {
  const site = '/reopen-search/search-index.json'
  document.body.innerHTML = `
    <article class="charon">
      <h2 id="first" class="charon-heading">First <a href="#first" class="charon-anchor">#</a></h2>
    </article>`
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json([])))
  openSearch(site, searchLabels(DEFAULT_LABELS))
  const firstDialog = document.querySelector('dialog')!
  firstDialog.close()

  document.body.innerHTML = `
    <article class="charon">
      <h2 id="second" class="charon-heading">Second <a href="#second" class="charon-anchor">#</a></h2>
    </article>`
  openSearch(site, searchLabels(DEFAULT_LABELS))
  const secondDialog = document.querySelector('dialog')!
  expect(secondDialog).not.toBe(firstDialog)
  expect(
    [...secondDialog.querySelectorAll('.elysium-search-name')].map(
      (n) => n.textContent,
    ),
  ).toEqual(['Second'])
  vi.unstubAllGlobals()
})

test('after the index fails to load, the next search fetches it again', async () => {
  document.body.innerHTML = '<article class="charon"></article>'
  let fetches = 0
  vi.stubGlobal('fetch', async () =>
    ++fetches === 1
      ? new Response(null, { status: 503 })
      : Response.json(pages('Tables')),
  )
  openSearch('/retry-search/search-index.json', labels)
  const search = opened()

  search.type('tab')
  await vi.waitFor(() => expect(search.note()).toBe(labels.searchFailed))
  search.type('table')
  await vi.waitFor(() => expect(search.names()).toEqual(['Tables']))
  expect(fetches).toBe(2)
  vi.unstubAllGlobals()
})

test('reopening search for another site searches its index for what is typed', async () => {
  document.body.innerHTML = '<article class="charon"></article>'
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(pages(url.startsWith('/one/') ? 'Tables one' : 'Tables two')),
  )
  openSearch('/one/search-index.json', labels)
  const search = opened()

  search.type('tables')
  await vi.waitFor(() => expect(search.names()).toEqual(['Tables one']))
  openSearch('/two/search-index.json', labels)
  await vi.waitFor(() => expect(search.names()).toEqual(['Tables two']))
  vi.unstubAllGlobals()
})
