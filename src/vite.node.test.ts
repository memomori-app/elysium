import { EventEmitter } from 'node:events'
import {
  existsSync,
  rmSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { build, type Plugin, type Rollup, type ViteDevServer } from 'vite'
import { expect, test, vi } from 'vitest'
import { docs } from './vite.ts'

function folder(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'elysium-vite-'))
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  return dir
}

function devServer(plugin: Plugin, root: string) {
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() })
  const send = vi.fn()
  ;(plugin.config as (config: object, env: object) => unknown)(
    { root },
    { command: 'serve' },
  )
  ;(plugin.configureServer as (server: ViteDevServer) => void)({
    watcher,
    ws: { send },
    middlewares: { use: vi.fn() },
  } as unknown as ViteDevServer)
  return { watcher, send }
}

test('in dev a page added or removed under the folder shows up without a restart', async () => {
  const root = folder({ 'docs/index.md': '# Home' })
  const plugin = docs()
  const { watcher, send } = devServer(plugin, root)
  const routes = () =>
    (plugin.resolveId as (id: string) => string | null)(
      join(root, 'docs/new/index.html'),
    )
  expect(routes()).toBeNull()
  writeFileSync(join(root, 'docs/new.md'), '# New')
  watcher.emit('add', join(root, 'docs/new.md'))
  expect(routes()).toBe(join(root, 'docs/new/index.html'))
  expect(send).toHaveBeenCalledWith({ type: 'full-reload' })
})

test('with no template the plugin builds the default theme, at any route', async () => {
  const root = folder({
    'guide/index.md': '# Home\n\n## Steps\n\nGo.',
    'guide/next.md': '# Next',
  })
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [docs({ dir: 'guide', route: '/' })],
  })
  const out = join(root, 'dist')
  const html = readFileSync(join(out, 'index.html'), 'utf8')
  expect(html).toContain('href="/next" data-elysium-step="next"')
  expect(html).not.toContain('_elysium')
  expect(html).toContain("localStorage.getItem('elysium-theme')")
  const assets = readdirSync(join(out, 'assets'))
  expect(assets.some((name) => name.endsWith('.css'))).toBe(true)
  expect(assets.some((name) => name.endsWith('.js'))).toBe(true)
  const fonts = assets.filter((name) => name.startsWith('jetbrains-mono-'))
  expect(fonts).toHaveLength(4)
  const css = assets.find((name) => name.endsWith('.css'))!
  for (const font of fonts)
    expect(readFileSync(join(out, 'assets', css), 'utf8')).toContain(font)
  expect(readFileSync(join(out, 'next.md'), 'utf8')).toBe('# Next\n\n')
})

test('in dev the template folder is watched, and a changed template reloads the page', async () => {
  const root = folder({
    'docs/index.md': '# Home',
    'templates/page.html': '<p>{{.title}}</p>',
  })
  const plugin = docs({ template: 'templates' })
  const { watcher, send } = devServer(plugin, root)
  expect(watcher.add).toHaveBeenCalledWith([
    join(root, 'docs'),
    join(root, 'templates'),
  ])
  const load = () =>
    (plugin.load as (id: string) => Promise<string | null>)(
      join(root, 'docs/index.html'),
    )
  expect(await load()).toBe('<p>Home</p>')
  writeFileSync(join(root, 'templates/page.html'), '<b>{{.title}}</b>')
  watcher.emit('change', join(root, 'templates/page.html'))
  expect(send).toHaveBeenCalledWith({ type: 'full-reload' })
  expect(await load()).toBe('<b>Home</b>')
})

test('the plugin emits the _assets folder beside the pages, and Vite leaves its URLs alone', async () => {
  const root = folder({
    'docs/index.md': '# Home\n\n![Boat](/docs/_assets/boat.svg)\n\n![[fare]]',
    'docs/_assets/boat.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    'docs/_assets/fare.md': 'One obol.',
  })
  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [docs()],
  })
  const out = join(root, 'dist')
  const html = readFileSync(join(out, 'docs/index.html'), 'utf8')
  expect(html).toMatch(/<img +alt="Boat" src="\/docs\/_assets\/boat\.svg">/)
  expect(html).toContain('One obol.')
  expect(readFileSync(join(out, 'docs/_assets/boat.svg'), 'utf8')).toContain(
    '<svg',
  )
})

function serve(plugin: Plugin, root: string) {
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() })
  let handle!: (
    req: object,
    res: object,
    next: (error?: unknown) => void,
  ) => Promise<void>
  ;(plugin.config as unknown as (config: object, env: object) => unknown)(
    { root },
    { command: 'serve' },
  )
  ;(plugin.configureServer as unknown as (server: object) => void)({
    watcher,
    ws: { send: vi.fn() },
    middlewares: { use: (given: typeof handle) => (handle = given) },
  })
  const ask = async (url: string) => {
    let error: unknown = 'not passed on'
    await handle({ url }, {}, (given) => (error = given))
    return error
  }
  return { watcher, ask }
}

