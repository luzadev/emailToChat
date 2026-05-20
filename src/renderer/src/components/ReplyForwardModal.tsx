import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { ContactPicker } from './ContactPicker'
import { unwrap } from '../lib/api'
import type {
  ChannelType,
  EmailAccount,
  TelegramBot,
  TelegramUserAccount,
  WhatsappSession,
  Contact,
  Message
} from '@shared/types'

interface Props {
  mode: 'reply' | 'forward'
  message: Message
  onClose: () => void
  onSent: () => void
}

function extractEmail(addr: string | undefined): string {
  if (!addr) return ''
  const m = addr.match(/<([^>]+)>/)
  return (m ? m[1] : addr.split(',')[0]).trim()
}

function buildSubject(mode: 'reply' | 'forward', subject?: string): string {
  const original = subject?.trim() ?? ''
  const prefix = mode === 'reply' ? 'Re:' : 'Fwd:'
  if (!original) return prefix + ' (senza oggetto)'
  if (original.toLowerCase().startsWith(prefix.toLowerCase())) return original
  return `${prefix} ${original}`
}

function formatDate(d?: string): string {
  if (!d) return ''
  try {
    return new Date(d).toLocaleString('it-IT')
  } catch {
    return d
  }
}

function buildQuote(message: Message): string {
  const lines: string[] = ['', '', `Il ${formatDate(message.receivedAt)}, ${message.fromAddr ?? ''} ha scritto:`]
  const body = message.bodyText ?? ''
  for (const line of body.split('\n')) lines.push(`> ${line}`)
  return lines.join('\n')
}

function buildForwardBody(message: Message, channel: ChannelType): string {
  const body = message.bodyText ?? ''
  if (channel === 'smtp') {
    return [
      '',
      '---------- Messaggio inoltrato ----------',
      `Da: ${message.fromAddr ?? ''}`,
      `Data: ${formatDate(message.receivedAt)}`,
      `Oggetto: ${message.subject ?? ''}`,
      `A: ${message.toAddr ?? ''}`,
      '',
      body
    ].join('\n')
  }
  return [
    `📨 Inoltro da: ${message.fromAddr ?? '?'}`,
    message.subject ? `Oggetto: ${message.subject}` : '',
    formatDate(message.receivedAt),
    '',
    body
  ]
    .filter(Boolean)
    .join('\n')
}

