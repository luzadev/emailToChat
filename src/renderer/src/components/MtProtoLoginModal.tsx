import { useState } from 'react'
import { Modal } from './Modal'
import { unwrap } from '../lib/api'
import type { TelegramUserAccount } from '@shared/types'

interface Props {
  account: TelegramUserAccount
  onClose: () => void
  onDone: () => void
}

type Step = 'start' | 'code' | '2fa' | 'success'

export function MtProtoLoginModal({ account, onClose, onDone }: Props): JSX.Element {
  const [step, setStep] = useState<Step>('start')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const startLogin = async (): Promise<void> => {
    setError(null)
    setLoading(true)
    try {
      await unwrap(window.api.telegramUser.startLogin(account.id))
      setStep('code')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const submitCode = async (): Promise<void> => {
    setError(null)
    setLoading(true)
    try {
      const result = await unwrap(window.api.telegramUser.submitCode(account.id, code.trim()))
      if (result.requires2fa) {
        setStep('2fa')
      } else if (result.ok) {
        setStep('success')
        setTimeout(() => {
          onDone()
          onClose()
        }, 1000)
      } else {
        setError('Codice non accettato')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const submit2fa = async (): Promise<void> => {
    setError(null)
    setLoading(true)
    try {
      const result = await unwrap(window.api.telegramUser.submit2fa(account.id, password))
      if (result.ok) {
        setStep('success')
        setTimeout(() => {
          onDone()
          onClose()
        }, 1000)
      } else {
        setError('Password 2FA non corretta')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Login Telegram: ${account.name}`}
      footer={
        <button className="btn-ghost" onClick={onClose}>
          {step === 'success' ? 'Chiudi' : 'Annulla'}
        </button>
      }
    >
      <div className="space-y-4">
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <strong>Numero:</strong> {account.phone} ·
          <strong className="ml-2">Stato:</strong> {account.status}
        </div>

        {step === 'start' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Premi <strong>Invia codice</strong>: Telegram ti manderà un codice numerico
              direttamente nell'app Telegram (sezione "Telegram") o via SMS.
            </p>
            <button className="btn-primary" disabled={loading} onClick={startLogin}>
              {loading ? 'Invio codice…' : 'Invia codice'}
            </button>
          </div>
        )}

        {step === 'code' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Inserisci il codice ricevuto (in genere 5 cifre).
            </p>
            <input
              autoFocus
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="12345"
              inputMode="numeric"
              onKeyDown={(e) => e.key === 'Enter' && code && submitCode()}
            />
            <div className="flex gap-2">
              <button className="btn-primary" disabled={loading || !code} onClick={submitCode}>
                {loading ? 'Verifica…' : 'Verifica codice'}
              </button>
              <button className="btn-ghost" disabled={loading} onClick={startLogin}>
                Reinvia
              </button>
            </div>
          </div>
        )}

        {step === '2fa' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Il tuo account ha la verifica in 2 passaggi (cloud password). Inseriscila per
              completare il login.
            </p>
            <input
              autoFocus
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password 2FA"
              onKeyDown={(e) => e.key === 'Enter' && password && submit2fa()}
            />
            <button className="btn-primary" disabled={loading || !password} onClick={submit2fa}>
              {loading ? 'Verifica…' : 'Verifica password'}
            </button>
          </div>
        )}

        {step === 'success' && (
          <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">
            ✓ Login completato! Sessione salvata.
          </div>
        )}

        {error && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}
      </div>
    </Modal>
  )
}
