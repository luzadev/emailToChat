export type ViewKey =
  | 'inbox'
  | 'compose'
  | 'rules'
  | 'contacts'
  | 'settings'

const items: { key: ViewKey; label: string; icon: string; accent: string }[] = [
  { key: 'inbox', label: 'Inbox', icon: '✉', accent: 'from-brand-500 to-neon-cyan' },
  { key: 'compose', label: 'Componi', icon: '✎', accent: 'from-brand-500 to-neon-purple' },
  { key: 'rules', label: 'Regole', icon: '⇒', accent: 'from-neon-cyan to-emerald-500' },
  { key: 'contacts', label: 'Contatti', icon: '☺', accent: 'from-neon-purple to-neon-pink' },
  { key: 'settings', label: 'Impostazioni', icon: '⚙', accent: 'from-ink-400 to-ink-600' }
]

export function Sidebar({
  active,
  onSelect
}: {
  active: ViewKey
  onSelect: (v: ViewKey) => void
}): JSX.Element {
  return (
    <aside className="relative flex w-60 flex-col gap-1 border-r border-ink-200/70 bg-white/70 px-3 py-5 backdrop-blur-xl dark:border-white/[0.06] dark:bg-ink-950/60">
      {/* Decorative gradient glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-gradient-to-br from-brand-500/30 to-neon-purple/30 blur-3xl"
      />

      <div className="relative px-2 pb-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 via-neon-purple to-neon-cyan shadow-glow-sm">
            <span className="font-display text-lg font-bold text-white">E</span>
          </div>
          <div>
            <div className="font-display text-base font-bold leading-none gradient-text">
              EmailToChat
            </div>
            <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.15em] text-ink-500 dark:text-ink-400">
              Multi-canale · AI
            </div>
          </div>
        </div>
      </div>

      <nav className="relative flex flex-col gap-1">
        {items.map((item) => {
          const isActive = active === item.key
          return (
            <button
              key={item.key}
              onClick={() => onSelect(item.key)}
              className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-gradient-to-r from-brand-500/15 via-neon-purple/10 to-transparent text-ink-900 ring-1 ring-brand-500/25 shadow-glow-sm dark:from-brand-400/15 dark:via-neon-purple/15 dark:text-white dark:ring-brand-400/30'
                  : 'text-ink-600 hover:bg-white/60 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-white/[0.04] dark:hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden
                  className={`absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-gradient-to-b ${item.accent}`}
                />
              )}
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-md text-base transition-all ${
                  isActive
                    ? `bg-gradient-to-br ${item.accent} text-white shadow-glow-sm`
                    : 'bg-ink-200/40 text-ink-500 group-hover:bg-ink-200/70 dark:bg-white/[0.04] dark:text-ink-400 dark:group-hover:bg-white/[0.08]'
                }`}
              >
                {item.icon}
              </span>
              <span className="tracking-tight">{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="mt-auto px-2 pt-6">
        <div className="rounded-lg border border-ink-200/70 bg-gradient-to-br from-brand-500/5 via-neon-purple/5 to-neon-cyan/5 p-3 text-[11px] text-ink-500 backdrop-blur dark:border-white/[0.06] dark:from-brand-500/10 dark:via-neon-purple/10 dark:to-neon-cyan/10 dark:text-ink-400">
          <div className="font-semibold uppercase tracking-wider text-ink-700 dark:text-ink-200">
            v0.1.0
          </div>
          <p className="mt-1 leading-relaxed">
            Inoltro email → SMTP · Telegram · WhatsApp, con AI integrata.
          </p>
        </div>
      </div>
    </aside>
  )
}
