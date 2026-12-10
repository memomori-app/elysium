import { existsSync, readFileSync } from 'node:fs'
import { ElysiumError } from './errors.ts'
import { packagePath } from './package-files.ts'

export type OgFont = {
  name?: string
  weight?: 400 | 700
  style?: 'normal' | 'italic'
} & ({ path: string; data?: never } | { data: Uint8Array; path?: never })

type LoadedFont = {
  name: string
  data: Buffer
  weight: 400 | 700
  style: 'normal' | 'italic'
}

/**
 * The fonts to draw cards in, or a function that picks them for each card,
 * such as one that adds a CJK font only to cards whose text needs it.
 */
export type OgFonts = OgFont[] | ((card: OgCard) => OgFont[])

export type OgOptions = {
  fonts?: OgFonts
  background?: string
  foreground?: string
  muted?: string
}

export type OgCard = {
  name: string
  title: string
  description: string
  address: string
}

type Node = { type: string; props: Record<string, unknown> }

function box(style: Record<string, unknown>, children: Node[] | string): Node {
  return {
    type: 'div',
    props: { style: { display: 'flex', ...style }, children },
  }
}

export const DEFAULT_CARD_FONTS: OgFont[] = [400, 700].map((weight) => ({
  name: 'JetBrains Mono',
  weight: weight as 400 | 700,
  path: packagePath(`assets/fonts/jetbrains-mono-latin-${weight}-normal.woff`),
}))

export function loadFonts(
  fonts: OgFont[] = DEFAULT_CARD_FONTS,
  cache?: Map<string, Buffer>,
): LoadedFont[] {
  if (!fonts.length) throw new ElysiumError('og needs at least one font')
  return fonts.map((font, i) => {
    if (font.path !== undefined && /\.woff2$/i.test(font.path))
      throw new ElysiumError(
        `${font.path}: social cards cannot read WOFF2; use TTF, OTF or WOFF`,
      )
    let data: Buffer
    if (font.data !== undefined) {
      data = Buffer.isBuffer(font.data)
        ? font.data
        : Buffer.from(
            font.data.buffer,
            font.data.byteOffset,
            font.data.byteLength,
          )
    } else {
      const cached = cache?.get(font.path!)
      if (cached) data = cached
      else {
        if (!existsSync(font.path!))
          throw new ElysiumError(`no font ${font.path}`)
        data = readFileSync(font.path!)
        cache?.set(font.path!, data)
      }
    }
    return {
      name: font.name ?? 'Card',
      weight: font.weight ?? (i === 0 ? 400 : 700),
      style: font.style ?? 'normal',
      data,
    }
  })
}

let loadedRenderers:
  | Promise<{
      satori: typeof import('satori').default
      renderAsync: typeof import('@resvg/resvg-js').renderAsync
    }>
  | undefined

function renderers() {
  return (loadedRenderers ??= Promise.all([
    import('satori'),
    import('@resvg/resvg-js'),
  ])
    .then(([{ default: satori }, { renderAsync }]) => ({
      satori,
      renderAsync,
    }))
    .catch(() => {
      loadedRenderers = undefined
      throw new ElysiumError(
        'social cards need satori and @resvg/resvg-js: install them beside Elysium',
      )
    }))
}

export async function ogImage(
  card: OgCard,
  options: OgOptions,
  fontCache?: Map<string, Buffer>,
) {
  const { satori, renderAsync } = await renderers()
  const fonts = loadFonts(
    typeof options.fonts === 'function' ? options.fonts(card) : options.fonts,
    fontCache,
  )
  const {
    background = '#0a0a0a',
    foreground = '#f5f5f5',
    muted = '#8a8a8a',
  } = options
  const svg = await satori(
    box(
      {
        width: 1200 - 2 * 96,
        height: 630 - 2 * 96,
        flexDirection: 'column',
        padding: 96,
        background,
        color: muted,
        fontFamily: fonts[0]!.name,
        fontSize: 24,
      },
      [
        ...(card.name
          ? [
              box(
                {
                  marginBottom: 56,
                  letterSpacing: 10,
                  textTransform: 'uppercase',
                },
                card.name,
              ),
            ]
          : []),
        box(
          {
            color: foreground,
            fontSize: card.title.length > 28 ? 60 : 80,
            fontWeight: 700,
            lineHeight: 1.1,
          },
          card.title,
        ),
        box(
          {
            display: 'block',
            lineClamp: 3,
            width: '100%',
            marginTop: 40,
            fontSize: 30,
            lineHeight: 1.5,
          },
          card.description,
        ),
        box({ flexGrow: 1 }, []),
        box({}, card.address),
      ],
    ) as never,
    {
      width: 1200,
      height: 630,
      fonts,
    },
  )
  // Satori draws text as paths, so resvg needs no fonts of its own: loading
  // the system's took 130 ms of each card's 160. renderAsync rasterizes off
  // the main thread while the next card lays out.
  const image = await renderAsync(svg, { font: { loadSystemFonts: false } })
  return image.asPng()
}
