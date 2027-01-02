import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chromium, type Browser, type Page } from 'playwright'
import { build } from 'vite'
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest'
import { createDocs, type DocsOptions } from './build.ts'
import { builtTheme } from './theme.ts'

let browser: Browser
let client: string
let server: Server | undefined
let page: Page

beforeAll(async () => {
  const built = await build({
    configFile: 'vite.client.config.ts',
    logLevel: 'silent',
    build: { write: false },
  })
  const { output } = [built].flat()[0] as { output: { code: string }[] }
  client = output[0]!.code
  browser = await chromium.launch()
}, 60_000)

afterEach(async () => {
  await page.close()
  server?.closeAllConnections()
  server?.close()
})

afterAll(() => browser.close())

const long = Array.from({ length: 80 }, (_, i) => `Line ${i}`).join('\n\n')
const tabs = (last: string) =>
  `::: tabs\n::: tab {title="First"}\nText\n:::\n::: tab {title="Second"}\n${last}\n:::\n:::`
const files = {
  'index.md': `# Home\n\n[Down](a.md#deep) [File](notes.txt) [Tab](tabs.md#closed)\n\n${tabs('Home text')}\n\n${long}`,
  'a.md': `# Page A\n\n## One\n\n$x^2$\n\n## Two\n\n${long}\n\n## Deep\n\n${long}`,
  'tabs.md': `# Page Tabs\n\n${long}\n\n${tabs('## Closed')}\n\n${long}`,
  'b.md': `---\ntemplate: other\n---\n# Page B\n\nText`,
  'notes.txt': 'plain',
  '_templates/other.html': `{{template "elysium" .}}{{define "elysium-body"}}<div>{{.nav}}<div class="elysium-main">{{.content}}</div></div>{{end}}`,
}

