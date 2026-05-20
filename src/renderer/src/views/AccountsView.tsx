import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Modal } from '../components/Modal'
import { unwrap } from '../lib/api'
import type { EmailAccount } from '@shared/types'

const empty = (): Omit<EmailAccount, 'id' | 'createdAt'> => ({
  name: '',
  authType: 'password',
  imap: { host: '', port: 993, secure: true, user: '', pass: '' },
  smtp: { host: '', port: 465, secure: true, user: '', pass: '', fromName: '', fromAddress: '' },
  enabled: true,
  pollInterval: 60
})

const gmailPreset = (): Omit<EmailAccount, 'id' | 'createdAt'> => ({
  name: 'Gmail',
  authType: 'password',
  imap: { host: 'imap.gmail.com', port: 993, secure: true, user: '', pass: '' },
  smtp: {
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    user: '',
    pass: '',
    fromName: '',
    fromAddress: ''
  },
  enabled: true,
  pollInterval: 60
})

export function AccountsView(): JSX.Element {
  const [accounts, setAccounts] = useState<EmailAccount[]>([])
  const [editing, setEditing] = useState<EmailAccount | null>(null)
  const [draft, setDraft] = useState<Omit<EmailAccount, 'id' | 'createdAt'>>(empty())
  const [open, setOpen] = useState(false)
  const [presetMode, setPresetMode] = useState<'none' | 'gmail'>('none')
  const [testing, setTesting] = useState<number | null>(null)
  const [testResult, setTestResult] = useState<{ id: number; ok: boolean; msg: string } | null>(null)
  const [connectingGmail, setConnectingGmail] = useState(false)
  const [gmailError, setGmailError] = useState<string | null>(null)

  const load = async (): Promise<void> => {
    setAccounts(await unwrap(window.api.accounts.list()))
  }
  useEffect(() => {
    void load()
  }, [])

  const openNew = (): void => {
    setEditing(null)
    setDraft(empty())
    setPresetMode('none')
    setOpen(true)
  }
  const openGmailPreset = (): void => {
    setEditing(null)
    setDraft(gmailPreset())
    setPresetMode('gmail')
    setOpen(true)
  }
  const openEdit = (a: EmailAccount): void => {
    setEditing(a)
    setDraft({
      name: a.name,
      authType: a.authType ?? 'password',
      imap: { ...a.imap },
      smtp: { ...a.smtp },
      oauth: a.oauth,
      enabled: a.enabled,
      pollInterval: a.pollInterval
    })
    setPresetMode('none')
    setOpen(true)
  }

  const connectGmail = async (): Promise<void> => {
    setConnectingGmail(true)
    setGmailError(null)
    try {
      await unwrap(window.api.gmail.connect())
      await load()
    } catch (err) {
      setGmailError((err as Error).message)
    } finally {
      setConnectingGmail(false)
    }
  }

  const save = async (): Promise<void> => {
    if (editing) await unwrap(window.api.accounts.update(editing.id, draft))
    else await unwrap(window.api.accounts.create(draft))
    setOpen(false)
    await load()
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questo account?')) return
    await unwrap(window.api.accounts.delete(id))
    await load()
  }

  const test = async (id: number): Promise<void> => {
    setTesting(id)
    setTestResult(null)
    try {
      await unwrap(window.api.accounts.test(id))
      setTestResult({ id, ok: true, msg: 'IMAP e SMTP connessi correttamente' })
    } catch (err) {
      setTestResult({ id, ok: false, msg: (err as Error).message })
    } finally {
      setTesting(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Account Email"
        subtitle="Configura caselle IMAP/SMTP"
        action={
          <div className="flex gap-2">
            <button
              className="btn-secondary"
              onClick={openGmailPreset}
              title="Compila i campi per Gmail, usa una App Password"
            >
              + Gmail (App Password)
            </button>
            <button
              className="btn-secondary"
              disabled={connectingGmail}
              onClick={connectGmail}
              title="Login OAuth Google (richiede Client ID in Impostazioni)"
            >
              {connectingGmail ? 'Connessione…' : 'G  Collega Gmail (OAuth)'}
            </button>
            <button className="btn-primary" onClick={openNew}>
              + Altro
            </button>
          </div>
        }
      />
      <div className="space-y-3 p-6">
        {gmailError && (
          <div className="card border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <strong>Errore Gmail:</strong> {gmailError}
            {gmailError.includes('non configurati') && (
              <span> Vai in <strong>Impostazioni</strong> per inserire Client ID/Secret.</span>
            )}
          </div>
        )}
        {accounts.length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">
            Nessun account configurato. Aggiungine uno o usa <em>Collega Gmail</em>.
          </div>
        )}
        {accounts.map((a) => (
          <div key={a.id} className="card p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900">{a.name}</h3>
                  {a.authType === 'oauth_google' && (
                    <span className="pill bg-blue-100 text-blue-700">OAuth Google</span>
                  )}
                  {a.enabled ? (
                    <span className="pill bg-emerald-100 text-emerald-700">attivo</span>
                  ) : (
                    <span className="pill bg-slate-100 text-slate-600">disattivato</span>
                  )}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-slate-600">
                  <div>
                    IMAP: {a.imap.host}:{a.imap.port} ({a.imap.user})
                  </div>
                  <div>
                    SMTP: {a.smtp.host}:{a.smtp.port} ({a.smtp.fromAddress})
                  </div>
                  <div>Poll: ogni {a.pollInterval}s</div>
                </div>
                {testResult?.id === a.id && (
                  <div
                    className={`mt-2 rounded p-2 text-xs ${
                      testResult.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {testResult.msg}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <button className="btn-secondary" disabled={testing === a.id} onClick={() => test(a.id)}>
                  {testing === a.id ? 'Test…' : 'Test'}
                </button>
                <button className="btn-secondary" onClick={() => openEdit(a)}>
                  Modifica
                </button>
                <button className="btn-danger" onClick={() => remove(a.id)}>
                  Elimina
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={
          editing
            ? `Modifica: ${editing.name}`
            : presetMode === 'gmail'
              ? 'Nuovo account Gmail (App Password)'
              : 'Nuovo account email'
        }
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
        {presetMode === 'gmail' && !editing && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50/60 p-4 text-sm text-slate-800">
            <div className="font-semibold text-red-700">
              Come ottenere una App Password per Gmail
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Abilita la verifica in 2 passaggi su{' '}
                <a
                  href="https://myaccount.google.com/security"
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand-600 underline"
                >
                  myaccount.google.com/security
                </a>{' '}
                (se non è già attiva).
              </li>
              <li>
                Vai su{' '}
                <a
                  href="https://myaccount.google.com/apppasswords"
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand-600 underline"
                >
                  myaccount.google.com/apppasswords
                </a>
                .
              </li>
              <li>
                Crea una nuova App Password (nome es. "EmailToChat") → Google mostra una stringa di
                16 caratteri.
              </li>
              <li>
                Inserisci la tua email Gmail nei campi <strong>User</strong> e{' '}
                <strong>Indirizzo From</strong>, e incolla la App Password (senza spazi) nei
                campi <strong>Password</strong> di IMAP e SMTP.
              </li>
            </ol>
            <p className="mt-2 text-xs text-slate-600">
              Host, porte e SSL sono già pre-compilati per Gmail.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nome" full>
            <input
              className="input"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field label="Indirizzo From">
            <input
              className="input"
              value={draft.smtp.fromAddress}
              onChange={(e) =>
                setDraft({ ...draft, smtp: { ...draft.smtp, fromAddress: e.target.value } })
              }
            />
          </Field>
          <Field label="From Name (opzionale)">
            <input
              className="input"
              value={draft.smtp.fromName ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, smtp: { ...draft.smtp, fromName: e.target.value } })
              }
            />
          </Field>

          <h3 className="col-span-2 mt-2 border-b border-slate-200 pb-1 text-xs font-bold uppercase text-slate-500">
            IMAP (ricezione)
          </h3>
          <Field label="Host">
            <input
              className="input"
              value={draft.imap.host}
              onChange={(e) => setDraft({ ...draft, imap: { ...draft.imap, host: e.target.value } })}
            />
          </Field>
          <Field label="Porta">
            <input
              type="number"
              className="input"
              value={draft.imap.port}
              onChange={(e) =>
                setDraft({ ...draft, imap: { ...draft.imap, port: Number(e.target.value) } })
              }
            />
          </Field>
          <Field label="User">
            <input
              className="input"
              value={draft.imap.user}
              onChange={(e) => setDraft({ ...draft, imap: { ...draft.imap, user: e.target.value } })}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              className="input"
              value={draft.imap.pass}
              onChange={(e) => setDraft({ ...draft, imap: { ...draft.imap, pass: e.target.value } })}
            />
          </Field>
          <Field label="SSL/TLS">
            <label className="mt-1 inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.imap.secure}
                onChange={(e) => setDraft({ ...draft, imap: { ...draft.imap, secure: e.target.checked } })}
              />
              Usa connessione sicura
            </label>
          </Field>
          <Field label="Poll interval (s)">
            <input
              type="number"
              min={15}
              className="input"
              value={draft.pollInterval}
              onChange={(e) => setDraft({ ...draft, pollInterval: Number(e.target.value) })}
            />
          </Field>

          <h3 className="col-span-2 mt-2 border-b border-slate-200 pb-1 text-xs font-bold uppercase text-slate-500">
            SMTP (invio)
          </h3>
          <Field label="Host">
            <input
              className="input"
              value={draft.smtp.host}
              onChange={(e) => setDraft({ ...draft, smtp: { ...draft.smtp, host: e.target.value } })}
            />
          </Field>
          <Field label="Porta">
            <input
              type="number"
              className="input"
              value={draft.smtp.port}
              onChange={(e) =>
                setDraft({ ...draft, smtp: { ...draft.smtp, port: Number(e.target.value) } })
              }
            />
          </Field>
          <Field label="User">
            <input
              className="input"
              value={draft.smtp.user}
              onChange={(e) => setDraft({ ...draft, smtp: { ...draft.smtp, user: e.target.value } })}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              className="input"
              value={draft.smtp.pass}
              onChange={(e) => setDraft({ ...draft, smtp: { ...draft.smtp, pass: e.target.value } })}
            />
          </Field>
          <Field label="SSL/TLS">
            <label className="mt-1 inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.smtp.secure}
                onChange={(e) => setDraft({ ...draft, smtp: { ...draft.smtp, secure: e.target.checked } })}
              />
              Usa connessione sicura
            </label>
          </Field>
          <Field label="Attivo" full>
            <label className="mt-1 inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              />
              Avvia polling IMAP automaticamente
            </label>
          </Field>
        </div>
      </Modal>
    </div>
  )
}

function Field({
  label,
  full,
  children
}: {
  label: string
  full?: boolean
  children: React.ReactNode
}): JSX.Element {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <span className="label">{label}</span>
      <div className="mt-1">{children}</div>
    </div>
  )
}
