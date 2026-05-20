import { useState, useEffect } from 'react'
import { Sidebar, type ViewKey } from './components/Sidebar'
import { Toaster, useToaster } from './components/Toaster'
import { InboxView } from './views/InboxView'
import { ComposeView } from './views/ComposeView'
import { RulesView } from './views/RulesView'
import { ContactsView } from './views/ContactsView'
import { SettingsView } from './views/SettingsView'

export function App(): JSX.Element {
  const [view, setView] = useState<ViewKey>('inbox')
  const toaster = useToaster()

  useEffect(() => {
    const offMsg = window.api.on.newMessage((m) => {
      toaster.push({
        kind: 'info',
        title: 'Nuovo messaggio',
        body: m.subject || m.fromAddr || `Messaggio #${m.id}`
      })
    })
    const offLog = window.api.on.log((entry) => {
      if (entry.level === 'error') {
        toaster.push({ kind: 'error', title: entry.source, body: entry.message })
      }
    })
    return () => {
      offMsg()
      offLog()
    }
  }, [toaster])

  return (
    <div className="relative flex h-full overflow-hidden">
      {/* Background decorative glows */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-500/10 blur-3xl dark:bg-brand-500/20" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-neon-purple/10 blur-3xl dark:bg-neon-purple/20" />
        <div className="absolute right-1/3 top-1/2 h-72 w-72 rounded-full bg-neon-cyan/10 blur-3xl dark:bg-neon-cyan/15" />
      </div>

      <Sidebar active={view} onSelect={setView} />
      <main key={view} className="relative flex-1 overflow-y-auto animate-fade-in">
        {view === 'inbox' && <InboxView />}
        {view === 'compose' && <ComposeView />}
        {view === 'rules' && <RulesView />}
        {view === 'contacts' && <ContactsView />}
        {view === 'settings' && <SettingsView />}
      </main>
      <Toaster items={toaster.items} dismiss={toaster.dismiss} />
    </div>
  )
}
