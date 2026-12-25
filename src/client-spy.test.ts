import { afterEach, expect, test, vi } from 'vitest'
import { startDocs } from './client.ts'

afterEach(() => {
  document.querySelector('dialog')?.close()
  document.body.innerHTML = ''
  window.scrollTo(0, 0)
  vi.unstubAllGlobals()
})

test('a heading id with a percent sign does not stop the script', () => {
  document.body.innerHTML = `
    <nav><a data-elysium-spy href="#50%-off">Sale</a></nav>
    <h2 id="50%-off">Sale</h2>
    <div style="height: 5000px"></div>`
  document.querySelector('h2')!.scrollIntoView()
  startDocs()()
  expect(document.querySelector('[aria-current]')?.textContent).toBe('Sale')
})

test('a page that does not scroll marks no section past the top', () => {
  document.body.innerHTML = `
    <h2 id="a" style="margin: 0">A</h2><h2 id="b" style="margin-top: 120px">B</h2>
    <nav><a data-elysium-spy href="#a">A</a><a data-elysium-spy href="#b">B</a></nav>`
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(innerHeight)
  startDocs()()
  expect(document.querySelector('[aria-current]')?.textContent).toBe('A')
})

test('search clicked before a stop does not open after it', async () => {
  document.body.innerHTML =
    '<button data-elysium-search="/late/search-index.json" data-elysium-labels="{}">s</button>'
  vi.stubGlobal('fetch', async () => Response.json([]))
  const stop = startDocs()
  document.querySelector('button')!.click()
  stop()
  await new Promise((done) => setTimeout(done, 500))
  expect(document.querySelector('dialog[open]')).toBeNull()
})

test('a queued scroll frame marks nothing after a stop', async () => {
  document.body.innerHTML = `
    <nav style="position: fixed"><a data-elysium-spy href="#a">A</a><a data-elysium-spy href="#b">B</a></nav>
    <h2 id="a">A</h2><div style="height: 2000px"></div><h2 id="b">B</h2><div style="height: 3000px"></div>`
  const stop = startDocs()
  const before = document.querySelector('[aria-current]')?.textContent
  window.scrollTo({ top: 2300, behavior: 'instant' })
  window.dispatchEvent(new Event('scroll'))
  stop()
  await new Promise((done) => setTimeout(done, 200))
  expect(document.querySelector('[aria-current]')?.textContent).toBe(before)
})
