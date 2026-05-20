import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChannelType, Contact } from '@shared/types'

interface Props {
  channel: ChannelType
  contacts: Contact[]
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
}

interface Option {
  contactId: number
  contactName: string
  value: string
  label: string
}

function buildOptions(channel: ChannelType, contacts: Contact[]): Option[] {
  const opts: Option[] = []
  for (const c of contacts) {
    if (channel === 'smtp') {
      for (const email of c.emails) {
        opts.push({
          contactId: c.id,
          contactName: c.displayName,
          value: email,
          label: `${c.displayName} <${email}>`
        })
      }
    } else if (channel === 'telegram' && c.telegramChatId) {
      opts.push({
        contactId: c.id,
        contactName: c.displayName,
        value: c.telegramChatId,
        label: `${c.displayName}  ·  ${c.telegramChatId}`
      })
    } else if (channel === 'telegram_user' && c.whatsappNumber) {
      // Reuse phone number field: MTProto sends to numbers (with +)
      opts.push({
        contactId: c.id,
        contactName: c.displayName,
        value: `+${c.whatsappNumber}`,
        label: `${c.displayName}  ·  +${c.whatsappNumber}`
      })
    } else if (channel === 'whatsapp' && c.whatsappNumber) {
      opts.push({
        contactId: c.id,
        contactName: c.displayName,
        value: c.whatsappNumber,
        label: `${c.displayName}  ·  +${c.whatsappNumber}`
      })
    }
  }
  return opts
}

export function ContactPicker({
  channel,
  contacts,
  value,
  onChange,
  placeholder,
  autoFocus
}: Props): JSX.Element {
  const [focused, setFocused] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const options = useMemo(() => buildOptions(channel, contacts), [channel, contacts])

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase()
    if (!q) return options.slice(0, 8)
    return options
      .filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          o.value.toLowerCase().includes(q) ||
          o.contactName.toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [options, value])

  useEffect(() => {
    setHighlight(0)
  }, [value, channel])

  useEffect(() => {
    const onDoc = (e: MouseEvent): void => {
      if (!wrapperRef.current?.contains(e.target as Node)) setFocused(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const selectedContact = useMemo(() => {
    const trimmed = value.trim().toLowerCase()
    if (!trimmed) return undefined
    return options.find((o) => o.value.toLowerCase() === trimmed)
  }, [options, value])

  const pick = (o: Option): void => {
    onChange(o.value)
    setFocused(false)
    inputRef.current?.blur()
  }

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (!focused || filtered.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((h) => Math.min(h + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      if (filtered[highlight]) {
        e.preventDefault()
        pick(filtered[highlight])
      }
    } else if (e.key === 'Escape') {
      setFocused(false)
    }
  }

  const showDropdown = focused && filtered.length > 0

  return (
    <div ref={wrapperRef} className="relative">
      <input
        ref={inputRef}
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onKeyDown={handleKey}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        spellCheck={false}
      />
      {selectedContact && !focused && (
        <div className="mt-1 text-xs text-slate-500">
          ☺ <span className="font-medium text-slate-700">{selectedContact.contactName}</span>
        </div>
      )}
      {showDropdown && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {filtered.map((o, idx) => (
            <li
              key={`${o.contactId}-${o.value}`}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(o)
              }}
              onMouseEnter={() => setHighlight(idx)}
              className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm ${
                idx === highlight ? 'bg-brand-50 text-brand-700' : 'hover:bg-slate-50'
              }`}
            >
              <span className="font-medium">{o.contactName}</span>
              <span className="ml-3 truncate text-xs text-slate-500">{o.value}</span>
            </li>
          ))}
          {value.trim() && (
            <li className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
              Premi <kbd className="rounded bg-slate-100 px-1">Invio</kbd> per selezionare, o
              continua a scrivere per inserire un valore libero
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
