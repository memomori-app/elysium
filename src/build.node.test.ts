import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { CharonError } from '@memomori-app/charon/errors'
import { packagePath } from './package-files.ts'
import { createDocs } from './build.ts'
import { buildSite } from './cli.ts'
import { loadFonts } from './og.ts'

function folder(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'charon-docs-'))
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}

const template = packagePath('assets/templates/charon.html')

test('pages link to each other by file path or wikilink, and examples keep theirs as shown', async () => {
  const dir = folder({
    'index.md':
      '# Home\n\nSee [the guide](guide/start.md#steps) and [[start|Start]].',
    'guide/start.md':
      '# Start\n\n## Steps\n\nBack [home](../index.md).\n\n```example\n[[Trip plan]]\n```',
  })
  const docs = createDocs({ dir, template, name: 'Mine' })
  const home = (await docs.page('/'))!
  expect(home).toContain('<title>Home — Mine</title>')
  expect(home).toContain('<a href="/guide/start#steps">the guide</a>')
  expect(home).toContain(
    '<a href="/guide/start" class="wiki-link" data-link-id="start|Start">Start</a>',
  )
  const start = (await docs.page('/guide/start'))!
  expect(start).toContain('<a href="/">home</a>')
  expect(start).toContain('<a class="wiki-link" data-link-id="Trip plan">')
  expect(await docs.check()).toEqual([])
})

test('a page titled like the site names it once, a page with no description has no description tag, and every page links the icon', async () => {
  const dir = folder({
    'index.md': '# Acme',
    'start.md': '---\ndescription: Begin.\n---\n# Start',
  })
  const docs = createDocs({ dir, template, name: 'ACME', icon: '/i.svg' })
  const home = (await docs.page('/'))!
  expect(home).toContain('<title>Acme</title>')
  expect(home).toContain('<link rel="icon" href="/i.svg">')
  expect(home).not.toContain('name="description"')
  const start = (await docs.page('/start'))!
  expect(start).toContain('<title>Start — ACME</title>')
  expect(start).toContain('<meta name="description" content="Begin.">')
})

test('a link to no page fails the check, and so does a missing anchor', async () => {
  const dir = folder({
    'index.md': '# Home\n\n[gone](gone.md) [[Nowhere]] [anchor](/#nope)',
  })
  expect(await createDocs({ dir, template }).check()).toEqual([
    '/: broken link gone.md',
    '/: broken link [[Nowhere]]',
    '/: broken link /#nope',
  ])
})

test('the site serves search, llms.txt, Markdown copies and, with a site URL, a sitemap', async () => {
  const dir = folder({
    'index.md': '---\ndescription: Hi.\n---\n# Home\n\nWords.',
  })
  const docs = createDocs({
    dir,
    template,
    base: '/docs',
    siteUrl: 'https://x.dev',
  })
  expect(docs.fileRoutes()).toEqual([
    '/docs/search-index.json',
    '/docs/llms.txt',
    '/docs/llms-full.txt',
    '/docs/sitemap.xml',
    '/docs.md',
  ])
  expect(
    JSON.parse(String((await docs.file('/docs/search-index.json'))!.body)),
  ).toEqual([
    { id: 0, route: '/docs', title: 'Home', heading: '', text: 'Hi. Words.' },
  ])
  expect((await docs.file('/docs/llms.txt'))!.body).toContain(
    '- [Home](https://x.dev/docs.md): Hi.',
  )
  expect(createDocs({ dir, template }).fileRoutes()).not.toContain(
    '/sitemap.xml',
  )
})

