import { SYSTEM_SHAPE } from './icons.ts'
import { COLOR_SCHEMES } from './theme-script.ts'

export type ThemeChoice = keyof typeof COLOR_SCHEMES

const isChoice = (value: unknown): value is ThemeChoice =>
  typeof value === 'string' && Object.hasOwn(COLOR_SCHEMES, value)

/** Shows the icon of the colors that `root` is in. */
export function markTheme(root: HTMLElement): ThemeChoice {
  const { colorScheme } = getComputedStyle(root)
  const theme = isChoice(colorScheme) ? colorScheme : 'system'
  root.dataset.elysiumColors = theme
  return theme
}

/** Puts `root` in the colors of a choice, or of the site without a valid one. */
export function applyTheme(root: HTMLElement, choice: string | null) {
  root.style.colorScheme = isChoice(choice) ? COLOR_SCHEMES[choice] : ''
  markTheme(root)
}

/**
 * Moves `root` to the next step of the theme button: system, then the colors
 * the system does not show, so the first click always changes the page, then
 * the ones it shows.
 */
export function switchTheme(root: HTMLElement): ThemeChoice {
  const steps: ThemeChoice[] = matchMedia('(prefers-color-scheme: dark)')
    .matches
    ? ['system', 'light', 'dark']
    : ['system', 'dark', 'light']
  const next = steps[(steps.indexOf(markTheme(root)) + 1) % steps.length]!
  applyTheme(root, next)
  return next
}

/** Gives pages built before the system step its icon. */
export function addSystemIcon(page: Document) {
  for (const moon of page.querySelectorAll(
    '[data-elysium-theme] .elysium-moon',
  ))
    if (!moon.parentElement?.querySelector('.elysium-system'))
      moon.insertAdjacentHTML('afterend', SYSTEM_SHAPE)
}
