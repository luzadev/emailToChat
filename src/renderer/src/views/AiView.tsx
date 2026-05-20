import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Modal } from '../components/Modal'
import { unwrap } from '../lib/api'
import type { AiProviderConfig } from '@shared/types'

const DEFAULT_MODELS: Record<AiProviderConfig['provider'], string> = {
  anthropic: 'claude-haiku-4-5-20251001',
  openai: 'gpt-4o-mini',
  ollama: 'llama3.2'
}

const empty = (): Omit<AiProviderConfig, 'id'> => ({
  name: '',
  provider: 'anthropic',
  apiKey: '',
  model: DEFAULT_MODELS.anthropic,
  baseUrl: '',
  enabled: true,
  isDefault: false,
  autoClassify: false
})

export function AiView(): JSX.Element {
  const [providers, setProviders] = useState<AiProviderConfig[]>([])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<AiProviderConfig | null>(null)
  const [draft, setDraft] = useState<Omit<AiProviderConfig, 'id'>>(empty())
  const [test, setTest] = useState<{ id: number; ok: boolean; msg: string } | null>(null)

  const load = async (): Promise<void> => {
    setProviders(await unwrap(window.api.ai.list()))
  }
  useEffect(() => {
    void load()
  }, [])

  const save = async (): Promise<void> => {
    if (editing) await unwrap(window.api.ai.update(editing.id, draft))
    else await unwrap(window.api.ai.create(draft))
    setOpen(false)
    await load()
  }

  const remove = async (id: number): Promise<void> => {
    if (!confirm('Eliminare questo provider AI?')) return
    await unwrap(window.api.ai.delete(id))
    await load()
  }

  const runTest = async (id: number): Promise<void> => {
    try {
      const r = await unwrap(window.api.ai.test(id))
      setTest({ id, ok: true, msg: `Risposta: ${r}` })
    } catch (err) {
      setTest({ id, ok: false, msg: (err as Error).message })
    }
  }

  return (
    <div>
      <PageHeader
        title="Provider AI"
        subtitle="Anthropic Claude, OpenAI, Ollama. Imposta un provider predefinito e attiva la classificazione automatica."
        action={
          <button
            className="btn-primary"
            onClick={() => {
              setEditing(null)
              setDraft(empty())
              setOpen(true)
            }}
          >
            + Nuovo provider
          </button>
        }
      />
      <div className="space-y-3 p-6">
        <div className="card border-brand-200 bg-brand-50/40 p-4 text-sm text-brand-900">
          <strong>Come funziona:</strong> il provider <em>predefinito</em> viene usato per le azioni
          on-demand (riassumi, estrai, suggerisci risposta). Se attivi{' '}
          <em>classificazione automatica</em> su un provider, ogni email in entrata viene
          classificata subito (utile per regole basate su categoria).
        </div>

        {providers.length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">
            Nessun provider AI configurato.
          </div>
        )}
        {providers.map((p) => (
          <div key={p.id} className="card p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">{p.name}</h3>
                  <span className="pill bg-slate-100 text-slate-700">{p.provider}</span>
                  {p.isDefault && <span className="pill bg-brand-100 text-brand-800">predefinito</span>}
                  {p.autoClassify && (
                    <span className="pill bg-emerald-100 text-emerald-700">auto-classify</span>
                  )}
                  {!p.enabled && <span className="pill bg-slate-200 text-slate-600">disattivo</span>}
                </div>
                <div className="text-sm text-slate-600">Modello: {p.model}</div>
                {p.baseUrl && <div className="text-sm text-slate-600">Base URL: {p.baseUrl}</div>}
                {test?.id === p.id && (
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
                <button className="btn-secondary" onClick={() => runTest(p.id)}>
                  Test
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setEditing(p)
                    setDraft({
                      name: p.name,
                      provider: p.provider,
                      apiKey: p.apiKey ?? '',
                      model: p.model,
                      baseUrl: p.baseUrl ?? '',
                      enabled: p.enabled,
                      isDefault: p.isDefault,
                      autoClassify: p.autoClassify
                    })
                    setOpen(true)
                  }}
                >
                  Modifica
                </button>
                <button className="btn-danger" onClick={() => remove(p.id)}>
                  Elimina
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        title={editing ? 'Modifica provider' : 'Nuovo provider AI'}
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
            <span className="label">Provider</span>
            <select
              className="input mt-1"
              value={draft.provider}
              onChange={(e) => {
                const provider = e.target.value as AiProviderConfig['provider']
                setDraft({ ...draft, provider, model: DEFAULT_MODELS[provider] })
              }}
            >
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI</option>
              <option value="ollama">Ollama (locale)</option>
            </select>
          </div>
          <div>
            <span className="label">Modello</span>
            <input
              className="input mt-1"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            />
            <div className="mt-1 text-xs text-slate-500">
              Suggerimenti: <code>claude-haiku-4-5-20251001</code>, <code>claude-sonnet-4-6</code>,{' '}
              <code>gpt-4o-mini</code>, <code>gpt-4o</code>, <code>llama3.2</code>,{' '}
              <code>mistral</code>
            </div>
          </div>
          {draft.provider !== 'ollama' && (
            <div>
              <span className="label">API Key</span>
              <input
                type="password"
                className="input mt-1 font-mono"
                value={draft.apiKey ?? ''}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              />
            </div>
          )}
          <div>
            <span className="label">
              Base URL (opzionale — Ollama: <code>http://localhost:11434</code>)
            </span>
            <input
              className="input mt-1"
              value={draft.baseUrl ?? ''}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder={
                draft.provider === 'ollama'
                  ? 'http://localhost:11434'
                  : 'lasciare vuoto per default'
              }
            />
          </div>
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              />
              Attivo
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.isDefault}
                onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
              />
              Provider predefinito (usato per azioni on-demand)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.autoClassify}
                onChange={(e) => setDraft({ ...draft, autoClassify: e.target.checked })}
              />
              Classificazione automatica al ricevimento (un solo provider può avere questo flag)
            </label>
          </div>
        </div>
      </Modal>
    </div>
  )
}
