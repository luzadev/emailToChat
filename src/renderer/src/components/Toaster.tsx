import { useCallback, useState } from 'react'

export interface ToastItem {
  id: number
  kind: 'info' | 'success' | 'error' | 'warn'
  title: string
  body?: string
}

export function useToaster(): {
  items: ToastItem[]
  push: (t: Omit<ToastItem, 'id'>) => void
  dismiss: (id: number) => void
} {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random()
    setItems((prev) => [...prev, { ...t, id }])
    setTimeout(() => setItems((prev) => prev.filter((p) => p.id !== id)), 5000)
  }, [])
  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((p) => p.id !== id))
  }, [])
  return { items, push, dismiss }
}

const ACCENTS: Record<ToastItem['kind'], string> = {
  info: 'from-brand-500 to-neon-cyan',
  success: 'from-emerald-500 to-teal-500',
  error: 'from-red-500 to-pink-500',
  warn: 'from-amber-500 to-orange-500'
}

const ICONS: Record<ToastItem['kind'], string> = {
  info: 'ⓘ',
  success: '✓',
  error: '⚠',
  warn: '!'
}

export function Toaster({
  items,
  dismiss
}: {
  items: ToastItem[]
  dismiss: (id: number) => void
}): JSX.Element {
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-96 flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto animate-slide-up overflow-hidden rounded-xl border border-ink-200/70 bg-white/90 shadow-depth-lg backdrop-blur-xl dark:border-white/[0.06] dark:bg-ink-900/80"
        >
          <div className="flex items-start gap-3 p-3.5 pr-2">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${ACCENTS[t.kind]} text-white shadow-glow-sm`}
            >
              <span className="text-sm font-bold">{ICONS[t.kind]}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold tracking-tight text-ink-900 dark:text-white">
                {t.title}
              </div>
              {t.body && (
                <div className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">{t.body}</div>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-400 hover:bg-ink-200/60 hover:text-ink-700 dark:text-ink-500 dark:hover:bg-white/[0.06]"
            >
              ✕
            </button>
          </div>
          {/* Progress line */}
          <div
            className={`h-0.5 origin-left bg-gradient-to-r ${ACCENTS[t.kind]}`}
            style={{
              animation: 'shrink 5s linear forwards'
            }}
          />
        </div>
      ))}
      <style>{`
        @keyframes shrink {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
      `}</style>
    </div>
  )
}
