export type Visit = { route: string; title: string }

const kept = 6

const keyOf = (site: string) => `charon-docs-recent:${site}`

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
