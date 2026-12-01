import type { ShoppingLine } from './types'
import { remainingQty } from './shopping'

export type ExportLabels = {
  general: string
  otherAisle: string
  broughtBy: (name: string) => string // "ramené par X"
}

export type ExportOpts = {
  title: string
  dates?: string
  includeBought?: boolean // default false
  byAisle?: boolean
  labels: ExportLabels
  userName?: (userId: string) => string | undefined
}

export type ExportGroup = { label: string; items: { line: ShoppingLine; qty: number }[] }

// Groups like the "category" sort of the screen: by section (or aisle), the
// unnamed section first, then alphabetical. Quantity = what is left to buy.
export function exportGroups(lines: ShoppingLine[], o: Pick<ExportOpts, 'includeBought' | 'byAisle' | 'labels'>): ExportGroup[] {
  const map = new Map<string, ExportGroup['items']>()
  const sorted = [...lines].sort((a, b) => a.name.localeCompare(b.name))
  for (const l of sorted) {
    if (!o.includeBought && l.bought) continue
    const key = o.byAisle ? (l.aisle || o.labels.otherAisle) : (l.section || '')
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push({ line: l, qty: l.boughtQuantity > 0 ? remainingQty(l) : l.quantity })
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : a[0].localeCompare(b[0])))
    .map(([key, items]) => ({ label: key || o.labels.general, items }))
}

export function lineLabel(line: ShoppingLine, qty: number, o: Pick<ExportOpts, 'labels' | 'userName'>): string {
  const amount = qty > 0 ? `${qty}${line.unit ? ` ${line.unit}` : ''}` : ''
  let s = amount ? `${line.name} : ${amount}` : line.name
  const who = line.broughtBy ? o.userName?.(line.broughtBy) : undefined
  if (who) s += ` (${o.labels.broughtBy(who)})`
  else if (line.source) s += ` (${line.source})`
  return s
}

export function shoppingToText(lines: ShoppingLine[], o: ExportOpts): string {
  const out: string[] = [o.title + (o.dates ? ` (${o.dates})` : '')]
  for (const g of exportGroups(lines, o)) {
    out.push('', g.label.toUpperCase())
    for (const { line, qty } of g.items) out.push(`- ${line.bought ? '[x] ' : ''}${lineLabel(line, qty, o)}`)
  }
  return out.join('\n')
}

// Native share sheet when available, clipboard otherwise.
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text })
      return 'shared'
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok ? 'copied' : 'failed'
    } catch { return 'failed' }
  }
}
