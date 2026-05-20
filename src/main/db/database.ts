import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { mkdirSync } from 'fs'

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (db) return db
  const dataDir = join(app.getPath('userData'), 'data')
  mkdirSync(dataDir, { recursive: true })
  const dbPath = join(dataDir, 'emailtochat.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrate(db)
  return db
}

function migrate(d: Database.Database): void {
  d.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS email_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      imap_host TEXT NOT NULL,
      imap_port INTEGER NOT NULL,
      imap_secure INTEGER NOT NULL DEFAULT 1,
      imap_user TEXT NOT NULL,
      imap_pass TEXT NOT NULL,
      smtp_host TEXT NOT NULL,
      smtp_port INTEGER NOT NULL,
      smtp_secure INTEGER NOT NULL DEFAULT 1,
      smtp_user TEXT NOT NULL,
      smtp_pass TEXT NOT NULL,
      smtp_from_name TEXT,
      smtp_from_address TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      poll_interval INTEGER NOT NULL DEFAULT 60,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS telegram_user_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      session_string TEXT,
      status TEXT NOT NULL DEFAULT 'disconnected',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS telegram_bots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      token TEXT NOT NULL,
      default_chat_id TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'disconnected',
      phone TEXT,
      default_recipient TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER,
      direction TEXT NOT NULL,
      channel TEXT NOT NULL,
      external_id TEXT,
      from_addr TEXT,
      to_addr TEXT,
      cc TEXT,
      bcc TEXT,
      subject TEXT,
      body_text TEXT,
      body_html TEXT,
      status TEXT NOT NULL DEFAULT 'received',
      error_message TEXT,
      received_at TEXT,
      sent_at TEXT,
      FOREIGN KEY (account_id) REFERENCES email_accounts(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_direction ON messages(direction);
    CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel);
    CREATE INDEX IF NOT EXISTS idx_messages_account ON messages(account_id);
    CREATE INDEX IF NOT EXISTS idx_messages_external ON messages(external_id);

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT,
      size INTEGER NOT NULL DEFAULT 0,
      path TEXT,
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      priority INTEGER NOT NULL DEFAULT 100,
      match_from_contains TEXT,
      match_to_contains TEXT,
      match_subject_contains TEXT,
      match_body_contains TEXT,
      match_has_attachment INTEGER,
      match_ai_category TEXT,
      target_channel TEXT NOT NULL,
      target_identifier TEXT NOT NULL,
      include_body INTEGER NOT NULL DEFAULT 1,
      include_attachments INTEGER NOT NULL DEFAULT 0,
      template TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      display_name TEXT NOT NULL,
      emails TEXT NOT NULL DEFAULT '[]',
      telegram_chat_id TEXT,
      whatsapp_number TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      provider TEXT NOT NULL,
      api_key TEXT,
      model TEXT NOT NULL,
      base_url TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      auto_classify INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_analysis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL,
      summary TEXT,
      category TEXT,
      labels TEXT,
      extracted TEXT,
      suggested_reply TEXT,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ai_analysis_message ON ai_analysis(message_id);
    CREATE INDEX IF NOT EXISTS idx_ai_analysis_category ON ai_analysis(category);
  `)

  // Idempotent column additions for OAuth
  addColumn(d, 'email_accounts', 'auth_type', "TEXT NOT NULL DEFAULT 'password'")
  addColumn(d, 'email_accounts', 'oauth_provider', 'TEXT')
  addColumn(d, 'email_accounts', 'oauth_refresh_token', 'TEXT')
  addColumn(d, 'email_accounts', 'oauth_access_token', 'TEXT')
  addColumn(d, 'email_accounts', 'oauth_expires_at', 'INTEGER')
  // Track last processed IMAP UID per mailbox
  addColumn(d, 'email_accounts', 'last_imap_uid', 'INTEGER')
}

function addColumn(d: Database.Database, table: string, column: string, definition: string): void {
  const info = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  if (info.some((c) => c.name === column)) return
  d.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}
