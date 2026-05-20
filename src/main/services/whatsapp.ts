import { Client, LocalAuth, MessageMedia } from 'whatsapp-web.js'
import { EventEmitter } from 'events'
import { app } from 'electron'
import { join } from 'path'
import { mkdirSync } from 'fs'
import type { WhatsappSession, Attachment } from '@shared/types'
import { whatsappRepo } from '../db/repositories'

interface SessionState {
  client: Client
  status: WhatsappSession['status']
  lastQr?: string
  phone?: string
}

export class WhatsappService extends EventEmitter {
  private sessions = new Map<number, SessionState>()

  async start(session: WhatsappSession): Promise<void> {
    if (this.sessions.has(session.id)) return
    const sessionsRoot = join(app.getPath('userData'), 'whatsapp-sessions')
    mkdirSync(sessionsRoot, { recursive: true })

    const client = new Client({
      authStrategy: new LocalAuth({
        clientId: `wa-${session.id}`,
        dataPath: sessionsRoot
      }),
      puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      }
    })

    const state: SessionState = { client, status: 'disconnected' }
    this.sessions.set(session.id, state)

    client.on('qr', (qr) => {
      state.lastQr = qr
      state.status = 'pending_qr'
      whatsappRepo.update(session.id, { status: 'pending_qr' })
      this.emit('qr', { sessionId: session.id, qr })
      this.emit('status', { sessionId: session.id, status: 'pending_qr' })
    })

    client.on('ready', () => {
      state.status = 'ready'
      state.phone = client.info?.wid?.user
      whatsappRepo.update(session.id, { status: 'ready', phone: state.phone })
      this.emit('status', { sessionId: session.id, status: 'ready', phone: state.phone })
    })

    client.on('auth_failure', () => {
      state.status = 'auth_failure'
      whatsappRepo.update(session.id, { status: 'auth_failure' })
      this.emit('status', { sessionId: session.id, status: 'auth_failure' })
    })

    client.on('disconnected', () => {
      state.status = 'disconnected'
      whatsappRepo.update(session.id, { status: 'disconnected' })
      this.emit('status', { sessionId: session.id, status: 'disconnected' })
    })

    await client.initialize()
  }

  async stop(sessionId: number): Promise<void> {
    const state = this.sessions.get(sessionId)
    if (!state) return
    await state.client.destroy().catch(() => undefined)
    this.sessions.delete(sessionId)
    whatsappRepo.update(sessionId, { status: 'disconnected' })
    this.emit('status', { sessionId, status: 'disconnected' })
  }

  getStatus(sessionId: number): { status: WhatsappSession['status']; qr?: string; phone?: string } {
    const s = this.sessions.get(sessionId)
    if (!s) return { status: 'disconnected' }
    return { status: s.status, qr: s.lastQr, phone: s.phone }
  }

  async send(
    sessionId: number,
    recipient: string,
    text: string,
    attachments?: Attachment[]
  ): Promise<{ messageId: string }> {
    const s = this.sessions.get(sessionId)
    if (!s) throw new Error('Sessione WhatsApp non avviata')
    if (s.status !== 'ready') throw new Error(`Sessione WhatsApp non pronta (stato: ${s.status})`)

    const chatId = normalizeRecipient(recipient)
    const sent = await s.client.sendMessage(chatId, text)

    if (attachments) {
      for (const att of attachments) {
        if (!att.path) continue
        const media = MessageMedia.fromFilePath(att.path)
        await s.client.sendMessage(chatId, media, { caption: att.filename })
      }
    }

    return { messageId: sent.id._serialized }
  }

  stopAll(): void {
    for (const id of [...this.sessions.keys()]) {
      void this.stop(id)
    }
  }
}

function normalizeRecipient(recipient: string): string {
  if (recipient.endsWith('@c.us') || recipient.endsWith('@g.us')) return recipient
  const digits = recipient.replace(/\D/g, '')
  return `${digits}@c.us`
}

export const whatsappService = new WhatsappService()
