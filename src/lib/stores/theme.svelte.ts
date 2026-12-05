import { config } from '$lib/config'

type Theme = 'light' | 'dark'

class ThemeStore {
  value = $state<Theme>('light')

  init(): void {
    let stored: string | null = null
    try {
      stored = localStorage.getItem(config.storageKeys.theme)
    } catch {
      /* noop */
    }
    const prefersDark = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    this.apply((stored as Theme) ?? (prefersDark ? 'dark' : 'light'))
  }

  toggle(): void {
    this.apply(this.value === 'dark' ? 'light' : 'dark')
  }

  apply(theme: Theme): void {
    this.value = theme
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme)
    }
    try {
      localStorage.setItem(config.storageKeys.theme, theme)
    } catch {
      /* noop */
    }
  }
}

export const theme = new ThemeStore()
