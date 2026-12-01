import { useEffect, useRef, useSyncExternalStore } from 'react'
import { api, ApiError } from './api'
import type { ShoppingLine, TabArticle } from './types'

// Offline support for the /m shopping page: read cache (last good GET copy)
// and a persistent FIFO queue of writes replayed when the network is back.

const PREFIX = 'cm-offline:'
const QUEUE_KEY = `${PREFIX}__queue`

export type QueuedWrite = {
  id: string
  method: 'POST' | 'PATCH' | 'DELETE'
  path: string
  body?: any
  ts: number
  tempId?: string // client-side id of an article created offline
}

// ---- storage ---------------------------------------------------------------

function readCache<T>(path: string): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + path)
    return raw ? (JSON.parse(raw).data as T) : undefined
  } catch { return undefined }
}
export function writeCache(path: string, data: unknown) {
  try { localStorage.setItem(PREFIX + path, JSON.stringify({ ts: Date.now(), data })) } catch { /* quota / private mode */ }
}
// Drops cached reads and the write queue (logout: never replay one user's
// pending writes under another session; logout is refused while offline).
export function clearOfflineCache() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
  } catch { /* ignore */ }
  emit()
}

export function readQueue(): QueuedWrite[] {
  try {
    const q = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]')
    return Array.isArray(q) ? q : []
  } catch { return [] }
}
function saveQueue(q: QueuedWrite[]) {
  try {
    if (q.length === 0) localStorage.removeItem(QUEUE_KEY)
    else localStorage.setItem(QUEUE_KEY, JSON.stringify(q))
  } catch { /* ignore */ }
  emit()
}

// ---- status store ----------------------------------------------------------

type Snap = { offline: boolean; pending: number }
let netFail = false
const listeners = new Set<() => void>()
function compute(): Snap { return { offline: !navigator.onLine || netFail, pending: readQueue().length } }
let snap: Snap = compute()
function emit() {
  const n = compute()
  if (n.offline !== snap.offline || n.pending !== snap.pending) {
    snap = n
    listeners.forEach((f) => f())
  }
}
function setNetFail(v: boolean) { if (netFail !== v) { netFail = v; emit() } }
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { netFail = false; emit() })
  window.addEventListener('offline', emit)
}
function subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }
export function useOfflineStatus(): Snap { return useSyncExternalStore(subscribe, () => snap) }

export const isNetworkError = (e: unknown) => !(e instanceof ApiError)

// ---- cached reads ----------------------------------------------------------

export async function cachedGet<T>(path: string): Promise<T> {
  try {
    const d = await api.get<T>(path)
    setNetFail(false)
    writeCache(path, d)
    return d
  } catch (e) {
    if (isNetworkError(e)) {
      setNetFail(true)
      const c = readCache<T>(path)
      if (c !== undefined) return c
    }
    throw e
  }
}

// ---- writes ----------------------------------------------------------------

function send(method: QueuedWrite['method'], path: string, body?: unknown) {
  return method === 'POST' ? api.post(path, body) : method === 'PATCH' ? api.patch(path, body) : api.del(path)
}
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
export const newTempId = () => `tmp-${uid()}`
export const isTempId = (id: string) => id.startsWith('tmp-')

let inflight: string | null = null

function enqueue(w: Omit<QueuedWrite, 'id' | 'ts'>) {
  let q = readQueue()
  const itemMatch = /^\/adhoc-items\/([^/]+)$/.exec(w.path)
  if (itemMatch && isTempId(itemMatch[1])) {
    // The article only exists locally: fold the change into its pending POST.
    const tid = itemMatch[1]
    if (w.method === 'DELETE') q = q.filter((x) => x.tempId !== tid)
    else q = q.map((x) => (x.tempId === tid && x.id !== inflight ? { ...x, body: { ...x.body, ...w.body } } : x))
    saveQueue(q)
    return
  }
  if (w.method === 'DELETE' && itemMatch) {
    q = q.filter((x) => !(x.path === w.path && x.method === 'PATCH' && x.id !== inflight))
  } else if (w.method === 'PATCH') {
    const same = (x: QueuedWrite) => {
      if (x.method !== 'PATCH' || x.path !== w.path || x.id === inflight) return false
      if (!/\/shopping$/.test(w.path)) return true
      return x.body.section === w.body.section && x.body.name === w.body.name && x.body.unit === w.body.unit
    }
    const i = q.findIndex(same)
    if (i >= 0) {
      const merged = { ...q[i].body, ...w.body }
      if ('broughtBy' in w.body && !('clearBroughtBy' in w.body)) delete merged.clearBroughtBy
      if (w.body.clearBroughtBy) delete merged.broughtBy
      q[i] = { ...q[i], body: merged }
      saveQueue(q)
      return
    }
  }
  q.push({ ...w, id: uid(), ts: Date.now() })
  saveQueue(q)
}

