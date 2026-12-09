import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { ElysiumError } from './errors.ts'
import type { DocPage } from './site.ts'
import { PLACEHOLDERS, pageTemplates, type Placeholder } from './templates.ts'

function folder(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'elysium-templates-'))
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}

const page = (path: string, template?: string): DocPage => ({
  slug: path.replace(/\.md$/, ''),
  file: path,
  path,
  title: path,
  template,
  frontmatter: {},
  hidden: false,
  draft: false,
  body: '',
})

const values = (title: string): Record<Placeholder, unknown> => ({
  ...(Object.fromEntries(PLACEHOLDERS.map((name) => [name, ''])) as Record<
    Placeholder,
    string
  >),
  title,
  content: `<p>${title}</p>`,
  frontmatter: {},
})

test('a page names a template the folder has, and problems lists every one it lacks and every file that fails to parse', () => {
  const dir = folder({
    '_base.html': '{{.content}}',
    'top.html': '{{.content}}',
    'unused.html': '{{if .title}}',
  })
  const templates = pageTemplates({ dir: '/docs', template: dir })
  const pages = [page('index.md', 'landing'), page('base.md', '_base')]
  expect(() => templates.fill(pages[0]!, values('Top'))).toThrow(
    `index.md: no template landing.html in ${dir}, which has top, unused; Elysium has top`,
  )
  expect(() => templates.fill(pages[1]!, values('Base'))).toThrow(
    'base.md: _base.html is shared, so a page cannot pick it',
  )
  expect(templates.fill(page('guide.md'), values('Guide'))).toContain(
    'elysium-layout',
  )
  expect(templates.problems(pages)).toEqual([
    `index.md: no template landing.html in ${dir}, which has top, unused; Elysium has top`,
    'base.md: _base.html is shared, so a page cannot pick it',
    'template: unused.html:1: unexpected EOF',
  ])
  const file = join(dir, 'top.html')
  expect(() =>
    pageTemplates({ dir: '/docs', template: file }).fill(
      pages[0]!,
      values('Top'),
    ),
  ).toThrow(
    `index.md: no template landing.html; ${file} is a file, so make it a folder to hold more; Elysium has top`,
  )
  expect(() =>
    pageTemplates({ dir: '/docs' }).fill(pages[0]!, values('Top')),
  ).toThrow(
    'index.md: no template landing.html; add it to /docs/_templates; Elysium has top',
  )
  expect(() =>
    pageTemplates({ dir: '/docs', template: join(dir, 'none') }).fill(
      page('guide.md'),
      values('Guide'),
    ),
  ).toThrow(`no template file or folder ${join(dir, 'none')}`)
})

test('a template that fails while filling names the page and the template it started from', () => {
  const templates = pageTemplates({
    dir: '/docs',
    template: folder({
      '_base.html': '<x>{{.titel}}</x>',
      'top.html': '{{template "_base.html" .}}',
      'page.html': '{{template "_bsae.html" .}}',
      'hero.html': '{{.frontmatter.tagline}}',
    }),
  })
  expect(() => templates.fill(page('index.md', 'top'), values('Top'))).toThrow(
    'index.md (top.html): template: _base.html:1:5: executing "_base.html" at <.titel>: map has no entry for key "titel"; the template can use {{.lang}},',
  )
  expect(() => templates.fill(page('guide.md'), values('Guide'))).toThrow(
    /^guide\.md \(page\.html\): .* template "_bsae\.html" not defined; it can call "elysium-head", "elysium-body", "elysium", "_base\.html", "page\.html"$/,
  )
  expect(() => templates.fill(page('hero.md', 'hero'), values('Hero'))).toThrow(
    'the page has no tagline in its frontmatter, so write {{with index .frontmatter "tagline"}} where it may be missing',
  )
})

test('a template error carries the path in the docs folder of the file at fault, and none for a file outside it', () => {
  const thrown = (fill: () => unknown) => {
    try {
      fill()
    } catch (error) {
      return error
    }
    expect.fail('the template should have failed')
  }
  const templates = (files: Record<string, string>, template?: string) =>
    pageTemplates({
      dir: 'docs',
      template,
      files: { 'docs/index.md': '# Home', ...files },
    })

  const inFolder = templates({
    'docs/_templates/_loops.html': '{{define "loop"}}{{.nope}}{{end}}',
    'docs/_templates/page.html': '{{template "loop" .}}',
    'docs/_templates/blog/post.html': '<p>{{.titel}}</p>',
    'docs/_templates/_broken.html': '{{if .title}}',
  })
  expect(
    thrown(() => inFolder.fill(page('index.md'), values('Home'))),
  ).toMatchObject({
    name: 'ElysiumError',
    path: '_templates/_broken.html',
  })

  const filling = templates({
    'docs/_templates/_loops.html': '{{define "loop"}}{{.nope}}{{end}}',
    'docs/_templates/page.html': '{{template "loop" .}}',
    'docs/_templates/blog/post.html': '<p>{{.titel}}</p>',
  })
  expect(
    thrown(() => filling.fill(page('index.md'), values('Home'))),
  ).toMatchObject({
    path: '_templates/_loops.html',
  })
  expect(
    thrown(() => filling.fill(page('post.md', 'blog/post'), values('Post'))),
  ).toMatchObject({
    path: '_templates/blog/post.html',
  })
  expect(
    thrown(() => filling.fill(page('guide.md', 'missing'), values('Guide'))),
  ).toMatchObject({
    path: 'guide.md',
  })

  const outside = templates({ 'theme/page.html': '{{.titel}}' }, 'theme')
  expect(
    thrown(() => outside.fill(page('index.md'), values('Home'))),
  ).toMatchObject({
    path: undefined,
  })
})

