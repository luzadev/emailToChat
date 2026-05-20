import { Telegraf } from 'telegraf'
import type { TelegramBot, Attachment } from '@shared/types'
import { readFileSync } from 'fs'

export interface DiscoveredChat {
  chatId: string
  type: string
  title?: string
  username?: string
  firstName?: string
  lastName?: string
  lastMessage?: string
  lastUpdateUnix?: number
  lastUpdateAt?: string
}

export class TelegramService {
  private bots = new Map<number, Telegraf>()

  private getBot(bot: TelegramBot): Telegraf {
    const existing = this.bots.get(bot.id)
    if (existing) return existing
    const tg = new Telegraf(bot.token)
    this.bots.set(bot.id, tg)
    return tg
  }

  async verify(bot: TelegramBot): Promise<{ username?: string; firstName?: string }> {
    const tg = new Telegraf(bot.token)
    const me = await tg.telegram.getMe()
    return { username: me.username, firstName: me.first_name }
  }

  async discoverChats(bot: TelegramBot): Promise<DiscoveredChat[]> {
    const tg = new Telegraf(bot.token)
    const updates = await tg.telegram.getUpdates(0, 100, undefined as any, [])
    const map = new Map<string, DiscoveredChat>()
    for (const u of updates) {
      const msg =
        (u as any).message ||
        (u as any).edited_message ||
        (u as any).channel_post ||
        (u as any).callback_query?.message
      if (!msg?.chat) continue
      const chat = msg.chat as {
        id: number
        type: string
        title?: string
        username?: string
        first_name?: string
        last_name?: string
      }
      const lastText: string = (msg as any).text ?? '(media)'
      const lastDate: number | undefined = (msg as any).date
      const key = String(chat.id)
      const existing = map.get(key)
      if (!existing || (lastDate ?? 0) >= (existing.lastUpdateUnix ?? 0)) {
        map.set(key, {
          chatId: key,
          type: chat.type,
          title: chat.title,
          username: chat.username,
          firstName: chat.first_name,
          lastName: chat.last_name,
          lastMessage: typeof lastText === 'string' ? lastText.slice(0, 200) : '',
          lastUpdateUnix: lastDate,
          lastUpdateAt: lastDate ? new Date(lastDate * 1000).toISOString() : undefined
        })
      }
    }
    return [...map.values()].sort(
      (a, b) => (b.lastUpdateUnix ?? 0) - (a.lastUpdateUnix ?? 0)
    )
  }

  async send(
    bot: TelegramBot,
    chatId: string,
    text: string,
    attachments?: Attachment[]
  ): Promise<{ messageId: number }> {
    const tg = this.getBot(bot)
    let last: number | undefined
    const chunks = splitForTelegram(text)
    for (const chunk of chunks) {
      const sent = await tg.telegram.sendMessage(chatId, chunk, { parse_mode: 'HTML' })
      last = sent.message_id
    }
    if (attachments && attachments.length) {
      for (const att of attachments) {
        if (!att.path) continue
        const buf = readFileSync(att.path)
        const isImage = /^image\//i.test(att.contentType)
        if (isImage) {
          const sent = await tg.telegram.sendPhoto(chatId, { source: buf, filename: att.filename })
          last = sent.message_id
        } else {
          const sent = await tg.telegram.sendDocument(chatId, {
            source: buf,
            filename: att.filename
          })
          last = sent.message_id
        }
      }
    }
    return { messageId: last ?? 0 }
  }

  invalidate(botId: number): void {
    this.bots.delete(botId)
  }
}

function splitForTelegram(text: string, max = 3900): string[] {
  if (text.length <= max) return [text]
  const out: string[] = []
  let i = 0
  while (i < text.length) {
    out.push(text.slice(i, i + max))
    i += max
  }
  return out
}

export const telegramService = new TelegramService()
