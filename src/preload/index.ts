import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type {
  EmailAccount,
  TelegramBot,
  TelegramUserAccount,
  WhatsappSession,
  Message,
  ForwardingRule,
  Contact,
  AiProviderConfig,
  SendRequest,
  IpcResponse,
  AppSettings
} from '@shared/types'

function invoke<T>(channel: string, ...args: unknown[]): Promise<IpcResponse<T>> {
  return ipcRenderer.invoke(channel, ...args)
}

const api = {
  accounts: {
    list: () => invoke<EmailAccount[]>(IPC.accountsList),
    create: (a: Omit<EmailAccount, 'id' | 'createdAt'>) => invoke<EmailAccount>(IPC.accountsCreate, a),
    update: (id: number, a: Omit<EmailAccount, 'id' | 'createdAt'>) =>
      invoke<EmailAccount>(IPC.accountsUpdate, id, a),
    delete: (id: number) => invoke<boolean>(IPC.accountsDelete, id),
    test: (id: number) => invoke<boolean>(IPC.accountsTest, id),
    startPolling: (id: number) => invoke<boolean>(IPC.accountsStartPolling, id),
    stopPolling: (id: number) => invoke<boolean>(IPC.accountsStopPolling, id)
  },
  telegram: {
    list: () => invoke<TelegramBot[]>(IPC.telegramList),
    create: (b: Omit<TelegramBot, 'id' | 'createdAt'>) => invoke<TelegramBot>(IPC.telegramCreate, b),
    update: (id: number, b: Omit<TelegramBot, 'id' | 'createdAt'>) =>
      invoke<TelegramBot>(IPC.telegramUpdate, id, b),
    delete: (id: number) => invoke<boolean>(IPC.telegramDelete, id),
    test: (id: number) => invoke<{ username?: string; firstName?: string }>(IPC.telegramTest, id),
    discover: (id: number) =>
      invoke<
        {
          chatId: string
          type: string
          title?: string
          username?: string
          firstName?: string
          lastName?: string
          lastMessage?: string
          lastUpdateAt?: string
        }[]
      >(IPC.telegramDiscover, id)
  },
  telegramUser: {
    list: () => invoke<TelegramUserAccount[]>(IPC.tguList),
    create: (t: Omit<TelegramUserAccount, 'id' | 'createdAt'>) =>
      invoke<TelegramUserAccount>(IPC.tguCreate, t),
    delete: (id: number) => invoke<boolean>(IPC.tguDelete, id),
    startLogin: (id: number) => invoke<boolean>(IPC.tguStartLogin, id),
    submitCode: (id: number, code: string) =>
      invoke<{ ok: boolean; requires2fa: boolean; status: TelegramUserAccount['status'] }>(
        IPC.tguSubmitCode,
        id,
        code
      ),
    submit2fa: (id: number, password: string) =>
      invoke<{ ok: boolean; status: TelegramUserAccount['status'] }>(IPC.tguSubmit2fa, id, password),
    logout: (id: number) => invoke<boolean>(IPC.tguLogout, id),
    resolve: (id: number, recipient: string) =>
      invoke<{
        id: string
        firstName?: string
        lastName?: string
        username?: string
        phone?: string
      }>(IPC.tguResolve, id, recipient)
  },
  whatsapp: {
    list: () => invoke<WhatsappSession[]>(IPC.whatsappList),
    create: (s: Omit<WhatsappSession, 'id' | 'createdAt'>) =>
      invoke<WhatsappSession>(IPC.whatsappCreate, s),
    update: (id: number, s: Partial<Omit<WhatsappSession, 'id' | 'createdAt'>>) =>
      invoke<WhatsappSession>(IPC.whatsappUpdate, id, s),
    delete: (id: number) => invoke<boolean>(IPC.whatsappDelete, id),
    start: (id: number) => invoke<boolean>(IPC.whatsappStart, id),
    stop: (id: number) => invoke<boolean>(IPC.whatsappStop, id),
    status: (id: number) =>
      invoke<{ status: WhatsappSession['status']; qr?: string; phone?: string }>(
        IPC.whatsappStatus,
        id
      )
  },
  messages: {
    list: (filter?: { direction?: string; channel?: string; limit?: number }) =>
      invoke<Message[]>(IPC.messagesList, filter),
    get: (id: number) => invoke<Message>(IPC.messagesGet, id),
    send: (req: SendRequest) => invoke<Message>(IPC.messagesSend, req),
    delete: (id: number) => invoke<boolean>(IPC.messagesDelete, id)
  },
  rules: {
    list: () => invoke<ForwardingRule[]>(IPC.rulesList),
    create: (r: Omit<ForwardingRule, 'id' | 'createdAt'>) =>
      invoke<ForwardingRule>(IPC.rulesCreate, r),
    update: (id: number, r: Omit<ForwardingRule, 'id' | 'createdAt'>) =>
      invoke<ForwardingRule>(IPC.rulesUpdate, id, r),
    delete: (id: number) => invoke<boolean>(IPC.rulesDelete, id)
  },
  contacts: {
    list: () => invoke<Contact[]>(IPC.contactsList),
    create: (c: Omit<Contact, 'id' | 'createdAt'>) => invoke<Contact>(IPC.contactsCreate, c),
    update: (id: number, c: Omit<Contact, 'id' | 'createdAt'>) =>
      invoke<Contact>(IPC.contactsUpdate, id, c),
    delete: (id: number) => invoke<boolean>(IPC.contactsDelete, id),
    importFile: () =>
      invoke<{ added: number; skipped: number; total: number; errors: string[]; source: string } | null>(
        IPC.contactsImport
      )
  },
  settings: {
    get: () => invoke<AppSettings>(IPC.settingsGet),
    update: (s: AppSettings) => invoke<boolean>(IPC.settingsUpdate, s)
  },
  gmail: {
    connect: () => invoke<EmailAccount>(IPC.gmailConnect)
  },
  ai: {
    list: () => invoke<AiProviderConfig[]>(IPC.aiList),
    create: (p: Omit<AiProviderConfig, 'id'>) => invoke<AiProviderConfig>(IPC.aiCreate, p),
    update: (id: number, p: Omit<AiProviderConfig, 'id'>) =>
      invoke<AiProviderConfig>(IPC.aiUpdate, id, p),
    delete: (id: number) => invoke<boolean>(IPC.aiDelete, id),
    test: (id: number) => invoke<string>(IPC.aiTest, id),
    summarize: (messageId: number, providerId?: number) =>
      invoke<string>(IPC.aiSummarize, messageId, providerId),
    classify: (messageId: number, providerId?: number) =>
      invoke<{ category: string; labels: string[] }>(IPC.aiClassify, messageId, providerId),
    extract: (messageId: number, providerId?: number) =>
      invoke<Record<string, unknown>>(IPC.aiExtract, messageId, providerId),
    suggestReply: (messageId: number, providerId?: number) =>
      invoke<string>(IPC.aiSuggestReply, messageId, providerId)
  },
  on: {
    newMessage: (cb: (m: Message) => void) => {
      const listener = (_e: unknown, m: Message): void => cb(m)
      ipcRenderer.on(IPC.eventNewMessage, listener)
      return () => ipcRenderer.removeListener(IPC.eventNewMessage, listener)
    },
    whatsappQr: (cb: (p: { sessionId: number; qr: string }) => void) => {
      const listener = (_e: unknown, p: { sessionId: number; qr: string }): void => cb(p)
      ipcRenderer.on(IPC.eventWhatsappQr, listener)
      return () => ipcRenderer.removeListener(IPC.eventWhatsappQr, listener)
    },
    whatsappStatus: (
      cb: (p: { sessionId: number; status: WhatsappSession['status']; phone?: string }) => void
    ) => {
      const listener = (
        _e: unknown,
        p: { sessionId: number; status: WhatsappSession['status']; phone?: string }
      ): void => cb(p)
      ipcRenderer.on(IPC.eventWhatsappStatus, listener)
      return () => ipcRenderer.removeListener(IPC.eventWhatsappStatus, listener)
    },
    log: (cb: (entry: { level: string; source: string; message: string }) => void) => {
      const listener = (
        _e: unknown,
        entry: { level: string; source: string; message: string }
      ): void => cb(entry)
      ipcRenderer.on(IPC.eventLog, listener)
      return () => ipcRenderer.removeListener(IPC.eventLog, listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
