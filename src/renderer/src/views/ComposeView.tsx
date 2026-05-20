import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ContactPicker } from '../components/ContactPicker'
import { unwrap } from '../lib/api'
import type {
  ChannelType,
  EmailAccount,
  TelegramBot,
  TelegramUserAccount,
  WhatsappSession,
  Contact
} from '@shared/types'

export function ComposeView(): JSX.Element {
  const [channel, setChannel] = useState<ChannelType>('smtp')
  const [emailAccounts, setEmailAccounts] = useState<EmailAccount[]>([])
  const [bots, setBots] = useState<TelegramBot[]>([])
  const [users, setUsers] = useState<TelegramUserAccount[]>([])
  const [sessions, setSessions] = useState<WhatsappSession[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [accountId, setAccountId] = useState<number | undefined>()
  const [to, setTo] = useState('')
  const [cc, setCc] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null)

  useEffect(() => {
    void Promise.all([
      unwrap(window.api.accounts.list()),
      unwrap(window.api.telegram.list()),
      unwrap(window.api.telegramUser.list()),
      unwrap(window.api.whatsapp.list()),
      unwrap(window.api.contacts.list())
    ]).then(([a, b, u, s, c]) => {
      setEmailAccounts(a)
      setBots(b)
      setUsers(u)
      setSessions(s)
      setContacts(c)
    })
  }, [])

  useEffect(() => {
    if (channel === 'smtp' && emailAccounts[0]) setAccountId(emailAccounts[0].id)
    else if (channel === 'telegram' && bots[0]) setAccountId(bots[0].id)
    else if (channel === 'telegram_user' && users[0]) setAccountId(users[0].id)
    else if (channel === 'whatsapp' && sessions[0]) setAccountId(sessions[0].id)
  }, [channel, emailAccounts, bots, users, sessions])

  const onSend = async (): Promise<void> => {
    setSending(true)
    setResult(null)
    try {
      const msg = await unwrap(
        window.api.messages.send({
          channel,
          accountId,
          to,
          cc: channel === 'smtp' ? cc : undefined,
          subject: channel === 'smtp' ? subject : undefined,
          body
        })
      )
      setResult({ ok: true, msg: `Inviato! ID #${msg.id}` })
      setTo('')
      setCc('')
      setSubject('')
      setBody('')
    } catch (err) {
      setResult({ ok: false, msg: (err as Error).message })
    } finally {
      setSending(false)
    }
  }

  return (
    <div>
      <PageHeader title="Componi messaggio" subtitle="Invia su SMTP, Telegram o WhatsApp" />
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <div>
          <span className="label">Canale</span>
          <div className="mt-2 flex flex-wrap gap-2">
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

        <div>
          <span className="label">
            {channel === 'smtp'
              ? 'Account email'
              : channel === 'telegram'
                ? 'Bot Telegram'
                : channel === 'telegram_user'
                  ? 'Account utente Telegram'
                  : 'Sessione WhatsApp'}
          </span>
          <select
            className="input mt-1"
            value={accountId ?? ''}
            onChange={(e) => setAccountId(Number(e.target.value) || undefined)}
          >
            <option value="">— seleziona —</option>
            {channel === 'smtp' &&
              emailAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.smtp.fromAddress})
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
                      ? '+393331234567 oppure @username'
                      : 'es. 393331234567'
              }
            />
          </div>
          {channel === 'whatsapp' && (
            <p className="mt-1 text-xs text-slate-500">
              Il numero deve includere il prefisso internazionale (es. <code>39</code> per
              l'Italia) e niente <code>+</code>: <code>393331234567</code>. Senza prefisso, WhatsApp
              risponde "No LID for user".
            </p>
          )}
          {channel === 'telegram_user' && (
            <p className="mt-1 text-xs text-slate-500">
              Usa il formato internazionale con <code>+</code> (es. <code>+393331234567</code>) o
              un username Telegram (es. <code>@mario</code>). Funziona solo per persone che
              risultano registrate su Telegram.
            </p>
          )}
        </div>

        {channel === 'smtp' && (
          <>
            <div>
              <span className="label">CC</span>
              <input className="input mt-1" value={cc} onChange={(e) => setCc(e.target.value)} />
            </div>
            <div>
              <span className="label">Oggetto</span>
              <input
                className="input mt-1"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
          </>
        )}

        <div>
          <span className="label">{channel === 'smtp' ? 'Corpo' : 'Messaggio'}</span>
          <textarea
            className="input mt-1 h-48 resize-y"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </div>

        {result && (
          <div
            className={`rounded-md p-3 text-sm ${
              result.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {result.msg}
          </div>
        )}

        <div className="flex justify-end">
          <button className="btn-primary" onClick={onSend} disabled={sending || !to || !body}>
            {sending ? 'Invio…' : 'Invia'}
          </button>
        </div>
      </div>
    </div>
  )
}

function channelLabel(c: ChannelType): string {
  switch (c) {
    case 'smtp':
      return 'EMAIL'
    case 'telegram':
      return 'TELEGRAM (BOT)'
    case 'telegram_user':
      return 'TELEGRAM (ACCOUNT)'
    case 'whatsapp':
      return 'WHATSAPP'
  }
}
