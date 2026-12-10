import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { ElysiumError } from './errors.ts'
import type { Docs } from './build.ts'
import { mapLimited } from './outputs.ts'
import { outputPathOf, themeRouteOf } from './site.ts'

export type WriteOptions = {
  out: string
  extras?: Record<string, string | Uint8Array>
}

function removeEmptyParents(out: string, file: string) {
  const root = resolve(out)
  for (
    let dir = dirname(resolve(file));
    dir.startsWith(root + sep) && dir !== root;
    dir = dirname(dir)
  ) {
    if (readdirSync(dir).length) return
    rmdirSync(dir)
  }
}

const CONCURRENCY = 8

export async function writeDocs(
  docs: Docs,
  { out, extras = {} }: WriteOptions,
): Promise<number> {
  const broken = await docs.check()
  if (broken.length) throw new ElysiumError(broken.join('\n'))
  const manifest = join(out, themeRouteOf(docs.base, 'files.json').slice(1))
  const before: string[] = existsSync(manifest)
    ? JSON.parse(readFileSync(manifest, 'utf8'))
    : []
  const written = new Set<string>()
  const write = (path: string, body: string | Uint8Array) => {
    const file = join(out, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, body)
    written.add(path)
  }
  const pages = docs.pageRoutes()
  const renderedPages = await mapLimited(pages, CONCURRENCY, (route) =>
    docs.page(route),
  )
  pages.forEach((route, i) => write(outputPathOf(route), renderedPages[i]!))
  const files = docs.fileRoutes()
  const bodies = await mapLimited(files, CONCURRENCY, (route) =>
    docs.file(route),
  )
  files.forEach((route, i) => {
    const found = bodies[i]
    if (found) write(route.slice(1), found.body)
  })
  for (const [path, body] of Object.entries(extras)) write(path, body)
  for (const path of before)
    if (!written.has(path) && existsSync(join(out, path))) {
      rmSync(join(out, path))
      removeEmptyParents(out, join(out, path))
    }
  mkdirSync(dirname(manifest), { recursive: true })
  writeFileSync(manifest, JSON.stringify([...written].sort(), null, 2))
  return pages.length
}