// Sends a write now, or queues it when the network is unavailable (never for
// HTTP errors, which are thrown). Resolves { queued } so callers can stay optimistic.
export async function offlineWrite<T = unknown>(
  method: QueuedWrite['method'], path: string, body?: unknown, tempId?: string,
): Promise<{ queued: boolean; data?: T }> {
  const itemMatch = /^\/adhoc-items\/([^/]+)$/.exec(path)
  const local = !!itemMatch && isTempId(itemMatch[1])
  if (!local && readQueue().length === 0 && navigator.onLine) {
    try {
      const data = (await send(method, path, body)) as T
      setNetFail(false)
      return { queued: false, data }
    } catch (e) {
      if (!isNetworkError(e)) throw e
      setNetFail(true)
    }
  }
  enqueue({ method, path, body, tempId })
  if (navigator.onLine && !netFail) window.dispatchEvent(new Event('cm-offline-kick'))
  return { queued: true }
}

// ---- replay ----------------------------------------------------------------

let flushing = false
export type FlushResult = { sent: number; rejected: string[]; remaining: number }

export async function flushQueue(): Promise<FlushResult | null> {
  if (flushing || !navigator.onLine || readQueue().length === 0) return null
  flushing = true
  let sent = 0
  const rejected: string[] = []
  try {
    for (;;) {
      const it = readQueue()[0]
      if (!it) break
      inflight = it.id
      try {
        await send(it.method, it.path, it.body)
        sent++
      } catch (e) {
        if (e instanceof ApiError) {
          // Retry later on server errors, expired session, throttling.
          if (e.status >= 500 || e.status === 401 || e.status === 408 || e.status === 429) break
          rejected.push(e.message)
        } else {
          setNetFail(true)
          break
        }
      }
      saveQueue(readQueue().filter((x) => x.id !== it.id))
    }
  } finally {
    inflight = null
    flushing = false
  }
  if (sent > 0) setNetFail(false)
  return { sent, rejected, remaining: readQueue().length }
}

// Replays the queue on mount, on `online`, and every 30 s while non-empty.
export function useOfflineSync(enabled: boolean, onDone: (r: FlushResult) => void) {
  const cb = useRef(onDone)
  cb.current = onDone
  useEffect(() => {
    if (!enabled) return
    const run = async () => {
      const r = await flushQueue()
      if (r && (r.sent > 0 || r.rejected.length > 0)) cb.current(r)
    }
    run()
    const iv = window.setInterval(() => { if (readQueue().length > 0) run() }, 30000)
    window.addEventListener('online', run)
    window.addEventListener('cm-offline-kick', run)
    return () => {
      window.clearInterval(iv)
      window.removeEventListener('online', run)
      window.removeEventListener('cm-offline-kick', run)
    }
  }, [enabled])
}

// ---- overlays: show pending writes on top of fetched data ------------------

export function overlayShopping(eventId: string, lines: ShoppingLine[]): ShoppingLine[] {
  const path = `/events/${eventId}/shopping`
  const pend = readQueue().filter((x) => x.method === 'PATCH' && x.path === path)
  if (pend.length === 0) return lines
  return lines.map((l) => {
    let m = l
    for (const p of pend) {
      const b = p.body
      if (b.section !== l.section || b.name !== l.name || b.unit !== l.unit) continue
      const { section, name, unit, ingredientId, clearBroughtBy, ...patch } = b
      m = { ...m, ...patch }
      if (clearBroughtBy) m.broughtBy = null
      if (patch.boughtQuantity !== undefined) m.bought = m.quantity > 0 && patch.boughtQuantity >= m.quantity
    }
    return m
  })
}

export function overlayAdhoc<L extends { id: string; articles?: TabArticle[] }>(lists: L[]): L[] {
  const q = readQueue()
  if (q.length === 0) return lists
  return lists.map((l) => {
    let arts = [...(l.articles ?? [])]
    for (const x of q) {
      const post = /^\/adhoc-lists\/([^/]+)\/items$/.exec(x.path)
      const item = /^\/adhoc-items\/([^/]+)$/.exec(x.path)
      if (x.method === 'POST' && post && post[1] === l.id && x.tempId) {
        if (!arts.some((a) => a.id === x.tempId)) {
          arts.push({ id: x.tempId, tabId: l.id, name: x.body.name, unit: x.body.unit, section: '', qtyPerLevel: {}, allowCustomQty: false, quantity: x.body.quantity, position: 9999 } as TabArticle)
        }
      } else if (item && x.method === 'DELETE') {
        arts = arts.filter((a) => a.id !== item[1])
      } else if (item && x.method === 'PATCH') {
        arts = arts.map((a) => (a.id === item[1] ? { ...a, ...x.body } : a))
      }
    }
    return { ...l, articles: arts }
  })
}
