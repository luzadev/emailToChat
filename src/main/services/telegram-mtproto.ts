import { TelegramClient, Api } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { computeCheck } from 'telegram/Password.js'
import type { TelegramUserAccount, Attachment } from '@shared/types'
import { telegramUserRepo } from '../db/repositories'
import { settingsRepo, SETTING_KEYS } from '../db/settings'

interface PendingLogin {
  client: TelegramClient
  phoneNumber: string
  phoneCodeHash: string
}

interface AppCreds {
  apiId: number
  apiHash: string
}

function loadAppCreds(): AppCreds {
  const apiIdRaw = settingsRepo.get(SETTING_KEYS.telegramApiId)
  const apiHash = settingsRepo.get(SETTING_KEYS.telegramApiHash)
  if (!apiIdRaw || !apiHash) {
    throw new Error(
      'Telegram api_id/api_hash non configurati. Vai in Impostazioni → Telegram MTProto.'
    )
  }
  const apiId = Number(apiIdRaw)
  if (!Number.isFinite(apiId) || apiId <= 0) {
    throw new Error('api_id non valido (deve essere un numero intero positivo).')
  }
  return { apiId, apiHash }
}

export class TelegramMtprotoService {
  private pending = new Map<number, PendingLogin>()
  private connected = new Map<number, TelegramClient>()

