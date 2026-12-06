import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { CharonError } from '@memomori-app/charon/errors'
import { mathStylesheetUrl } from '@memomori-app/charon/node'
import { docsClient } from './package-files.ts'
import { createDocs, type DocsOptions } from './build.ts'
import { themeFiles } from './theme.ts'
import { writeDocs } from './write.ts'

export const USAGE = `Usage: elysium build <dir> [options]

Build a docs site from a folder of Markdown, rendered by Charon.

  -h, --help              show this help; see elysium build --help
`

export const BUILD_USAGE = `Usage: elysium build <dir> [options]

Build a docs site from every Markdown file under <dir>.

  -o, --out <dir>         where to write the site; default: site
      --name <text>       site name; default: Docs
      --base <path>       URL path the site lives under, such as /docs
      --site-url <url>    origin for canonical URLs and the sitemap
      --template <path>   a page template, or a folder of them that pages
                          pick from; default: <dir>/_templates if it exists,
                          else Elysium's own
      --assets <dir>      images and notes the pages embed; default: <dir>/_assets
      --diagram-font <f>  font family for diagrams
      --og                draw a social card per page, in JetBrains Mono
      --og-font <file>    draw the cards in this TTF, OTF or WOFF font
                          instead; give it twice for a bold title
      --config <file>     JSON with any of the above, plus sections, links,
                          icon, font, lang, labels and contents;
                          default: <dir>/elysium.json, else
                          <dir>/charon.json
  -h, --help              show this help
`

export type BuildConfig = Omit<
  DocsOptions,
  'dir' | 'mathStylesheet' | 'fences' | 'exclude'
> & {
  out?: string
}

const options = {
  out: { type: 'string', short: 'o' },
  name: { type: 'string' },
  base: { type: 'string' },
  'site-url': { type: 'string' },
  template: { type: 'string' },
  assets: { type: 'string' },
  'diagram-font': { type: 'string' },
  og: { type: 'boolean' },
  'og-font': { type: 'string', multiple: true },
  config: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} as const

/** Config files a folder may hold, first found wins; charon.json from Charon 1. */
const CONFIG_NAMES = ['elysium.json', 'charon.json']

function defaultConfig(dir: string): string {
  const names = CONFIG_NAMES.map((name) => join(dir, name))
  return names.find((name) => existsSync(name)) ?? names[0]!
}

export type BuildRequest = {
  dir: string
  config: BuildConfig
  client: () => string
  exclude?: string[]
}

export async function buildSite({
  dir,
  config,
  client,
  exclude = [],
}: BuildRequest) {
  const out = resolve(config.out ?? 'site')
  const { out: _out, ...rest } = config
  const docs = createDocs({
    ...rest,
    dir,
    mathStylesheet: mathStylesheetUrl(),
    exclude,
  })
  const pages = await writeDocs(docs, {
    out,
    extras: themeFiles(docs.base, client()),
  })
  return { out, pages }
}

export async function buildCommand(
  argv: string[],
  io: { stdout: (text: string) => void; stderr: (text: string) => void },
): Promise<number> {
  let parsed
  try {
    parsed = parseArgs({ args: argv, options, allowPositionals: true })
  } catch (error) {
    io.stderr(`elysium: ${(error as Error).message}\n\n${BUILD_USAGE}`)
    return 2
  }
  const { values, positionals } = parsed
  if (values.help) {
    io.stdout(BUILD_USAGE)
    return 0
  }
  if (positionals.length !== 1) {
    io.stderr(`elysium: give one folder to build\n\n${BUILD_USAGE}`)
    return 2
  }
  const [dir] = positionals as [string]
  try {
    const configFile = values.config ?? defaultConfig(dir)
    if (values.config && !existsSync(configFile))
      throw new CharonError(`no config ${configFile}`)
    const fromFile: BuildConfig = existsSync(configFile)
      ? JSON.parse(readFileSync(configFile, 'utf8'))
      : {}
    for (const key of ['out', 'template', 'assets'] as const)
      if (fromFile[key])
        fromFile[key] = resolve(dirname(configFile), fromFile[key])
    for (const font of (fromFile.og !== true && fromFile.og?.fonts) || [])
      if (font.path !== undefined)
        font.path = resolve(dirname(configFile), font.path)
    const config: BuildConfig = {
      ...fromFile,
      ...(values.out !== undefined && { out: values.out }),
      ...(values.name !== undefined && { name: values.name }),
      ...(values.base !== undefined && { base: values.base }),
      ...(values['site-url'] !== undefined && { siteUrl: values['site-url'] }),
      ...(values.template !== undefined && { template: values.template }),
      ...(values.assets !== undefined && { assets: values.assets }),
      ...(values['diagram-font'] !== undefined && {
        diagrams: { ...fromFile.diagrams, fontFamily: values['diagram-font'] },
      }),
      ...(values.og && !fromFile.og && { og: true }),
      ...(values['og-font'] !== undefined && {
        og: {
          ...(fromFile.og !== true && fromFile.og),
          fonts: values['og-font'].map((path) => ({ path: resolve(path) })),
        },
      }),
    }
    const { out, pages } = await buildSite({
      dir,
      config,
      client: docsClient,
      exclude: [
        ...new Set([
          resolve(configFile),
          ...CONFIG_NAMES.map((n) => resolve(dir, n)),
        ]),
      ],
    })
    io.stderr(
      `elysium: built ${pages} page${pages === 1 ? '' : 's'} into ${out}\n`,
    )
    return 0
  } catch (error) {
    io.stderr(`elysium: ${(error as Error).message}\n`)
    return 1
  }
}

export async function main(
  argv: string[],
  io: { stdout: (text: string) => void; stderr: (text: string) => void },
): Promise<number> {
  const [command, ...rest] = argv
  if (command === 'build') return buildCommand(rest, io)
  if (command === undefined || command === '-h' || command === '--help') {
    ;(command === undefined ? io.stderr : io.stdout)(USAGE)
    return command === undefined ? 2 : 0
  }
  io.stderr(`elysium: unknown command ${command}\n\n${USAGE}`)
  return 2
}
