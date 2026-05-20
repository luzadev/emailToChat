import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { unwrap } from '../lib/api'
import type { AppSettings } from '@shared/types'

export function CredentialsView(): JSX.Element {
  const [settings, setSettings] = useState<AppSettings>({})
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    void unwrap(window.api.settings.get()).then(setSettings)
  }, [])

  const save = async (): Promise<void> => {
    await unwrap(window.api.settings.update(settings))
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <div>
      <PageHeader
        title="Credenziali OAuth / API"
        subtitle="Chiavi necessarie per Gmail OAuth e Telegram MTProto"
        action={
          <button className="btn-primary" onClick={save}>
            {saved ? 'Salvato ✓' : 'Salva'}
          </button>
        }
      />
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <section className="card p-5">
          <h2 className="text-base font-semibold text-slate-900">Gmail OAuth</h2>
          <p className="mt-1 text-sm text-slate-600">
            Per collegare account Gmail con OAuth (senza app password) serve un Client ID e Client
            Secret di tipo <strong>Desktop application</strong> da Google Cloud Console.
          </p>

          <details className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
            <summary className="cursor-pointer font-medium text-slate-800">
              ▸ Come ottenere Client ID/Secret in 5 minuti
            </summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-slate-700">
              <li>
                Apri{' '}
                <a
                  href="https://console.cloud.google.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand-600 underline"
                >
                  console.cloud.google.com
                </a>{' '}
                e crea un nuovo progetto (es. "EmailToChat").
              </li>
              <li>
                <strong>API & Services → Library</strong>: abilita "Gmail API".
              </li>
              <li>
                <strong>API & Services → OAuth consent screen</strong>: scegli tipo "External",
                compila i campi base (nome app, email tua), salva. Aggiungi te stesso come{' '}
                <em>Test user</em>.
              </li>
              <li>
                <strong>API & Services → Credentials → Create Credentials → OAuth client ID</strong>
                : application type <strong>Desktop app</strong>, dai un nome, crea.
              </li>
              <li>
                Copia il <em>Client ID</em> e <em>Client Secret</em> qui sotto, salva.
              </li>
              <li>
                Vai in <strong>Email Account</strong> e clicca <em>+ Collega Gmail</em>.
              </li>
            </ol>
          </details>

          <div className="mt-4 space-y-3">
            <div>
              <span className="label">Client ID</span>
              <input
                className="input mt-1 font-mono text-xs"
                value={settings.gmailClientId ?? ''}
                onChange={(e) => setSettings({ ...settings, gmailClientId: e.target.value })}
                placeholder="123456789-xxx.apps.googleusercontent.com"
              />
            </div>
            <div>
              <span className="label">Client Secret</span>
              <input
                type="password"
                className="input mt-1 font-mono text-xs"
                value={settings.gmailClientSecret ?? ''}
                onChange={(e) => setSettings({ ...settings, gmailClientSecret: e.target.value })}
                placeholder="GOCSPX-..."
              />
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-base font-semibold text-slate-900">Telegram MTProto</h2>
          <p className="mt-1 text-sm text-slate-600">
            Per usare un account Telegram personale (invio a qualsiasi numero, come WhatsApp) servono
            le credenziali dell'app da{' '}
            <a
              href="https://my.telegram.org"
              target="_blank"
              rel="noreferrer"
              className="text-brand-600 underline"
            >
              my.telegram.org
            </a>
            .
          </p>

          <details className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
            <summary className="cursor-pointer font-medium text-slate-800">
              ▸ Come ottenere api_id/api_hash
            </summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-slate-700">
              <li>
                Vai su{' '}
                <a
                  href="https://my.telegram.org"
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand-600 underline"
                >
                  my.telegram.org
                </a>{' '}
                e accedi con il tuo numero di telefono (riceverai un codice via Telegram).
              </li>
              <li>
                Sezione <strong>API development tools</strong> → crea una nuova "app" (nome
                qualsiasi, es. "EmailToChat", platform "Other").
              </li>
              <li>
                Copia <code>api_id</code> e <code>api_hash</code> qui sotto.
              </li>
              <li>
                Vai in <strong>Telegram → Account utente</strong> per fare il login con il tuo
                numero.
              </li>
            </ol>
            <p className="mt-3 text-xs text-slate-600">
              ⚠️ <strong>Importante</strong>: l'uso del tuo account personale per inviare messaggi
              comporta il rischio di <strong>ban da parte di Telegram</strong> se usato per spam o
              invii massivi a sconosciuti. Tienilo per uso ragionevole.
            </p>
          </details>

          <div className="mt-4 space-y-3">
            <div>
              <span className="label">api_id</span>
              <input
                className="input mt-1 font-mono text-xs"
                value={settings.telegramApiId ?? ''}
                onChange={(e) => setSettings({ ...settings, telegramApiId: e.target.value })}
                placeholder="12345678"
              />
            </div>
            <div>
              <span className="label">api_hash</span>
              <input
                type="password"
                className="input mt-1 font-mono text-xs"
                value={settings.telegramApiHash ?? ''}
                onChange={(e) => setSettings({ ...settings, telegramApiHash: e.target.value })}
                placeholder="abcdef1234567890abcdef1234567890"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
