import { expect, test } from 'vitest'
import { DEFAULT_LABELS as labels } from './labels.ts'
import {
  contentsAsideHtml,
  markCurrent,
  markdownLinkHtml,
  navHtml,
  stepsHtml,
  updatedHtml,
} from './page.ts'
import type { DocPage, Site } from './site.ts'

const page = (slug: string, title: string): DocPage => ({
  slug,
  title,
  file: `${slug}.md`,
  path: `${slug}.md`,
  frontmatter: {},
  hidden: false,
  draft: false,
  body: '',
})

const site: Site = {
  dir: '/docs',
  files: [],
  base: '/docs',
  pages: new Map([
    ['', page('', 'Overview')],
    ['install', { ...page('install', 'Install the app'), nav: 'Install' }],
    ['syntax', page('syntax', 'Syntax')],
  ]),
  sections: [
    { title: '', pages: ['', 'install'] },
    { title: 'Write', pages: ['syntax'] },
  ],
  order: ['', 'install', 'syntax'],
  slugs: ['', 'install', 'syntax'],
}

test('the nav labels a page by its nav name, marks the current one and leaves an untitled section unlabeled', () => {
  const nav = markCurrent(navHtml(site, labels), '/docs/install')
  expect(nav).toContain(
    '<a href="/docs/install" aria-current="page">Install</a>',
  )
  expect(nav).toContain('<p class="elysium-label">Write</p>')
  expect(nav.match(/class="elysium-label"/g)).toHaveLength(2)
  expect(nav.match(/aria-current/g)).toHaveLength(2)
})

test('the steps link the pages on either side across sections', () => {
  const steps = stepsHtml(site, 'install', labels)
  expect(steps).toContain('href="/docs" data-elysium-step="previous"')
  expect(steps).toContain('href="/docs/syntax" data-elysium-step="next"')
  expect(stepsHtml(site, '', labels)).not.toContain(
    'data-elysium-step="previous"',
  )
})

test('a page lists its contents only from three second-level headings up', () => {
  const headings = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      level: 2,
      id: `h${i}`,
      text: `H${i}`,
      html: `H${i}`,
    }))
  expect(contentsAsideHtml(headings(2), labels)).toBe(
    '<div class="elysium-contents-empty"></div>',
  )
  expect(contentsAsideHtml(headings(3), labels)).toContain(
    'href="#h2" data-elysium-spy',
  )
})

test('a page git has not seen shows no last updated line', () => {
  expect(updatedHtml(undefined, labels, 'en')).toBe('')
  expect(updatedHtml('2026-11-08', labels, 'en')).toBe(
    '<p class="elysium-updated">Last updated <time datetime="2026-11-08">November 8, 2026</time></p>',
  )
})

test('the Markdown link opens the copy in a new tab and keeps the prose styles off', () => {
  const link = markdownLinkHtml('/docs/install.md', {
    ...labels,
    viewMarkdown: 'Markdown で見る',
  })
  expect(link).toMatch(
    /^<a href="\/docs\/install\.md" class="elysium-markdown not-prose" target="_blank" rel="noopener">/,
  )
  expect(link).toContain('Markdown で見る</a>')
})
