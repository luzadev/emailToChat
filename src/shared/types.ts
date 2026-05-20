export type ChannelType = 'smtp' | 'telegram' | 'telegram_user' | 'whatsapp'

export interface ImapConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
}

export interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  fromName?: string
  fromAddress: string
}

export type AuthType = 'password' | 'oauth_google'

export interface OAuthTokens {
  provider: 'google'
  refreshToken: string
  accessToken?: string
  expiresAt?: number
}

export interface EmailAccount {
  id: number
  name: string
  authType: AuthType
  imap: ImapConfig
  smtp: SmtpConfig
  oauth?: OAuthTokens
  enabled: boolean
  pollInterval: number
  createdAt: string
}

export interface AppSettings {
  gmailClientId?: string
  gmailClientSecret?: string
  telegramApiId?: string
  telegramApiHash?: string
}

export interface TelegramUserAccount {
  id: number
  name: string
  phone: string
  sessionString?: string
  status: 'disconnected' | 'pending_code' | 'pending_2fa' | 'authorized' | 'error'
  enabled: boolean
  createdAt: string
}

export interface MtProtoLoginStartResult {
  accountId: number
  requires2fa?: false
  status: 'pending_code'
}

export interface MtProtoCodeResult {
  ok: boolean
  requires2fa?: boolean
  status: TelegramUserAccount['status']
  error?: string
}

export interface GmailConnectResult {
  email: string
  name?: string
  refreshToken: string
  accessToken: string
  expiresAt: number
}

export interface TelegramBot {
  id: number
  name: string
  token: string
  defaultChatId?: string
  enabled: boolean
  createdAt: string
}

export interface WhatsappSession {
  id: number
  name: string
  status: 'disconnected' | 'pending_qr' | 'ready' | 'auth_failure'
  phone?: string
  defaultRecipient?: string
  enabled: boolean
  createdAt: string
}

export interface AiProviderConfig {
  id: number
  name: string
  provider: 'anthropic' | 'openai' | 'ollama'
  apiKey?: string
  model: string
  baseUrl?: string
  enabled: boolean
  isDefault: boolean
  autoClassify: boolean
}

export interface Attachment {
  id?: number
  messageId?: number
  filename: string
  contentType: string
  size: number
  path?: string
  data?: string
}

export interface Message {
  id: number
  accountId?: number
  direction: 'inbound' | 'outbound'
  channel: ChannelType
  externalId?: string
  fromAddr?: string
  toAddr?: string
  cc?: string
  bcc?: string
  subject?: string
  bodyText?: string
  bodyHtml?: string
  status: 'received' | 'queued' | 'sent' | 'failed' | 'forwarded'
  errorMessage?: string
  receivedAt?: string
  sentAt?: string
  attachments?: Attachment[]
  ai?: AiAnalysis
}

export interface AiAnalysis {
  id?: number
  messageId: number
  summary?: string
  category?: string
  labels?: string[]
  extracted?: Record<string, unknown>
  suggestedReply?: string
  provider: string
  model: string
  createdAt: string
}

export interface ForwardingRule {
  id: number
  name: string
  enabled: boolean
  priority: number
  matchFromContains?: string
  matchToContains?: string
  matchSubjectContains?: string
  matchBodyContains?: string
  matchHasAttachment?: boolean
  matchAiCategory?: string
  targetChannel: ChannelType
  targetIdentifier: string
  includeBody: boolean
  includeAttachments: boolean
  template?: string
  createdAt: string
}

export interface Contact {
  id: number
  displayName: string
  emails: string[]
  telegramChatId?: string
  whatsappNumber?: string
  notes?: string
  createdAt: string
}

export interface SendRequest {
  channel: ChannelType
  accountId?: number
  to: string
  cc?: string
  bcc?: string
  subject?: string
  body: string
  html?: string
  attachments?: Attachment[]
}

export interface IpcResponse<T = unknown> {
  ok: boolean
  data?: T
  error?: string
}
