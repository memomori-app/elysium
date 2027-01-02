export const THEME_KEY = 'elysium-theme'

/** The `color-scheme` of each step of the theme button. */
export const COLOR_SCHEMES = {
  system: 'light dark',
  light: 'light',
  dark: 'dark',
}

/** Applies the saved theme; it runs in the head, before the page paints. */
export const THEME_SCRIPT = `try {
  const root = document.documentElement
  const saved = ${JSON.stringify(COLOR_SCHEMES)}[localStorage.getItem('${THEME_KEY}')]
  if (saved) root.style.colorScheme = saved
  const { colorScheme } = getComputedStyle(root)
  root.dataset.elysiumColors =
    colorScheme === 'light' || colorScheme === 'dark' ? colorScheme : 'system'
} catch {}
`