test('the build writes pages, files, assets and the bundled styles and script under the base', async () => {
  const dir = folder({
    'index.md': '# Home\n\n![Fuji](/docs/_assets/fuji.webp)',
    '_assets/fuji.webp': 'image',
    'charon.json': JSON.stringify({ name: 'From config', base: '/docs' }),
  })
  const out = join(dir, 'site')
  const { pages } = await buildSite({
    dir,
    config: {
      ...JSON.parse(readFileSync(join(dir, 'charon.json'), 'utf8')),
      out,
    },
    client: () => 'console.log("client")',
  })
  expect(pages).toBe(1)
  const html = readFileSync(join(out, 'docs/index.html'), 'utf8')
  expect(html).toContain('<title>Home — From config</title>')
  expect(html).toContain('<img alt="Fuji" src="/docs/_assets/fuji.webp">')
  expect(html).toContain('href="/docs/_charon/docs.css"')
  expect(readFileSync(join(out, 'docs/_assets/fuji.webp'), 'utf8')).toBe(
    'image',
  )
  expect(readFileSync(join(out, 'docs/_charon/docs.js'), 'utf8')).toContain(
    'client',
  )
  expect(readFileSync(join(out, 'docs/_charon/docs.css'), 'utf8')).toContain(
    '.charon-docs-layout',
  )
  expect(existsSync(join(out, 'docs.md'))).toBe(true)
  expect(existsSync(join(out, 'docs/_assets/index.html'))).toBe(false)
})

