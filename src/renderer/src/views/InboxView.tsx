import { useEffect, useState, useCallback } from 'react'
import { PageHeader } from '../components/PageHeader'
import { ReplyForwardModal } from '../components/ReplyForwardModal'
import { unwrap } from '../lib/api'
import type { Message } from '@shared/types'

export function InboxView(): JSX.Element {
  const [messages, setMessages] = useState<Message[]>([])
  const [selected, setSelected] = useState<Message | null>(null)
  const [aiBusy, setAiBusy] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'inbound' | 'outbound'>('all')
  const [composeMode, setComposeMode] = useState<'reply' | 'forward' | null>(null)

  const reload = useCallback(async () => {
    const filterObj = filter === 'all' ? undefined : { direction: filter }
    const list = await unwrap(window.api.messages.list(filterObj))
    setMessages(list)
    if (selected) {
      const found = list.find((m) => m.id === selected.id)
      if (found) setSelected(found)
    }
  }, [filter, selected])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    return window.api.on.newMessage(() => {
      void reload()
    })
  }, [reload])

  const runAi = async (task: 'summarize' | 'classify' | 'extract' | 'reply'): Promise<void> => {
    if (!selected) return
    setAiBusy(task)
    try {
      if (task === 'summarize') await unwrap(window.api.ai.summarize(selected.id))
      else if (task === 'classify') await unwrap(window.api.ai.classify(selected.id))
      else if (task === 'extract') await unwrap(window.api.ai.extract(selected.id))
      else if (task === 'reply') await unwrap(window.api.ai.suggestReply(selected.id))
      const updated = await unwrap(window.api.messages.get(selected.id))
      setSelected(updated)
      await reload()
    } catch (err) {
      alert(`AI: ${(err as Error).message}`)
    } finally {
      setAiBusy(null)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Inbox"
        subtitle={`${messages.length} messaggi`}
        action={
          <div className="flex gap-1 rounded-md bg-slate-100 p-1">
            {(['all', 'inbound', 'outbound'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded px-3 py-1 text-xs font-medium ${
                  filter === f ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'
                }`}
              >
                {f === 'all' ? 'Tutti' : f === 'inbound' ? 'In entrata' : 'In uscita'}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid flex-1 grid-cols-[360px_1fr] overflow-hidden">
        <div className="overflow-y-auto border-r border-slate-200 bg-white">
          {messages.length === 0 && (
            <div className="p-6 text-sm text-slate-500">
              Nessun messaggio. Configura un account email e attendi che il polling porti i primi
              messaggi.
            </div>
          )}
          {messages.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelected(m)}
              className={`flex w-full flex-col gap-1 border-b border-slate-100 px-4 py-3 text-left transition-colors ${
                selected?.id === m.id ? 'bg-brand-50' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-900">
                  {m.fromAddr || m.toAddr || '?'}
                </span>
                <ChannelBadge channel={m.channel} />
              </div>
              <div className="truncate text-sm text-slate-700">
                {m.subject || <em className="text-slate-400">(senza oggetto)</em>}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{formatDate(m.receivedAt || m.sentAt)}</span>
                {m.ai?.category && (
                  <span className="pill bg-slate-100 text-slate-700">{m.ai.category}</span>
                )}
                {m.status === 'forwarded' && (
                  <span className="pill bg-emerald-100 text-emerald-700">inoltrato</span>
                )}
              </div>
            </button>
          ))}
        </div>
        <div className="overflow-y-auto p-6">
          {!selected && (
            <div className="text-sm text-slate-500">Seleziona un messaggio per vederne il contenuto.</div>
          )}
          {selected && (
            <div className="space-y-4">
              <div>
                <div className="text-xs uppercase text-slate-500">Oggetto</div>
                <div className="text-lg font-semibold">{selected.subject || '(senza oggetto)'}</div>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <div>
                  <span className="label">Da</span>
                  <div className="text-slate-800">{selected.fromAddr || '-'}</div>
                </div>
                <div>
                  <span className="label">A</span>
                  <div className="text-slate-800">{selected.toAddr || '-'}</div>
                </div>
                <div>
                  <span className="label">Data</span>
                  <div className="text-slate-800">{formatDate(selected.receivedAt || selected.sentAt)}</div>
                </div>
                <div>
                  <span className="label">Stato</span>
                  <div className="text-slate-800">{selected.status}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                {selected.direction === 'inbound' && (
                  <>
                    <button className="btn-primary" onClick={() => setComposeMode('reply')}>
                      ↩ Rispondi
                    </button>
                    <button className="btn-primary" onClick={() => setComposeMode('forward')}>
                      ➔ Inoltra
                    </button>
                    <div className="mx-1 self-stretch border-l border-slate-200" />
                  </>
                )}
                <button
                  className="btn-secondary"
                  disabled={!!aiBusy}
                  onClick={() => runAi('summarize')}
                >
                  {aiBusy === 'summarize' ? 'Riassumo…' : '★ Riassumi'}
                </button>
                <button
                  className="btn-secondary"
                  disabled={!!aiBusy}
                  onClick={() => runAi('classify')}
                >
                  {aiBusy === 'classify' ? 'Classifico…' : '★ Classifica'}
                </button>
                <button
                  className="btn-secondary"
                  disabled={!!aiBusy}
                  onClick={() => runAi('extract')}
                >
                  {aiBusy === 'extract' ? 'Estraggo…' : '★ Estrai info'}
                </button>
                <button className="btn-secondary" disabled={!!aiBusy} onClick={() => runAi('reply')}>
                  {aiBusy === 'reply' ? 'Genero…' : '★ Suggerisci risposta'}
                </button>
              </div>

              {selected.ai && (
                <div className="card space-y-3 border-brand-200 bg-brand-50/40 p-4">
                  <div className="text-xs font-bold uppercase text-brand-700">
                    Analisi AI ({selected.ai.provider} · {selected.ai.model})
                  </div>
                  {selected.ai.summary && (
                    <div>
                      <div className="label">Riassunto</div>
                      <p className="text-sm text-slate-800">{selected.ai.summary}</p>
                    </div>
                  )}
                  {selected.ai.category && (
                    <div className="flex items-center gap-2">
                      <span className="label">Categoria</span>
                      <span className="pill bg-brand-100 text-brand-800">{selected.ai.category}</span>
                      {selected.ai.labels?.map((l) => (
                        <span key={l} className="pill bg-slate-100 text-slate-700">
                          {l}
                        </span>
                      ))}
                    </div>
                  )}
                  {selected.ai.extracted && Object.keys(selected.ai.extracted).length > 0 && (
                    <div>
                      <div className="label">Info estratte</div>
                      <pre className="mt-1 overflow-x-auto rounded bg-white p-2 text-xs text-slate-700">
                        {JSON.stringify(selected.ai.extracted, null, 2)}
                      </pre>
                    </div>
                  )}
                  {selected.ai.suggestedReply && (
                    <div>
                      <div className="label">Bozza di risposta</div>
                      <p className="mt-1 whitespace-pre-wrap rounded bg-white p-3 text-sm text-slate-800">
                        {selected.ai.suggestedReply}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="label">Corpo</div>
                <div className="mt-1 whitespace-pre-wrap rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-800">
                  {selected.bodyText || stripHtml(selected.bodyHtml) || '(vuoto)'}
                </div>
              </div>

              {selected.attachments && selected.attachments.length > 0 && (
                <div>
                  <div className="label">Allegati ({selected.attachments.length})</div>
                  <ul className="mt-1 text-sm text-slate-700">
                    {selected.attachments.map((a, i) => (
                      <li key={i}>
                        📎 {a.filename} ({Math.round(a.size / 1024)} KB)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {selected && composeMode && (
        <ReplyForwardModal
          mode={composeMode}
          message={selected}
          onClose={() => setComposeMode(null)}
          onSent={() => void reload()}
        />
      )}
    </div>
  )
}

function ChannelBadge({ channel }: { channel: string }): JSX.Element {
  const styles: Record<string, string> = {
    smtp: 'bg-slate-100 text-slate-700',
    telegram: 'bg-sky-100 text-sky-700',
    whatsapp: 'bg-emerald-100 text-emerald-700'
  }
  return <span className={`pill ${styles[channel] ?? styles.smtp}`}>{channel}</span>
}

function formatDate(d?: string): string {
  if (!d) return ''
  try {
    return new Date(d).toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return d
  }
}

function stripHtml(html?: string): string {
  if (!html) return ''
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}
