import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import type { AiProviderConfig, Message, AiAnalysis } from '@shared/types'
import { aiRepo, aiProvidersRepo } from '../db/repositories'

export type AiTask = 'summarize' | 'classify' | 'extract' | 'reply'

const DEFAULT_CATEGORIES = [
  'fattura',
  'spam',
  'newsletter',
  'lavoro',
  'personale',
  'notifica',
  'importante',
  'altro'
]

interface CompletionInput {
  system: string
  user: string
  jsonMode?: boolean
}

interface CompletionOutput {
  text: string
  provider: string
  model: string
}

export class AiService {
  async complete(provider: AiProviderConfig, input: CompletionInput): Promise<CompletionOutput> {
    switch (provider.provider) {
      case 'anthropic':
        return this.completeAnthropic(provider, input)
      case 'openai':
        return this.completeOpenAI(provider, input)
      case 'ollama':
        return this.completeOllama(provider, input)
      default:
        throw new Error(`Provider AI non supportato: ${provider.provider}`)
    }
  }

  private async completeAnthropic(
    p: AiProviderConfig,
    input: CompletionInput
  ): Promise<CompletionOutput> {
    if (!p.apiKey) throw new Error('API key Anthropic mancante')
    const client = new Anthropic({ apiKey: p.apiKey, baseURL: p.baseUrl })
    const resp = await client.messages.create({
      model: p.model,
      max_tokens: 2048,
      system: input.system,
      messages: [{ role: 'user', content: input.user }]
    })
    const block = resp.content.find((b) => b.type === 'text')
    const text = block && block.type === 'text' ? block.text : ''
    return { text, provider: p.provider, model: p.model }
  }

  private async completeOpenAI(
    p: AiProviderConfig,
    input: CompletionInput
  ): Promise<CompletionOutput> {
    if (!p.apiKey) throw new Error('API key OpenAI mancante')
    const client = new OpenAI({ apiKey: p.apiKey, baseURL: p.baseUrl })
    const resp = await client.chat.completions.create({
      model: p.model,
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user }
      ],
      response_format: input.jsonMode ? { type: 'json_object' } : undefined
    })
    const text = resp.choices[0]?.message?.content ?? ''
    return { text, provider: p.provider, model: p.model }
  }

  private async completeOllama(
    p: AiProviderConfig,
    input: CompletionInput
  ): Promise<CompletionOutput> {
    const baseUrl = p.baseUrl || 'http://localhost:11434'
    const resp = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: p.model,
        stream: false,
        messages: [
          { role: 'system', content: input.system },
          { role: 'user', content: input.user }
        ],
        format: input.jsonMode ? 'json' : undefined
      })
    })
    if (!resp.ok) {
      throw new Error(`Ollama HTTP ${resp.status}: ${await resp.text()}`)
    }
    const json = (await resp.json()) as { message?: { content?: string } }
    return { text: json.message?.content ?? '', provider: p.provider, model: p.model }
  }

  // ---------- High-level tasks ----------

  async summarize(message: Message, provider?: AiProviderConfig): Promise<string> {
    const p = provider ?? this.requireDefault()
    const body = truncate(message.bodyText ?? stripHtml(message.bodyHtml ?? ''), 8000)
    const out = await this.complete(p, {
      system:
        'Sei un assistente che riassume email in italiano. Riassumi in massimo 3 frasi, focalizzandoti sui punti chiave e azioni richieste.',
      user: `Da: ${message.fromAddr ?? '?'}\nOggetto: ${message.subject ?? '(senza oggetto)'}\n\n${body}`
    })
    aiRepo.upsert(message.id, { provider: out.provider, model: out.model, summary: out.text.trim() })
    return out.text.trim()
  }

  async classify(message: Message, provider?: AiProviderConfig): Promise<{ category: string; labels: string[] }> {
    const p = provider ?? this.requireDefault()
    const body = truncate(message.bodyText ?? stripHtml(message.bodyHtml ?? ''), 4000)
    const out = await this.complete(p, {
      system: `Classifica email. Rispondi SOLO con JSON valido nel formato {"category": "...", "labels": ["..."]}. Le categorie ammesse sono: ${DEFAULT_CATEGORIES.join(', ')}. Le labels sono parole chiave libere (max 5).`,
      user: `Da: ${message.fromAddr ?? '?'}\nOggetto: ${message.subject ?? '(senza oggetto)'}\n\n${body}`,
      jsonMode: true
    })
    const parsed = parseJson<{ category: string; labels: string[] }>(out.text, { category: 'altro', labels: [] })
    aiRepo.upsert(message.id, {
      provider: out.provider,
      model: out.model,
      category: parsed.category,
      labels: parsed.labels ?? []
    })
    return parsed
  }

  async extract(message: Message, provider?: AiProviderConfig): Promise<Record<string, unknown>> {
    const p = provider ?? this.requireDefault()
    const body = truncate(message.bodyText ?? stripHtml(message.bodyHtml ?? ''), 8000)
    const out = await this.complete(p, {
      system:
        'Estrai informazioni strutturate da questa email. Rispondi SOLO con JSON valido. Includi quando presenti: dates (array ISO 8601), amounts (array con currency e value), action_items (array stringhe), key_entities (array nomi/aziende), deadlines (array ISO), priority ("low"|"medium"|"high"). Ometti chiavi non rilevanti.',
      user: `Oggetto: ${message.subject ?? '(senza oggetto)'}\n\n${body}`,
      jsonMode: true
    })
    const extracted = parseJson<Record<string, unknown>>(out.text, {})
    aiRepo.upsert(message.id, { provider: out.provider, model: out.model, extracted })
    return extracted
  }

  async suggestReply(message: Message, provider?: AiProviderConfig): Promise<string> {
    const p = provider ?? this.requireDefault()
    const body = truncate(message.bodyText ?? stripHtml(message.bodyHtml ?? ''), 8000)
    const out = await this.complete(p, {
      system:
        'Sei un assistente che scrive bozze di risposta professionali in italiano. Scrivi una bozza concisa, cortese e diretta. Non includere intestazioni, firma o "Caro/Gentile" se l\'email originale non li usa.',
      user: `Email ricevuta:\nDa: ${message.fromAddr ?? '?'}\nOggetto: ${message.subject ?? '(senza oggetto)'}\n\n${body}\n\nScrivi una bozza di risposta.`
    })
    aiRepo.upsert(message.id, {
      provider: out.provider,
      model: out.model,
      suggestedReply: out.text.trim()
    })
    return out.text.trim()
  }

  async test(provider: AiProviderConfig): Promise<string> {
    const out = await this.complete(provider, {
      system: 'Rispondi brevemente in italiano.',
      user: 'Di\' "OK" se ricevi questo messaggio.'
    })
    return out.text
  }

  private requireDefault(): AiProviderConfig {
    const p = aiProvidersRepo.getDefault()
    if (!p) throw new Error('Nessun provider AI predefinito configurato')
    return p
  }
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s
  return s.slice(0, max) + '\n[...troncato...]'
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseJson<T>(text: string, fallback: T): T {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed) as T
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        return JSON.parse(match[0]) as T
      } catch {
        return fallback
      }
    }
    return fallback
  }
}

export const aiService = new AiService()
export { DEFAULT_CATEGORIES }
export type { AiAnalysis }
