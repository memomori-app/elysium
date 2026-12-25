import { expect, test } from 'vitest'
import {
  brokenLinks,
  llmsIndex,
  mapLimited,
  markdownOf,
  searchSections,
  sitemapXml,
  swapLinks,
} from './outputs.ts'

test('the Markdown copy opens with the title, shows examples as md fences and swaps link prefixes', () => {
  const body = [
    '',
    'Open [Settings](app:/settings).',
    '',
    '````example',
    '```js',
    'run()',
    '```',
    '````',
    '',
  ].join('\n')
  expect(
    markdownOf(
      {
        slug: 'links',
        file: 'links.md',
        path: 'links.md',
        title: 'Links',
        frontmatter: {},
        hidden: false,
        draft: false,
        body,
      },
      {
        'app:/': 'https://example.com/',
      },
    ),
  ).toBe(
    '# Links\n\nOpen [Settings](https://example.com/settings).\n\n````md\n```js\nrun()\n```\n````\n',
  )
})

test('the Markdown copy leaves an example fence quoted inside a longer fence as written', () => {
  const quoted = '`````md\n````example\n**Bold**\n````\n`````'
  expect(
    markdownOf(
      {
        slug: 'pages',
        file: 'pages.md',
        path: 'pages.md',
        title: 'Pages',
        frontmatter: {},
        hidden: false,
        draft: false,
        body: quoted,
      },
      {},
    ),
  ).toBe(`# Pages\n\n${quoted}`)
})

test('a link to a missing page or anchor is reported; Markdown copies and known files are not', () => {
  const pages = new Map([
    [
      '/docs',
      '<h2 id="start"></h2><a href="#start"></a><a href="#gone"></a><a href="/docs/syntax.md"></a><a href="/docs/assets/a.pdf"></a>',
    ],
    [
      '/docs/syntax',
      '<a href="/docs#start"></a><a href="/docs/nope"></a><a href="/docs#gone"></a><a href="https://example.com/docs"></a><a href="/docsearch"></a>',
    ],
  ])
  const known = new Set(['/docs/syntax.md', '/docs/assets/a.pdf'])
  expect(brokenLinks(pages, '/docs', (path) => known.has(path))).toEqual([
    '/docs: broken link #gone',
    '/docs/syntax: broken link /docs/nope',
    '/docs/syntax: broken link /docs#gone',
  ])
})

test('at the site root every local path is checked, but not a protocol-relative URL', () => {
  const pages = new Map([
    ['/', '<a href="/gone"></a><a href="//cdn.example.com/x"></a>'],
  ])
  expect(brokenLinks(pages, '', () => false)).toEqual(['/: broken link /gone'])
})

test('search splits a page at its headings and indexes the words a reader sees', () => {
  const html = [
    '<p>Press <kbd>⌘</kbd> <kbd>P</kbd>.</p>',
    '<h2 id="tips" class="charon-heading">Tips &amp; <code>tricks</code> <a href="#tips" aria-label="Link to Tips &amp; tricks" class="charon-anchor">#</a></h2>',
    '<ul><li><strong>Type</strong> a name.</li><li>It&#39;s quick.</li></ul>',
    '<pre><code><span>run</span>()</code><button aria-label="Copy">Copy</button></pre>',
    '<div class="mermaid"><svg><text>Diagram</text></svg></div>',
    '<h3 id="more">More</h3>',
  ].join('')
  expect(searchSections(html)).toEqual([
    { anchor: '', heading: '', text: 'Press ⌘ P.' },
    {
      anchor: 'tips',
      heading: 'Tips & tricks',
      text: "Type a name. It's quick. run()",
    },
    { anchor: 'more', heading: 'More', text: '' },
  ])
})

test('llms.txt lists each page under its section, and skips a missing description', () => {
  expect(
    llmsIndex('Example Docs', [
      {
        title: 'Start',
        pages: [
          {
            title: 'Install',
            description: 'Get the app.',
            url: 'u',
            markdown: '/install.md',
          },
          { title: 'Plain', url: 'u', markdown: '/plain.md' },
        ],
      },
    ]),
  ).toBe(
    '# Example Docs\n\n## Start\n\n- [Install](/install.md): Get the app.\n- [Plain](/plain.md)\n',
  )
})

test('the sitemap dates only the pages git has seen', () => {
  const xml = sitemapXml([
    { url: 'https://example.com/docs?a&b', updated: '2026-11-28' },
    { url: 'https://example.com/docs/draft' },
  ])
  expect(xml).toContain(
    '<url><loc>https://example.com/docs?a&amp;b</loc><lastmod>2026-11-28</lastmod></url>',
  )
  expect(xml).toContain('<url><loc>https://example.com/docs/draft</loc></url>')
})

test('mapLimited keeps order and never runs more tasks than the limit', async () => {
  let running = 0
  let most = 0
  const results = await mapLimited([30, 10, 20, 0, 5], 2, async (wait, i) => {
    most = Math.max(most, ++running)
    await new Promise((done) => setTimeout(done, wait))
    running--
    return i * 10
  })
  expect(results).toEqual([0, 10, 20, 30, 40])
  expect(most).toBe(2)
})

test('mapLimited starts no task after one rejects', async () => {
  const started: number[] = []
  let finishSecond!: () => void
  const run = mapLimited([0, 1, 2, 3], 2, async (item) => {
    started.push(item)
    if (item === 0) throw new Error('first failed')
    if (item === 1) await new Promise<void>((done) => (finishSecond = done))
    return item
  })
  await expect(run).rejects.toThrow('first failed')
  finishSecond()
  await new Promise((done) => setTimeout(done, 0))
  expect(started).toEqual([0, 1])
})

test('each link is swapped once, by its longest prefix', () => {
  expect(
    swapLinks('[x](a:/1) [y](b:/2)', { 'a:/': 'b:/', 'b:/': 'a:/' }, ']('),
  ).toBe('[x](b:/1) [y](a:/2)')
  expect(
    swapLinks(
      'href="app:/docs/x"',
      { 'app:/': 'https://a/', 'app:/docs/': 'https://d/' },
      'href="',
    ),
  ).toBe('href="https://d/x"')
  expect(swapLinks('[x](a:/1)', {}, '](')).toBe('[x](a:/1)')
})

test('a link to a page or heading in another script is not broken', () => {
  const pages = new Map([
    ['/a', '<a href="#%E6%97%A5%E6%9C%AC"></a><h2 id="日本"></h2>'],
    ['/é', '<a href="/%C3%A9#50%25"></a><h2 id="50%25"></h2>'],
    ['/b', '<a href="/%C3%A9#none"></a><a href="#%E6%97%A5"></a>'],
  ])
  expect(brokenLinks(pages, '', () => false)).toEqual([
    '/b: broken link /%C3%A9#none',
    '/b: broken link #%E6%97%A5',
  ])
})