export function ReplyForwardModal({ mode, message, onClose, onSent }: Props): JSX.Element {
  const [channel, setChannel] = useState<ChannelType>('smtp')
  const [accounts, setAccounts] = useState<EmailAccount[]>([])
  const [bots, setBots] = useState<TelegramBot[]>([])
  const [users, setUsers] = useState<TelegramUserAccount[]>([])
  const [sessions, setSessions] = useState<WhatsappSession[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [accountId, setAccountId] = useState<number | undefined>()
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState(buildSubject(mode, message.subject))
  const [body, setBody] = useState('')
  const [includeOriginal, setIncludeOriginal] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)

  // Initial data load
  useEffect(() => {
    void Promise.all([
      unwrap(window.api.accounts.list()),
      unwrap(window.api.telegram.list()),
      unwrap(window.api.telegramUser.list()),
      unwrap(window.api.whatsapp.list()),
      unwrap(window.api.contacts.list())
    ]).then(([a, b, u, s, c]) => {
      setAccounts(a)
      setBots(b)
      setUsers(u)
      setSessions(s)
      setContacts(c)
    })
  }, [])

  // Whenever channel changes (or initial data arrives), reset account + recipient + suggested body
  useEffect(() => {
    if (channel === 'smtp') {
      setAccountId(message.accountId ?? accounts[0]?.id)
      setTo(mode === 'reply' ? extractEmail(message.fromAddr) : '')
    } else if (channel === 'telegram') {
      setAccountId(bots[0]?.id)
      setTo(mode === 'reply' ? (bots[0]?.defaultChatId ?? '') : '')
    } else if (channel === 'telegram_user') {
      setAccountId(users[0]?.id)
      setTo('')
    } else if (channel === 'whatsapp') {
      setAccountId(sessions[0]?.id)
      setTo(mode === 'reply' ? (sessions[0]?.defaultRecipient ?? '') : '')
    }
    // For forward, prefill body with forwarded content per channel
    if (mode === 'forward') setBody(buildForwardBody(message, channel))
    else setBody('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, accounts.length, bots.length, users.length, sessions.length])

  const useAiDraft = async (): Promise<void> => {
    try {
      const text = await unwrap(window.api.ai.suggestReply(message.id))
      setBody(text)
    } catch (err) {
      setError(`AI: ${(err as Error).message}`)
    }
  }

  const buildFinalBody = (): string => {
    if (mode === 'reply' && channel === 'smtp' && includeOriginal) {
      return body + buildQuote(message)
    }
    return body
  }

  const submit = async (): Promise<void> => {
    setSending(true)
    setError(null)
    try {
      await unwrap(
        window.api.messages.send({
          channel,
          accountId,
          to,
          subject: channel === 'smtp' ? subject : undefined,
          body: buildFinalBody()
        })
      )
      setResult('Inviato ✓')
      onSent()
      setTimeout(() => onClose(), 700)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  const accountLabel = (): string => {
    switch (channel) {
      case 'smtp':
        return 'Account email'
      case 'telegram':
        return 'Bot Telegram'
      case 'telegram_user':
        return 'Account utente Telegram'
      case 'whatsapp':
        return 'Sessione WhatsApp'
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'reply' ? 'Rispondi' : 'Inoltra'}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Annulla
          </button>
          <button
            className="btn-primary"
            onClick={submit}
            disabled={sending || !to || !buildFinalBody().trim()}
          >
            {sending ? 'Invio…' : result ?? 'Invia'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <span className="label">Canale</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {(['smtp', 'telegram', 'telegram_user', 'whatsapp'] as ChannelType[]).map((c) => (
              <button
                key={c}
                onClick={() => setChannel(c)}
                className={`btn ${channel === c ? 'btn-primary' : 'btn-secondary'}`}
              >
                {channelLabel(c)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="label">{accountLabel()}</span>
            <select
              className="input mt-1"
              value={accountId ?? ''}
              onChange={(e) => setAccountId(Number(e.target.value) || undefined)}
            >
              <option value="">— seleziona —</option>
              {channel === 'smtp' &&
                accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              {channel === 'telegram' &&
                bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              {channel === 'telegram_user' &&
                users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.status})
                  </option>
                ))}
              {channel === 'whatsapp' &&
                sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <span className="label">
              {channel === 'smtp'
                ? 'A (email)'
                : channel === 'telegram'
                  ? 'Chat ID'
                  : channel === 'telegram_user'
                    ? 'Numero (+39…) o @username'
                    : 'Numero WhatsApp (con prefisso paese, senza +)'}
            </span>
            <div className="mt-1">
              <ContactPicker
                channel={channel}
                contacts={contacts}
                value={to}
                onChange={setTo}
                placeholder={
                  channel === 'smtp'
                    ? 'Cerca un contatto o digita un\'email…'
                    : channel === 'telegram'
                      ? 'Cerca un contatto o digita un chat_id…'
                      : channel === 'telegram_user'
                        ? '+393331234567 o @username'
                        : 'es. 393331234567'
                }
              />
            </div>
            {channel === 'whatsapp' && (
              <p className="mt-1 text-xs text-slate-500">
                Es. <code>393331234567</code> (39 = Italia). Senza prefisso paese WhatsApp
                risponde "No LID for user".
              </p>
            )}
          </div>
        </div>

        {channel === 'smtp' && (
          <div>
            <span className="label">Oggetto</span>
            <input className="input mt-1" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
        )}

        <div>
          <div className="flex items-center justify-between">
            <span className="label">{channel === 'smtp' ? 'Corpo' : 'Messaggio'}</span>
            {mode === 'reply' && (
              <button type="button" className="text-xs text-brand-600 hover:underline" onClick={useAiDraft}>
                ★ Usa bozza AI
              </button>
            )}
          </div>
          <textarea
            className="input mt-1 h-48 resize-y"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={mode === 'reply' ? 'Scrivi la tua risposta…' : ''}
          />
        </div>

        {mode === 'reply' && channel === 'smtp' && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeOriginal}
              onChange={(e) => setIncludeOriginal(e.target.checked)}
            />
            Includi messaggio originale in quote
          </label>
        )}

        <div className="rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
          <strong>{mode === 'reply' ? 'In risposta a:' : 'Messaggio originale:'}</strong>{' '}
          {message.fromAddr ?? '?'} — <em>{message.subject ?? '(senza oggetto)'}</em>
        </div>

        {error && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}
        {result && (
          <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">{result}</div>
        )}
      </div>
    </Modal>
  )
}

function channelLabel(c: ChannelType): string {
  switch (c) {
    case 'smtp':
      return 'EMAIL'
    case 'telegram':
      return 'TG (BOT)'
    case 'telegram_user':
      return 'TG (ACCOUNT)'
    case 'whatsapp':
      return 'WHATSAPP'
  }
}
