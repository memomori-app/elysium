import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { main } from './cli.ts'

async function run(argv: string[]) {
  let stdout = ''
  let stderr = ''
  const code = await main(argv, {
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
  })
  return { code, stdout, stderr }
}

test('elysium names its commands, and fails on one it does not know', async () => {
  expect(await run([])).toMatchObject({ code: 2 })
  expect((await run(['--help'])).stdout).toContain('Usage: elysium build')
  expect(await run(['serve'])).toMatchObject({ code: 2 })
  expect((await run(['serve'])).stderr).toContain('unknown command serve')
})

test('build needs one folder, a base that starts with a slash, and an existing config', async () => {
  expect(await run(['build'])).toMatchObject({ code: 2 })
  expect((await run(['build', '--help'])).stdout).toContain(
    'Usage: elysium build',
  )
  const dir = mkdtempSync(join(tmpdir(), 'elysium-'))
  writeFileSync(join(dir, 'index.md'), '# Home')
  expect((await run(['build', dir, '--base', 'docs'])).stderr).toContain(
    'base must start with /',
  )
  expect(
    (await run(['build', dir, '--config', join(dir, 'no.json')])).stderr,
  ).toContain('no config')
})

test('build reads the template folder from charon.json beside it, and a --template file overrides it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'elysium-'))
  mkdirSync(join(dir, 'docs'))
  mkdirSync(join(dir, 'templates'))
  writeFileSync(join(dir, 'docs/index.md'), '---\ntemplate: top\n---\n# Top')
  writeFileSync(join(dir, 'docs/charon.json'), '{ "template": "../templates" }')
  writeFileSync(join(dir, 'templates/top.html'), '<h1>{{.title}}</h1>')
  const out = join(dir, 'site')
  expect(await run(['build', join(dir, 'docs'), '-o', out])).toMatchObject({
    code: 0,
  })
  expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe('<h1>Top</h1>')
  writeFileSync(join(dir, 'docs/index.md'), '# Top')
  writeFileSync(join(dir, 'one.html'), '<p>{{.title}}</p>')
  expect(
    await run([
      'build',
      join(dir, 'docs'),
      '-o',
      out,
      '--template',
      join(dir, 'one.html'),
    ]),
  ).toMatchObject({ code: 0 })
  expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe('<p>Top</p>')
})

test('build reads elysium.json first, then charon.json', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'elysium-'))
  writeFileSync(join(dir, 'index.md'), '# Home')
  writeFileSync(join(dir, 'charon.json'), '{ "name": "From Charon" }')
  const out = join(dir, 'site')
  expect(await run(['build', dir, '-o', out])).toMatchObject({ code: 0 })
  expect(readFileSync(join(out, 'index.html'), 'utf8')).toContain('From Charon')
  writeFileSync(join(dir, 'elysium.json'), '{ "name": "From Elysium" }')
  expect(await run(['build', dir, '-o', out])).toMatchObject({ code: 0 })
  const html = readFileSync(join(out, 'index.html'), 'utf8')
  expect(html).toContain('From Elysium')
  expect(html).not.toContain('From Charon')
})
