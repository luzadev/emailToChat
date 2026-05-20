import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Modal } from '../components/Modal'
import { TelegramUserView } from './TelegramUserView'
import { unwrap } from '../lib/api'
import type { TelegramBot } from '@shared/types'

interface DiscoveredChat {
  chatId: string
  type: string
  title?: string
  username?: string
  firstName?: string
  lastName?: string
  lastMessage?: string
  lastUpdateAt?: string
}

const empty = (): Omit<TelegramBot, 'id' | 'createdAt'> => ({
  name: '',
  token: '',
  defaultChatId: '',
  enabled: true
})

export function TelegramView(): JSX.Element {
  const [tab, setTab] = useState<'bot' | 'user'>('bot')
  const [bots, setBots] = useState<TelegramBot[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<TelegramBot | null>(null)
  const [draft, setDraft] = useState<Omit<TelegramBot, 'id' | 'createdAt'>>(empty())
  const [test, setTest] = useState<{ id: number; msg: string; ok: boolean } | null>(null)
  const [discoverBot, setDiscoverBot] = useState<TelegramBot | null>(null)
  const [discoverChats, setDiscoverChats] = useState<DiscoveredChat[]>([])
  const [discoverLoading, setDiscoverLoading] = useState(false)
  const [discoverError, setDiscoverError] = useState<string | null>(null)
  const [savedContacts, setSavedContacts] = useState<Set<string>>(new Set())
  const [copiedChat, setCopiedChat] = useState<string | null>(null)

  const load = async (): Promise<void> => {
    setBots(await unwrap(window.api.telegram.list()))
  }
  useEffect(() => {
    void load()
  }, [])

  const save = async (): Promise<void> => {
    if (editing) await unwrap(window.api.telegram.update(editing.id, draft))
    else await unwrap(window.api.telegram.create(draft))
    setOpen(false)
    await load()
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questo bot?')) return
    await unwrap(window.api.telegram.delete(id))
    await load()
  }

  const runTest = async (id: number): Promise<void> => {
    try {
      const r = await unwrap(window.api.telegram.test(id))
      setTest({ id, ok: true, msg: `Bot OK: @${r.username || r.firstName}` })
    } catch (err) {
      setTest({ id, ok: false, msg: (err as Error).message })
    }
  }

  const runDiscover = async (bot: TelegramBot): Promise<void> => {
    setDiscoverBot(bot)
    setDiscoverChats([])
    setDiscoverError(null)
    setDiscoverLoading(true)
    setSavedContacts(new Set())
    try {
      const chats = await unwrap(window.api.telegram.discover(bot.id))
      setDiscoverChats(chats)
    } catch (err) {
      setDiscoverError((err as Error).message)
    } finally {
      setDiscoverLoading(false)
    }
  }

  const chatLabel = (c: DiscoveredChat): string => {
    if (c.title) return c.title
    const name = [c.firstName, c.lastName].filter(Boolean).join(' ')
    if (name) return c.username ? `${name} (@${c.username})` : name
    if (c.username) return `@${c.username}`
    return `Chat ${c.chatId}`
  }

  const copyChatId = async (chatId: string): Promise<void> => {
    await navigator.clipboard.writeText(chatId)
    setCopiedChat(chatId)
    setTimeout(() => setCopiedChat(null), 1500)
  }

  const saveAsContact = async (c: DiscoveredChat): Promise<void> => {
    await unwrap(
      window.api.contacts.create({
        displayName: chatLabel(c),
        emails: [],
        telegramChatId: c.chatId,
        whatsappNumber: undefined,
        notes: c.username ? `Telegram @${c.username}` : `Telegram chat ${c.chatId}`
      })
    )
    setSavedContacts((prev) => new Set(prev).add(c.chatId))
  }

  const setAsDefaultChatId = async (chatId: string): Promise<void> => {
    if (!discoverBot) return
    await unwrap(
      window.api.telegram.update(discoverBot.id, {
        name: discoverBot.name,
        token: discoverBot.token,
        defaultChatId: chatId,
        enabled: discoverBot.enabled
      })
    )
    setDiscoverBot({ ...discoverBot, defaultChatId: chatId })
    await load()
  }

  return (
    <div>
      <PageHeader
        title="Telegram"
        subtitle={
          tab === 'bot' ? 'Bot tramite chat_id (limitato)' : 'Account utente via MTProto (invio a numero)'
        }
        action={
          tab === 'bot' ? (
            <button
              className="btn-primary"
              onClick={() => {
                setEditing(null)
                setDraft(empty())
                setOpen(true)
              }}
            >
              + Nuovo bot
            </button>
          ) : null
        }
      />
      <div className="border-b border-slate-200 bg-white px-6">
        <div className="flex gap-1">
          {(['bot', 'user'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative -mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                tab === t
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'bot' ? '🤖 Bot' : '👤 Account utente (MTProto)'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'user' && <TelegramUserView />}
      {tab === 'bot' && (
      <div className="space-y-3 p-6">
        <div className="card border-sky-200 bg-sky-50/40 p-4 text-sm text-sky-900">
          <strong>Come ottenere un token:</strong> scrivi a{' '}
          <code className="rounded bg-white px-1">@BotFather</code> su Telegram, comando{' '}
          <code className="rounded bg-white px-1">/newbot</code>. Per ottenere il chat_id, scrivi
          al tuo bot e poi visita{' '}
          <code className="rounded bg-white px-1">
            https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates
          </code>
          .
        </div>

        {bots.length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">
            Nessun bot configurato.
          </div>
        )}
        {bots.map((b) => (
          <div key={b.id} className="card p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold">{b.name}</h3>
                <div className="text-sm text-slate-600">
                  Token: <code>{b.token.slice(0, 10)}…{b.token.slice(-4)}</code>
                </div>
                {b.defaultChatId && (
                  <div className="text-sm text-slate-600">Chat ID predefinito: {b.defaultChatId}</div>
                )}
                {test?.id === b.id && (
                  <div
                    className={`mt-2 rounded p-2 text-xs ${
                      test.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {test.msg}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <button className="btn-secondary" onClick={() => runTest(b.id)}>
                  Test
                </button>
                <button className="btn-secondary" onClick={() => runDiscover(b)}>
                  🔍 Scopri chat
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setEditing(b)
                    setDraft({
                      name: b.name,
                      token: b.token,
                      defaultChatId: b.defaultChatId ?? '',
                      enabled: b.enabled
                    })
                    setOpen(true)
                  }}
                >
                  Modifica
                </button>
                <button className="btn-danger" onClick={() => remove(b.id)}>
                  Elimina
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
      <Modal
        open={!!discoverBot}
        onClose={() => setDiscoverBot(null)}
        title={discoverBot ? `Chat di ${discoverBot.name}` : 'Scopri chat'}
        footer={
          <button className="btn-primary" onClick={() => setDiscoverBot(null)}>
            Chiudi
          </button>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            Mostra le ultime conversazioni che hanno scritto al bot. Limite Telegram: ultimi 100
            messaggi non confermati.{' '}
            <strong>L'utente deve scriverti almeno un messaggio</strong> (es. <code>/start</code>)
            perché il bot lo veda.
          </p>
          {discoverLoading && <div className="text-sm text-slate-500">Carico chat…</div>}
          {discoverError && (
            <div className="rounded bg-red-50 p-3 text-sm text-red-700">{discoverError}</div>
          )}
          {!discoverLoading && discoverChats.length === 0 && !discoverError && (
            <div className="rounded bg-amber-50 p-3 text-sm text-amber-800">
              Nessuna chat trovata. Chiedi a chi vuoi contattare di scrivere{' '}
              <code>/start</code> al bot, poi riprova.
            </div>
          )}
          {discoverChats.map((c) => (
            <div key={c.chatId} className="rounded-md border border-slate-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{chatLabel(c)}</span>
                    <span className="pill bg-slate-100 text-slate-600">{c.type}</span>
                    {discoverBot?.defaultChatId === c.chatId && (
                      <span className="pill bg-brand-100 text-brand-700">predefinito</span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    chat_id: <code className="font-mono">{c.chatId}</code>
                    {c.lastUpdateAt && (
                      <span className="ml-2">
                        · ultimo: {new Date(c.lastUpdateAt).toLocaleString('it-IT')}
                      </span>
                    )}
                  </div>
                  {c.lastMessage && (
                    <div className="mt-1 truncate text-xs italic text-slate-600">
                      "{c.lastMessage}"
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    className="btn-secondary px-2 py-1 text-xs"
                    onClick={() => copyChatId(c.chatId)}
                  >
                    {copiedChat === c.chatId ? '✓ Copiato' : 'Copia ID'}
                  </button>
                  <button
                    className="btn-secondary px-2 py-1 text-xs"
                    disabled={savedContacts.has(c.chatId)}
                    onClick={() => saveAsContact(c)}
                  >
                    {savedContacts.has(c.chatId) ? '✓ Salvato' : 'Salva contatto'}
                  </button>
                  <button
                    className="btn-secondary px-2 py-1 text-xs"
                    disabled={discoverBot?.defaultChatId === c.chatId}
                    onClick={() => setAsDefaultChatId(c.chatId)}
                  >
                    Predefinito
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={open}
        title={editing ? 'Modifica bot' : 'Nuovo bot Telegram'}
        onClose={() => setOpen(false)}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Annulla
            </button>
            <button className="btn-primary" onClick={save}>
              Salva
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <span className="label">Nome</span>
            <input
              className="input mt-1"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div>
            <span className="label">Token bot</span>
            <input
              className="input mt-1 font-mono"
              value={draft.token}
              onChange={(e) => setDraft({ ...draft, token: e.target.value })}
              placeholder="123456789:ABC..."
            />
          </div>
          <div>
            <span className="label">Chat ID predefinito (opzionale)</span>
            <input
              className="input mt-1"
              value={draft.defaultChatId ?? ''}
              onChange={(e) => setDraft({ ...draft, defaultChatId: e.target.value })}
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            />
            Attivo
          </label>
        </div>
      </Modal>
    </div>
  )
}
