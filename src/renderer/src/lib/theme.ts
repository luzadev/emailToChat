export type ThemeMode = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'theme'
const LISTENERS = new Set<(t: ThemeMode) => void>()
let mediaQueryListener: ((e: MediaQueryListEvent) => void) | null = null

export function getTheme(): ThemeMode {
  const v = localStorage.getItem(STORAGE_KEY)
  if (v === 'light' || v === 'dark' || v === 'system') return v
  return 'system'
}

function applyTheme(mode: ThemeMode): void {
  const isDark =
    mode === 'dark' ||
    (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', isDark)
}

function bindSystemListener(mode: ThemeMode): void {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  if (mediaQueryListener) {
    mq.removeEventListener('change', mediaQueryListener)
    mediaQueryListener = null
  }
  if (mode === 'system') {
    mediaQueryListener = (): void => applyTheme('system')
    mq.addEventListener('change', mediaQueryListener)
  }
}

export function initTheme(): void {
  const t = getTheme()
  applyTheme(t)
  bindSystemListener(t)
}

export function setTheme(mode: ThemeMode): void {
  localStorage.setItem(STORAGE_KEY, mode)
  applyTheme(mode)
  bindSystemListener(mode)
  for (const fn of LISTENERS) fn(mode)
}

export function subscribeTheme(cb: (t: ThemeMode) => void): () => void {
  LISTENERS.add(cb)
  return () => LISTENERS.delete(cb)
}
