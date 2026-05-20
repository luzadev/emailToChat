import { BrowserWindow } from 'electron'
import * as http from 'node:http'
import { randomBytes } from 'node:crypto'
import { settingsRepo, SETTING_KEYS } from '../db/settings'
import { accountsRepo } from '../db/repositories'
import type { EmailAccount, GmailConnectResult } from '@shared/types'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo'
const SCOPES = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile'
]

interface ClientConfig {
  clientId: string
  clientSecret: string
}

function loadClientConfig(): ClientConfig {
  const clientId = settingsRepo.get(SETTING_KEYS.gmailClientId)
  const clientSecret = settingsRepo.get(SETTING_KEYS.gmailClientSecret)
  if (!clientId || !clientSecret) {
    throw new Error(
      'Google OAuth Client ID/Secret non configurati. Vai in Impostazioni → Gmail OAuth.'
    )
  }
  return { clientId, clientSecret }
}

async function startLoopbackServer(): Promise<{
  port: number
  redirectUri: string
  waitForCode: (state: string) => Promise<string>
  close: () => void
}> {
  return new Promise((resolve, reject) => {
    const server = http.createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('Impossibile aprire server di callback'))
        return
      }
      const port = address.port
      const redirectUri = `http://127.0.0.1:${port}/callback`

      const waitForCode = (state: string): Promise<string> =>
        new Promise((res, rej) => {
          server.on('request', (req, response) => {
            const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
            if (url.pathname !== '/callback') {
              response.writeHead(404).end('Not found')
              return
            }
            const code = url.searchParams.get('code')
            const returnedState = url.searchParams.get('state')
            const error = url.searchParams.get('error')

            const html = (msg: string, color: string): string =>
              `<!doctype html><html><head><meta charset="utf-8"><title>Gmail</title>
                <style>body{font-family:system-ui;background:#f8fafc;color:#0f172a;display:grid;
                place-items:center;min-height:100vh;margin:0;text-align:center}
                .card{background:white;border-radius:12px;padding:32px 40px;
                box-shadow:0 8px 30px rgba(0,0,0,0.08);max-width:420px}
                h1{color:${color};margin:0 0 8px}</style></head>
                <body><div class="card"><h1>${msg}</h1>
                <p>Puoi chiudere questa finestra.</p></div></body></html>`

            if (error) {
              response.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
              response.end(html(`Errore: ${error}`, '#dc2626'))
              rej(new Error(`OAuth: ${error}`))
              return
            }
            if (!code || returnedState !== state) {
              response.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
              response.end(html('Stato OAuth non valido', '#dc2626'))
              rej(new Error('OAuth: stato non valido'))
              return
            }
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
            response.end(html('Account collegato!', '#059669'))
            res(code)
          })
        })

      resolve({
        port,
        redirectUri,
        waitForCode,
        close: () => server.close()
      })
    })
  })
}

export async function connectGmail(): Promise<GmailConnectResult> {
  const config = loadClientConfig()
  const server = await startLoopbackServer()
  const state = randomBytes(16).toString('hex')

  const authUrl = new URL(AUTH_URL)
  authUrl.searchParams.set('client_id', config.clientId)
  authUrl.searchParams.set('redirect_uri', server.redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', SCOPES.join(' '))
  authUrl.searchParams.set('access_type', 'offline')
  authUrl.searchParams.set('prompt', 'consent')
  authUrl.searchParams.set('state', state)

  const win = new BrowserWindow({
    width: 520,
    height: 720,
    title: 'Accedi con Google',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  let resolved = false
  const cleanup = (): void => {
    server.close()
    if (!win.isDestroyed()) win.destroy()
  }

  const cancelOnClose = new Promise<never>((_, reject) => {
    win.on('closed', () => {
      if (!resolved) reject(new Error('Login Google annullato'))
    })
  })

  try {
    await win.loadURL(authUrl.toString())
    const code = await Promise.race([server.waitForCode(state), cancelOnClose])
    resolved = true

    const tokens = await exchangeCode(code, config, server.redirectUri)
    const profile = await fetchUserInfo(tokens.accessToken)

    return {
      email: profile.email,
      name: profile.name,
      refreshToken: tokens.refreshToken,
      accessToken: tokens.accessToken,
      expiresAt: tokens.expiresAt
    }
  } finally {
    cleanup()
  }
}

interface TokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
  token_type: string
}

async function exchangeCode(
  code: string,
  config: ClientConfig,
  redirectUri: string
): Promise<{ accessToken: string; refreshToken: string; expiresAt: number }> {
  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  })
  const resp = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  })
  if (!resp.ok) {
    throw new Error(`Token exchange fallito: ${resp.status} ${await resp.text()}`)
  }
  const json = (await resp.json()) as TokenResponse
  if (!json.refresh_token) {
    throw new Error('Refresh token non ricevuto. Revoca l\'app su Google e riprova.')
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + (json.expires_in - 60) * 1000
  }
}

async function fetchUserInfo(accessToken: string): Promise<{ email: string; name?: string }> {
  const resp = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` }
  })
  if (!resp.ok) throw new Error(`Userinfo: ${resp.status} ${await resp.text()}`)
  const json = (await resp.json()) as { email: string; name?: string }
  return json
}

export async function refreshAccessToken(account: EmailAccount): Promise<string> {
  if (!account.oauth?.refreshToken) {
    throw new Error('Account senza refresh token')
  }
  if (account.oauth.accessToken && account.oauth.expiresAt && account.oauth.expiresAt > Date.now()) {
    return account.oauth.accessToken
  }
  const config = loadClientConfig()
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: account.oauth.refreshToken,
    grant_type: 'refresh_token'
  })
  const resp = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  })
  if (!resp.ok) {
    throw new Error(`Refresh fallito: ${resp.status} ${await resp.text()}`)
  }
  const json = (await resp.json()) as TokenResponse
  const expiresAt = Date.now() + (json.expires_in - 60) * 1000
  accountsRepo.updateTokens(account.id, {
    accessToken: json.access_token,
    expiresAt,
    refreshToken: json.refresh_token
  })
  return json.access_token
}
