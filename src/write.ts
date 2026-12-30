import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { ElysiumError } from './errors.ts'
import { isMarkdown, type Docs } from './build.ts'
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
  const before = writtenBefore(manifest)
  const pages = docs.pageRoutes()
  const copied = docs.copied()
  const files = docs
    .fileRoutes()
    .filter((route) => !copied.has(route) || isMarkdown(route))
  const plan = new Map<string, () => string | Uint8Array>()
  const htmls = await mapLimited(pages, CONCURRENCY, (route) =>
    docs.page(route),
  )
  pages.forEach((route, i) => plan.set(outputPathOf(route), () => htmls[i]!))
  const found = await mapLimited(files, CONCURRENCY, (route) =>
    docs.file(route),
  )
  files.forEach((route, i) => {
    if (found[i]) plan.set(route.slice(1), () => found[i]!.body)
  })
  for (const [route, file] of copied)
    if (!isMarkdown(route)) plan.set(route.slice(1), () => readFileSync(file))
  for (const [path, body] of Object.entries(extras)) plan.set(path, () => body)
  const sources = new Set(
    docs.inputs().length
      ? [
          ...[...docs.site().pages.values()].map(({ file }) => file),
          ...copied.values(),
        ].map((file) => resolve(file))
      : [],
  )
  for (const path of plan.keys())
    if (sources.has(resolve(out, path)))
      throw new ElysiumError(`the build would write over ${join(out, path)}`)
  save(manifest, new Set([...before, ...plan.keys()]))
  for (const path of before)
    if (!plan.has(path) && existsSync(join(out, path))) {
      rmSync(join(out, path))
      removeEmptyParents(out, join(out, path))
    }
  for (const [path, body] of plan) {
    const file = join(out, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, body())
  }
  save(manifest, plan.keys())
  return pages.length
}

function writtenBefore(manifest: string): string[] {
  if (!existsSync(manifest)) return []
  try {
    return JSON.parse(readFileSync(manifest, 'utf8'))
  } catch (error) {
    throw new ElysiumError(
      `cannot read ${manifest}; delete it to build again`,
      { cause: error },
    )
  }
}

function save(manifest: string, paths: Iterable<string>) {
  mkdirSync(dirname(manifest), { recursive: true })
  writeFileSync(`${manifest}.new`, JSON.stringify([...paths].sort(), null, 2))
  renameSync(`${manifest}.new`, manifest)
}