test('the CLI site ships every font its stylesheet names, beside the stylesheet', async () => {
  const dir = folder({ 'index.md': 'Hello' })
  const out = join(dir, 'site')
  await buildSite({ dir, config: { out }, client: () => '' })

  const css = readFileSync(join(out, '_charon/docs.css'), 'utf8')
  const fonts = [...css.matchAll(/url\('\.\/(fonts\/[^']+)'\)/g)].map(
    (match) => match[1]!,
  )
  expect(fonts.length).toBeGreaterThan(0)
  expect(css).toContain('font-family: var(--charon-docs-font)')
  // Zero specificity, so a site's own :root rule sets the font in any order.
  expect(css).toMatch(/:where\(:root\)\s*\{\s*--charon-docs-font:/)
  for (const font of fonts)
    expect(existsSync(join(out, '_charon', font)), font).toBe(true)
})

test('a broken link stops the build before anything is written', async () => {
  const dir = folder({ 'index.md': '[[Nowhere]]' })
  const out = join(dir, 'site')
  await expect(
    buildSite({ dir, config: { out }, client: () => '' }),
  ).rejects.toThrow('broken link [[Nowhere]]')
  expect(existsSync(out)).toBe(false)
})

test('an image beside a page is served from the docs folder, and one that climbs out fails with its page named', async () => {
  const dir = folder({
    'index.md': '# Home\n\n![Boat](<_assets/boat one.svg>)',
    'guide/start.md':
      '# Start\n\n![Shot](<img/shot one.png>) ![Up](../logo.svg) ![Boat](../_assets/boat%20one.svg) ![Gone](../_assets/gone.svg)',
    'guide/img/shot one.png': 'png',
    '_assets/boat one.svg': '<svg/>',
    'logo.svg': '<svg/>',
    'charon.json': '{}',
  })
  const docs = createDocs({
    dir,
    template,
    base: '/docs',
    exclude: [join(dir, 'charon.json')],
  })
  const page = (await docs.page('/docs/guide/start'))!
  expect(page).toContain(
    '<img alt="Shot" src="/docs/guide/img/shot%20one.png">',
  )
  expect(page).toContain('<img alt="Up" src="/docs/logo.svg">')
  expect(page).toContain('<img alt="Boat" src="/docs/_assets/boat%20one.svg">')
  expect(page).toContain('data-blob-path="../_assets/gone.svg"')
  expect(await docs.page('/docs')).toContain(
    '<img alt="Boat" src="/docs/_assets/boat%20one.svg">',
  )
  expect(docs.fileRoutes()).toContain('/docs/guide/img/shot one.png')
  expect(docs.fileRoutes()).not.toContain('/docs/charon.json')
  expect(await docs.file('/docs/logo.svg')).toMatchObject({
    type: 'image/svg+xml',
  })

  const outside = folder({ 'index.md': '![x](../secret.png)' })
  await expect(
    createDocs({ dir: outside, template }).page('/'),
  ).rejects.toThrow('index.md: image ../secret.png is outside the docs folder')
  const missing = createDocs({
    dir: folder({ 'index.md': '![x](gone.png) ![y](lost.png)' }),
    template,
  })
  expect(await missing.page('/')).toContain('data-blob-path="gone.png"')
  expect(await missing.check()).toEqual([
    '/: broken image gone.png',
    '/: broken image lost.png',
  ])
})

test('the CLI draws a social card per page from the fonts it is given and tags the page with it', async () => {
  const font = (name: string) =>
    createRequire(import.meta.url).resolve(`katex/dist/fonts/${name}`)
  const dir = folder({ 'index.md': '---\ndescription: Hi.\n---\n# Home' })
  const out = join(dir, 'site')
  await buildSite({
    dir,
    config: {
      out,
      siteUrl: 'https://x.dev',
      og: {
        fonts: [
          { path: font('KaTeX_Main-Regular.ttf') },
          { path: font('KaTeX_Main-Bold.ttf') },
        ],
      },
    },
    client: () => '',
  })
  const png = readFileSync(join(out, 'og.png'))
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  const html = readFileSync(join(out, 'index.html'), 'utf8')
  expect(html).toContain(
    '<meta property="og:image" content="https://x.dev/og.png">',
  )
  expect(html).toContain(
    '<meta name="twitter:card" content="summary_large_image">',
  )
  expect(html).toContain('<meta property="og:description" content="Hi.">')

  await expect(
    buildSite({
      dir,
      config: { out, og: { fonts: [{ path: 'a.woff2' }] } },
      client: () => '',
    }),
  ).rejects.toThrow('cannot read WOFF2')
})

test('og: true draws each card in the JetBrains Mono Charon ships', async () => {
  expect(loadFonts().map(({ name, weight }) => `${name} ${weight}`)).toEqual([
    'JetBrains Mono 400',
    'JetBrains Mono 700',
  ])
  const dir = folder({ 'index.md': '# Home' })
  const out = join(dir, 'site')
  await buildSite({
    dir,
    config: { out, siteUrl: 'https://x.dev', og: true },
    client: () => '',
  })
  expect(readFileSync(join(out, 'og.png')).subarray(1, 4).toString()).toBe(
    'PNG',
  )
  expect(readFileSync(join(out, 'index.html'), 'utf8')).toContain(
    '<meta property="og:image" content="https://x.dev/og.png">',
  )
})

test('a hidden page is built and linkable but missing from the nav, the steps, search, llms.txt and the sitemap', async () => {
  const dir = folder({
    'index.md': '# Home\n\n[hush](secret.md)',
    'next.md': '# Next',
    'secret.md': '---\nhidden: true\n---\n# Secret\n\nShh.',
  })
  const docs = createDocs({ dir, template, siteUrl: 'https://x.dev' })
  expect(docs.pageRoutes()).toEqual(['/', '/next', '/secret'])
  const secret = (await docs.page('/secret'))!
  expect(secret).toContain('Shh.')
  expect(secret).not.toContain('data-charon-docs-step')
  expect(await docs.page('/')).not.toContain('>Secret</a></li>')
  for (const route of [
    '/search-index.json',
    '/llms.txt',
    '/llms-full.txt',
    '/sitemap.xml',
  ])
    expect(String((await docs.file(route))!.body)).not.toMatch(/Shh|Secret/)
  expect(await docs.check()).toEqual([])
})

test('the template fails on a placeholder it does not know, and the card image is empty without og', async () => {
  const dir = folder({
    'index.md': '# Home',
    'page.html': '<meta content="{{.image}}">{{.content}}',
    'typo.html': 'one\n{{.titel}}',
  })
  expect(
    await createDocs({
      dir,
      template: join(dir, 'page.html'),
      exclude: [join(dir, 'page.html'), join(dir, 'typo.html')],
    }).page('/'),
  ).toContain('<meta content="">')
  const typo = createDocs({ dir, template: join(dir, 'typo.html') }).page('/')
  await expect(typo).rejects.toThrow(CharonError)
  await expect(typo).rejects.toThrow(
    'template: typo.html:2:2: executing "typo.html" at <.titel>: map has no entry for key "titel"; the template can use {{.lang}}, {{.name}}, {{.title}},',
  )
})

test('the template is a Go template, so it can branch, loop and define blocks', async () => {
  const dir = folder({
    'index.md': '---\ndescription: Start here\n---\n# Home',
    'bare.md': '# Bare',
    'page.html': [
      '{{define "tag"}}<meta name="description" content="{{.}}">{{end -}}',
      '{{with .description}}{{template "tag" .}}{{else}}<!-- none -->{{end}}',
      '{{if eq .title "Home"}}<body class="home">{{else}}<body>{{end}}',
      '{{.title | printf "%s!" }}{{/* a note */}}',
    ].join('\n'),
  })
  const docs = createDocs({
    dir,
    template: join(dir, 'page.html'),
    exclude: [join(dir, 'page.html')],
  })
  expect(await docs.page('/')).toBe(
    '<meta name="description" content="Start here">\n<body class="home">\nHome!',
  )
  expect(await docs.page('/bare')).toBe('<!-- none -->\n<body>\nBare!')
})

test('a page picks its template from a template folder, which shares the files starting with _', async () => {
  const templates = folder({
    '_base.html': '<html>{{block "body" .}}{{end}}{{template "foot"}}</html>',
    '_parts.html': '{{define "foot"}}<footer>{{end}}',
    'page.html':
      '{{template "_base.html" .}}{{define "body"}}<main>{{.title}}</main>{{end}}',
    'top.html':
      '{{template "_base.html" .}}{{define "body"}}<section>{{.name}}</section>{{end}}',
    'bare.html': '<p>{{.title}}</p>',
    'blog/post.html': '<article>{{.title}}</article>',
    'notes.txt': 'not a template',
  })
  const dir = folder({
    'index.md': '---\ntemplate: top\n---\n# Top',
    'guide.md': '# Guide',
    'plain.md': '---\ntemplate: bare.html\n---\n# Plain',
    'post.md': '---\ntemplate: blog/post\n---\n# Post',
  })
  const docs = createDocs({ dir, template: templates, name: 'Acme' })
  expect(await docs.page('/')).toBe(
    '<html><section>Acme</section><footer></html>',
  )
  expect(await docs.page('/plain')).toBe('<p>Plain</p>')
  expect(await docs.page('/post')).toBe('<article>Post</article>')
  expect(await docs.page('/guide')).toBe(
    '<html><main>Guide</main><footer></html>',
  )
  expect(await docs.check()).toEqual([])
})

test("a folder without page.html gives the other pages Charon's own, which any template can call and fill", async () => {
  const dir = folder({
    'index.md': '---\ntemplate: top\n---\n# Top',
    'guide.md': '# Guide',
    '_templates/top.html': [
      '{{template "charon" .}}',
      '{{define "charon-head"}}<style>.top{}</style>{{end}}',
      '{{define "charon-body"}}<main class="top">{{.search}}{{.title}}</main>{{end}}',
    ].join(''),
  })
  const docs = createDocs({ dir })
  const top = (await docs.page('/'))!
  expect(top).toContain('<style>.top{}</style>')
  expect(top).toMatch(
    /<main class="top"><button type="button" data-charon-docs-search="\/search-index.json"[^]*<\/button>Top<\/main>/,
  )
  expect(top).toContain('/_charon/docs.css')
  expect(top).not.toContain('charon-docs-layout')
  const guide = (await docs.page('/guide'))!
  expect(guide).toContain('<main class="charon-docs-layout">')
  expect(guide).not.toContain('.top{}')
  expect(docs.fileRoutes()).not.toContain('/_templates/top.html')
})

test("a template file can call and fill Charon's own too", async () => {
  const dir = folder({
    'index.md': '# Home',
    'page.html':
      '{{template "charon" .}}{{define "charon-head"}}<style>h1{}</style>{{end}}',
  })
  const html = await createDocs({
    dir,
    template: join(dir, 'page.html'),
  }).page('/')
  expect(html).toContain('<style>h1{}</style>')
  expect(html).toContain('<main class="charon-docs-layout">')
})

test('a template reads the frontmatter, escaped', async () => {
  const dir = folder({
    'index.md': [
      '---',
      'hero:',
      '  tagline: Fast & small',
      '  links: [{ text: "<Start>", to: install }]',
      'stars: 3',
      '---',
      '# Home',
    ].join('\n'),
    'page.html':
      '{{.frontmatter.hero.tagline}}|{{range .frontmatter.hero.links}}{{.text}}>{{.to}}{{end}}|{{.frontmatter.stars}}',
  })
  expect(
    await createDocs({ dir, template: join(dir, 'page.html') }).page('/'),
  ).toBe('Fast &amp; small|&lt;Start&gt;>install|3')
})

test('a _templates folder made while the site runs is picked up', async () => {
  const dir = folder({ 'index.md': 'One' })
  const docs = createDocs({ dir })
  expect(await docs.page('/')).toContain('charon-docs-layout')
  mkdirSync(join(dir, '_templates'))
  writeFileSync(join(dir, '_templates/page.html'), '<p>{{.content}}</p>')
  expect(docs.changed(join(dir, '_templates/page.html'))).toBe(true)
  expect(await docs.page('/')).toBe('<p><p>One</p></p>')
})

test('a template folder inside the docs is not served', async () => {
  const dir = folder({
    'index.md': '# Home',
    'templates/page.html': '{{.title}}',
    'templates/top.css': 'h1 {}',
  })
  const docs = createDocs({ dir, template: join(dir, 'templates') })
  expect(await docs.page('/')).toBe('Home')
  expect(docs.fileRoutes()).not.toContain('/templates/page.html')
  expect(docs.fileRoutes()).not.toContain('/templates/top.css')
})

test('a template in the old {{name}} form fails and says to add the dot', async () => {
  const dir = folder({
    'index.md': '# Home',
    'old.html': '<h1>{{title}}</h1>',
    'broken.html': 'a\n{{if .title}}',
  })
  await expect(
    createDocs({ dir, template: join(dir, 'old.html') }).page('/'),
  ).rejects.toThrow(
    'template: old.html:1: function "title" not defined; write {{.title}}: a placeholder starts with a dot',
  )
  const broken = createDocs({ dir, template: join(dir, 'broken.html') }).page(
    '/',
  )
  await expect(broken).rejects.toThrow(CharonError)
  await expect(broken).rejects.toThrow(
    'template: broken.html:2: unexpected EOF',
  )
})

test('the language and labels translate the chrome around a page', async () => {
  const dir = folder({
    'index.md': '# Home\n\n## A\n\n## B',
    'next.md': '# Next',
  })
  const page = (await createDocs({
    dir,
    template,
    lang: 'ja',
    labels: { next: '次へ', onThisPage: '目次', linkTo: '{heading}へのリンク' },
    contents: { minHeadings: 2 },
  }).page('/'))!
  expect(page).toContain('<html lang="ja">')
  expect(page).toContain('<span class="charon-docs-label">次へ</span>')
  expect(page).toContain('<p class="charon-docs-label">目次</p>')
  expect(page).toContain('aria-label="Aへのリンク"')
  expect(
    await createDocs({
      dir: folder({ 'index.md': '## Price $&' }),
      template,
    }).page('/'),
  ).toContain('aria-label="Link to Price $&amp;"')
})

test('a custom font links its stylesheet and sets the docs font, either alone, and a family cannot close the style tag', async () => {
  const dir = folder({ 'index.md': '# Home' })
  const page = (await createDocs({
    dir,
    template,
    font: { family: "'Inter', sans-serif", stylesheet: '/fonts/inter.css?a&b' },
  }).page('/'))!
  expect(page).toContain(
    `<link rel="stylesheet" href="/fonts/inter.css?a&amp;b"><style>:root{--charon-docs-font:'Inter', sans-serif}</style>`,
  )
  const hostile = (await createDocs({
    dir,
    template,
    font: { family: 'x</style><script>' },
  }).page('/'))!
  expect(hostile).toContain('--charon-docs-font:x\\3c /style>\\3c script>}')
  expect(hostile).not.toContain('<script>')
  const linkOnly = (await createDocs({
    dir,
    template,
    font: { stylesheet: '/fonts/inter.css' },
  }).page('/'))!
  expect(linkOnly).toContain('<link rel="stylesheet" href="/fonts/inter.css">')
  expect(linkOnly).not.toContain('--charon-docs-font')
  expect(
    await createDocs({ dir, template, font: { family: 'Inter' } }).page('/'),
  ).toContain('<style>:root{--charon-docs-font:Inter}</style>')
  expect(await createDocs({ dir, template }).page('/')).not.toContain(
    '--charon-docs-font',
  )
})

test('fonts, video and other common files are served with their own type', async () => {
  const dir = folder({
    'index.md': '# Home',
    'font.woff2': 'f',
    'clip.mp4': 'v',
    'icon.avif': 'i',
  })
  const docs = createDocs({ dir, template })
  expect((await docs.file('/font.woff2'))!.type).toBe('font/woff2')
  expect((await docs.file('/clip.mp4'))!.type).toBe('video/mp4')
  expect((await docs.file('/icon.avif'))!.type).toBe('image/avif')
})

test('each page shows the date of the last commit that touched its own file', async () => {
  const dir = folder({ 'index.md': '# Home', 'old.md': '# Old' })
  const git = (args: string[], date?: string) =>
    execFileSync('git', args, {
      cwd: dir,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@t',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@t',
        ...(date && { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }),
      },
    })
  git(['init', '-q'])
  git(['add', '.'])
  git(['commit', '-qm', 'one'], '2026-01-02T00:00:00Z')
  writeFileSync(join(dir, 'index.md'), '# Home again')
  git(['commit', '-qam', 'two'], '2026-03-04T00:00:00Z')
  const docs = createDocs({ dir, template })
  expect(await docs.page('/')).toContain('datetime="2026-03-04"')
  expect(await docs.page('/old')).toContain('datetime="2026-01-02"')
})

