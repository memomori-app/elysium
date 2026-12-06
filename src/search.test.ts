import { expect, test, vi } from 'vitest'
import { DEFAULT_LABELS, searchLabels } from './labels.ts'
import { rememberVisit } from './recent.ts'
import { openSearch } from './search.ts'

test('an empty search lists the pages read before, then the sections of this page', () => {
  const site = '/empty-search/search-index.json'
  rememberVisit(site, { route: '/docs/tables', title: 'Tables' })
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
      row.querySelector('.charon-docs-search-name')!.textContent,
      row.getAttribute('href'),
      row.querySelector('.charon-docs-search-page')!.textContent,
    ])
  const defaults = [
    ['Links', '/docs/links', ''],
    ['Tables', '/docs/tables', ''],
    ['Setup', '#setup', ''],
    ['Keys', '#keys', 'Setup'],
  ]

  expect(
    [...dialog.querySelectorAll('[role="group"]')].map((group) =>
      group.getAttribute('aria-label'),
    ),
  ).toEqual(['Recent', 'On this page'])
  expect(rows()).toEqual(defaults)
  expect(dialog.querySelector('[aria-selected="true"]')!.textContent).toBe(
    'Links',
  )
  expect(dialog.querySelector('.charon-docs-search-count')!.textContent).toBe(
    '',
  )

  type('tab')
  expect(dialog.dataset.loading).toBe('')
  type('')
  expect(dialog.dataset.loading).toBeUndefined()
  expect(rows()).toEqual(defaults)

  answer(Response.json([]))
  vi.unstubAllGlobals()
})
