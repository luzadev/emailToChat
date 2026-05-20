import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { PageHeader } from '../components/PageHeader'
import { Modal } from '../components/Modal'
import { unwrap } from '../lib/api'
import type { WhatsappSession } from '@shared/types'

const empty = (): Omit<WhatsappSession, 'id' | 'createdAt'> => ({
  name: '',
  status: 'disconnected',
  enabled: true,
  defaultRecipient: ''
})

export function WhatsappView(): JSX.Element {
  const [sessions, setSessions] = useState<WhatsappSession[]>([])
  const [qrs, setQrs] = useState<Record<number, string>>({})
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<WhatsappSession | null>(null)
  const [draft, setDraft] = useState<Omit<WhatsappSession, 'id' | 'createdAt'>>(empty())
  const [busy, setBusy] = useState<number | null>(null)

  const load = async (): Promise<void> => {
    setSessions(await unwrap(window.api.whatsapp.list()))
  }
  useEffect(() => {
    void load()
    const offQr = window.api.on.whatsappQr(({ sessionId, qr }) => {
      setQrs((prev) => ({ ...prev, [sessionId]: qr }))
    })
    const offStatus = window.api.on.whatsappStatus(({ sessionId, status, phone }) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, status, phone: phone ?? s.phone } : s))
      )
      if (status === 'ready') {
        setQrs((prev) => {
          const next = { ...prev }
          delete next[sessionId]
          return next
        })
      }
    })
    return () => {
      offQr()
      offStatus()
    }
  }, [])

  const save = async (): Promise<void> => {
    if (editing) await unwrap(window.api.whatsapp.update(editing.id, draft))
    else await unwrap(window.api.whatsapp.create(draft))
    setOpen(false)
    await load()
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questa sessione? La sessione di autenticazione verrà rimossa.')) return
    await unwrap(window.api.whatsapp.delete(id))
    await load()
  }

  const start = async (id: number): Promise<void> => {
    setBusy(id)
    try {
      await unwrap(window.api.whatsapp.start(id))
    } catch (err) {
      alert((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const stop = async (id: number): Promise<void> => {
    setBusy(id)
    try {
      await unwrap(window.api.whatsapp.stop(id))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Sessioni WhatsApp"
        subtitle="Autenticazione via QR-code con whatsapp-web.js"
        action={
          <button
            className="btn-primary"
            onClick={() => {
              setEditing(null)
              setDraft(empty())
              setOpen(true)
            }}
          >
            + Nuova sessione
          </button>
        }
      />
      <div className="space-y-3 p-6">
        <div className="card border-emerald-200 bg-emerald-50/40 p-4 text-sm text-emerald-900">
          <strong>Come funziona:</strong> crea una sessione, clicca <em>Avvia</em>, scansiona il QR
          code con WhatsApp dal tuo telefono (Impostazioni → Dispositivi collegati). La sessione
          rimane salvata localmente — al riavvio dell'app si riconnette automaticamente.
        </div>

        {sessions.length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">
            Nessuna sessione configurata.
          </div>
        )}
        {sessions.map((s) => (
          <div key={s.id} className="card p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">{s.name}</h3>
                  <StatusPill status={s.status} />
                  {s.phone && <span className="text-sm text-slate-600">+{s.phone}</span>}
                </div>
                {s.defaultRecipient && (
                  <div className="text-sm text-slate-600">
                    Destinatario predefinito: {s.defaultRecipient}
                  </div>
                )}
                {qrs[s.id] && (
                  <div className="mt-3 rounded-md bg-white p-3">
                    <div className="label">Scansiona QR con WhatsApp</div>
                    <QrCodeDisplay text={qrs[s.id]} />
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {s.status === 'ready' || s.status === 'pending_qr' ? (
                  <button className="btn-secondary" disabled={busy === s.id} onClick={() => stop(s.id)}>
                    Ferma
                  </button>
                ) : (
                  <button className="btn-primary" disabled={busy === s.id} onClick={() => start(s.id)}>
                    {busy === s.id ? 'Avvio…' : 'Avvia'}
                  </button>
                )}
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setEditing(s)
                    setDraft({
                      name: s.name,
                      status: s.status,
                      enabled: s.enabled,
                      phone: s.phone,
                      defaultRecipient: s.defaultRecipient ?? ''
                    })
                    setOpen(true)
                  }}
                >
                  Modifica
                </button>
                <button className="btn-danger" onClick={() => remove(s.id)}>
                  Elimina
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        title={editing ? 'Modifica sessione' : 'Nuova sessione WhatsApp'}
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
            <span className="label">Nome sessione</span>
            <input
              className="input mt-1"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div>
            <span className="label">Destinatario predefinito (opzionale)</span>
            <input
              className="input mt-1"
              placeholder="es. 393331234567"
              value={draft.defaultRecipient ?? ''}
              onChange={(e) => setDraft({ ...draft, defaultRecipient: e.target.value })}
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

function StatusPill({ status }: { status: WhatsappSession['status'] }): JSX.Element {
  const styles: Record<WhatsappSession['status'], string> = {
    disconnected: 'bg-slate-100 text-slate-700',
    pending_qr: 'bg-amber-100 text-amber-700',
    ready: 'bg-emerald-100 text-emerald-700',
    auth_failure: 'bg-red-100 text-red-700'
  }
  return <span className={`pill ${styles[status]}`}>{status}</span>
}

function QrCodeDisplay({ text }: { text: string }): JSX.Element {
  const [dataUrl, setDataUrl] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(text, {
      width: 256,
      margin: 2,
      errorCorrectionLevel: 'M'
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message)
      })
    return () => {
      cancelled = true
    }
  }, [text])

  return (
    <div className="space-y-2">
      {error && <div className="text-xs text-red-600">Errore generazione QR: {error}</div>}
      {dataUrl ? (
        <img alt="QR WhatsApp" src={dataUrl} width={256} height={256} className="rounded border border-slate-200" />
      ) : (
        !error && <div className="text-xs text-slate-500">Generazione QR…</div>
      )}
      <details className="text-xs text-slate-500">
        <summary className="cursor-pointer">Mostra stringa raw (fallback)</summary>
        <textarea readOnly value={text} className="input mt-1 h-16 font-mono text-xs" />
      </details>
    </div>
  )
}