/** The site on a server as strict as the one for published MemoMori sites. */
async function open(options: DocsOptions = {}, slow?: string) {
  const docs = createDocs({ files, ...options })
  const theme = builtTheme('', client)
  server = createServer(async (request, response) => {
    const { origin, pathname } = new URL(
      request.url!,
      `http://${request.headers.host}`,
    )
    if (pathname === slow) await new Promise((done) => setTimeout(done, 800))
    const served = docs.at(pathname)
    const file =
      theme[pathname.slice(1)] !== undefined
        ? {
            type: pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
            body: theme[pathname.slice(1)]!,
          }
        : served && 'page' in served
          ? { type: 'text/html', body: (await docs.page(served.page))! }
          : served && (await docs.file(served.file))
    response.writeHead(file ? 200 : 404, {
      'Content-Type': file?.type ?? 'text/plain',
      'Content-Security-Policy': `default-src 'none'; script-src ${origin}/_elysium/; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'`,
    })
    response.end(file?.body)
  })
  await new Promise<void>((done) => server!.listen(0, done))
  page = await browser.newPage({ viewport: { width: 1300, height: 600 } })
  await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`)
  await page.evaluate(() => Object.assign(window, { stayed: true }))
}

const stayed = () => page.evaluate(() => 'stayed' in window)
const nav = (name: string) =>
  page.locator('.elysium-nav-pages').getByRole('link', { name })
const title = (name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true }).waitFor()
const scrollY = () => page.evaluate(() => scrollY)

test('a link swaps in the page, its title, sidebar mark, sections and styles', async () => {
  await open()
  await nav('Page A').click()
  await title('Page A')
  expect(await stayed()).toBe(true)
  expect(await page.title()).toBe('Page A — Docs')
  expect(new URL(page.url()).pathname).toBe('/a')
  expect(await nav('Page A').getAttribute('aria-current')).toBe('page')
  expect(await nav('Home').getAttribute('aria-current')).toBeNull()
  expect(await page.locator('head link[href$="katex.css"]').count()).toBe(1)
  expect(
    await page
      .locator('link[rel=alternate]')
      .evaluateAll((all) => all.map((link) => link.getAttribute('href'))),
  ).toEqual(['/a.md'])
  await page.locator('#deep').evaluate((heading) => heading.scrollIntoView())
  await page
    .locator('[data-elysium-spy][aria-current]', { hasText: 'Deep' })
    .waitFor()
})

test('Back and Forward keep the scroll position, and a link to a heading opens at it', async () => {
  await open()
  await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }))
  await nav('Page A').click()
  await title('Page A')
  expect(await scrollY()).toBe(0)
  await page.goBack()
  await title('Home')
  await expect.poll(scrollY).toBe(700)
  await page.goForward()
  await title('Page A')
  await expect.poll(scrollY).toBe(0)
  await page.goBack()
  await title('Home')
  await page.getByRole('link', { name: 'Down', exact: true }).click()
  await title('Page A')
  await expect
    .poll(() =>
      page.locator('#deep').evaluate((it) => it.getBoundingClientRect().top),
    )
    .toBeLessThan(200)
  expect(await stayed()).toBe(true)
})

test('elysium:page comes once the page is in place and scrolled', async () => {
  await open()
  await page.evaluate(() =>
    document.addEventListener('elysium:page', () => {
      const { top } = document.getElementById('deep')!.getBoundingClientRect()
      Object.assign(window, { seen: location.hash + (top < 200) })
    }),
  )
  await page.getByRole('link', { name: 'Down', exact: true }).click()
  await title('Page A')
  await expect
    .poll(() => page.evaluate(() => (window as { seen?: string }).seen))
    .toBe('#deeptrue')
})

test('tabs work on a swapped page, and a link opens the tab it points into', async () => {
  await open()
  await page.getByRole('tab', { name: 'Second' }).click()
  await nav('Page Tabs').click()
  await title('Page Tabs')
  expect(await page.locator('#closed').isVisible()).toBe(false)
  await page.getByRole('tab', { name: 'Second' }).click()
  expect(await page.locator('#closed').isVisible()).toBe(true)

  await nav('Home').click()
  await title('Home')
  await page.getByRole('link', { name: 'Tab', exact: true }).click()
  await title('Page Tabs')
  await expect
    .poll(() =>
      page.locator('#closed').evaluate((it) => it.getBoundingClientRect().top),
    )
    .toBeLessThan(200)
  expect(await page.locator('#closed').isVisible()).toBe(true)
  expect(await stayed()).toBe(true)
})

test('the last link clicked wins over a slower one', async () => {
  await open({}, '/a')
  await nav('Page A').click({ noWaitAfter: true })
  await nav('Home').click()
  await page.waitForTimeout(1200)
  await title('Home')
  expect(new URL(page.url()).pathname).toBe('/')
  expect(await page.locator('[data-elysium-loading]').count()).toBe(0)
})

test.each([
  ['a page in another template', 'Page B', {}],
  ['any page with instantPages off', 'Page A', { instantPages: false }],
])('%s loads in full', async (_, name, options) => {
  await open(options)
  await nav(name).click()
  await page.waitForURL(/\/[ab]$/)
  await page.waitForLoadState()
  expect(await stayed()).toBe(false)
  expect(await page.title()).toContain(name)
})

test('a link to a file is left to the browser', async () => {
  await open()
  await page.getByRole('link', { name: 'File' }).click()
  await page.waitForURL(/notes\.txt$/)
})

test('on a phone the menu opens the nav, and a link in it closes it again', async () => {
  await open()
  await page.setViewportSize({ width: 390, height: 700 })
  const sheet = page.locator('#elysium-sheet')
  expect(await sheet.isVisible()).toBe(false)
  await page.getByRole('button', { name: 'Docs menu' }).click()
  await sheet.getByRole('link', { name: 'Page A' }).click()
  await title('Page A')
  await sheet.waitFor({ state: 'hidden' })
  expect(await stayed()).toBe(true)
})

test('a template with its own header opens the nav and the search from it', async () => {
  const body = `<header><button popovertarget="elysium-sheet">Menu</button>{{.searchIcon}}</header><main class="elysium-layout"><nav popover id="elysium-sheet" class="elysium-sheet">{{.navPages}}</nav><div class="elysium-main"><h1>{{.title}}</h1>{{.content}}</div></main>`
  await open({
    files: {
      'index.md': '# Home',
      'a.md': '# Page A',
      'b.md': '# Page B',
      '_templates/page.html': `{{template "elysium" .}}{{define "elysium-body"}}${body}{{end}}`,
    },
  })
  const button = page.getByRole('button', { name: 'Menu' })
  await page.setViewportSize({ width: 390, height: 700 })
  const sheet = page.locator('#elysium-sheet')
  for (const name of ['Page A', 'Page B']) {
    await button.click()
    await sheet.getByRole('link', { name }).click()
    await title(name)
    await sheet.waitFor({ state: 'hidden' })
    expect(await sheet.locator('[aria-current=page]').allInnerTexts()).toEqual([
      name,
    ])
  }
  await page.getByRole('button', { name: 'Search' }).click()
  await page.locator('.elysium-search[open]').waitFor()
  expect(await stayed()).toBe(true)
})

const themeButton = () =>
  page.getByRole('button', { name: 'light, dark and system' })
const background = () =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const icon = () =>
  page.evaluate(() =>
    ['sun', 'moon', 'system'].filter((name) =>
      [...document.querySelectorAll(`.elysium-${name}`)].some(
        (shape) => shape.getClientRects().length,
      ),
    ),
  )

test('the theme button goes through dark, light and system, and a full load keeps each', async () => {
  await open()
  const light = await background()
  expect(await icon()).toEqual(['system'])
  const seen = []
  for (let click = 0; click < 3; click++) {
    await themeButton().click()
    await page.reload()
    seen.push([await icon(), (await background()) === light])
  }
  expect(seen).toEqual([
    [['moon'], false],
    [['sun'], true],
    [['system'], true],
  ])
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await background()).not.toBe(light)
  await themeButton().click()
  expect(await icon()).toEqual(['sun'])
  expect(await background()).toBe(light)
})

test('a dark site opens dark on a light system, and its system step follows the system', async () => {
  await open({ theme: 'dark' })
  const dark = await background()
  expect(await icon()).toEqual(['moon'])
  await themeButton().click()
  expect(await background()).not.toBe(dark)
  await themeButton().click()
  await page.reload()
  expect(await icon()).toEqual(['system'])
  expect(await background()).not.toBe(dark)
})

test('a page built before the system step gets its icon', async () => {
  await open({
    files: {
      'index.md': '# Home',
      '_templates/page.html':
        '<html><head><link rel="stylesheet" href="/_elysium/index.css"><script type="module" src="/_elysium/index.js"></script></head><body>{{.content}}<button data-elysium-theme><svg viewBox="0 0 24 24"><g class="elysium-sun"><path d="M12 2v2"/></g><path class="elysium-moon" d="M2 2h9"/></svg></button></body></html>',
    },
  })
  await expect.poll(icon).toEqual(['system'])
  await page.locator('button').click()
  expect(await icon()).toEqual(['moon'])
})

test('without the theme button every reader gets the theme of the site, also one who picked another before', async () => {
  await open({ theme: 'light', header: { themeButton: false } })
  await page.evaluate(() => localStorage.setItem('elysium-theme', 'dark'))
  await page.reload()
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    ),
  ).toBe('light')
})
