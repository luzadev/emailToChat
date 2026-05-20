import { ImapFlow } from 'imapflow'
import { simpleParser, type ParsedMail } from 'mailparser'
import { EventEmitter } from 'events'
import { join } from 'path'
import { mkdirSync, writeFileSync } from 'fs'
import { app } from 'electron'
import type { EmailAccount, Message, Attachment } from '@shared/types'
import { messagesRepo, accountsRepo } from '../db/repositories'
import { refreshAccessToken } from './gmail-oauth'

async function buildImapClient(account: EmailAccount): Promise<ImapFlow> {
  if (account.authType === 'oauth_google') {
    const accessToken = await refreshAccessToken(account)
    return new ImapFlow({
      host: account.imap.host || 'imap.gmail.com',
      port: account.imap.port || 993,
      secure: account.imap.secure ?? true,
      auth: { user: account.imap.user || account.smtp.fromAddress, accessToken },
      logger: false
    })
  }
  return new ImapFlow({
    host: account.imap.host,
    port: account.imap.port,
    secure: account.imap.secure,
    auth: { user: account.imap.user, pass: account.imap.pass },
    logger: false
  })
}

interface PollerState {
  client?: ImapFlow
  timer?: NodeJS.Timeout
  running: boolean
  account: EmailAccount
}

export class ImapService extends EventEmitter {
  private pollers = new Map<number, PollerState>()

  async testConnection(account: EmailAccount): Promise<void> {
    const client = await buildImapClient(account)
    await client.connect()
    await client.logout()
  }

  startPolling(account: EmailAccount): void {
    this.stopPolling(account.id)
    const state: PollerState = { running: false, account }
    this.pollers.set(account.id, state)
    const intervalMs = Math.max(15, account.pollInterval) * 1000
    const tick = async (): Promise<void> => {
      if (state.running) return
      state.running = true
      try {
        await this.pollOnce(account)
      } catch (err) {
        this.emit('log', {
          level: 'error',
          source: `imap:${account.name}`,
          message: (err as Error).message
        })
      } finally {
        state.running = false
      }
    }
    state.timer = setInterval(tick, intervalMs)
    void tick()
  }

  stopPolling(accountId: number): void {
    const state = this.pollers.get(accountId)
    if (!state) return
    if (state.timer) clearInterval(state.timer)
    if (state.client && state.client.usable) {
      void state.client.logout().catch(() => undefined)
    }
    this.pollers.delete(accountId)
  }

  stopAll(): void {
    for (const id of [...this.pollers.keys()]) this.stopPolling(id)
  }

  private async pollOnce(account: EmailAccount): Promise<void> {
    const client = await buildImapClient(account)
    await client.connect()
    try {
      const lock = await client.getMailboxLock('INBOX')
      try {
        const lastUid = accountsRepo.getLastUid(account.id)
        let uids: number[]
        if (lastUid == null) {
          // First poll: bring in the last 2 days of mail
          const since = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
          const result = (await client.search({ since }, { uid: true })) as number[] | false
          uids = result ? result : []
          this.emit('log', {
            level: 'info',
            source: `imap:${account.name}`,
            message: `Primo poll: trovate ${uids.length} email dalle ultime 48h`
          })
        } else {
          // Subsequent polls: only UIDs newer than the last processed one
          const result = (await client.search({ uid: `${lastUid + 1}:*` }, { uid: true })) as
            | number[]
            | false
          uids = result ? result : []
        }

        let maxUid = lastUid ?? 0
        for (const uid of uids) {
          const msg = await client.fetchOne(
            uid.toString(),
            { source: true, envelope: true, uid: true },
            { uid: true }
          )
          if (!msg || !msg.source) continue
          const parsed = await simpleParser(msg.source as Buffer)
          const externalId = parsed.messageId || `uid-${account.id}-${uid}`
          if (uid > maxUid) maxUid = uid
          if (messagesRepo.findByExternalId('smtp', externalId)) continue

          const attachments = await this.persistAttachments(account.id, externalId, parsed)
          const stored = messagesRepo.create({
            accountId: account.id,
            direction: 'inbound',
            channel: 'smtp',
            externalId,
            fromAddr: parsed.from?.text,
            toAddr: parsed.to
              ? Array.isArray(parsed.to)
                ? parsed.to.map((t) => t.text).join(', ')
                : parsed.to.text
              : undefined,
            cc: parsed.cc
              ? Array.isArray(parsed.cc)
                ? parsed.cc.map((t) => t.text).join(', ')
                : parsed.cc.text
              : undefined,
            subject: parsed.subject,
            bodyText: parsed.text,
            bodyHtml: typeof parsed.html === 'string' ? parsed.html : undefined,
            status: 'received',
            receivedAt: (parsed.date ?? new Date()).toISOString(),
            attachments
          } as Omit<Message, 'id'>)
          this.emit('message', stored)
        }

        if (maxUid > (lastUid ?? 0)) {
          accountsRepo.setLastUid(account.id, maxUid)
        } else if (lastUid == null) {
          // No mail in last 2 days: anchor at current mailbox state
          const status = await client.status('INBOX', { uidNext: true })
          const anchor = (status.uidNext ?? 1) - 1
          accountsRepo.setLastUid(account.id, anchor)
        }
      } finally {
        lock.release()
      }
    } finally {
      await client.logout().catch(() => undefined)
    }
  }

  private async persistAttachments(
    accountId: number,
    externalId: string,
    parsed: ParsedMail
  ): Promise<Attachment[]> {
    if (!parsed.attachments || parsed.attachments.length === 0) return []
    const dir = join(app.getPath('userData'), 'attachments', String(accountId), externalId.replace(/[^a-z0-9._-]/gi, '_'))
    mkdirSync(dir, { recursive: true })
    const result: Attachment[] = []
    for (const att of parsed.attachments) {
      const filename = att.filename || `attachment-${Date.now()}`
      const filePath = join(dir, filename)
      writeFileSync(filePath, att.content)
      result.push({
        filename,
        contentType: att.contentType,
        size: att.size,
        path: filePath
      })
    }
    return result
  }
}

export const imapService = new ImapService()
