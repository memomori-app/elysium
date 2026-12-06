import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { CharonError } from '@memomori-app/charon/errors'
import type { Docs } from './build.ts'
import { outputPathOf, themeRouteOf } from './site.ts'

export type WriteOptions = {
  out: string
  extras?: Record<string, string | Uint8Array>
}

function removeEmptyParents(out: string, file: string) {
  for (
    let dir = dirname(file);
    dir.startsWith(out) && dir !== out;
    dir = dirname(dir)
  ) {
    if (readdirSync(dir).length) return
    rmdirSync(dir)
  }
}

export async function writeDocs(
  docs: Docs,
  { out, extras = {} }: WriteOptions,
): Promise<number> {
  const broken = await docs.check()
  if (broken.length) throw new CharonError(broken.join('\n'))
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
  for (const route of pages)
    write(outputPathOf(route), (await docs.page(route))!)
  const files = docs.fileRoutes()
  const bodies = await Promise.all(files.map((route) => docs.file(route)))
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
