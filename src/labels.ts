export type Labels = {
  docs: string
  menu: string
  moreDocs: string
  onThisPage: string
  previous: string
  next: string
  lastUpdated: string
  viewMarkdown: string
  linkTo: string
  search: string
  searchDocs: string
  recent: string
  navigate: string
  open: string
  close: string
  oneResult: string
  results: string
  noMatches: string
  searchFailed: string
  start: string
}

export const DEFAULT_LABELS: Labels = {
  docs: 'Docs',
  menu: 'Docs menu',
  moreDocs: 'More docs',
  onThisPage: 'On this page',
  previous: '← Previous',
  next: 'Next →',
  lastUpdated: 'Last updated',
  viewMarkdown: 'View as Markdown',
  linkTo: 'Link to {heading}',
  search: 'Search',
  searchDocs: 'Search docs',
  recent: 'Recent',
  navigate: 'navigate',
  open: 'open',
  close: 'close',
  oneResult: '1 result',
  results: '{count} results',
  noMatches: 'No matches found.',
  searchFailed: 'Search failed. Try again in a moment.',
  start: 'Get started →',
}

const SEARCH_KEYS = [
  'searchDocs',
  'recent',
  'onThisPage',
  'navigate',
  'open',
  'close',
  'oneResult',
  'results',
  'noMatches',
  'searchFailed',
] as const satisfies readonly (keyof Labels)[]

export type SearchLabels = Pick<Labels, (typeof SEARCH_KEYS)[number]>

export function searchLabels(labels: Labels): SearchLabels {
  return Object.fromEntries(
    SEARCH_KEYS.map((key) => [key, labels[key]]),
  ) as SearchLabels
}

export function fillLabel(label: string, values: Record<string, string>) {
  return label.replace(
    /\{(\w+)\}/g,
    (whole, key: string) => values[key] ?? whole,
  )
}
