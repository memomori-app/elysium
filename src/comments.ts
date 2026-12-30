import { findFrontmatter } from '@memomori-app/charon/frontmatter'
import { createSyntax, type Renderer } from '@memomori-app/charon/parser'

const RAW_TEXT = String.raw`<(?<raw>script|style|textarea)\b[^>]*>[\s\S]*?<\/\k<raw>\s*>`
const TAG = String.raw`<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>`
const HTML_COMMENT = String.raw`(?<comment><!--(?:-?>|[\s\S]*?(?:--!?>|$)))`
const CODE_SPAN = '(?<!`)(?<ticks>`+)(?!`)[\\s\\S]*?(?<!`)\\k<ticks>(?!`)'
const CLOSED_COMMENT = String.raw`(?<comment><!--(?:-?>|[\s\S]*?-->))`

const inHtml = () => new RegExp(`${HTML_COMMENT}|${RAW_TEXT}|${TAG}`, 'gi')
const inProse = () =>
  new RegExp(`\\\\[^\\n]|${CODE_SPAN}|\`+|${CLOSED_COMMENT}`, 'g')

const CODE_BLOCKS = new Set(['fence', 'code_block', 'math_block'])

const syntax = createSyntax()
const marks = createSyntax()
marks.core.ruler.enableOnly(['normalize', 'comments'])

/** The note without its `%% comments %%`, as Charon renders it. */
export function withoutMarks(source: string): string {
  if (!source.includes('%%')) return source
  const state = new marks.core.State(source, marks, {})
  marks.core.process(state)
  return state.src
}

/**
 * HTML without its `<!-- comments -->`; one left open runs to the end. Those
 * that start with `slot` stay.
 */
export function withoutHtmlComments(html: string, slot?: string): string {
  return html.replace(inHtml(), (whole, ...rest) => {
    const { comment } = rest.at(-1) as Record<string, string>
    const kept =
      comment === undefined || (slot !== undefined && comment.startsWith(slot))
    return kept ? whole : ''
  })
}

/** `renderer` without HTML comments, but for the slots Charon fills later. */
export function hidingComments(renderer: Renderer): Renderer {
  return {
    ...renderer,
    async render(source, options) {
      const key = options?.examples?.key
      return withoutHtmlComments(
        await renderer.render(source, options),
        key && `<!--charon-example-${key}-`,
      )
    },
  }
}

/** A Markdown file without its comments, its frontmatter as written. */
export function fileWithoutComments(source: string): string {
  const frontmatter = findFrontmatter(source)
  if (!frontmatter) return withoutComments(source)
  const lines = source.split('\n')
  const body = lines.splice(frontmatter.endLine + 1).join('\n')
  return [...lines, withoutComments(body)].join('\n')
}

/** Markdown without its `%% %%` and `<!-- -->` comments, code kept. */
export function withoutComments(body: string): string {
  const shown = withoutMarks(body).replace(/\r\n?/g, '\n')
  if (!shown.includes('<!--')) return shown

  const lines = shown.split('\n')
  const starts = [0]
  for (const line of lines) starts.push(starts.at(-1)! + line.length + 1)
  let kept = ''
  let at = 0
  let next = 0
  const cut = (start: number, end: number, type: string) => {
    const to = Math.min(starts[end]!, shown.length)
    const html = type === 'html_block'
    const text = html ? shown : shown.slice(0, to)
    const pattern = html ? inHtml() : inProse()
    pattern.lastIndex = Math.max(at, starts[start]!)
    for (
      let match = pattern.exec(text);
      match && match.index < to;
      match = pattern.exec(text)
    ) {
      if (match.groups!.comment === undefined) continue
      kept += shown.slice(at, match.index)
      at = pattern.lastIndex
    }
  }
  const tokens: Parameters<typeof syntax.block.parse>[3] = []
  syntax.block.parse(shown, syntax, {}, tokens)
  for (const { type, map } of tokens) {
    if (!map) continue
    const code = CODE_BLOCKS.has(type)
    if (!code && type !== 'inline' && type !== 'html_block') continue
    for (; next < map[0]; next++) cut(next, next + 1, 'inline')
    if (map[1] <= next) continue
    if (!code) cut(next, map[1], type)
    next = map[1]
  }
  for (; next < lines.length; next++) cut(next, next + 1, 'inline')
  return kept + shown.slice(at)
}
