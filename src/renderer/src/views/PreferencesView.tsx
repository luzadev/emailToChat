import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { getTheme, setTheme, subscribeTheme, type ThemeMode } from '../lib/theme'

const OPTIONS: { value: ThemeMode; label: string; description: string; icon: string }[] = [
  {
    value: 'system',
    label: 'Sistema',
    description: 'Segue la preferenza di macOS (automatico).',
    icon: '🖥'
  },
  { value: 'light', label: 'Chiaro', description: 'Sfondo bianco, alta luminosità.', icon: '☀' },
  { value: 'dark', label: 'Scuro', description: 'Sfondo blu profondo, riposante.', icon: '🌙' }
]

export function PreferencesView(): JSX.Element {
  const [theme, setLocal] = useState<ThemeMode>(getTheme())

  useEffect(() => {
    return subscribeTheme((t) => setLocal(t))
  }, [])

  const pick = (mode: ThemeMode): void => {
    setTheme(mode)
    setLocal(mode)
  }

  return (
    <div>
      <PageHeader title="Preferenze" subtitle="Aspetto e comportamento dell'app" />
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <section className="card p-5">
          <h2 className="text-base font-semibold">Tema</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Scegli il tema dell'interfaccia. La modalità <strong>Sistema</strong> segue
            l'impostazione del Mac e cambia automaticamente in base all'orario o al setting di
            sistema.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {OPTIONS.map((o) => (
              <button
                key={o.value}
                onClick={() => pick(o.value)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  theme === o.value
                    ? 'border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-900/40'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                }`}
              >
                <div className="text-2xl">{o.icon}</div>
                <div className="mt-2 font-semibold">
                  {o.label}
                  {theme === o.value && <span className="ml-1 text-brand-600 dark:text-brand-400">✓</span>}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{o.description}</div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
