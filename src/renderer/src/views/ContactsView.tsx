import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Modal } from '../components/Modal'
import { unwrap } from '../lib/api'
import type { Contact } from '@shared/types'

const empty = (): Omit<Contact, 'id' | 'createdAt'> => ({
  displayName: '',
  emails: [],
  telegramChatId: '',
  whatsappNumber: '',
  notes: ''
})

export function ContactsView(): JSX.Element {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [draft, setDraft] = useState<Omit<Contact, 'id' | 'createdAt'>>(empty())
  const [emailsText, setEmailsText] = useState('')
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{
    added: number
    skipped: number
    total: number
    errors: string[]
    source: string
  } | null>(null)
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return contacts
    return contacts.filter((c) => {
      if (c.displayName.toLowerCase().includes(q)) return true
      if (c.emails.some((e) => e.toLowerCase().includes(q))) return true
      if (c.telegramChatId?.toLowerCase().includes(q)) return true
      if (c.whatsappNumber?.toLowerCase().includes(q)) return true
      if (c.notes?.toLowerCase().includes(q)) return true
      return false
    })
  }, [contacts, query])

  const load = async (): Promise<void> => {
    setContacts(await unwrap(window.api.contacts.list()))
  }
  useEffect(() => {
    void load()
  }, [])

  const save = async (): Promise<void> => {
    const emails = emailsText
      .split(/[,;\n]/)
      .map((e) => e.trim())
      .filter(Boolean)
    const payload = { ...draft, emails }
    if (editing) await unwrap(window.api.contacts.update(editing.id, payload))
    else await unwrap(window.api.contacts.create(payload))
    setOpen(false)
    await load()
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questo contatto?')) return
    await unwrap(window.api.contacts.delete(id))
    await load()
  }

  const importFile = async (): Promise<void> => {
    setImporting(true)
    setImportResult(null)
    try {
      const result = await unwrap(window.api.contacts.importFile())
      if (result) {
        setImportResult(result)
        await load()
      }
    } catch (err) {
      setImportResult({
        added: 0,
        skipped: 0,
        total: 0,
        errors: [(err as Error).message],
        source: ''
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Contatti"
        subtitle={
          query
            ? `${filtered.length} risultati su ${contacts.length} contatti`
            : `${contacts.length} contatti in rubrica`
        }
        action={
          <div className="flex gap-2">
            <button className="btn-secondary" disabled={importing} onClick={importFile}>
              {importing ? 'Importazione…' : '📥 Importa CSV/vCard'}
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                setEditing(null)
                setDraft(empty())
                setEmailsText('')
                setOpen(true)
              }}
            >
              + Nuovo contatto
            </button>
          </div>
        }
      />
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 px-6 py-3 backdrop-blur">
        <div className="relative max-w-md">
          <input
            type="search"
            placeholder="Cerca per nome, email, chat_id, numero, note…"
            className="input pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            🔍
          </span>
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Pulisci"
            >
              ×
            </button>
          )}
        </div>
      </div>
      {importResult && (
        <div className="border-b border-slate-200 bg-emerald-50/60 px-6 py-3 text-sm text-slate-800">
          <div className="flex items-start justify-between gap-2">
            <div>
              <strong>Importazione completata:</strong> {importResult.added} aggiunti,{' '}
              {importResult.skipped} duplicati saltati, {importResult.total} trovati in totale.
              {importResult.errors.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs text-red-700">
                  {importResult.errors.slice(0, 5).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
            <button onClick={() => setImportResult(null)} className="text-slate-400 hover:text-slate-700">
              ×
            </button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 p-6 lg:grid-cols-3">
        {contacts.length === 0 && (
          <div className="col-span-full card p-6 text-center text-sm text-slate-500">
            Nessun contatto in rubrica.
          </div>
        )}
        {contacts.length > 0 && filtered.length === 0 && (
          <div className="col-span-full card p-6 text-center text-sm text-slate-500">
            Nessun contatto corrisponde a "<strong>{query}</strong>".
          </div>
        )}
        {filtered.map((c) => (
          <div key={c.id} className="card flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between">
              <h3 className="text-base font-semibold">{c.displayName}</h3>
            </div>
            {c.emails.length > 0 && (
              <div className="text-xs text-slate-600">
                <div className="label">Email</div>
                {c.emails.map((e, i) => (
                  <div key={i}>{e}</div>
                ))}
              </div>
            )}
            {c.telegramChatId && (
              <div className="text-xs text-slate-600">
                <div className="label">Telegram</div>
                {c.telegramChatId}
              </div>
            )}
            {c.whatsappNumber && (
              <div className="text-xs text-slate-600">
                <div className="label">WhatsApp</div>
                {c.whatsappNumber}
              </div>
            )}
            {c.notes && <p className="text-xs text-slate-500">{c.notes}</p>}
            <div className="mt-auto flex justify-end gap-2 pt-2">
              <button
                className="btn-secondary"
                onClick={() => {
                  setEditing(c)
                  setDraft({
                    displayName: c.displayName,
                    emails: c.emails,
                    telegramChatId: c.telegramChatId ?? '',
                    whatsappNumber: c.whatsappNumber ?? '',
                    notes: c.notes ?? ''
                  })
                  setEmailsText(c.emails.join(', '))
                  setOpen(true)
                }}
              >
                Modifica
              </button>
              <button className="btn-danger" onClick={() => remove(c.id)}>
                Elimina
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        title={editing ? 'Modifica contatto' : 'Nuovo contatto'}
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
              value={draft.displayName}
              onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
            />
          </div>
          <div>
            <span className="label">Email (separa con virgola o invio)</span>
            <textarea
              className="input mt-1 h-20 resize-y"
              value={emailsText}
              onChange={(e) => setEmailsText(e.target.value)}
              placeholder="mario@example.com, mario.work@example.com"
            />
          </div>
          <div>
            <span className="label">Telegram chat_id</span>
            <input
              className="input mt-1"
              value={draft.telegramChatId ?? ''}
              onChange={(e) => setDraft({ ...draft, telegramChatId: e.target.value })}
            />
          </div>
          <div>
            <span className="label">Numero WhatsApp (con prefisso, senza +)</span>
            <input
              className="input mt-1"
              value={draft.whatsappNumber ?? ''}
              onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })}
              placeholder="393331234567"
            />
          </div>
          <div>
            <span className="label">Note</span>
            <textarea
              className="input mt-1 h-20 resize-y"
              value={draft.notes ?? ''}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
