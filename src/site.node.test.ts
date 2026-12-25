import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { loadSite, markdownRouteOf, parsePage, routeOf } from './site.ts'

function folder(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'elysium-site-'))
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}

test('a page takes its title from frontmatter, then a leading h1 it drops, then its file name', () => {
  expect(
    parsePage('---\ntitle: Set up\nnav: Setup\n---\nBody', 'a.md', 'a'),
  ).toMatchObject({
    title: 'Set up',
    nav: 'Setup',
    body: 'Body',
  })
  expect(parsePage('\n# Install it\n\nRun it.', 'a.md', 'a')).toMatchObject({
    title: 'Install it',
    body: '\n\nRun it.',
  })
  expect(parsePage('Intro\n\n# Later', 'b.md', 'guide/quick-start').title).toBe(
    'Quick start',
  )
  expect(() => parsePage('---\na: b: c\n---\n', 'bad.md', 'bad')).toThrow(
    'bad.md: bad frontmatter',
  )
})

test('pages group by folder, the index leads, then order, then title', () => {
  const dir = folder({
    'index.md': '# Home',
    'faq.md': '# FAQ',
    'about.md': '---\norder: 1\n---\n# Zebra',
    'guide/index.md': '# Guide',
    'guide/b.md': '# Beta',
    'guide/a.md': '# Alpha',
    'api.md': '# API',
    'api/keys.md': '# Keys',
    'assets/note.md': '# Not a page',
    '.hidden/x.md': '# Hidden',
  })
  const site = loadSite({ dir, exclude: [join(dir, 'assets')] })
  expect(site.sections).toEqual([
    { title: '', pages: ['', 'about', 'faq'] },
    { title: 'API', pages: ['api', 'api/keys'] },
    { title: 'Guide', pages: ['guide', 'guide/a', 'guide/b'] },
  ])
  expect(site.order).toEqual([
    '',
    'about',
    'faq',
    'api',
    'api/keys',
    'guide',
    'guide/a',
    'guide/b',
  ])
})

test('sections from config must name every page, and only real ones', () => {
  const dir = folder({ 'index.md': '# Home', 'a.md': '# A' })
  expect(() =>
    loadSite({ dir, sections: [{ title: 'S', pages: [''] }] }),
  ).toThrow('add "a" to sections')
  expect(() =>
    loadSite({ dir, sections: [{ title: 'S', pages: ['', 'a', 'b'] }] }),
  ).toThrow('no page "b"')
  expect(() =>
    loadSite({ dir: folder({ 'a.md': '', 'a/index.md': '' }) }),
  ).toThrow('are both "/a"')
})

test('routes work at the site root and under a base', () => {
  expect(routeOf('', '')).toBe('/')
  expect(routeOf('/docs', '')).toBe('/docs')
  expect(markdownRouteOf('', '')).toBe('/index.md')
  expect(markdownRouteOf('/docs', '')).toBe('/docs.md')
  expect(markdownRouteOf('', 'guide/a')).toBe('/guide/a.md')
})

test('a frontmatter title beats a leading h1, and the h1 still leaves the body so the title shows once', () => {
  expect(
    parsePage('---\ntitle: Set up\n---\n# Install\n\nRun it.', 'a.md', 'a'),
  ).toMatchObject({ title: 'Set up', body: '\n\nRun it.' })
})

test('a hidden page needs no section and is left out of the order; a draft is not a page at all', () => {
  const dir = folder({
    'index.md': '# Home',
    'secret.md': '---\nhidden: true\n---\n# Secret',
    'wip.md': '---\ndraft: true\n---\n# WIP',
  })
  const site = loadSite({ dir, sections: [{ title: 'S', pages: [''] }] })
  expect(site.order).toEqual([''])
  expect(site.slugs).toEqual(['', 'secret'])
  expect(site.pages.has('wip')).toBe(false)
  expect(loadSite({ dir }).sections).toEqual([{ title: '', pages: [''] }])
  expect(() =>
    loadSite({ dir, sections: [{ title: 'S', pages: ['', 'secret'] }] }),
  ).toThrow('"secret" is hidden')
})

test('a page title is the text of the h1 it opens with, as the page would show it', () => {
  const titled = (source: string) => {
    const { title, body } = parsePage(source, 'a.md', 'a')
    return [title, body]
  }
  expect(titled('# The `map` *fence* {#top}\n\nText')).toEqual([
    'The map fence',
    '\n\nText',
  ])
  expect(titled('Under\n=====\nText')).toEqual(['Under', '\nText'])
  expect(titled('    # code\n')).toEqual(['A', '    # code\n'])
  expect(titled('```\n# code\n```')).toEqual(['A', '```\n# code\n```'])
})
