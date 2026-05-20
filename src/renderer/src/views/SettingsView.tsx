import { useState } from 'react'
import { AccountsView } from './AccountsView'
import { TelegramView } from './TelegramView'
import { WhatsappView } from './WhatsappView'
import { AiView } from './AiView'
import { CredentialsView } from './CredentialsView'
import { PreferencesView } from './PreferencesView'

type SubTab = 'accounts' | 'telegram' | 'whatsapp' | 'ai' | 'credentials' | 'preferences'

const tabs: { key: SubTab; label: string; icon: string }[] = [
  { key: 'accounts', label: 'Email Account', icon: '@' },
  { key: 'telegram', label: 'Telegram', icon: '◆' },
  { key: 'whatsapp', label: 'WhatsApp', icon: '◉' },
  { key: 'ai', label: 'AI', icon: '★' },
  { key: 'credentials', label: 'Credenziali OAuth/API', icon: '🔑' },
  { key: 'preferences', label: 'Preferenze', icon: '🎨' }
]

export function SettingsView(): JSX.Element {
  const [tab, setTab] = useState<SubTab>('accounts')
  return (
    <div className="flex h-full flex-col">
      <div className="sticky top-0 z-30 border-b border-ink-200/70 bg-white/60 px-6 backdrop-blur-xl dark:border-white/[0.06] dark:bg-ink-950/60">
        <div className="flex gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`relative shrink-0 px-4 py-3.5 text-sm font-medium tracking-tight transition-colors ${
                tab === t.key
                  ? 'text-ink-900 dark:text-white'
                  : 'text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-100'
              }`}
            >
              <span className="mr-1.5 opacity-70">{t.icon}</span>
              {t.label}
              {tab === t.key && (
                <span
                  aria-hidden
                  className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-brand-500 via-neon-purple to-neon-cyan shadow-glow-sm"
                />
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {tab === 'accounts' && <AccountsView />}
        {tab === 'telegram' && <TelegramView />}
        {tab === 'whatsapp' && <WhatsappView />}
        {tab === 'ai' && <AiView />}
        {tab === 'credentials' && <CredentialsView />}
        {tab === 'preferences' && <PreferencesView />}
      </div>
    </div>
  )
}
