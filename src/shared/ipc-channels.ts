export const IPC = {
  // Email accounts
  accountsList: 'accounts:list',
  accountsCreate: 'accounts:create',
  accountsUpdate: 'accounts:update',
  accountsDelete: 'accounts:delete',
  accountsTest: 'accounts:test',
  accountsStartPolling: 'accounts:startPolling',
  accountsStopPolling: 'accounts:stopPolling',

  // Telegram
  telegramList: 'telegram:list',
  telegramCreate: 'telegram:create',
  telegramUpdate: 'telegram:update',
  telegramDelete: 'telegram:delete',
  telegramTest: 'telegram:test',
  telegramDiscover: 'telegram:discover',

  // Telegram User (MTProto)
  tguList: 'tgu:list',
  tguCreate: 'tgu:create',
  tguDelete: 'tgu:delete',
  tguStartLogin: 'tgu:startLogin',
  tguSubmitCode: 'tgu:submitCode',
  tguSubmit2fa: 'tgu:submit2fa',
  tguLogout: 'tgu:logout',
  tguResolve: 'tgu:resolve',

  // WhatsApp
  whatsappList: 'whatsapp:list',
  whatsappCreate: 'whatsapp:create',
  whatsappUpdate: 'whatsapp:update',
  whatsappDelete: 'whatsapp:delete',
  whatsappStart: 'whatsapp:start',
  whatsappStop: 'whatsapp:stop',
  whatsappStatus: 'whatsapp:status',

  // Messages
  messagesList: 'messages:list',
  messagesGet: 'messages:get',
  messagesSend: 'messages:send',
  messagesDelete: 'messages:delete',

  // Rules
  rulesList: 'rules:list',
  rulesCreate: 'rules:create',
  rulesUpdate: 'rules:update',
  rulesDelete: 'rules:delete',

  // Contacts
  contactsList: 'contacts:list',
  contactsCreate: 'contacts:create',
  contactsUpdate: 'contacts:update',
  contactsDelete: 'contacts:delete',
  contactsImport: 'contacts:import',

  // AI
  aiList: 'ai:list',
  aiCreate: 'ai:create',
  aiUpdate: 'ai:update',
  aiDelete: 'ai:delete',
  aiSummarize: 'ai:summarize',
  aiClassify: 'ai:classify',
  aiExtract: 'ai:extract',
  aiSuggestReply: 'ai:suggestReply',
  aiTest: 'ai:test',

  // App settings
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',

  // Gmail OAuth
  gmailConnect: 'gmail:connect',

  // Events (main -> renderer)
  eventNewMessage: 'event:newMessage',
  eventWhatsappQr: 'event:whatsappQr',
  eventWhatsappStatus: 'event:whatsappStatus',
  eventLog: 'event:log'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
