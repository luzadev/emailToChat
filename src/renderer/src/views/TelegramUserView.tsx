import { useEffect, useState } from 'react'
import { Modal } from '../components/Modal'
import { MtProtoLoginModal } from '../components/MtProtoLoginModal'
import { unwrap } from '../lib/api'
import type { TelegramUserAccount } from '@shared/types'

export function TelegramUserView(): JSX.Element {
  const [accounts, setAccounts] = useState<TelegramUserAccount[]>([])
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({ name: '', phone: '' })
  const [loginAccount, setLoginAccount] = useState<TelegramUserAccount | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const load = async (): Promise<void> => {
    setAccounts(await unwrap(window.api.telegramUser.list()))
  }
  useEffect(() => {
    void load()
  }, [])

  const create = async (): Promise<void> => {
    if (!draft.name || !draft.phone) return
    const phone = draft.phone.trim().startsWith('+') ? draft.phone.trim() : `+${draft.phone.replace(/\D/g, '')}`
    const created = await unwrap(
      window.api.telegramUser.create({
        name: draft.name,
        phone,
        status: 'disconnected',
        enabled: true
      })
    )
    setOpen(false)
    setDraft({ name: '', phone: '' })
    await load()
    setLoginAccount(created)
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questo account? La sessione verrà chiusa su Telegram.')) return
    setBusy(id)
    try {
      await unwrap(window.api.telegramUser.delete(id))
      await load()
    } finally {
      setBusy(null)
    }
  }

  const logout = async (id: number): Promise<void> => {
    if (!confirm('Disconnettere questo account?')) return
    setBusy(id)
    try {
      await unwrap(window.api.telegramUser.logout(id))
      await load()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3 p-6">
      <div className="card border-amber-200 bg-amber-50/50 p-4 text-sm text-amber-900">
        <strong>Attenzione</strong>: questa modalità usa il <em>tuo account personale</em>{' '}
        Telegram (non un bot). Puoi scrivere a chiunque conoscendo il numero, ma rischi il{' '}
        <strong>ban dell'account</strong> se ne abusi. Per setup serve configurare{' '}
        <code>api_id/api_hash</code> in <strong>Impostazioni → Telegram MTProto</strong>.
      </div>

      <div className="flex justify-end">
        <button className="btn-primary" onClick={() => setOpen(true)}>
          + Nuovo account utente
        </button>
      </div>

      {accounts.length === 0 && (
        <div className="card p-6 text-center text-sm text-slate-500">
          Nessun account utente configurato.
        </div>
      )}
      {accounts.map((a) => (
        <div key={a.id} className="card p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold">{a.name}</h3>
                <StatusPill status={a.status} />
              </div>
              <div className="text-sm text-slate-600">Numero: {a.phone}</div>
            </div>
            <div className="flex gap-2">
              {a.status === 'authorized' ? (
                <button className="btn-secondary" disabled={busy === a.id} onClick={() => logout(a.id)}>
                  Disconnetti
                </button>
              ) : (
                <button className="btn-primary" onClick={() => setLoginAccount(a)}>
                  Login
                </button>
              )}
              <button className="btn-danger" disabled={busy === a.id} onClick={() => remove(a.id)}>
                Elimina
              </button>
            </div>
          </div>
        </div>
      ))}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nuovo account Telegram (MTProto)"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Annulla
            </button>
            <button
              className="btn-primary"
              disabled={!draft.name || !draft.phone}
              onClick={create}
            >
              Crea e avvia login
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <span className="label">Nome (etichetta locale)</span>
            <input
              className="input mt-1"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Es. Mio account personale"
            />
          </div>
          <div>
            <span className="label">Numero di telefono (formato internazionale)</span>
            <input
              className="input mt-1"
              value={draft.phone}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              placeholder="+393331234567"
            />
            <p className="mt-1 text-xs text-slate-500">
              Riceverai un codice di verifica nell'app Telegram (o via SMS) per autenticarti.
            </p>
          </div>
        </div>
      </Modal>

      {loginAccount && (
        <MtProtoLoginModal
          account={loginAccount}
          onClose={() => setLoginAccount(null)}
          onDone={() => void load()}
        />
      )}
    </div>
  )
}

function StatusPill({ status }: { status: TelegramUserAccount['status'] }): JSX.Element {
  const styles: Record<TelegramUserAccount['status'], string> = {
    disconnected: 'bg-slate-100 text-slate-700',
    pending_code: 'bg-amber-100 text-amber-700',
    pending_2fa: 'bg-amber-100 text-amber-700',
    authorized: 'bg-emerald-100 text-emerald-700',
    error: 'bg-red-100 text-red-700'
  }
  return <span className={`pill ${styles[status]}`}>{status}</span>
}
