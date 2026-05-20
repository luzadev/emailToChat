import { getDb } from './database'

export const settingsRepo = {
  get(key: string): string | undefined {
    const row = getDb().prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row?.value
  },
  set(key: string, value: string | null): void {
    if (value == null || value === '') {
      getDb().prepare('DELETE FROM app_settings WHERE key = ?').run(key)
      return
    }
    getDb()
      .prepare(
        'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value)
  },
  all(): Record<string, string> {
    const rows = getDb().prepare('SELECT key, value FROM app_settings').all() as {
      key: string
      value: string
    }[]
    return Object.fromEntries(rows.map((r) => [r.key, r.value]))
  }
}

export const SETTING_KEYS = {
  gmailClientId: 'gmail.oauth.clientId',
  gmailClientSecret: 'gmail.oauth.clientSecret',
  telegramApiId: 'telegram.mtproto.apiId',
  telegramApiHash: 'telegram.mtproto.apiHash'
} as const
