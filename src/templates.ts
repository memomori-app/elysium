import { readFileSync } from 'node:fs'
import { basename, join, posix, resolve, sep } from 'node:path'
import {
  ExecError,
  ParseError,
  Template,
  TemplateError,
} from '@memomori-app/obol'
import { ElysiumError } from './errors.ts'
import { packagePath } from './package-files.ts'
import type { DocPage } from './site.ts'
import {
  disk,
  memory,
  memoryPath,
  readText,
  type DocsFiles,
  type Source,
} from './source.ts'

/** The values a page template can print. */
export const PLACEHOLDERS = [
  'lang',
  'name',
  'title',
  'documentTitle',
  'description',
  'url',
  'home',
  'base',
  'markdown',
  'markdownLink',
  'image',
  'updated',
  'nav',
  'search',
  'content',
  'contentsInline',
  'contents',
  'footer',
  'head',
  'meta',
  'frontmatter',
  'labels',
] as const

export type Placeholder = (typeof PLACEHOLDERS)[number]

export type PageTemplates = {
  /** The page in the template it picks; errors name the page. */
  fill: (page: DocPage, values: Record<Placeholder, unknown>) => string
  /** Every template problem: names pages give, and files that do not parse. */
  problems: (pages: Iterable<DocPage>) => string[]
  /** Reads the templates again next time if `file` is one; false if not. */
  changed: (file: string) => boolean
  /** Reads the templates again next time. */
  reload: () => void
  /** The file or folder the templates come from, if the site has one. */
  source: string | undefined
}

export type PageTemplatesOptions = {
  /** The docs folder, which may hold a `_templates` folder. */
  dir: string
  /** A page template, or a folder of them; default: `<dir>/_templates`. */
  template?: string
  /** The site's files in memory, which `dir` and `template` then name. */
  files?: DocsFiles
}

/** The name of Elysium's own page template, which every template can call. */
const BASE = 'elysium'

/** The page templates Elysium ships, which a page picks by name. */
const BUILT_IN = ['top']

type TemplateFile = { name: string; text: string; path?: string }

function builtIn(name: string): TemplateFile {
  return {
    name: `${name}.html`,
    text: readFileSync(packagePath(`assets/templates/${name}.html`), 'utf8'),
  }
}

type Loaded = {
  /** Where the templates came from: a file, a folder or neither. */
  from: 'file' | 'folder' | 'elysium'
  /** Page templates by the name a page gives in frontmatter, Elysium's too. */
  pages: Map<string, TemplateFile>
  /** The names of the page templates the file or folder holds. */
  own: string[]
  /** The files every page template can call, Elysium's own first. */
  shared: TemplateFile[]
}

const CHARON_NAMES_RE =
  /\{\{-?\s*(?:template|block|define)\s+"charon(?:-head|-body)?"|charon-docs-/

function load(
  source: Source,
  path: string,
  given: boolean,
  shown: (file: string) => string | undefined,
): Loaded {
  const checkedText = (at: string) => {
    const text = readText(source, at)!
    if (CHARON_NAMES_RE.test(text))
      throw new ElysiumError(
        `${shown(at) ?? at} uses the names of Charon's old theme; Elysium calls them "elysium", "elysium-head", "elysium-body", --elysium-* and elysium-*`,
        { path: shown(at) },
      )
    return text
  }
  const loaded: Loaded = {
    from: 'elysium',
    pages: new Map(BUILT_IN.map((name) => [name, builtIn(name)])),
    own: [],
    shared: [{ ...builtIn(BASE), name: BASE }],
  }
  const add = (name: string, file: TemplateFile) => {
    loaded.pages.set(name, file)
    loaded.own.push(name)
  }
  const kind = source.kind(path)
  if (kind === undefined) {
    if (given) throw new ElysiumError(`no template file or folder ${path}`)
    return loaded
  }
  if (kind === 'file') {
    loaded.from = 'file'
    add('page', { name: basename(path), text: checkedText(path), path })
    return loaded
  }
  loaded.from = 'folder'
  for (const name of source.list(path)) {
    if (!name.endsWith('.html')) continue
    const at = source.join(path, name)
    const file = { name, text: checkedText(at), path: at }
    if (posix.basename(name).startsWith('_')) loaded.shared.push(file)
    else add(name.slice(0, -'.html'.length), file)
  }
  return loaded
}

/** A template that does not parse, as a ElysiumError with a hint. */
function parseError(
  error: unknown,
  path: (file: string) => string | undefined,
): never {
  if (!(error instanceof TemplateError)) throw error
  const bare = error instanceof ParseError ? error.undefinedFunction : undefined
  const hint =
    bare !== undefined && (PLACEHOLDERS as readonly string[]).includes(bare)
      ? `; write {{.${bare}}}: a placeholder starts with a dot`
      : ''
  throw new ElysiumError(error.message + hint, {
    cause: error,
    path: error instanceof ParseError ? path(error.templateName) : undefined,
  })
}

function fillHint(error: TemplateError, set: Template): string {
  const context = error instanceof ExecError ? error.context : undefined
  const missing = error.message.match(/map has no entry for key "([^"]*)"/)
  if (missing && context?.startsWith('.frontmatter.'))
    return `; the page has no ${missing[1]} in its frontmatter, so write {{with index .frontmatter "${missing[1]}"}} where it may be missing`
  if (missing)
    return `; the template can use ${PLACEHOLDERS.map((name) => `{{.${name}}}`).join(', ')}`
  if (/template "[^"]*" not defined/.test(error.message)) {
    const names = set
      .templates()
      .filter(({ name }) => name !== '')
      .map(({ name }) => `"${name}"`)
    return names.length ? `; it can call ${names.join(', ')}` : ''
  }
  return ''
}

