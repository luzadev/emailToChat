import type { Message, ForwardingRule } from '@shared/types'
import {
  rulesRepo,
  telegramRepo,
  telegramUserRepo,
  whatsappRepo,
  messagesRepo,
  aiRepo
} from '../db/repositories'
import { telegramService } from './telegram'
import { telegramMtprotoService } from './telegram-mtproto'
import { whatsappService } from './whatsapp'
import { EventEmitter } from 'events'

export class ForwarderService extends EventEmitter {
  async processIncoming(message: Message): Promise<void> {
    const rules = rulesRepo.listEnabled()
    for (const rule of rules) {
      if (this.matches(rule, message)) {
        try {
          await this.applyRule(rule, message)
          this.emit('log', {
            level: 'info',
            source: 'forwarder',
            message: `Regola "${rule.name}" applicata al messaggio #${message.id}`
          })
        } catch (err) {
          this.emit('log', {
            level: 'error',
            source: 'forwarder',
            message: `Regola "${rule.name}" fallita: ${(err as Error).message}`
          })
        }
      }
    }
  }

  private matches(rule: ForwardingRule, message: Message): boolean {
    const subject = message.subject?.toLowerCase() ?? ''
    const from = message.fromAddr?.toLowerCase() ?? ''
    const to = message.toAddr?.toLowerCase() ?? ''
    const body = (message.bodyText ?? '').toLowerCase()

    if (rule.matchFromContains && !from.includes(rule.matchFromContains.toLowerCase())) return false
    if (rule.matchToContains && !to.includes(rule.matchToContains.toLowerCase())) return false
    if (rule.matchSubjectContains && !subject.includes(rule.matchSubjectContains.toLowerCase()))
      return false
    if (rule.matchBodyContains && !body.includes(rule.matchBodyContains.toLowerCase())) return false
    if (rule.matchHasAttachment != null) {
      const has = (message.attachments?.length ?? 0) > 0
      if (rule.matchHasAttachment !== has) return false
    }
    if (rule.matchAiCategory) {
      const ai = aiRepo.getByMessage(message.id)
      if (!ai || ai.category !== rule.matchAiCategory) return false
    }
    return true
  }

  private async applyRule(rule: ForwardingRule, message: Message): Promise<void> {
    const text = this.renderTemplate(rule, message)
    const attachments = rule.includeAttachments ? message.attachments : undefined

    if (rule.targetChannel === 'telegram') {
      const bot = this.findTelegramBot(rule.targetIdentifier)
      const chatId = this.extractChatId(rule.targetIdentifier) ?? bot.defaultChatId
      if (!chatId) throw new Error('Telegram: chat_id mancante nella regola')
      await telegramService.send(bot, chatId, text, attachments)
    } else if (rule.targetChannel === 'telegram_user') {
      const [accountPart, recipient] = rule.targetIdentifier.split('|')
      const id = Number(accountPart)
      const account = !isNaN(id) ? telegramUserRepo.get(id) : telegramUserRepo.list()[0]
      if (!account) throw new Error(`Account Telegram (MTProto) non trovato: ${accountPart}`)
      if (!recipient) throw new Error('Telegram MTProto: destinatario mancante nella regola')
      await telegramMtprotoService.send(account, recipient, text, attachments)
    } else if (rule.targetChannel === 'whatsapp') {
      const [sessionPart, recipient] = rule.targetIdentifier.split('|')
      const session = this.findWhatsappSession(sessionPart)
      const to = recipient ?? session.defaultRecipient
      if (!to) throw new Error('WhatsApp: destinatario mancante nella regola')
      await whatsappService.send(session.id, to, text, attachments)
    } else if (rule.targetChannel === 'smtp') {
      throw new Error(
        'Forwarding via SMTP non ancora supportato come target: compose una nuova email manualmente'
      )
    }

    messagesRepo.create({
      direction: 'outbound',
      channel: rule.targetChannel,
      fromAddr: message.fromAddr,
      toAddr: rule.targetIdentifier,
      subject: message.subject,
      bodyText: text,
      status: 'forwarded',
      sentAt: new Date().toISOString()
    } as Omit<Message, 'id'>)
  }

  private renderTemplate(rule: ForwardingRule, message: Message): string {
    const fallback = this.defaultTemplate(rule, message)
    if (!rule.template) return fallback
    return rule.template
      .replace(/\{\{from\}\}/g, message.fromAddr ?? '')
      .replace(/\{\{to\}\}/g, message.toAddr ?? '')
      .replace(/\{\{subject\}\}/g, message.subject ?? '')
      .replace(/\{\{body\}\}/g, rule.includeBody ? message.bodyText ?? '' : '')
      .replace(/\{\{summary\}\}/g, aiRepo.getByMessage(message.id)?.summary ?? '')
      .replace(/\{\{category\}\}/g, aiRepo.getByMessage(message.id)?.category ?? '')
  }

  private defaultTemplate(rule: ForwardingRule, message: Message): string {
    const lines: string[] = []
    if (rule.targetChannel === 'telegram') {
      lines.push(`<b>Nuova email</b>`)
      lines.push(`<b>Da:</b> ${escapeHtml(message.fromAddr ?? '?')}`)
      if (message.subject) lines.push(`<b>Oggetto:</b> ${escapeHtml(message.subject)}`)
      const ai = aiRepo.getByMessage(message.id)
      if (ai?.summary) lines.push(`\n<i>${escapeHtml(ai.summary)}</i>`)
      if (rule.includeBody && message.bodyText) {
        lines.push('\n' + escapeHtml(truncate(message.bodyText, 2000)))
      }
    } else {
      lines.push('Nuova email')
      lines.push(`Da: ${message.fromAddr ?? '?'}`)
      if (message.subject) lines.push(`Oggetto: ${message.subject}`)
      const ai = aiRepo.getByMessage(message.id)
      if (ai?.summary) lines.push(`\n${ai.summary}`)
      if (rule.includeBody && message.bodyText) {
        lines.push('\n' + truncate(message.bodyText, 2000))
      }
    }
    return lines.join('\n')
  }

  private findTelegramBot(identifier: string): ReturnType<typeof telegramRepo.get> & object {
    const [botPart] = identifier.split(':')
    const id = Number(botPart)
    const bot = !isNaN(id) ? telegramRepo.get(id) : telegramRepo.list()[0]
    if (!bot) throw new Error(`Telegram bot non trovato: ${identifier}`)
    return bot
  }

  private extractChatId(identifier: string): string | undefined {
    const idx = identifier.indexOf(':')
    if (idx === -1) return undefined
    return identifier.slice(idx + 1) || undefined
  }

  private findWhatsappSession(sessionPart: string): NonNullable<ReturnType<typeof whatsappRepo.get>> {
    const id = Number(sessionPart)
    const session = !isNaN(id) ? whatsappRepo.get(id) : whatsappRepo.list()[0]
    if (!session) throw new Error(`Sessione WhatsApp non trovata: ${sessionPart}`)
    return session
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n) + '…'
}

export const forwarderService = new ForwarderService()
