import '../assets/css/docs.css'
import { afterEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DEFAULT_LABELS, searchLabels } from './labels.ts'
import { rememberVisit } from './recent.ts'
import { openSearch } from './search.ts'

const labels = searchLabels(DEFAULT_LABELS)
const pages = (count: number) =>
  Array.from({ length: count }, (_, id) => ({
    id,
    route: `/t${id}`,
    title: `Table ${id}`,
    heading: '',
    text: '',
  }))

afterEach(() => {
  document.querySelector('dialog')?.close()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

function opened(site: string) {
  openSearch(site, labels)
  const dialog = document.querySelector('dialog')!
  const visited: (string | null)[] = []
  dialog.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element).closest('a')
      if (!link) return
      event.preventDefault()
      visited.push(link.getAttribute('href'))
    },
    true,
  )
  const input = dialog.querySelector('input')!
  const options = () => [
    ...dialog.querySelectorAll<HTMLElement>('[role=option]'),
  ]
  const selected = () =>
    options().findIndex((row) => row.getAttribute('aria-selected') === 'true')
  return { dialog, input, visited, options, selected }
}

test('Enter before the index arrives opens the first result, not a recent page', async () => {
  const site = '/enter-early/search-index.json'
  rememberVisit(site, { route: '/docs/old', title: 'Old' })
  let answer!: (response: Response) => void
  vi.stubGlobal('fetch', () => new Promise<Response>((done) => (answer = done)))
  const { input, visited } = opened(site)
  await userEvent.type(input, 'table{Enter}')
  expect(visited).toEqual([])
  answer(Response.json(pages(1)))
  await vi.waitFor(() => expect(visited).toEqual(['/t0']))
})

test('typing again after Enter cancels it', async () => {
  let answer!: (response: Response) => void
  vi.stubGlobal('fetch', () => new Promise<Response>((done) => (answer = done)))
  const { input, visited, options } = opened('/enter-cancel/search-index.json')
  await userEvent.type(input, 'tab{Enter}le')
  answer(Response.json(pages(1)))
  await vi.waitFor(() => expect(options()).toHaveLength(1))
  expect(visited).toEqual([])
})

test('reopening search after it failed searches again', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }))
  const site = '/failed-reopen/search-index.json'
  const { dialog, input, options } = opened(site)
  await userEvent.type(input, 't')
  await vi.waitFor(() =>
    expect(dialog.querySelector('[role=alert]')).not.toBeNull(),
  )
  dialog.close()
  vi.stubGlobal('fetch', async () => Response.json(pages(1)))
  openSearch(site, labels)
  await vi.waitFor(() => expect(options()).toHaveLength(1), { timeout: 1000 })
})

test('closing search while Enter waits for the index opens nothing', async () => {
  let answer!: (response: Response) => void
  vi.stubGlobal('fetch', () => new Promise<Response>((done) => (answer = done)))
  const { dialog, input, visited } = opened('/enter-close/search-index.json')
  await userEvent.type(input, 'table{Enter}')
  dialog.close()
  answer(Response.json(pages(1)))
  await new Promise((done) => setTimeout(done, 200))
  expect(visited).toEqual([])
})

test('a pointer at rest on the list does not take the selection from the arrow keys', async () => {
  vi.stubGlobal('fetch', async () => Response.json(pages(20)))
  const { input, options, selected } = opened('/hover/search-index.json')
  await userEvent.type(input, 'table')
  await vi.waitFor(() => expect(options()).toHaveLength(20))
  await userEvent.hover(options()[1]!)
  expect(selected()).toBe(1)
  const path: number[] = []
  for (let i = 0; i < 18; i++) {
    await userEvent.keyboard('{ArrowDown}')
    await new Promise((done) => setTimeout(done, 150))
    path.push(selected())
  }
  expect(path).toEqual(Array.from({ length: 18 }, (_, i) => i + 2))
})

test('the line under a result shows the match in text without spaces', async () => {
  const text = `${'あ'.repeat(300)}検索機能${'い'.repeat(300)}`
  vi.stubGlobal('fetch', async () => Response.json([{ ...pages(1)[0]!, text }]))
  const { dialog, input, options } = opened('/japanese/search-index.json')
  await userEvent.fill(input, '検索機能')
  await vi.waitFor(() => expect(options()).toHaveLength(1))
  const line = dialog.querySelector('.elysium-search-match')!
  expect(line.querySelector('mark')!.textContent).toBe('検索機能')
  expect(line.textContent!.indexOf('検索機能')).toBeLessThan(30)
})
