import { expect, test, vi } from 'vitest'
import { startDocs } from './client.ts'

test('arrow keys turn the page, but not while they scroll a wide code block or extend a selection', () => {
  document.body.innerHTML = `
    <a data-elysium-step="next" href="#next">Next</a>
    <pre tabindex="0" style="width: 40px; overflow-x: auto"><code>${'x'.repeat(200)}</code></pre>
    <p>Some text</p>`
  const next = document.querySelector<HTMLAnchorElement>('[data-elysium-step]')!
  const click = vi.spyOn(next, 'click').mockImplementation(() => {})
  const stop = startDocs()
  const press = (target: Element) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )

  const pre = document.querySelector('pre')!
  pre.focus()
  press(pre)
  expect(click).not.toHaveBeenCalled()

  pre.blur()
  const selection = document.getSelection()!
  selection.selectAllChildren(document.querySelector('p')!)
  press(document.body)
  expect(click).not.toHaveBeenCalled()

  selection.removeAllRanges()
  press(document.body)
  expect(click).toHaveBeenCalledOnce()
  stop()
})

test('the sidebar opens scrolled to where the reader left it on the last page', () => {
  document.body.innerHTML = `
    <nav class="elysium-nav-pages" style="height: 50px; overflow-y: auto">
      <div style="height: 500px"></div>
    </nav>`
  sessionStorage.setItem('docs-nav-scroll', '120')
  const stop = startDocs()
  expect(document.querySelector('nav')!.scrollTop).toBe(120)
  stop()
})

test('startDocs returns a cleanup function that removes its listeners', () => {
  document.body.innerHTML = `<a data-elysium-step="next" href="#next">Next</a>`
  const next = document.querySelector<HTMLAnchorElement>('[data-elysium-step]')!
  const click = vi.spyOn(next, 'click').mockImplementation(() => {})
  const stop = startDocs()
  stop()
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
  )
  expect(click).not.toHaveBeenCalled()
})