test('an updated option dates each page by its path instead of asking git', async () => {
  const dir = folder({ 'index.md': '# Home', 'guide/start.md': '# Start' })
  const asked: string[] = []
  const docs = createDocs({
    dir,
    template,
    updated: (path) => {
      asked.push(path)
      return path === 'index.md' ? '2026-05-06' : undefined
    },
  })
  expect(await docs.page('/')).toContain('datetime="2026-05-06"')
  expect(await docs.page('/guide/start')).not.toContain('datetime=')
  expect(asked).toEqual(['index.md', 'guide/start.md'])
})

test('a rebuild removes the pages and files the last build wrote that are gone now', async () => {
  const dir = folder({
    'index.md': '# Home',
    'old.md': '# Old',
    'old.png': 'p',
  })
  const out = join(dir, 'site')
  mkdirSync(out)
  writeFileSync(join(out, 'keep.txt'), 'mine')
  await buildSite({ dir, config: { out }, client: () => '' })
  expect(existsSync(join(out, 'old/index.html'))).toBe(true)
  rmSync(join(dir, 'old.md'))
  rmSync(join(dir, 'old.png'))
  await buildSite({ dir, config: { out }, client: () => '' })
  expect(existsSync(join(out, 'old'))).toBe(false)
  expect(existsSync(join(out, 'old.md'))).toBe(false)
  expect(existsSync(join(out, 'old.png'))).toBe(false)
  expect(readFileSync(join(out, 'keep.txt'), 'utf8')).toBe('mine')
  expect(existsSync(join(out, 'index.html'))).toBe(true)
})

