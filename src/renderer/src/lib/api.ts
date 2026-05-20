import type { IpcResponse } from '@shared/types'

export async function unwrap<T>(p: Promise<IpcResponse<T>>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.error || 'Errore sconosciuto')
  return r.data as T
}
