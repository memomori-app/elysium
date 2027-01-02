import type { SearchEntry } from './outputs.ts'

export type Visit = { route: string; title: string }

const kept = 6
const listed = 5

const keyOf = (site: string) => `elysium-recent:${site}`

function isVisit(value: unknown): value is Visit {
  const visit = value as Visit | null
  return (
    typeof visit?.route === 'string' &&
    visit.route.startsWith('/') &&
    typeof visit.title === 'string'
  )
}

export function recentVisits(site: string): Visit[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(keyOf(site)) ?? '[]',
    )
    return Array.isArray(stored) ? stored.filter(isVisit) : []
  } catch {
    return []
  }
}

export function rememberVisit(site: string, visit: Visit) {
  const visits = [
    visit,
    ...recentVisits(site).filter(({ route }) => route !== visit.route),
  ].slice(0, kept)
  try {
    localStorage.setItem(keyOf(site), JSON.stringify(visits))
  } catch {}
}

/** One spelling for a page's address, however a host or browser writes it. */
function pageOf(route: string): string {
  const path = route.replace(/#.*/, '').replace(/(?<=.)\/$/, '')
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/** The pages read before that the site still has, as its index names them. */
export function pagesRead(
  site: string,
  entries: SearchEntry[],
  current: string,
): Visit[] {
  const pages = new Map<string, Visit>()
  for (const { route, title } of entries)
    if (!route.includes('#')) pages.set(pageOf(route), { route, title })
  pages.delete(pageOf(current))
  const read = recentVisits(site).flatMap(
    ({ route }) => pages.get(pageOf(route)) ?? [],
  )
  return [...new Set(read)].slice(0, listed)
}