test('a changed or added template is read again', () => {
  const dir = folder({ 'page.html': '<p>{{.title}}</p>' })
  const templates = pageTemplates({ dir: '/docs', template: dir })
  expect(templates.fill(page('index.md'), values('One'))).toBe('<p>One</p>')
  expect(() =>
    templates.fill(page('other.md', 'other'), values('Other')),
  ).toThrow('no template other.html')
  writeFileSync(join(dir, 'page.html'), '<div>{{.title}}</div>')
  writeFileSync(join(dir, 'other.html'), '<b>{{.title}}</b>')
  expect(templates.changed(join(dir, 'page.html'))).toBe(true)
  expect(templates.changed(join(dir, 'other.html'))).toBe(true)
  expect(templates.changed(`${dir}-other/page.html`)).toBe(false)
  expect(templates.fill(page('index.md'), values('One'))).toBe('<div>One</div>')
  expect(templates.fill(page('other.md', 'other'), values('Other'))).toBe(
    '<b>Other</b>',
  )
})

test('a broken shared template fails every page and names its file', () => {
  const templates = pageTemplates({
    dir: '/docs',
    template: folder({ '_parts.html': 'a\n{{if .title}}', 'page.html': '' }),
  })
  const fill = () => templates.fill(page('index.md'), values('Home'))
  expect(fill).toThrow(ElysiumError)
  expect(fill).toThrow('template: _parts.html:2: unexpected EOF')
})

test("a page picks Elysium's top without a folder, beside a file, or the folder's own top over it", () => {
  const top = (frontmatter: Record<string, unknown>) => ({
    ...page('index.md', 'top'),
    frontmatter,
  })
  const filled = (frontmatter: Record<string, unknown> = {}) => ({
    ...values('Charon'),
    base: '/docs',
    description: 'Boats',
    search: '<button>Search</button>',
    footer: '<nav class="elysium-steps">Next →</nav>',
    labels: { start: 'Get started →' },
    frontmatter,
  })

  const builtIn = pageTemplates({ dir: '/docs' })
  const html = builtIn.fill(top({}), filled({ start: 'install' }))
  expect(html).toContain('<main class="elysium-top">')
  expect(html).toContain('<h1>Charon</h1>')
  expect(html).toContain('<p>Boats</p>')
  expect(html).toContain('<a href="/docs/install">Get started →</a>')
  expect(html).not.toContain('<button>Search</button>')
  expect(html).not.toContain('elysium-layout')
  expect(html).not.toContain('elysium-steps')
  expect(builtIn.fill(top({}), filled())).not.toContain('<a href')
  expect(builtIn.problems([top({})])).toEqual([])

  const file = join(folder({ 'page.html': '<p>{{.title}}</p>' }), 'page.html')
  const beside = pageTemplates({ dir: '/docs', template: file })
  expect(beside.fill(top({}), filled())).toContain('elysium-top')
  expect(beside.fill(page('guide.md'), values('Guide'))).toBe('<p>Guide</p>')

  const own = pageTemplates({
    dir: '/docs',
    template: folder({ 'top.html': '<b>{{.title}}</b>' }),
  })
  expect(own.fill(top({}), filled())).toBe('<b>Charon</b>')
})

test("a template written for Charon's old theme fails and names the new names", () => {
  for (const text of [
    '{{template "charon" .}}',
    '{{define "charon-head"}}<style>h1{}</style>{{end}}',
    '<style>body { font-family: var(--charon-docs-font) }</style>',
  ]) {
    const templates = pageTemplates({
      dir: 'docs',
      files: { 'docs/index.md': '# Home', 'docs/_templates/page.html': text },
    })
    expect(() => templates.fill(page('index.md'), values('Home'))).toThrow(
      `_templates/page.html uses the names of Charon's old theme; Elysium calls them "elysium", "elysium-head", "elysium-body", --elysium-* and elysium-*`,
    )
  }
})
