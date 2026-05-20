import { getDb } from './database'
import type {
  EmailAccount,
  TelegramBot,
  TelegramUserAccount,
  WhatsappSession,
  Message,
  Attachment,
  ForwardingRule,
  Contact,
  AiProviderConfig,
  AiAnalysis
} from '@shared/types'

const b = (v: unknown): number => (v ? 1 : 0)
const fromB = (v: unknown): boolean => Number(v) === 1

// ---------------- Email Accounts ----------------
export const accountsRepo = {
  list(): EmailAccount[] {
    const rows = getDb().prepare('SELECT * FROM email_accounts ORDER BY id ASC').all() as any[]
    return rows.map(mapAccount)
  },
  get(id: number): EmailAccount | undefined {
    const row = getDb().prepare('SELECT * FROM email_accounts WHERE id = ?').get(id) as any
    return row ? mapAccount(row) : undefined
  },
  create(a: Omit<EmailAccount, 'id' | 'createdAt'>): EmailAccount {
    const stmt = getDb().prepare(`
      INSERT INTO email_accounts
        (name, imap_host, imap_port, imap_secure, imap_user, imap_pass,
         smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass,
         smtp_from_name, smtp_from_address, enabled, poll_interval,
         auth_type, oauth_provider, oauth_refresh_token, oauth_access_token, oauth_expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const info = stmt.run(
      a.name,
      a.imap.host,
      a.imap.port,
      b(a.imap.secure),
      a.imap.user,
      a.imap.pass,
      a.smtp.host,
      a.smtp.port,
      b(a.smtp.secure),
      a.smtp.user,
      a.smtp.pass,
      a.smtp.fromName ?? null,
      a.smtp.fromAddress,
      b(a.enabled),
      a.pollInterval,
      a.authType ?? 'password',
      a.oauth?.provider ?? null,
      a.oauth?.refreshToken ?? null,
      a.oauth?.accessToken ?? null,
      a.oauth?.expiresAt ?? null
    )
    return this.get(Number(info.lastInsertRowid))!
  },
  update(id: number, a: Omit<EmailAccount, 'id' | 'createdAt'>): EmailAccount {
    getDb()
      .prepare(
        `UPDATE email_accounts SET
          name=?, imap_host=?, imap_port=?, imap_secure=?, imap_user=?, imap_pass=?,
          smtp_host=?, smtp_port=?, smtp_secure=?, smtp_user=?, smtp_pass=?,
          smtp_from_name=?, smtp_from_address=?, enabled=?, poll_interval=?,
          auth_type=?, oauth_provider=?, oauth_refresh_token=?, oauth_access_token=?, oauth_expires_at=?
         WHERE id = ?`
      )
      .run(
        a.name,
        a.imap.host,
        a.imap.port,
        b(a.imap.secure),
        a.imap.user,
        a.imap.pass,
        a.smtp.host,
        a.smtp.port,
        b(a.smtp.secure),
        a.smtp.user,
        a.smtp.pass,
        a.smtp.fromName ?? null,
        a.smtp.fromAddress,
        b(a.enabled),
        a.pollInterval,
        a.authType ?? 'password',
        a.oauth?.provider ?? null,
        a.oauth?.refreshToken ?? null,
        a.oauth?.accessToken ?? null,
        a.oauth?.expiresAt ?? null,
        id
      )
    return this.get(id)!
  },
  updateTokens(id: number, tokens: { accessToken: string; expiresAt: number; refreshToken?: string }): void {
    if (tokens.refreshToken) {
      getDb()
        .prepare(
          'UPDATE email_accounts SET oauth_access_token=?, oauth_expires_at=?, oauth_refresh_token=? WHERE id=?'
        )
        .run(tokens.accessToken, tokens.expiresAt, tokens.refreshToken, id)
    } else {
      getDb()
        .prepare('UPDATE email_accounts SET oauth_access_token=?, oauth_expires_at=? WHERE id=?')
        .run(tokens.accessToken, tokens.expiresAt, id)
    }
  },
  getLastUid(id: number): number | null {
    const row = getDb()
      .prepare('SELECT last_imap_uid FROM email_accounts WHERE id = ?')
      .get(id) as { last_imap_uid: number | null } | undefined
    return row?.last_imap_uid ?? null
  },
  setLastUid(id: number, uid: number): void {
    getDb().prepare('UPDATE email_accounts SET last_imap_uid = ? WHERE id = ?').run(uid, id)
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM email_accounts WHERE id = ?').run(id)
  }
}

function mapAccount(r: any): EmailAccount {
  return {
    id: r.id,
    name: r.name,
    authType: (r.auth_type as EmailAccount['authType']) ?? 'password',
    imap: {
      host: r.imap_host,
      port: r.imap_port,
      secure: fromB(r.imap_secure),
      user: r.imap_user,
      pass: r.imap_pass
    },
    smtp: {
      host: r.smtp_host,
      port: r.smtp_port,
      secure: fromB(r.smtp_secure),
      user: r.smtp_user,
      pass: r.smtp_pass,
      fromName: r.smtp_from_name ?? undefined,
      fromAddress: r.smtp_from_address
    },
    oauth: r.oauth_refresh_token
      ? {
          provider: (r.oauth_provider ?? 'google') as 'google',
          refreshToken: r.oauth_refresh_token,
          accessToken: r.oauth_access_token ?? undefined,
          expiresAt: r.oauth_expires_at ?? undefined
        }
      : undefined,
    enabled: fromB(r.enabled),
    pollInterval: r.poll_interval,
    createdAt: r.created_at
  }
}

// ---------------- Telegram ----------------
export const telegramRepo = {
  list(): TelegramBot[] {
    const rows = getDb().prepare('SELECT * FROM telegram_bots ORDER BY id ASC').all() as any[]
    return rows.map(mapTelegram)
  },
  get(id: number): TelegramBot | undefined {
    const row = getDb().prepare('SELECT * FROM telegram_bots WHERE id = ?').get(id) as any
    return row ? mapTelegram(row) : undefined
  },
  create(t: Omit<TelegramBot, 'id' | 'createdAt'>): TelegramBot {
    const info = getDb()
      .prepare(
        'INSERT INTO telegram_bots (name, token, default_chat_id, enabled) VALUES (?, ?, ?, ?)'
      )
      .run(t.name, t.token, t.defaultChatId ?? null, b(t.enabled))
    return this.get(Number(info.lastInsertRowid))!
  },
  update(id: number, t: Omit<TelegramBot, 'id' | 'createdAt'>): TelegramBot {
    getDb()
      .prepare(
        'UPDATE telegram_bots SET name=?, token=?, default_chat_id=?, enabled=? WHERE id=?'
      )
      .run(t.name, t.token, t.defaultChatId ?? null, b(t.enabled), id)
    return this.get(id)!
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM telegram_bots WHERE id = ?').run(id)
  }
}

function mapTelegram(r: any): TelegramBot {
  return {
    id: r.id,
    name: r.name,
    token: r.token,
    defaultChatId: r.default_chat_id ?? undefined,
    enabled: fromB(r.enabled),
    createdAt: r.created_at
  }
}

// ---------------- Telegram User (MTProto) ----------------
export const telegramUserRepo = {
  list(): TelegramUserAccount[] {
    const rows = getDb()
      .prepare('SELECT * FROM telegram_user_accounts ORDER BY id ASC')
      .all() as any[]
    return rows.map(mapTelegramUser)
  },
  get(id: number): TelegramUserAccount | undefined {
    const row = getDb()
      .prepare('SELECT * FROM telegram_user_accounts WHERE id = ?')
      .get(id) as any
    return row ? mapTelegramUser(row) : undefined
  },
  create(t: Omit<TelegramUserAccount, 'id' | 'createdAt'>): TelegramUserAccount {
    const info = getDb()
      .prepare(
        'INSERT INTO telegram_user_accounts (name, phone, session_string, status, enabled) VALUES (?, ?, ?, ?, ?)'
      )
      .run(t.name, t.phone, t.sessionString ?? null, t.status, b(t.enabled))
    return this.get(Number(info.lastInsertRowid))!
  },
  update(
    id: number,
    t: Partial<Omit<TelegramUserAccount, 'id' | 'createdAt'>>
  ): TelegramUserAccount {
    const current = this.get(id)!
    const merged = { ...current, ...t }
    getDb()
      .prepare(
        'UPDATE telegram_user_accounts SET name=?, phone=?, session_string=?, status=?, enabled=? WHERE id=?'
      )
      .run(
        merged.name,
        merged.phone,
        merged.sessionString ?? null,
        merged.status,
        b(merged.enabled),
        id
      )
    return this.get(id)!
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM telegram_user_accounts WHERE id = ?').run(id)
  }
}

function mapTelegramUser(r: any): TelegramUserAccount {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    sessionString: r.session_string ?? undefined,
    status: r.status as TelegramUserAccount['status'],
    enabled: fromB(r.enabled),
    createdAt: r.created_at
  }
}

// ---------------- WhatsApp ----------------
export const whatsappRepo = {
  list(): WhatsappSession[] {
    const rows = getDb().prepare('SELECT * FROM whatsapp_sessions ORDER BY id ASC').all() as any[]
    return rows.map(mapWhatsapp)
  },
  get(id: number): WhatsappSession | undefined {
    const row = getDb().prepare('SELECT * FROM whatsapp_sessions WHERE id = ?').get(id) as any
    return row ? mapWhatsapp(row) : undefined
  },
  create(w: Omit<WhatsappSession, 'id' | 'createdAt'>): WhatsappSession {
    const info = getDb()
      .prepare(
        'INSERT INTO whatsapp_sessions (name, status, phone, default_recipient, enabled) VALUES (?, ?, ?, ?, ?)'
      )
      .run(w.name, w.status, w.phone ?? null, w.defaultRecipient ?? null, b(w.enabled))
    return this.get(Number(info.lastInsertRowid))!
  },
  update(id: number, w: Partial<Omit<WhatsappSession, 'id' | 'createdAt'>>): WhatsappSession {
    const current = this.get(id)!
    const merged = { ...current, ...w }
    getDb()
      .prepare(
        'UPDATE whatsapp_sessions SET name=?, status=?, phone=?, default_recipient=?, enabled=? WHERE id=?'
      )
      .run(
        merged.name,
        merged.status,
        merged.phone ?? null,
        merged.defaultRecipient ?? null,
        b(merged.enabled),
        id
      )
    return this.get(id)!
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM whatsapp_sessions WHERE id = ?').run(id)
  }
}

function mapWhatsapp(r: any): WhatsappSession {
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    phone: r.phone ?? undefined,
    defaultRecipient: r.default_recipient ?? undefined,
    enabled: fromB(r.enabled),
    createdAt: r.created_at
  }
}

// ---------------- Messages ----------------
export const messagesRepo = {
  list(filter?: { direction?: string; channel?: string; limit?: number }): Message[] {
    const parts: string[] = []
    const args: any[] = []
    if (filter?.direction) {
      parts.push('direction = ?')
      args.push(filter.direction)
    }
    if (filter?.channel) {
      parts.push('channel = ?')
      args.push(filter.channel)
    }
    const where = parts.length ? `WHERE ${parts.join(' AND ')}` : ''
    const limit = filter?.limit ?? 200
    const rows = getDb()
      .prepare(`SELECT * FROM messages ${where} ORDER BY id DESC LIMIT ?`)
      .all(...args, limit) as any[]
    const msgs = rows.map(mapMessage)
    for (const m of msgs) {
      m.attachments = attachmentsRepo.listByMessage(m.id)
      m.ai = aiRepo.getByMessage(m.id)
    }
    return msgs
  },
  get(id: number): Message | undefined {
    const row = getDb().prepare('SELECT * FROM messages WHERE id = ?').get(id) as any
    if (!row) return undefined
    const m = mapMessage(row)
    m.attachments = attachmentsRepo.listByMessage(m.id)
    m.ai = aiRepo.getByMessage(m.id)
    return m
  },
  findByExternalId(channel: string, externalId: string): Message | undefined {
    const row = getDb()
      .prepare('SELECT * FROM messages WHERE channel = ? AND external_id = ? LIMIT 1')
      .get(channel, externalId) as any
    return row ? mapMessage(row) : undefined
  },
  create(m: Omit<Message, 'id'>): Message {
    const info = getDb()
      .prepare(
        `INSERT INTO messages
          (account_id, direction, channel, external_id, from_addr, to_addr, cc, bcc,
           subject, body_text, body_html, status, error_message, received_at, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        m.accountId ?? null,
        m.direction,
        m.channel,
        m.externalId ?? null,
        m.fromAddr ?? null,
        m.toAddr ?? null,
        m.cc ?? null,
        m.bcc ?? null,
        m.subject ?? null,
        m.bodyText ?? null,
        m.bodyHtml ?? null,
        m.status,
        m.errorMessage ?? null,
        m.receivedAt ?? null,
        m.sentAt ?? null
      )
    const id = Number(info.lastInsertRowid)
    if (m.attachments) {
      for (const att of m.attachments) attachmentsRepo.create(id, att)
    }
    return this.get(id)!
  },
  updateStatus(id: number, status: string, errorMessage?: string): void {
    getDb()
      .prepare('UPDATE messages SET status = ?, error_message = ? WHERE id = ?')
      .run(status, errorMessage ?? null, id)
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM messages WHERE id = ?').run(id)
  }
}

function mapMessage(r: any): Message {
  return {
    id: r.id,
    accountId: r.account_id ?? undefined,
    direction: r.direction,
    channel: r.channel,
    externalId: r.external_id ?? undefined,
    fromAddr: r.from_addr ?? undefined,
    toAddr: r.to_addr ?? undefined,
    cc: r.cc ?? undefined,
    bcc: r.bcc ?? undefined,
    subject: r.subject ?? undefined,
    bodyText: r.body_text ?? undefined,
    bodyHtml: r.body_html ?? undefined,
    status: r.status,
    errorMessage: r.error_message ?? undefined,
    receivedAt: r.received_at ?? undefined,
    sentAt: r.sent_at ?? undefined
  }
}

// ---------------- Attachments ----------------
export const attachmentsRepo = {
  listByMessage(messageId: number): Attachment[] {
    const rows = getDb()
      .prepare('SELECT * FROM attachments WHERE message_id = ?')
      .all(messageId) as any[]
    return rows.map((r) => ({
      id: r.id,
      messageId: r.message_id,
      filename: r.filename,
      contentType: r.content_type,
      size: r.size,
      path: r.path ?? undefined
    }))
  },
  create(messageId: number, a: Attachment): void {
    getDb()
      .prepare(
        'INSERT INTO attachments (message_id, filename, content_type, size, path) VALUES (?, ?, ?, ?, ?)'
      )
      .run(messageId, a.filename, a.contentType, a.size, a.path ?? null)
  }
}

// ---------------- Rules ----------------
export const rulesRepo = {
  list(): ForwardingRule[] {
    const rows = getDb()
      .prepare('SELECT * FROM rules ORDER BY priority ASC, id ASC')
      .all() as any[]
    return rows.map(mapRule)
  },
  listEnabled(): ForwardingRule[] {
    const rows = getDb()
      .prepare('SELECT * FROM rules WHERE enabled = 1 ORDER BY priority ASC, id ASC')
      .all() as any[]
    return rows.map(mapRule)
  },
  get(id: number): ForwardingRule | undefined {
    const row = getDb().prepare('SELECT * FROM rules WHERE id = ?').get(id) as any
    return row ? mapRule(row) : undefined
  },
  create(r: Omit<ForwardingRule, 'id' | 'createdAt'>): ForwardingRule {
    const info = getDb()
      .prepare(
        `INSERT INTO rules
          (name, enabled, priority, match_from_contains, match_to_contains, match_subject_contains,
           match_body_contains, match_has_attachment, match_ai_category,
           target_channel, target_identifier, include_body, include_attachments, template)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        r.name,
        b(r.enabled),
        r.priority,
        r.matchFromContains ?? null,
        r.matchToContains ?? null,
        r.matchSubjectContains ?? null,
        r.matchBodyContains ?? null,
        r.matchHasAttachment == null ? null : b(r.matchHasAttachment),
        r.matchAiCategory ?? null,
        r.targetChannel,
        r.targetIdentifier,
        b(r.includeBody),
        b(r.includeAttachments),
        r.template ?? null
      )
    return this.get(Number(info.lastInsertRowid))!
  },
  update(id: number, r: Omit<ForwardingRule, 'id' | 'createdAt'>): ForwardingRule {
    getDb()
      .prepare(
        `UPDATE rules SET
          name=?, enabled=?, priority=?, match_from_contains=?, match_to_contains=?,
          match_subject_contains=?, match_body_contains=?, match_has_attachment=?, match_ai_category=?,
          target_channel=?, target_identifier=?, include_body=?, include_attachments=?, template=?
         WHERE id=?`
      )
      .run(
        r.name,
        b(r.enabled),
        r.priority,
        r.matchFromContains ?? null,
        r.matchToContains ?? null,
        r.matchSubjectContains ?? null,
        r.matchBodyContains ?? null,
        r.matchHasAttachment == null ? null : b(r.matchHasAttachment),
        r.matchAiCategory ?? null,
        r.targetChannel,
        r.targetIdentifier,
        b(r.includeBody),
        b(r.includeAttachments),
        r.template ?? null,
        id
      )
    return this.get(id)!
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM rules WHERE id = ?').run(id)
  }
}

function mapRule(r: any): ForwardingRule {
  return {
    id: r.id,
    name: r.name,
    enabled: fromB(r.enabled),
    priority: r.priority,
    matchFromContains: r.match_from_contains ?? undefined,
    matchToContains: r.match_to_contains ?? undefined,
    matchSubjectContains: r.match_subject_contains ?? undefined,
    matchBodyContains: r.match_body_contains ?? undefined,
    matchHasAttachment:
      r.match_has_attachment == null ? undefined : fromB(r.match_has_attachment),
    matchAiCategory: r.match_ai_category ?? undefined,
    targetChannel: r.target_channel,
    targetIdentifier: r.target_identifier,
    includeBody: fromB(r.include_body),
    includeAttachments: fromB(r.include_attachments),
    template: r.template ?? undefined,
    createdAt: r.created_at
  }
}

// ---------------- Contacts ----------------
export const contactsRepo = {
  list(): Contact[] {
    const rows = getDb().prepare('SELECT * FROM contacts ORDER BY display_name ASC').all() as any[]
    return rows.map(mapContact)
  },
  get(id: number): Contact | undefined {
    const row = getDb().prepare('SELECT * FROM contacts WHERE id = ?').get(id) as any
    return row ? mapContact(row) : undefined
  },
  create(c: Omit<Contact, 'id' | 'createdAt'>): Contact {
    const info = getDb()
      .prepare(
        'INSERT INTO contacts (display_name, emails, telegram_chat_id, whatsapp_number, notes) VALUES (?, ?, ?, ?, ?)'
      )
      .run(
        c.displayName,
        JSON.stringify(c.emails ?? []),
        c.telegramChatId ?? null,
        c.whatsappNumber ?? null,
        c.notes ?? null
      )
    return this.get(Number(info.lastInsertRowid))!
  },
  update(id: number, c: Omit<Contact, 'id' | 'createdAt'>): Contact {
    getDb()
      .prepare(
        'UPDATE contacts SET display_name=?, emails=?, telegram_chat_id=?, whatsapp_number=?, notes=? WHERE id=?'
      )
      .run(
        c.displayName,
        JSON.stringify(c.emails ?? []),
        c.telegramChatId ?? null,
        c.whatsappNumber ?? null,
        c.notes ?? null,
        id
      )
    return this.get(id)!
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM contacts WHERE id = ?').run(id)
  }
}

function mapContact(r: any): Contact {
  let emails: string[] = []
  try {
    emails = JSON.parse(r.emails || '[]')
  } catch {
    emails = []
  }
  return {
    id: r.id,
    displayName: r.display_name,
    emails,
    telegramChatId: r.telegram_chat_id ?? undefined,
    whatsappNumber: r.whatsapp_number ?? undefined,
    notes: r.notes ?? undefined,
    createdAt: r.created_at
  }
}

// ---------------- AI Providers ----------------
export const aiProvidersRepo = {
  list(): AiProviderConfig[] {
    const rows = getDb().prepare('SELECT * FROM ai_providers ORDER BY id ASC').all() as any[]
    return rows.map(mapAiProvider)
  },
  get(id: number): AiProviderConfig | undefined {
    const row = getDb().prepare('SELECT * FROM ai_providers WHERE id = ?').get(id) as any
    return row ? mapAiProvider(row) : undefined
  },
  getDefault(): AiProviderConfig | undefined {
    const row = getDb()
      .prepare('SELECT * FROM ai_providers WHERE is_default = 1 AND enabled = 1 LIMIT 1')
      .get() as any
    return row ? mapAiProvider(row) : undefined
  },
  getAutoClassify(): AiProviderConfig | undefined {
    const row = getDb()
      .prepare('SELECT * FROM ai_providers WHERE auto_classify = 1 AND enabled = 1 LIMIT 1')
      .get() as any
    return row ? mapAiProvider(row) : undefined
  },
  create(p: Omit<AiProviderConfig, 'id'>): AiProviderConfig {
    if (p.isDefault) {
      getDb().prepare('UPDATE ai_providers SET is_default = 0').run()
    }
    const info = getDb()
      .prepare(
        'INSERT INTO ai_providers (name, provider, api_key, model, base_url, enabled, is_default, auto_classify) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        p.name,
        p.provider,
        p.apiKey ?? null,
        p.model,
        p.baseUrl ?? null,
        b(p.enabled),
        b(p.isDefault),
        b(p.autoClassify)
      )
    return this.get(Number(info.lastInsertRowid))!
  },
  update(id: number, p: Omit<AiProviderConfig, 'id'>): AiProviderConfig {
    if (p.isDefault) {
      getDb().prepare('UPDATE ai_providers SET is_default = 0 WHERE id != ?').run(id)
    }
    getDb()
      .prepare(
        'UPDATE ai_providers SET name=?, provider=?, api_key=?, model=?, base_url=?, enabled=?, is_default=?, auto_classify=? WHERE id=?'
      )
      .run(
        p.name,
        p.provider,
        p.apiKey ?? null,
        p.model,
        p.baseUrl ?? null,
        b(p.enabled),
        b(p.isDefault),
        b(p.autoClassify),
        id
      )
    return this.get(id)!
  },
  delete(id: number): void {
    getDb().prepare('DELETE FROM ai_providers WHERE id = ?').run(id)
  }
}

function mapAiProvider(r: any): AiProviderConfig {
  return {
    id: r.id,
    name: r.name,
    provider: r.provider,
    apiKey: r.api_key ?? undefined,
    model: r.model,
    baseUrl: r.base_url ?? undefined,
    enabled: fromB(r.enabled),
    isDefault: fromB(r.is_default),
    autoClassify: fromB(r.auto_classify)
  }
}

// ---------------- AI Analysis ----------------
export const aiRepo = {
  getByMessage(messageId: number): AiAnalysis | undefined {
    const row = getDb()
      .prepare('SELECT * FROM ai_analysis WHERE message_id = ? ORDER BY id DESC LIMIT 1')
      .get(messageId) as any
    if (!row) return undefined
    return {
      id: row.id,
      messageId: row.message_id,
      summary: row.summary ?? undefined,
      category: row.category ?? undefined,
      labels: row.labels ? safeParse<string[]>(row.labels, []) : undefined,
      extracted: row.extracted ? safeParse<Record<string, unknown>>(row.extracted, {}) : undefined,
      suggestedReply: row.suggested_reply ?? undefined,
      provider: row.provider,
      model: row.model,
      createdAt: row.created_at
    }
  },
  upsert(messageId: number, partial: Partial<AiAnalysis> & { provider: string; model: string }): void {
    const existing = this.getByMessage(messageId)
    if (existing) {
      getDb()
        .prepare(
          'UPDATE ai_analysis SET summary=COALESCE(?, summary), category=COALESCE(?, category), labels=COALESCE(?, labels), extracted=COALESCE(?, extracted), suggested_reply=COALESCE(?, suggested_reply), provider=?, model=? WHERE id=?'
        )
        .run(
          partial.summary ?? null,
          partial.category ?? null,
          partial.labels ? JSON.stringify(partial.labels) : null,
          partial.extracted ? JSON.stringify(partial.extracted) : null,
          partial.suggestedReply ?? null,
          partial.provider,
          partial.model,
          existing.id
        )
    } else {
      getDb()
        .prepare(
          'INSERT INTO ai_analysis (message_id, summary, category, labels, extracted, suggested_reply, provider, model) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          messageId,
          partial.summary ?? null,
          partial.category ?? null,
          partial.labels ? JSON.stringify(partial.labels) : null,
          partial.extracted ? JSON.stringify(partial.extracted) : null,
          partial.suggestedReply ?? null,
          partial.provider,
          partial.model
        )
    }
  }
}

function safeParse<T>(s: string, fallback: T): T {
  try {
    return JSON.parse(s) as T
  } catch {
    return fallback
  }
}