test("a link to another page's heading lands on the id that heading has", async () => {
  const dir = folder({
    'index.md': '# Home\n\n[[guide#Install]] [[guide#Use it]]',
    'guide.md': '# Guide\n\n## Install {#get-it}\n\n## Use it',
  })
  const docs = createDocs({ dir })
  const html = (await docs.page('/'))!
  expect(html).toContain('href="/guide#get-it"')
  expect(html).toContain('href="/guide#use-it"')
  expect(await docs.check()).toEqual([])
})

test('a changed template keeps the pages already rendered, and a changed page renders again', async () => {
  const templates = folder({ 'page.html': '<p>{{.content}}</p>' })
  const dir = folder({ 'index.md': 'One' })
  const docs = createDocs({ dir, template: templates })
  expect(docs.inputs()).toEqual([dir, templates])
  expect(await docs.page('/')).toBe('<p><p>One</p></p>')
  writeFileSync(join(templates, 'page.html'), '<div>{{.content}}</div>')
  writeFileSync(join(dir, 'index.md'), 'Two')
  expect(docs.changed(join(templates, 'page.html'))).toBe(true)
  expect(await docs.page('/')).toBe('<div><p>One</p></div>')
  expect(docs.changed(join(dir, 'index.md'))).toBe(true)
  expect(await docs.page('/')).toBe('<div><p>Two</p></div>')
  expect(docs.changed(`${dir}-other/index.md`)).toBe(false)
})

