import { expect, test } from 'vitest'
import { createDocs } from './build.ts'
import {
  fileWithoutComments,
  withoutComments,
  withoutHtmlComments,
} from './comments.ts'
import { writeDocs } from './write.ts'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const NOTE = [
  '%%secret0%%',
  '# Home <!-- secret1 -->',
  '',
  'Open at six. %%secret2%% <!-- secret3 > <b>secret4</b> --> Bring water.',
  '',
  '%%',
  '## secret5',
  '%%',
  '',
  '<!--',
  'secret6',
  '',
  'secret7',
  '-->',
  '',
  '## Part <!-- secret8 > secret9 -->',
  '',
  '| a | b |',
  '| - | - |',
  '| one <!-- secret10 --> | two %%secret11%% |',
  '',
  '> quoted <!-- secret12',
  '> secret13 --> end',
  '',
  '![[note]]',
  '',
  '```example',
  'Sample `<!-- shown -->`',
  '```',
  '',
].join('\n')

test('no file of a site holds a comment from its notes', async () => {
  const docs = createDocs({
    files: {
      'index.md': NOTE,
      'cut.md': '# Cut %%secret14\nsecret15\n%%\n\nAfter.',
      '_assets/note.md':
        '---\ntitle: Kept\n---\nEmbedded %%secret16%% <!-- secret17 -->.',
      'LOUD.MD': 'Loud %%secret18%%.',
    },
    siteUrl: 'https://x.dev',
  })
  const bodies = [
    ...(await Promise.all(docs.pageRoutes().map((route) => docs.page(route)))),
    ...(await Promise.all(
      docs.fileRoutes().map(async (route) => (await docs.file(route))!.body),
    )),
  ].map(String)
  for (const body of bodies) expect(body.match(/secret\d+/g)).toBeNull()
  const home = (await docs.page('/'))!
  for (const kept of [
    'Open at six.',
    'Bring water.',
    'Embedded',
    'two',
    'Sample',
  ])
    expect(home).toContain(kept)
  expect(String((await docs.file('/_assets/note.md'))!.body)).toBe(
    '---\ntitle: Kept\n---\nEmbedded  .',
  )
  expect((await docs.file('/_assets/note.md'))!.source).toBeUndefined()
})

test('a build from disk writes an embedded note without its comments', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'elysium-'))
  mkdirSync(join(dir, '_assets'))
  writeFileSync(join(dir, 'index.md'), '# Home\n\n![[note]]')
  writeFileSync(join(dir, '_assets/note.md'), 'Shown %%hidden%%')
  const out = mkdtempSync(join(tmpdir(), 'elysium-out-'))
  await writeDocs(createDocs({ dir }), { out })
  expect(readFileSync(join(out, '_assets/note.md'), 'utf8')).toBe('Shown ')
})

test('comments written as code stay in the Markdown copy', () => {
  for (const source of [
    '```html\n<!-- a -->\n%% b %%\n```',
    '    <!-- a -->',
    'Type `<!-- a -->` or `` `%%b%%` ``.',
    'Escaped \\<!-- a -->',
    '<textarea><!-- a --></textarea>',
    '<p title="<!-- a -->">b</p>',
  ])
    expect(withoutComments(source)).toBe(source)
})

test('a backtick in one block does not hide a comment from the next', () => {
  expect(withoutComments('a ` b\n\n<!-- x --> c ` d')).toBe('a ` b\n\n c ` d')
  expect(withoutComments('a ` b\n\nc <!-- x --> ` d')).toBe('a ` b\n\nc  ` d')
})

test('a comment left open in HTML hides what the browser hides', () => {
  expect(withoutHtmlComments('<p>a</p><!-- b <p>c</p>')).toBe('<p>a</p>')
  expect(withoutHtmlComments('a<!-->b<!--->c<!-- d --!>e')).toBe('abce')
  expect(withoutComments('<div>\n<!-- a\n\nb\n\n--> c')).toBe('<div>\n c')
  expect(withoutComments('<div>\n<!-- a\n\nb')).toBe('<div>\n')
})

test('a rule at the top of a body is not frontmatter, so its comments go', () => {
  expect(fileWithoutComments('---\na: 1\n---\n---\nb %%x%%\n---\nc')).toBe(
    '---\na: 1\n---\n---\nb \n---\nc',
  )
})
