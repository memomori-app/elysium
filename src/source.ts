import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, posix, relative, sep } from 'node:path'
import type { AssetFolder } from '@memomori-app/charon/assets'

/** A site's files by their slash path, such as `guide/start.md`. */
export type DocsFiles = Record<string, string | Uint8Array>

/**
 * Where a site's files come from: the disk, where paths are absolute, or a
 * `DocsFiles` in memory, where they are slash paths and `''` is the top.
 */
export type Source = {
  /** True for files in memory: nothing to watch and no git to ask. */
  memory: boolean
  /** Reads the files again next time. */
  reload?: () => void
  kind: (path: string) => 'file' | 'folder' | undefined
  /**
   * The files under folder `path`, as sorted slash paths from it, without
   * dotfiles or the folders `skip` turns down by their path from `path`.
   */
  list: (path: string, skip?: (folder: string) => boolean) => string[]
  read: (path: string) => Uint8Array | undefined
  join: (folder: string, path: string) => string
  /** `path` as a slash path from `folder`, or none when it is outside. */
  within: (folder: string, path: string) => string | undefined
}

const text = new TextDecoder()

export function readText(source: Source, path: string): string | undefined {
  const body = source.read(path)
  return body === undefined ? undefined : text.decode(body)
}

/** Slash paths in the order a walk visits them, each folder sorted by name. */
export function byFolder(a: string, b: string): number {
  const left = a.split('/')
  const right = b.split('/')
  for (let i = 0; i < Math.min(left.length, right.length); i++)
    if (left[i] !== right[i]) return left[i]! < right[i]! ? -1 : 1
  return left.length - right.length
}

export const disk: Source = {
  memory: false,
  kind: (path) => {
    if (!existsSync(path)) return undefined
    return statSync(path).isDirectory() ? 'folder' : 'file'
  },
  list: (path, skip) => {
    const found: string[] = []
    const walk = (at: string, from: string) => {
      for (const entry of readdirSync(at, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue
        const name = from ? `${from}/${entry.name}` : entry.name
        if (entry.isDirectory()) {
          if (!skip?.(name)) walk(join(at, entry.name), name)
        } else if (entry.isFile()) found.push(name)
      }
    }
    walk(path, '')
    return found.sort(byFolder)
  },
  read: (path) => {
    try {
      return readFileSync(path)
    } catch {
      return undefined
    }
  },
  join,
  within: (folder, path) => {
    const inside = relative(folder, path)
    return inside === '' || inside.startsWith('..') || isAbsolute(inside)
      ? undefined
      : inside.split(sep).join('/')
  },
}

/** A slash path in memory, without `./`, a leading or a trailing slash. */
export function memoryPath(path: string): string {
  const normal = posix.normalize(`/${path}`).replace(/^\/+|\/+$/g, '')
  return normal === '.' ? '' : normal
}

export function memory(files: DocsFiles): Source {
  const encoder = new TextEncoder()
  let byPath: Map<string, string | Uint8Array> | undefined
  const current = () =>
    (byPath ??= new Map(
      Object.entries(files).map(([path, body]) => [memoryPath(path), body]),
    ))
  const prefix = (folder: string) => (folder ? `${folder}/` : '')
  return {
    memory: true,
    reload: () => {
      byPath = undefined
    },
    kind: (path) => {
      const at = memoryPath(path)
      if (current().has(at)) return 'file'
      const from = prefix(at)
      return [...current().keys()].some((name) => name.startsWith(from))
        ? 'folder'
        : undefined
    },
    list: (path, skip) => {
      const from = prefix(memoryPath(path))
      return [...current().keys()]
        .filter((name) => name.startsWith(from))
        .map((name) => name.slice(from.length))
        .filter((name) => {
          const parts = name.split('/')
          if (parts.some((part) => part.startsWith('.'))) return false
          return !parts
            .slice(0, -1)
            .some((_, i) => skip?.(parts.slice(0, i + 1).join('/')))
        })
        .sort(byFolder)
    },
    read: (path) => {
      const body = current().get(memoryPath(path))
      return typeof body === 'string' ? encoder.encode(body) : body
    },
    join: (folder, path) => {
      const joined = posix.join(folder, path)
      return joined === '.' ? '' : joined.replace(/\/+$/, '')
    },
    within: (folder, path) => {
      const at = memoryPath(path)
      const from = prefix(memoryPath(folder))
      return at !== '' && at.startsWith(from)
        ? at.slice(from.length)
        : undefined
    },
  }
}

/** The images and notes in `folder` of `source`, served at `url`. */
export function sourceAssets(
  source: Source,
  folder: string,
  url: string,
): AssetFolder {
  return {
    url,
    has: (name) => source.kind(source.join(folder, name)) === 'file',
    read: (name) => readText(source, source.join(folder, name)),
  }
}