test('relative paths resolve from root, and the base and site URL lose trailing slashes', async () => {
  const root = folder({
    'pages/index.md': '# Home\n\n![Boat](/docs/_assets/boat.svg)',
    'pages/_assets/boat.svg': '<svg/>',
    'shell.html': '<p>{{.url}}</p>',
  })
  const docs = createDocs({
    root,
    dir: 'pages',
    template: 'shell.html',
    base: '/docs/',
    siteUrl: 'https://acme.dev/',
  })
  expect(docs.base).toBe('/docs')
  expect(await docs.page('/docs')).toBe('<p>https://acme.dev/docs</p>')
  expect(docs.fileRoutes()).toContain('/docs/_assets/boat.svg')
  expect(() => createDocs({ dir: root, base: 'docs' })).toThrow(
    'base must start with /, got docs',
  )
})

test('at names the page or file a URL asks for, however the browser writes it', () => {
  const dir = folder({
    'index.md': '# Home',
    'guide.md': '# Guide',
    'my shot.png': 'png',
    '_assets/a b.svg': '<svg/>',
  })
  const docs = createDocs({ dir, base: '/docs' })
  expect(docs.at('/docs')).toEqual({ page: '/docs' })
  expect(docs.at('/docs/guide/')).toEqual({ page: '/docs/guide' })
  expect(docs.at('/docs/guide/index.html?x=1#top')).toEqual({
    page: '/docs/guide',
  })
  expect(docs.at('/docs/my%20shot.png')).toEqual({
    file: '/docs/my shot.png',
  })
  expect(docs.at('/docs/_assets/a%20b.svg')).toEqual({
    file: '/docs/_assets/a b.svg',
  })
  expect(docs.at('/docs/guide.md')).toEqual({ file: '/docs/guide.md' })
  expect(docs.at('/docs/nope')).toBeUndefined()
  expect(docs.at('/docs/%E0%A4%A')).toBeUndefined()
})
