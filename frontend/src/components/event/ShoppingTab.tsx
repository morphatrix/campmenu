import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Printer, Search, Share2, Store, ShoppingBasket } from 'lucide-react'
import EmptyState from '../ui/EmptyState'
import { api } from '../../lib/api'
import { useLive } from '../../context/LiveContext'
import { displayName } from '../../lib/types'
import type { Event, EventParticipant, ShoppingLine, SiteConfig } from '../../lib/types'
import ShoppingPrint from './ShoppingPrint'
import { useShoppingShare } from '../../lib/useShoppingShare'
import { daySegments, isDaySegmentBought, remainingQty, toggleDaySegment } from '../../lib/shopping'

const STANDARD = ['Drive', 'Station']

type ShoppingPatch = Partial<ShoppingLine> & { clearBroughtBy?: boolean }
type SortMode = 'category' | 'day' | 'alpha' | 'list'
type GroupItem = { line: ShoppingLine; qty: number; dayKey?: string }

export default function ShoppingTab({ event }: { event: Event }) {
  const { t, i18n } = useTranslation()
  const [lines, setLines] = useState<ShoppingLine[]>([])
  const [byAisle, setByAisle] = useState(false)
  const [sortMode, setSortMode] = useState<SortMode>('category')
  const [search, setSearch] = useState('')
  const [aiEnabled, setAiEnabled] = useState(false)
  const participants = (event.participants ?? []).filter((p) => p.user)
  const [printing, setPrinting] = useState(false)
  const { share, labels, userName, name, dates } = useShoppingShare(event, lines, participants, byAisle && sortMode === 'category')

  useEffect(() => {
    if (!printing) return
    const done = () => { document.body.classList.remove('printing-shopping'); setPrinting(false) }
    document.body.classList.add('printing-shopping')
    window.addEventListener('afterprint', done, { once: true })
    const h = window.setTimeout(() => window.print(), 50)
    return () => { window.clearTimeout(h); window.removeEventListener('afterprint', done); document.body.classList.remove('printing-shopping') }
  }, [printing])

  useEffect(() => { api.get<SiteConfig>('/config').then((c) => setAiEnabled(!!c.aiEnabled)).catch(() => {}) }, [])

  async function load() {
    const res = await api.get<ShoppingLine[]>(`/events/${event.id}/shopping`)
    res.sort((a, b) => Number(a.bought) - Number(b.bought) || a.name.localeCompare(b.name))
    setLines(res)
  }
  useEffect(() => { load() }, [event.id])
  useLive(load)

  async function update(line: ShoppingLine, patch: ShoppingPatch) {
    setLines((ls) => ls.map((l) => {
      if (l !== line) return l
      const m = { ...l, ...patch }
      if (patch.boughtQuantity !== undefined) m.bought = l.quantity > 0 && patch.boughtQuantity >= l.quantity
      return m
    }))
    await api.patch(`/events/${event.id}/shopping`, {
      section: line.section, name: line.name, unit: line.unit, ingredientId: line.ingredientId ?? null, ...patch,
    })
  }

  function dayLabel(dayIndex: number): string {
    const d = new Date(event.startDate)
    d.setDate(d.getDate() + dayIndex)
    const weekday = d.toLocaleDateString(i18n.language, { weekday: 'long' })
    const date = d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })
    return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${date}`
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? lines.filter((l) => l.name.toLowerCase().includes(q)) : lines
  }, [lines, search])

  // Grouping depends on the chosen sort mode: by section/aisle (default), by
  // event day, by source list, or a single flat alphabetical list. Lines that
  // span several days/lists appear in each relevant group (same object, so
  // edits stay in sync); lines with no day/list info fall into a catch-all.
  // In day mode, the displayed quantity is that day's slice (dayQuantities),
  // not the line's overall total — the checkbox/update still target the
  // full line since "bought" is a single decision for the whole ingredient.
  const groups = useMemo(() => {
    // Outside day mode a line is a single row: show what's left to buy once
    // any partial purchase (made from the day view) is deducted.
    const dispQty = (l: ShoppingLine) => (l.boughtQuantity > 0 ? remainingQty(l) : l.quantity)
    if (sortMode === 'alpha') {
      const sorted = [...filtered].sort((a, b) => a.name.localeCompare(b.name))
      return sorted.length > 0
        ? [['', sorted.map((l) => ({ line: l, qty: dispQty(l) }))] as [string, GroupItem[]]]
        : []
    }
    if (sortMode === 'day') {
      const map = new Map<string, GroupItem[]>()
      for (const l of filtered) {
        for (const seg of daySegments(l)) {
          if (!map.has(seg.key)) map.set(seg.key, [])
          map.get(seg.key)!.push({ line: l, qty: seg.qty, dayKey: seg.key })
        }
      }
      return [...map.entries()]
        .sort((a, b) => (a[0] === 'other' ? 1 : b[0] === 'other' ? -1 : Number(a[0]) - Number(b[0])))
        .map(([key, items]) => [key === 'other' ? t('shopping.otherDay') : dayLabel(Number(key)), items] as [string, GroupItem[]])
    }
    if (sortMode === 'list') {
      const map = new Map<string, GroupItem[]>()
      for (const l of filtered) {
        for (const name of l.lists && l.lists.length > 0 ? l.lists : [t('shopping.general')]) {
          if (!map.has(name)) map.set(name, [])
          map.get(name)!.push({ line: l, qty: dispQty(l) })
        }
      }
      return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    }
    const map = new Map<string, GroupItem[]>()
    for (const l of filtered) {
      const key = byAisle ? (l.aisle || t('shopping.otherAisle')) : (l.section || '')
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push({ line: l, qty: dispQty(l) })
    }
    return [...map.entries()].sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : a[0].localeCompare(b[0])))
  }, [filtered, sortMode, byAisle, t, i18n.language, event.startDate])

  if (lines.length === 0) return <EmptyState icon={ShoppingBasket} title={t('shopping.empty')} className="card" />

  const doneCount = lines.filter((l) => l.bought).length
  const pct = Math.round((doneCount / lines.length) * 100)

  return (
    <div className="space-y-5">
      {printing && (
        <ShoppingPrint title={t('offlineShare.printTitle', { name })} subtitle={dates} lines={lines}
          byAisle={byAisle && sortMode === 'category'} labels={labels} userName={userName} />
      )}
      <div className="card p-4">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="section-title">{t('shopping.title')}</h2>
          <div className="flex items-center gap-2">
            <span className="tnum text-sm font-semibold">{t('eventTabs.shopping.progress', { done: doneCount, total: lines.length })}</span>
            <button type="button" className="btn-ghost btn-sm" onClick={share}><Share2 size={14} /> {t('offlineShare.share')}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setPrinting(true)}><Printer size={14} /> {t('offlineShare.print')}</button>
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={lines.length} aria-valuenow={doneCount}>
          <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-full sm:max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder={t('shopping.search')} aria-label={t('shopping.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label htmlFor="shopping-sort" className="shrink-0 text-sm text-muted">{t('shopping.sortBy')}</label>
          <select id="shopping-sort" className="input min-w-0 flex-1 sm:w-auto sm:flex-none" value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
            <option value="category">{t('shopping.sortCategory')}</option>
            <option value="day">{t('shopping.sortDay')}</option>
            <option value="alpha">{t('shopping.sortAlpha')}</option>
            <option value="list">{t('shopping.sortList')}</option>
          </select>
          {aiEnabled && sortMode === 'category' && (
            <button
              type="button"
              aria-pressed={byAisle}
              onClick={() => setByAisle((v) => !v)}
              className={`btn min-h-[40px] shrink-0 border px-3 ${byAisle ? 'border-brand bg-brand text-brand-fg' : 'border-border bg-card text-muted hover:text-fg'}`}
            >
              <Store size={14} /> {t('shopping.byAisle')}
            </button>
          )}
        </div>
      </div>
      {groups.length === 0 && <EmptyState icon={Search} title={t('shopping.noResults')} className="card" />}
      {groups.map(([label, items]) => {
        const groupDone = items.filter(({ line, dayKey }) => (dayKey ? isDaySegmentBought(line, dayKey) : line.bought)).length
        return (
          <section key={label || '__general__'} className="card overflow-hidden">
            {sortMode !== 'alpha' && (
              <header className="flex items-center justify-between gap-3 border-b border-border bg-sunken/50 px-4 py-2.5">
                <h3 className="section-title text-base">{label || t('shopping.general')}</h3>
                <span className="tnum text-xs font-semibold text-muted">{t('eventTabs.shopping.groupProgress', { done: groupDone, total: items.length })}</span>
              </header>
            )}
            <ul className="divide-y divide-border">
              {items.map(({ line, qty, dayKey }, i) => {
                const rowBought = dayKey ? isDaySegmentBought(line, dayKey) : line.bought
                function onCheck(checked: boolean) {
                  const boughtQuantity = dayKey ? toggleDaySegment(line, dayKey, checked) : (checked ? line.quantity : 0)
                  update(line, { boughtQuantity })
                }
                return (
                  <li
                    key={`${label}|${line.name}|${line.unit}|${i}`}
                    className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-2 py-1.5 md:grid-cols-[44px_minmax(0,1fr)_auto_190px_220px] md:px-3"
                  >
                    <label className="flex h-11 w-11 cursor-pointer items-center justify-center" title={t('shopping.bought')}>
                      <input
                        type="checkbox" className="h-6 w-6 cursor-pointer accent-brand"
                        checked={rowBought} aria-label={t('eventTabs.shopping.check', { name: line.name })}
                        onChange={(e) => onCheck(e.target.checked)}
                      />
                    </label>
                    <span className={`min-w-0 font-medium [overflow-wrap:anywhere] ${rowBought ? 'text-muted line-through' : ''}`}>{line.name}</span>
                    <span className={`flex items-baseline justify-end gap-1 whitespace-nowrap pr-1 ${rowBought ? 'text-muted' : ''}`}>
                      <span className="tnum font-display text-base font-semibold">{qty}</span>
                      <span className="text-sm text-muted">{line.unit}</span>
                      {sortMode !== 'day' && line.boughtQuantity > 0 && !line.bought && (
                        <span className="ml-1 text-xs text-accent">{t('shopping.outOf', { n: line.quantity, unit: line.unit })}</span>
                      )}
                    </span>
                    <div className="col-span-2 col-start-2 md:col-span-1 md:col-start-auto">
                      <SupplySelect line={line} participants={participants} onUpdate={(patch) => update(line, patch)} />
                    </div>
                    <div className="col-span-2 col-start-2 pb-1 md:col-span-1 md:col-start-auto md:pb-0">
                      <input
                        className="input input-sm" placeholder={t('shopping.observation')}
                        aria-label={t('eventTabs.shopping.observationAria', { name: line.name })}
                        defaultValue={line.observation} onBlur={(e) => update(line, { observation: e.target.value })}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function SupplySelect({
  line, participants, onUpdate,
}: {
  line: ShoppingLine
  participants: EventParticipant[]
  onUpdate: (patch: ShoppingPatch) => void
}) {
  const { t } = useTranslation()

  function currentMode(): string {
    if (line.broughtBy) return `user:${line.broughtBy}`
    if (STANDARD.includes(line.source)) return line.source
    if (line.source) return '__other__'
    return ''
  }
  const [mode, setMode] = useState(currentMode())
  const [otherText, setOtherText] = useState(line.broughtBy || STANDARD.includes(line.source) ? '' : line.source)

  function onSelect(value: string) {
    setMode(value)
    if (value === '') onUpdate({ source: '', clearBroughtBy: true })
    else if (STANDARD.includes(value)) onUpdate({ source: value, clearBroughtBy: true })
    else if (value.startsWith('user:')) onUpdate({ broughtBy: value.slice(5), source: '' })
  }

  return (
    <div className="flex items-center gap-1">
      <select className="input input-sm min-w-0 flex-1" aria-label={t('eventTabs.shopping.supplyAria', { name: line.name })} value={mode} onChange={(e) => onSelect(e.target.value)}>
        <option value="">—</option>
        {STANDARD.map((s) => <option key={s} value={s}>{s}</option>)}
        {participants.map((p) => (
          <option key={p.id} value={`user:${p.userId}`}>{t('shopping.broughtByName', { name: displayName(p.user) })}</option>
        ))}
        <option value="__other__">{t('shopping.other')}</option>
      </select>
      {mode === '__other__' && (
        <input className="input input-sm w-28" placeholder={t('shopping.otherPlaceholder')} defaultValue={otherText}
          onChange={(e) => setOtherText(e.target.value)} onBlur={(e) => onUpdate({ source: e.target.value, clearBroughtBy: true })} />
      )}
    </div>
  )
}
