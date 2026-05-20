import { dialog, BrowserWindow } from 'electron'
import { readFileSync } from 'fs'
import { extname } from 'path'
import { contactsRepo } from '../db/repositories'
import type { Contact } from '@shared/types'

export interface ImportResult {
  added: number
  skipped: number
  total: number
  errors: string[]
  source: string
}

type Candidate = Omit<Contact, 'id' | 'createdAt'>

export async function importContactsDialog(parent?: BrowserWindow): Promise<ImportResult | null> {
  const win = parent ?? BrowserWindow.getFocusedWindow() ?? undefined
  const result = await dialog.showOpenDialog(win!, {
    title: 'Importa rubrica',
    properties: ['openFile'],
    filters: [
      { name: 'Rubrica', extensions: ['csv', 'vcf', 'vcard', 'ics'] },
      { name: 'CSV', extensions: ['csv'] },
      { name: 'vCard', extensions: ['vcf', 'vcard'] },
      { name: 'iCalendar (con vCard)', extensions: ['ics'] }
    ]
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return importFromFile(result.filePaths[0])
}

export function importFromFile(filePath: string): ImportResult {
  const content = readFileSync(filePath, 'utf8')
  const ext = extname(filePath).toLowerCase()
  let candidates: Candidate[] = []
  const errors: string[] = []
  try {
    if (ext === '.csv') {
      candidates = parseCsvContacts(content)
    } else if (ext === '.vcf' || ext === '.vcard') {
      candidates = parseVCards(content)
    } else if (ext === '.ics') {
      candidates = parseVCards(content)
      if (candidates.length === 0) {
        errors.push('Il file .ics non contiene blocchi VCARD (è un calendario, non una rubrica).')
      }
    } else {
      // Try to detect by content
      if (/BEGIN:VCARD/i.test(content)) candidates = parseVCards(content)
      else candidates = parseCsvContacts(content)
    }
  } catch (err) {
    errors.push((err as Error).message)
  }

  let added = 0
  let skipped = 0
  const existing = contactsRepo.list()

  for (const cand of candidates) {
    const duplicate = existing.find((c) => isDuplicate(c, cand))
    if (duplicate) {
      skipped++
      continue
    }
    try {
      contactsRepo.create(cand)
      existing.push({ ...cand, id: -1, createdAt: '' })
      added++
    } catch (err) {
      errors.push(`Errore su "${cand.displayName}": ${(err as Error).message}`)
    }
  }

  return { added, skipped, total: candidates.length, errors, source: filePath }
}

function isDuplicate(a: Contact, b: Candidate): boolean {
  if (a.displayName.trim().toLowerCase() === b.displayName.trim().toLowerCase()) return true
  if (b.emails.length && a.emails.some((e) => b.emails.includes(e))) return true
  if (b.whatsappNumber && a.whatsappNumber && a.whatsappNumber === b.whatsappNumber) return true
  return false
}

// ----------------- vCard parser -----------------

export function parseVCards(content: string): Candidate[] {
  // Unfold lines (vCard 3.0/4.0 line continuation: CRLF + space/tab)
  const unfolded = content.replace(/\r?\n[ \t]/g, '')
  const lines = unfolded.split(/\r?\n/)
  const out: Candidate[] = []
  let current: Partial<Candidate> | null = null

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    const upper = line.toUpperCase()
    if (upper === 'BEGIN:VCARD') {
      current = { displayName: '', emails: [] }
      continue
    }
    if (upper === 'END:VCARD') {
      if (current && current.displayName) {
        out.push({
          displayName: current.displayName,
          emails: current.emails ?? [],
          telegramChatId: current.telegramChatId,
          whatsappNumber: current.whatsappNumber,
          notes: current.notes
        })
      }
      current = null
      continue
    }
    if (!current) continue

    const sepIdx = line.indexOf(':')
    if (sepIdx === -1) continue
    const meta = line.slice(0, sepIdx)
    const value = decodeVCardValue(line.slice(sepIdx + 1), meta)
    const tag = meta.split(';')[0].toUpperCase()

    if (tag === 'FN' && value) {
      current.displayName = value
    } else if (tag === 'N' && !current.displayName) {
      // Family;Given;Additional;Prefix;Suffix
      const parts = value.split(';').map((p) => p.trim())
      current.displayName = [parts[1], parts[0]].filter(Boolean).join(' ')
    } else if (tag === 'EMAIL' && value) {
      const email = value.replace(/^mailto:/i, '').trim()
      if (email.includes('@')) current.emails!.push(email)
    } else if (tag === 'TEL' && value) {
      const digits = value.replace(/\D/g, '')
      if (digits && !current.whatsappNumber) current.whatsappNumber = digits
    } else if (tag === 'NOTE' && value) {
      current.notes = (current.notes ? current.notes + '\n' : '') + value
    } else if (tag.startsWith('X-TELEGRAM') && value) {
      current.telegramChatId = value
    }
  }
  return out
}

function decodeVCardValue(value: string, meta: string): string {
  const enc = /ENCODING=QUOTED-PRINTABLE/i.test(meta)
  if (enc) {
    return value.replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  }
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
}

// ----------------- CSV parser -----------------

export function parseCsvContacts(content: string): Candidate[] {
  const rows = parseCsv(content)
  if (rows.length < 2) return []
  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const out: Candidate[] = []

  const findIdx = (...names: string[]): number => {
    for (const n of names) {
      const idx = headers.indexOf(n)
      if (idx >= 0) return idx
    }
    return -1
  }
  const findAllIdx = (re: RegExp): number[] => {
    const out: number[] = []
    headers.forEach((h, i) => {
      if (re.test(h)) out.push(i)
    })
    return out
  }

  const nameIdx = findIdx('name', 'display name', 'full name', 'fullname')
  const firstIdx = findIdx('first name', 'given name', 'firstname')
  const lastIdx = findIdx('last name', 'family name', 'surname', 'lastname')
  // Match any column with "email" or "e-mail" that holds the address (value), skip type/label
  const emailIdxs = findAllIdx(/(email|e-mail)/).filter((i) => {
    const h = headers[i]
    return !/type|label/.test(h)
  })
  const phoneIdxs = findAllIdx(/(phone|mobile|cell)/).filter((i) => !/type|label/.test(headers[i]))
  const telegramIdx = findIdx('telegram', 'telegram chat id', 'telegram_chat_id')
  const whatsappIdx = findIdx('whatsapp', 'whatsapp number', 'whatsapp_number')
  const notesIdx = findIdx('notes', 'note')

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r]
    if (row.every((c) => !c?.trim())) continue
    const get = (i: number): string => (i >= 0 && i < row.length ? (row[i] ?? '').trim() : '')

    let name = get(nameIdx)
    if (!name) name = [get(firstIdx), get(lastIdx)].filter(Boolean).join(' ').trim()
    if (!name) continue

    const emails: string[] = []
    for (const i of emailIdxs) {
      const v = get(i)
      if (v) {
        for (const part of v.split(/[,;]\s*/)) {
          if (part.includes('@')) emails.push(part.trim())
        }
      }
    }

    let phone = ''
    for (const i of phoneIdxs) {
      const v = get(i)
      if (v) {
        phone = v
        break
      }
    }
    const whatsapp = get(whatsappIdx) || phone
    out.push({
      displayName: name,
      emails: [...new Set(emails)],
      telegramChatId: get(telegramIdx) || undefined,
      whatsappNumber: whatsapp ? whatsapp.replace(/\D/g, '') : undefined,
      notes: get(notesIdx) || undefined
    })
  }
  return out
}

function parseCsv(content: string): string[][] {
  // Strip BOM
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1)
  // Detect delimiter (comma vs semicolon)
  const firstLine = content.split(/\r?\n/, 1)[0]
  const delim = firstLine.split(';').length > firstLine.split(',').length ? ';' : ','

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuote = false
  for (let i = 0; i < content.length; i++) {
    const c = content[i]
    if (inQuote) {
      if (c === '"' && content[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') {
        inQuote = false
      } else {
        cell += c
      }
    } else {
      if (c === '"') inQuote = true
      else if (c === delim) {
        row.push(cell)
        cell = ''
      } else if (c === '\n') {
        row.push(cell)
        rows.push(row)
        row = []
        cell = ''
      } else if (c === '\r') {
        // skip
      } else cell += c
    }
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}