test('a docs page missing from sections fails docs URLs only', async () => {
  const root = folder({ 'docs/index.md': '# Home' })
  const plugin = docs({ sections: [{ title: '', pages: [''] }] })
  const { watcher, ask } = serve(plugin, root)
  expect(await ask('/src/main.ts')).toBeUndefined()
  writeFileSync(join(root, 'docs/new.md'), '# New')
  watcher.emit('add', join(root, 'docs/new.md'))
  expect(String(await ask('/docs'))).toContain('add "new" to sections')
  expect(await ask('/src/main.ts')).toBeUndefined()
  const resolveId = plugin.resolveId as unknown as (id: string) => string | null
  expect(resolveId('/src/main.ts')).toBeNull()
})

test('a dev server starts with a docs page missing from sections', async () => {
  const root = folder({ 'docs/index.md': '# Home', 'docs/new.md': '# New' })
  const { ask } = serve(docs({ sections: [{ title: '', pages: [''] }] }), root)
  expect(await ask('/src/main.ts')).toBeUndefined()
  expect(String(await ask('/docs'))).toContain('add "new" to sections')
})

test('vite build --watch rebuilds when a page changes', async () => {
  const root = folder({
    'docs/index.md': 'One',
    'docs/_templates/page.html':
      '<script type="module" src="/main.js"></script>{{.content}}',
    'main.js': 'console.log(1)',
  })
  const watcher = (await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [docs()],
    build: { watch: {} },
  })) as Rollup.RollupWatcher
  let ends = 0
  watcher.on('event', ({ code }) => {
    if (code === 'END') ends++
  })
  const html = () => readFileSync(join(root, 'dist/docs/index.html'), 'utf8')
  try {
    await vi.waitFor(() => expect(ends).toBe(1), { timeout: 10_000 })
    await new Promise((done) => setTimeout(done, 500))
    writeFileSync(join(root, 'docs/index.md'), 'Two')
    await vi.waitFor(() => expect(html()).toContain('Two'), { timeout: 4000 })
  } finally {
    await watcher.close()
  }
})

test('vite build --watch follows pages that come and go', async () => {
  const page = '<script type="module" src="/main.js"></script>{{.content}}'
  const root = folder({
    'docs/index.md': 'One',
    'docs/old.md': 'Old',
    'docs/_templates/page.html': page,
    'main.js': 'console.log(1)',
  })
  const watcher = (await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [docs()],
    build: { watch: {} },
  })) as Rollup.RollupWatcher
  let ends = 0
  const errors: unknown[] = []
  watcher.on('event', (event) => {
    if (event.code === 'END') ends++
    if (event.code === 'ERROR') errors.push(event.error)
  })
  const built = (path: string) => existsSync(join(root, 'dist/docs', path))
  try {
    await vi.waitFor(() => expect(ends).toBe(1), { timeout: 10_000 })
    await new Promise((done) => setTimeout(done, 500))
    writeFileSync(join(root, 'docs/new.md'), 'New')
    await vi.waitFor(() => expect(built('new/index.html')).toBe(true), {
      timeout: 4000,
    })
    await new Promise((done) => setTimeout(done, 500))
    const before = ends
    rmSync(join(root, 'dist/docs/old'), { recursive: true })
    rmSync(join(root, 'docs/old.md'))
    await vi.waitFor(() => expect(ends).toBeGreaterThan(before), {
      timeout: 4000,
    })
    expect(built('old/index.html')).toBe(false)
    expect(built('index.html')).toBe(true)
    expect(errors).toEqual([])
  } finally {
    await watcher.close()
  }
})

test('a rebuild that a script starts holds the changed page', async () => {
  const root = folder({
    'docs/index.md': 'One',
    'docs/_templates/page.html':
      '<script type="module" src="/main.js"></script>{{.content}}',
    'main.js': 'console.log(1)',
  })
  const watcher = (await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [docs()],
    build: { watch: {} },
  })) as Rollup.RollupWatcher
  let ends = 0
  watcher.on('event', ({ code }) => {
    if (code === 'END') ends++
  })
  try {
    await vi.waitFor(() => expect(ends).toBe(1), { timeout: 10_000 })
    await new Promise((done) => setTimeout(done, 500))
    writeFileSync(join(root, 'docs/index.md'), 'Two')
    writeFileSync(join(root, 'main.js'), 'console.log(2)')
    await vi.waitFor(() => expect(ends).toBeGreaterThan(1), { timeout: 10_000 })
    await new Promise((done) => setTimeout(done, 1000))
    expect(readFileSync(join(root, 'dist/docs/index.html'), 'utf8')).toContain(
      'Two',
    )
  } finally {
    await watcher.close()
  }
})