/**
 * The page templates of a docs site: Elysium's own, one file, or a folder that
 * pages pick from with `template:` in frontmatter. A page can also pick one
 * Elysium ships, such as `top`, unless the folder has its own by that name. Each page template parses
 * into its own copy of the shared `_` files and Elysium's own `elysium`, so its
 * `{{define}}`s fill their `{{block}}`s without reaching another template.
 */
export function pageTemplates({
  dir,
  template,
  files,
}: PageTemplatesOptions): PageTemplates {
  const source = files ? memory(files) : disk
  const path = files
    ? memoryPath(template ?? source.join(dir, '_templates'))
    : resolve(template ?? join(dir, '_templates'))
  let loaded: Loaded | undefined
  let shared: Template | undefined
  const sets = new Map<string, { file: string; set: Template }>()

  const current = () =>
    (loaded ??= load(source, path, template !== undefined, (file) =>
      source.within(dir, file),
    ))
  const pathOf = (file: string) => {
    const { pages, shared } = current()
    const found = [...shared, ...pages.values()].find(
      ({ name }) => name === file,
    )?.path
    return found === undefined ? undefined : source.within(dir, found)
  }
  const reload = () => {
    source.reload?.()
    loaded = undefined
    shared = undefined
    sets.clear()
  }

  const sharedSet = () => {
    if (!shared)
      try {
        const set = new Template('').option('missingkey=error')
        for (const { name, text } of current().shared) set.new(name).parse(text)
        shared = set
      } catch (error) {
        parseError(error, pathOf)
      }
    return shared
  }

  /** The set for page template `name`, or Elysium's own without one. */
  const setOf = (name: string) => {
    let found = sets.get(name)
    if (!found) {
      const page = current().pages.get(name)
      if (page)
        try {
          found = {
            file: page.name,
            set: sharedSet().clone().new(page.name).parse(page.text),
          }
        } catch (error) {
          parseError(error, pathOf)
        }
      else found = { file: BASE, set: sharedSet().lookup(BASE)! }
      sets.set(name, found)
    }
    return found
  }

  const pick = (page: DocPage) => {
    const { from, pages, own } = current()
    const name = page.template?.replace(/\.html$/, '')
    if (name === undefined) return setOf('page')
    if (posix.basename(name).startsWith('_'))
      throw new ElysiumError(
        `${page.path}: ${name}.html is shared, so a page cannot pick it`,
        { path: page.path },
      )
    if (!pages.has(name)) {
      const where =
        from === 'folder'
          ? ` in ${path}` + (own.length ? `, which has ${own.join(', ')}` : '')
          : from === 'file'
            ? `; ${path} is a file, so make it a folder to hold more`
            : `; add it to ${join(dir, '_templates')}`
      throw new ElysiumError(
        `${page.path}: no template ${name}.html${where}; Elysium has ${BUILT_IN.join(', ')}`,
        { path: page.path },
      )
    }
    return setOf(name)
  }

  return {
    source: template,
    fill: (page, values) => {
      const { file, set } = pick(page)
      try {
        return set.execute(values)
      } catch (error) {
        if (!(error instanceof TemplateError)) throw error
        const failed =
          error instanceof ExecError
            ? set.lookup(error.templateName)?.tree?.parseName
            : undefined
        throw new ElysiumError(
          `${page.path} (${file}): ${error.message}${fillHint(error, set)}`,
          {
            cause: error,
            path: failed === undefined ? undefined : pathOf(failed),
          },
        )
      }
    },
    problems: (pages) => {
      const problems = new Set<string>()
      const tried = (parse: () => unknown) => {
        try {
          parse()
        } catch (error) {
          if (!(error instanceof ElysiumError)) throw error
          problems.add(error.message)
        }
      }
      for (const page of pages) tried(() => pick(page))
      for (const name of current().pages.keys()) tried(() => setOf(name))
      return [...problems]
    },
    changed: (file) => {
      if (files || (file !== path && !file.startsWith(path + sep))) return false
      reload()
      return true
    },
    reload,
  }
}
