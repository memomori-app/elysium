import MiniSearch from 'minisearch'
import type { SearchEntry } from './outputs.ts'

export type Hit = SearchEntry & { words: string[] }

const UNSPACED = /([\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]+)/u
const HUMP = /(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u
const FILLER = new Set(
  'a an and are as at be by can do does for from how i in is it my of on or should that the this to what when where which who why will with you your'.split(
    ' ',
  ),
)

const BETWEEN = /[\p{Z}\p{C}\p{P}=<>|`]+/u

/** What `pages`, `publishing` and `deleted` share with their other forms. */
const stemOf = (term: string) =>
  term.replace(/(?<=[a-z]{4})(ing|ed)s?$|(?<=[a-z]{2}[^s\W])s$/, '')

/** Japanese and Chinese put no spaces between words, so index each pair. */
function pairs(run: string): string[] {
  const letters = [...run]
  return letters.length < 2
    ? letters
    : letters.slice(1).map((letter, i) => letters[i]! + letter)
}

const runsOf = (text: string) =>
  text.split(BETWEEN).flatMap((token) => token.split(UNSPACED).filter(Boolean))

function indexed(text: string): string[] {
  return runsOf(text).flatMap((run) => {
    if (UNSPACED.test(run))
      return [...new Set([...pairs(run), [...run].at(-1)!])]
    const parts = run.split(HUMP)
    return parts.length > 1 ? [run, ...parts] : parts
  })
}

/** Finds the entries that a query's words fit, best first. */
export async function createEngine(entries: SearchEntry[]) {
  const engine = new MiniSearch<SearchEntry>({
    fields: ['name', 'title', 'text'],
    storeFields: ['route', 'title', 'heading', 'text'],
    extractField: (entry, field) =>
      field === 'name'
        ? entry.heading || entry.title
        : entry[field as keyof SearchEntry],
    tokenize: indexed,
    searchOptions: {
      tokenize: (term) => [term],
      prefix: true,
      boost: { name: 3, title: 2 },
    },
  })
  await engine.addAllAsync(entries, { chunkSize: 100 })
  const known = (term: string) => engine.search(term).length > 0

  return (query: string): Hit[] => {
    const typed = runsOf(query)
    const telling = typed.filter((run) => !FILLER.has(run.toLowerCase()))
    const terms = (telling.length ? telling : typed).flatMap((run) =>
      UNSPACED.test(run) ? pairs(run) : run.toLowerCase(),
    )
    const queries = terms.map((term) => ({
      combineWith: 'OR' as const,
      queries: [...new Set([term, stemOf(term)])],
      fuzzy: term.length > 4 && !known(stemOf(term)) && 0.2,
    }))
    const every = engine.search({ combineWith: 'AND', queries })
    const found = every.length
      ? every
      : engine.search({ combineWith: 'OR', queries })
    return found.map((hit) => ({
      ...(hit as unknown as SearchEntry),
      words: [...new Set([...telling, ...hit.terms])],
    }))
  }
}
