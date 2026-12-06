import { expect, test } from 'vitest'
import { recentVisits, rememberVisit } from './recent.ts'

test('recent pages keep the six newest, each once, and skip what other scripts stored', () => {
  const site = '/recent/search-index.json'
  localStorage.setItem(
    `charon-docs-recent:${site}`,
    JSON.stringify([
      { route: 'javascript:alert(1)', title: 'Bad' },
      { route: '/docs/old', title: 'Old' },
      7,
    ]),
  )
  for (const page of ['a', 'b', 'c', 'a', 'd', 'e', 'f'])
    rememberVisit(site, { route: `/docs/${page}`, title: page })

  expect(recentVisits(site).map(({ title }) => title)).toEqual([
    'f',
    'e',
    'd',
    'a',
    'c',
    'b',
  ])

  localStorage.setItem(`charon-docs-recent:${site}`, '{not json')
  expect(recentVisits(site)).toEqual([])
})
