import { expect, test } from 'vitest'
import type { SearchEntry } from './outputs.ts'
import { createEngine } from './search-engine.ts'

const entry = (title: string, heading: string, text = '') => ({
  route: `/${title}#${heading}`,
  title,
  heading,
  text,
})

async function finder(...entries: Omit<SearchEntry, 'id'>[]) {
  const search = await createEngine(
    entries.map((found, id) => ({ ...found, id })),
  )
  return (query: string) =>
    search(query).map(({ title, heading }) => heading || title)
}

test('a Japanese word is found in the middle of a sentence', async () => {
  const find = await finder(
    entry('公開', '', 'ノートをウェブサイトとして公開できます。'),
    entry('同期', '', 'MiniSearchで全文検索機能を使います。'),
  )
  expect(find('サイト')).toEqual(['公開'])
  expect(find('検索機')).toEqual(['同期'])
  expect(find('能')).toEqual(['同期'])
  expect(find('minisearch 検索')).toEqual(['同期'])
  expect(find('検能')).toEqual([])
})

test('a code name is found by its parts and as a whole', async () => {
  const find = await finder(
    entry('Options', '', 'Set instantPages to false.'),
    entry('Fonts', '', 'Pick a font.'),
  )
  for (const query of ['instantPages', 'instantpages', 'instant page', 'pages'])
    expect(find(query)).toEqual(['Options'])
})

test('a known word matches as it is, and an unknown one as a typo', async () => {
  const find = await finder(
    entry('Colors', '', 'Pick a theme.'),
    entry('Links', '', 'Links go there.'),
  )
  expect(find('theme')).toEqual(['Colors'])
  expect(find('thene')).toContain('Colors')
})

test('a question leaves out its filler words', async () => {
  const find = await finder(
    entry('Header', 'Logo', 'Change the picture.'),
    entry('Intro', '', 'How do you do?'),
  )
  expect(find('how do I change the logo')).toEqual(['Logo'])
  expect(find('how')).toEqual(['Intro'])
})

test('when no section has every word, the closest ones come up', async () => {
  const find = await finder(
    entry('Header', 'Logo', 'Change the picture.'),
    entry('Fonts', '', 'Pick a font.'),
  )
  expect(find('replace logo')).toEqual(['Logo'])
})

test('a page comes before its own sections', async () => {
  const find = await finder(
    entry('Dialog', 'Props', 'The props of a dialog.'),
    entry('Dialog', '', 'Asks for something.'),
  )
  expect(find('dialog')).toEqual(['Dialog', 'Props'])
})

test('one form of a word finds the others', async () => {
  const find = await finder(
    entry('Publish a site', '', 'Delete it any time.'),
    entry('Files', '', 'A header has headings.'),
    entry('Heading', '', 'The deleted one.'),
  )
  expect(find('publishing')).toEqual(['Publish a site'])
  expect(find('deleting')).toHaveLength(2)
  expect(find('heading')[0]).toBe('Heading')
})
