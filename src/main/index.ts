import { app, BrowserWindow, shell } from 'electron'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { join } from 'path'
import { getDb, closeDb } from './db/database'
import { accountsRepo, aiProvidersRepo } from './db/repositories'
import { registerIpcHandlers, broadcast } from './ipc'
import { imapService } from './services/imap'
import { whatsappService } from './services/whatsapp'
import { forwarderService } from './services/forwarder'
import { aiService } from './services/ai'
import { aiRepo } from './db/repositories'
import { IPC } from '@shared/ipc-channels'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function wireServices(): void {
  imapService.on('message', async (message) => {
    broadcast(IPC.eventNewMessage, message)
    const autoProvider = aiProvidersRepo.getAutoClassify()
    if (autoProvider) {
      try {
        await aiService.classify(message, autoProvider)
        message.ai = aiRepo.getByMessage(message.id)
      } catch (err) {
        broadcast(IPC.eventLog, {
          level: 'warn',
          source: 'ai:autoClassify',
          message: (err as Error).message
        })
      }
    }
    await forwarderService.processIncoming(message)
  })

  imapService.on('log', (entry) => broadcast(IPC.eventLog, entry))
  forwarderService.on('log', (entry) => broadcast(IPC.eventLog, entry))
  whatsappService.on('qr', (payload) => broadcast(IPC.eventWhatsappQr, payload))
  whatsappService.on('status', (payload) => broadcast(IPC.eventWhatsappStatus, payload))
}

function startEnabledAccounts(): void {
  const accounts = accountsRepo.list()
  for (const a of accounts) {
    if (a.enabled) {
      try {
        imapService.startPolling(a)
      } catch (err) {
        broadcast(IPC.eventLog, {
          level: 'error',
          source: `imap:${a.name}`,
          message: (err as Error).message
        })
      }
    }
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.luciano.emailtochat')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  getDb()
  wireServices()
  registerIpcHandlers()
  createWindow()
  startEnabledAccounts()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', async () => {
  imapService.stopAll()
  whatsappService.stopAll()
  await (await import('./services/telegram-mtproto')).telegramMtprotoService
    .disconnectAll()
    .catch(() => undefined)
  closeDb()
})
