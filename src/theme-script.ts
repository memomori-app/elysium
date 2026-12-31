export const THEME_KEY = 'elysium-theme'

/** Applies the saved theme; it runs in the head, before the page paints. */
export const THEME_SCRIPT = `try {
  const theme = localStorage.getItem('${THEME_KEY}')
  if (theme === 'light' || theme === 'dark')
    document.documentElement.style.colorScheme = theme
} catch {}
`