  async startLogin(accountId: number): Promise<void> {
    const account = telegramUserRepo.get(accountId)
    if (!account) throw new Error('Account non trovato')
    const { apiId, apiHash } = loadAppCreds()

    // Cleanup previous pending login for this account
    const prev = this.pending.get(accountId)
    if (prev) {
      try {
        await prev.client.disconnect()
      } catch {
        /* ignore */
      }
      this.pending.delete(accountId)
    }

    const session = new StringSession('')
    const client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 3,
      useWSS: false,
      autoReconnect: false
    })
    // Quiet down internal logger to avoid filling stdout
    ;(client as any).setLogLevel?.('error')

    await client.connect()
    const result = (await client.sendCode(
      { apiId, apiHash },
      account.phone
    )) as { phoneCodeHash: string; isCodeViaApp: boolean }

    this.pending.set(accountId, {
      client,
      phoneNumber: account.phone,
      phoneCodeHash: result.phoneCodeHash
    })
    telegramUserRepo.update(accountId, { status: 'pending_code' })
  }

  async submitCode(accountId: number, code: string): Promise<{
    ok: boolean
    requires2fa: boolean
    status: TelegramUserAccount['status']
  }> {
    const pending = this.pending.get(accountId)
    if (!pending) throw new Error('Nessun login in corso. Premi "Avvia login" prima.')

    try {
      await pending.client.invoke(
        new Api.auth.SignIn({
          phoneNumber: pending.phoneNumber,
          phoneCodeHash: pending.phoneCodeHash,
          phoneCode: code
        })
      )
    } catch (err) {
      const message = (err as Error).message || ''
      if (/SESSION_PASSWORD_NEEDED/i.test(message)) {
        telegramUserRepo.update(accountId, { status: 'pending_2fa' })
        return { ok: false, requires2fa: true, status: 'pending_2fa' }
      }
      throw err
    }

    return await this.finalizeLogin(accountId, pending)
  }

  async submit2fa(
    accountId: number,
    password: string
  ): Promise<{ ok: boolean; status: TelegramUserAccount['status'] }> {
    const pending = this.pending.get(accountId)
    if (!pending) throw new Error('Nessun login in corso')

    const passwordInfo = await pending.client.invoke(new Api.account.GetPassword())
    const check = await computeCheck(passwordInfo, password)
    await pending.client.invoke(new Api.auth.CheckPassword({ password: check }))

    const result = await this.finalizeLogin(accountId, pending)
    return { ok: result.ok, status: result.status }
  }

  private async finalizeLogin(
    accountId: number,
    pending: PendingLogin
  ): Promise<{ ok: boolean; requires2fa: false; status: TelegramUserAccount['status'] }> {
    const sessionString = (pending.client.session as StringSession).save() as unknown as string
    telegramUserRepo.update(accountId, {
      sessionString,
      status: 'authorized'
    })
    // Keep the connected client cached for immediate sends
    this.connected.set(accountId, pending.client)
    this.pending.delete(accountId)
    return { ok: true, requires2fa: false, status: 'authorized' }
  }

  async logout(accountId: number): Promise<void> {
    const connected = this.connected.get(accountId)
    if (connected) {
      try {
        await connected.invoke(new Api.auth.LogOut())
      } catch {
        /* ignore */
      }
      try {
        await connected.disconnect()
      } catch {
        /* ignore */
      }
      this.connected.delete(accountId)
    }
    const pending = this.pending.get(accountId)
    if (pending) {
      try {
        await pending.client.disconnect()
      } catch {
        /* ignore */
      }
      this.pending.delete(accountId)
    }
    telegramUserRepo.update(accountId, { sessionString: undefined, status: 'disconnected' })
  }

  async send(
    account: TelegramUserAccount,
    recipient: string,
    text: string,
    _attachments?: Attachment[]
  ): Promise<{ messageId: string }> {
    if (!account.sessionString) {
      throw new Error('Account non autenticato. Esegui prima il login.')
    }
    const client = await this.ensureConnected(account)
    const entity = await this.resolveRecipient(client, recipient)
    const sent = await client.sendMessage(entity, { message: text })
    return { messageId: String((sent as any).id ?? '0') }
  }

  async resolveContact(
    account: TelegramUserAccount,
    recipient: string
  ): Promise<{ id: string; firstName?: string; lastName?: string; username?: string; phone?: string }> {
    const client = await this.ensureConnected(account)
    const entity = await this.resolveRecipient(client, recipient)
    return {
      id: String((entity as any).id ?? ''),
      firstName: (entity as any).firstName,
      lastName: (entity as any).lastName,
      username: (entity as any).username,
      phone: (entity as any).phone
    }
  }

  private async ensureConnected(account: TelegramUserAccount): Promise<TelegramClient> {
    const existing = this.connected.get(account.id)
    if (existing && existing.connected) return existing
    const { apiId, apiHash } = loadAppCreds()
    const session = new StringSession(account.sessionString)
    const client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 3,
      useWSS: false,
      autoReconnect: false
    })
    ;(client as any).setLogLevel?.('error')
    await client.connect()
    const authed = await client.isUserAuthorized()
    if (!authed) {
      await client.disconnect().catch(() => undefined)
      telegramUserRepo.update(account.id, { status: 'disconnected', sessionString: undefined })
      throw new Error('Sessione non valida: ripeti il login.')
    }
    this.connected.set(account.id, client)
    return client
  }

  private async resolveRecipient(client: TelegramClient, recipient: string): Promise<any> {
    const trimmed = recipient.trim()
    if (!trimmed) throw new Error('Destinatario vuoto')

    // username
    if (trimmed.startsWith('@')) {
      return await client.getEntity(trimmed)
    }
    // phone (international format)
    const digits = trimmed.replace(/\D/g, '')
    if (digits.length >= 6) {
      const phone = trimmed.startsWith('+') ? trimmed : `+${digits}`
      try {
        return await client.getEntity(phone)
      } catch (err) {
        // Try ImportContacts fallback
        const imported = await client.invoke(
          new Api.contacts.ImportContacts({
            contacts: [
              new Api.InputPhoneContact({
                clientId: BigInt(0) as any,
                phone,
                firstName: 'Imported',
                lastName: ''
              })
            ]
          })
        )
        if (!imported.users.length) {
          throw new Error(`Il numero ${phone} non risulta su Telegram o non è raggiungibile.`)
        }
        return imported.users[0]
      }
    }
    // assume username without @
    return await client.getEntity(trimmed)
  }

  async disconnectAll(): Promise<void> {
    for (const [id, client] of [...this.connected]) {
      try {
        await client.disconnect()
      } catch {
        /* ignore */
      }
      this.connected.delete(id)
    }
    for (const [id, p] of [...this.pending]) {
      try {
        await p.client.disconnect()
      } catch {
        /* ignore */
      }
      this.pending.delete(id)
    }
  }
}

export const telegramMtprotoService = new TelegramMtprotoService()
