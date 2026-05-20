import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Modal } from '../components/Modal'
import { unwrap } from '../lib/api'
import type {
  ChannelType,
  ForwardingRule,
  TelegramBot,
  TelegramUserAccount,
  WhatsappSession
} from '@shared/types'

const empty = (): Omit<ForwardingRule, 'id' | 'createdAt'> => ({
  name: '',
  enabled: true,
  priority: 100,
  targetChannel: 'telegram',
  targetIdentifier: '',
  includeBody: true,
  includeAttachments: false
})

export function RulesView(): JSX.Element {
  const [rules, setRules] = useState<ForwardingRule[]>([])
  const [bots, setBots] = useState<TelegramBot[]>([])
  const [users, setUsers] = useState<TelegramUserAccount[]>([])
  const [sessions, setSessions] = useState<WhatsappSession[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ForwardingRule | null>(null)
  const [draft, setDraft] = useState<Omit<ForwardingRule, 'id' | 'createdAt'>>(empty())

  const load = async (): Promise<void> => {
    const [r, b, u, s] = await Promise.all([
      unwrap(window.api.rules.list()),
      unwrap(window.api.telegram.list()),
      unwrap(window.api.telegramUser.list()),
      unwrap(window.api.whatsapp.list())
    ])
    setRules(r)
    setBots(b)
    setUsers(u)
    setSessions(s)
  }
  useEffect(() => {
    void load()
  }, [])

  const save = async (): Promise<void> => {
    if (editing) await unwrap(window.api.rules.update(editing.id, draft))
    else await unwrap(window.api.rules.create(draft))
    setOpen(false)
    await load()
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questa regola?')) return
    await unwrap(window.api.rules.delete(id))
    await load()
  }

  return (
    <div>
      <PageHeader
        title="Regole di inoltro"
        subtitle="Email IMAP in entrata → Telegram / WhatsApp"
        action={
          <button
            className="btn-primary"
            onClick={() => {
              setEditing(null)
              setDraft(empty())
              setOpen(true)
            }}
          >
            + Nuova regola
          </button>
        }
      />
      <div className="space-y-3 p-6">
        <div className="card bg-slate-50 p-4 text-sm text-slate-700">
          Le regole sono valutate per ogni email in entrata in ordine di <em>priorità</em>
          (più basso = prima). Tutti i match con <em>AND</em> tra i campi compilati. Lascia un campo
          vuoto per ignorarlo.
        </div>

        {rules.length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">
            Nessuna regola configurata.
          </div>
        )}
        {rules.map((r) => (
          <div key={r.id} className="card p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">{r.name}</h3>
                  <span className="pill bg-slate-100 text-slate-700">prio {r.priority}</span>
                  {!r.enabled && <span className="pill bg-slate-200 text-slate-600">disattiva</span>}
                </div>
                <div className="mt-1 text-sm text-slate-600">
                  Quando: {describeFilters(r) || '(qualsiasi email)'}
                </div>
                <div className="text-sm text-slate-600">
                  Inoltra a: <strong>{r.targetChannel}</strong> · {r.targetIdentifier}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setEditing(r)
                    setDraft({ ...r })
                    setOpen(true)
                  }}
                >
                  Modifica
                </button>
                <button className="btn-danger" onClick={() => remove(r.id)}>
                  Elimina
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        title={editing ? 'Modifica regola' : 'Nuova regola di inoltro'}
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
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <span className="label">Nome</span>
            <input
              className="input mt-1"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div>
            <span className="label">Priorità (basso = prima)</span>
            <input
              type="number"
              className="input mt-1"
              value={draft.priority}
              onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })}
            />
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              />
              Attiva
            </label>
          </div>

          <h3 className="col-span-2 mt-2 border-b border-slate-200 pb-1 text-xs font-bold uppercase text-slate-500">
            Filtri (lasciare vuoto = ignora)
          </h3>
          <div>
            <span className="label">From contiene</span>
            <input
              className="input mt-1"
              value={draft.matchFromContains ?? ''}
              onChange={(e) => setDraft({ ...draft, matchFromContains: e.target.value || undefined })}
            />
          </div>
          <div>
            <span className="label">To contiene</span>
            <input
              className="input mt-1"
              value={draft.matchToContains ?? ''}
              onChange={(e) => setDraft({ ...draft, matchToContains: e.target.value || undefined })}
            />
          </div>
          <div>
            <span className="label">Oggetto contiene</span>
            <input
              className="input mt-1"
              value={draft.matchSubjectContains ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, matchSubjectContains: e.target.value || undefined })
              }
            />
          </div>
          <div>
            <span className="label">Corpo contiene</span>
            <input
              className="input mt-1"
              value={draft.matchBodyContains ?? ''}
              onChange={(e) => setDraft({ ...draft, matchBodyContains: e.target.value || undefined })}
            />
          </div>
          <div>
            <span className="label">Categoria AI</span>
            <input
              className="input mt-1"
              placeholder="es. fattura, importante"
              value={draft.matchAiCategory ?? ''}
              onChange={(e) => setDraft({ ...draft, matchAiCategory: e.target.value || undefined })}
            />
          </div>
          <div>
            <span className="label">Allegati</span>
            <select
              className="input mt-1"
              value={
                draft.matchHasAttachment === undefined
                  ? ''
                  : draft.matchHasAttachment
                    ? 'yes'
                    : 'no'
              }
              onChange={(e) =>
                setDraft({
                  ...draft,
                  matchHasAttachment:
                    e.target.value === '' ? undefined : e.target.value === 'yes'
                })
              }
            >
              <option value="">Indifferente</option>
              <option value="yes">Con allegati</option>
              <option value="no">Senza allegati</option>
            </select>
          </div>

          <h3 className="col-span-2 mt-2 border-b border-slate-200 pb-1 text-xs font-bold uppercase text-slate-500">
            Destinazione
          </h3>
          <div>
            <span className="label">Canale</span>
            <select
              className="input mt-1"
              value={draft.targetChannel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  targetChannel: e.target.value as ChannelType,
                  targetIdentifier: ''
                })
              }
            >
              <option value="telegram">Telegram (Bot)</option>
              <option value="telegram_user">Telegram (Account utente)</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </div>
          <div>
            <span className="label">
              {draft.targetChannel === 'telegram'
                ? 'Bot:chatId (es. 1:123456789)'
                : draft.targetChannel === 'telegram_user'
                  ? 'AccountId|destinatario (es. 1|+393331234567)'
                  : 'SessionId|numero (es. 1|393331234567)'}
            </span>
            <input
              className="input mt-1"
              value={draft.targetIdentifier}
              onChange={(e) => setDraft({ ...draft, targetIdentifier: e.target.value })}
              list="target-suggestions"
            />
            <datalist id="target-suggestions">
              {draft.targetChannel === 'telegram' &&
                bots.map((b) => (
                  <option key={b.id} value={`${b.id}:${b.defaultChatId ?? ''}`}>
                    {b.name}
                  </option>
                ))}
              {draft.targetChannel === 'telegram_user' &&
                users.map((u) => (
                  <option key={u.id} value={`${u.id}|`}>
                    {u.name}
                  </option>
                ))}
              {draft.targetChannel === 'whatsapp' &&
                sessions.map((s) => (
                  <option key={s.id} value={`${s.id}|${s.defaultRecipient ?? ''}`}>
                    {s.name}
                  </option>
                ))}
            </datalist>
          </div>

          <div className="col-span-2 space-y-2 border-t border-slate-200 pt-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.includeBody}
                onChange={(e) => setDraft({ ...draft, includeBody: e.target.checked })}
              />
              Includi corpo email nel messaggio inoltrato
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.includeAttachments}
                onChange={(e) => setDraft({ ...draft, includeAttachments: e.target.checked })}
              />
              Includi allegati
            </label>
          </div>

          <div className="col-span-2">
            <span className="label">
              Template personalizzato (opzionale — placeholder: {'{{from}} {{subject}} {{body}} {{summary}} {{category}}'})
            </span>
            <textarea
              className="input mt-1 h-24 resize-y"
              value={draft.template ?? ''}
              onChange={(e) => setDraft({ ...draft, template: e.target.value || undefined })}
              placeholder="Lascia vuoto per usare il template predefinito"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}

function describeFilters(r: ForwardingRule): string {
  const parts: string[] = []
  if (r.matchFromContains) parts.push(`from~"${r.matchFromContains}"`)
  if (r.matchToContains) parts.push(`to~"${r.matchToContains}"`)
  if (r.matchSubjectContains) parts.push(`subject~"${r.matchSubjectContains}"`)
  if (r.matchBodyContains) parts.push(`body~"${r.matchBodyContains}"`)
  if (r.matchAiCategory) parts.push(`AI=${r.matchAiCategory}`)
  if (r.matchHasAttachment === true) parts.push('has attachments')
  if (r.matchHasAttachment === false) parts.push('no attachments')
  return parts.join(' AND ')
}
