import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * The date a page was last updated, `YYYY-MM-DD`, by its path in the docs
 * folder. `reload` asks again on the next call, for when files changed.
 */
export type PageDates = ((path: string) => string | undefined) & {
  reload?: () => void
}

function git(dir: string, args: string[]): string {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}

function head(dir: string): string {
  try {
    return git(dir, ['rev-parse', 'HEAD']).trim()
  } catch {
    return ''
  }
}

/** The last commit date of every file under `dir`, by its real path. */
function commitDates(dir: string): Map<string, string> {
  const dates = new Map<string, string>()
  let top: string
  let log: string
  try {
    top = git(dir, ['rev-parse', '--show-toplevel']).trim()
    log = git(dir, ['log', '--format=%x00%cs', '--name-only', '--', '.'])
  } catch {
    return dates
  }
  let date = ''
  for (const line of log.split('\n')) {
    if (line.startsWith('\0')) date = line.slice(1)
    else if (line) {
      const file = resolve(top, line)
      if (!dates.has(file)) dates.set(file, date)
    }
  }
  return dates
}

/**
 * Dates each page by the last commit that touched its file. Git runs once,
 * and again after `reload` only if HEAD moved; outside a repository every
 * page is undated.
 */
export function gitDates(dir: string): PageDates {
  let known: { head: string; real: string; byFile: Map<string, string> }
  let checked = false
  const dates: PageDates = (path) => {
    if (!checked) {
      const now = head(dir)
      if (known?.head !== now)
        known = {
          head: now,
          real: realpathSync(dir),
          byFile: commitDates(dir),
        }
      checked = true
    }
    return known.byFile.get(join(known.real, path))
  }
  dates.reload = () => {
    checked = false
  }
  return dates
}
