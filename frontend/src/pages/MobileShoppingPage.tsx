import { FormEvent, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CalendarDays, Check, ChefHat, ChevronRight, Eye, EyeOff, ListPlus, LogOut, Plus, Search, Share2, ShoppingCart, SlidersHorizontal, Store, Tent, Trash2, Users, WifiOff } from 'lucide-react'
import { api, ApiError, resolveAsset } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useLive } from '../context/LiveContext'
import { displayName } from '../lib/types'
import type { Event, EventParticipant, EventTab, Recipe, ShoppingLine, TabArticle, User } from '../lib/types'
import { daySegments, isDaySegmentBought, remainingQty, toggleDaySegment } from '../lib/shopping'
import Avatar from '../components/Avatar'
import UserInfoModal from '../components/UserInfoModal'
import IbanRequestsBell from '../components/IbanRequestsBell'
import Field from '../components/ui/Field'
import Menu from '../components/ui/Menu'
import EmptyState from '../components/ui/EmptyState'
import { useDialog, useToast } from '../components/ui/Feedback'
import { cachedGet, clearOfflineCache, isNetworkError, newTempId, offlineWrite, overlayAdhoc, overlayShopping, useOfflineStatus, useOfflineSync, writeCache } from '../lib/offline'
import { useShoppingShare } from '../lib/useShoppingShare'

const STANDARD = ['Drive', 'Station']

// Shared look: phone-in-one-hand, outdoors. Everything stays >= 16px / 44px.
const COLUMN = 'mx-auto w-full max-w-lg'
const SAFE_X = { paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }
const chipBase = 'inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors'
const chipOn = 'border-brand bg-brand text-brand-fg'
const chipOff = 'border-border bg-card text-fg'

// Focused mobile experience (PWA start page): sign in → pick an event → only
// the shopping list of that event.
export default function MobileShoppingPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { user, loading, logout: authLogout, setUser } = useAuth()
  const [eventId, setEventId] = useState<string | null>(null)
  const [syncTick, setSyncTick] = useState(0)

  // Offline start: /me fails on network error, so fall back to the last copy.
  useEffect(() => { if (user) writeCache('/me', user) }, [user])
  useEffect(() => {
    if (loading || user) return
    cachedGet<User>('/me').then(setUser).catch(() => {})
  }, [loading, user, setUser])

  useOfflineSync(!!user, (r) => {
    for (const message of r.rejected) toast(t('offlineShare.syncRejected', { message }))
    if (r.sent > 0 && r.remaining === 0) toast(t('offlineShare.synced'))
    setSyncTick((n) => n + 1)
  })

  async function logout() {
    if (!navigator.onLine) { toast(t('offlineShare.needsNetwork')); return }
    try {
      await authLogout()
      clearOfflineCache()
    } catch {
      toast(t('offlineShare.actionFailed'))
    }
  }

  if (loading) return <div className="grid min-h-screen place-items-center text-lg text-muted">…</div>
  if (!user) return <MobileLogin />
  if (!eventId) return <EventPicker onPick={setEventId} onLogout={logout} />
  return <MobileShopping eventId={eventId} syncTick={syncTick} onBack={() => setEventId(null)} onLogout={logout} />
}

function MobileLogin() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('mobile.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4" style={{ ...SAFE_X, paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="card w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-2">
          <Tent className="text-brand" size={36} />
          <h1 className="page-title">CampMenu</h1>
          <p className="text-center text-base text-muted">{t('shopping.title')}</p>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={t('auth.email')}>
            <input className="input min-h-[48px]" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
          <Field label={t('auth.password')} error={error}>
            <input className="input min-h-[48px]" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          <button className="btn-primary min-h-[48px] w-full text-base" disabled={busy}>{t('auth.signIn')}</button>
        </form>
        <div className="mt-4 text-center">
          <Link to="/forgot" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-brand hover:underline">{t('auth.forgot')}</Link>
        </div>
      </div>
    </div>
  )
}

function OfflineBanner() {
  const { t } = useTranslation()
  const { offline } = useOfflineStatus()
  if (!offline) return null
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-sunken px-4 py-2 text-center text-sm font-semibold text-muted" style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))' }}>
      <WifiOff size={16} className="shrink-0" /> <span>{t('offlineShare.offlineBanner')}</span>
    </div>
  )
}

function PendingPill() {
  const { t } = useTranslation()
  const { pending } = useOfflineStatus()
  if (pending === 0) return null
  return <span className="chip tnum shrink-0 border-accent text-accent" role="status">{t('offlineShare.pending', { count: pending })}</span>
}

function MobileHeader({ title, onLogout }: { title: string; onLogout: () => void }) {
  const { t } = useTranslation()
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur" style={{ ...SAFE_X, paddingTop: 'env(safe-area-inset-top)' }}>
      <div className={`${COLUMN} flex h-14 items-center justify-between gap-2 px-4`}>
        <div className="flex min-w-0 items-center gap-2 font-display text-lg font-bold text-brand">
          <ShoppingCart size={22} className="shrink-0" />
          <span className="truncate">{title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <PendingPill />
          <IbanRequestsBell />
          <button onClick={onLogout} className="btn-icon hover:text-danger" aria-label={t('mobile.logout')} title={t('mobile.logout')}><LogOut size={20} /></button>
        </div>
      </div>
    </header>
  )
}

function EventPicker({ onPick, onLogout }: { onPick: (id: string) => void; onLogout: () => void }) {
  const { t } = useTranslation()
  const [events, setEvents] = useState<Event[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => { cachedGet<Event[]>('/events').then((e) => { setEvents(e); setLoaded(true) }).catch(() => setLoaded(true)) }, [])

  return (
    <div className="min-h-screen" style={SAFE_X}>
      <OfflineBanner />
      <MobileHeader title="CampMenu" onLogout={onLogout} />
      <main className={`${COLUMN} px-4 py-6`} style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}>
        <h1 className="page-title mb-4">{t('mobile.chooseEvent')}</h1>
        {loaded && events.length === 0 ? (
          <EmptyState icon={CalendarDays} title={t('mobile.noEvents')}>{t('mobile.noEventsHint')}</EmptyState>
        ) : (
          <ul className="space-y-3">
            {events.map((ev) => (
              <li key={ev.id}>
                <button onClick={() => onPick(ev.id)} className="card flex min-h-[72px] w-full items-center justify-between gap-3 p-4 text-left transition-colors active:bg-sunken">
                  <span className="min-w-0">
                    <span className="block truncate font-display text-lg font-semibold">{ev.name}</span>
                    <span className="tnum mt-0.5 flex items-center gap-1.5 text-sm text-muted"><CalendarDays size={14} /> {t('mobile.dates', { start: new Date(ev.startDate).toLocaleDateString(), end: new Date(ev.endDate).toLocaleDateString() })}</span>
                  </span>
                  <ChevronRight size={22} className="shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 text-center">
          <Link to="/" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-brand hover:underline">{t('mobile.fullSite')}</Link>
        </div>
      </main>
    </div>
  )
}

type ShoppingPatch = Partial<ShoppingLine> & { clearBroughtBy?: boolean }

type SortMode = 'category' | 'day' | 'alpha' | 'list'
type GroupItem = { line: ShoppingLine; qty: number; dayKey?: string }

function MobileShopping({ eventId, syncTick, onBack, onLogout }: { eventId: string; syncTick: number; onBack: () => void; onLogout: () => void }) {
  const { t, i18n } = useTranslation()
  const { toast } = useToast()
  const [event, setEvent] = useState<Event | null>(null)
  const [lines, setLines] = useState<ShoppingLine[]>([])
  const [tab, setTab] = useState<'courses' | 'lists' | 'participants' | 'recipes'>('courses')
  const [showFilters, setShowFilters] = useState(false)
  const [hideBought, setHideBought] = useState(false)
  const [hiddenSections, setHiddenSections] = useState<Set<string>>(new Set())
  const [broughtBy, setBroughtBy] = useState('') // '' = all, 'none' = unassigned, else userId
  const [listFilter, setListFilter] = useState('') // '' = all, else a source list name
  const [byAisle, setByAisle] = useState(false)
  const [sortMode, setSortMode] = useState<SortMode>('category')
  const [search, setSearch] = useState('')
  const [aiEnabled, setAiEnabled] = useState(false)
  useEffect(() => { cachedGet<{ aiEnabled?: boolean }>('/config').then((c) => setAiEnabled(!!c.aiEnabled)).catch(() => {}) }, [])

  async function loadEvent() {
    try {
      const res = await cachedGet<{ event: Event }>(`/events/${eventId}`)
      setEvent(res.event)
    } catch { /* offline without a cached copy */ }
  }
  async function loadLines() {
    try {
      const res = overlayShopping(eventId, await cachedGet<ShoppingLine[]>(`/events/${eventId}/shopping`))
      res.sort((a, b) => Number(a.bought) - Number(b.bought) || a.name.localeCompare(b.name))
      setLines(res)
    } catch { /* offline without a cached copy */ }
  }
  useEffect(() => { loadEvent(); loadLines() }, [eventId, syncTick])
  useLive(loadLines)

  async function update(line: ShoppingLine, patch: ShoppingPatch) {
    setLines((ls) => ls.map((l) => {
      if (l !== line) return l
      const m = { ...l, ...patch }
      if (patch.boughtQuantity !== undefined) m.bought = l.quantity > 0 && patch.boughtQuantity >= l.quantity
      return m
    }))
    try {
      await offlineWrite('PATCH', `/events/${eventId}/shopping`, {
        section: line.section, name: line.name, unit: line.unit, ingredientId: line.ingredientId ?? null, ...patch,
      })
    } catch (e) {
      toast(e instanceof Error ? e.message : t('offlineShare.actionFailed'))
      loadLines()
    }
  }

  const participants = (event?.participants ?? []).filter((p) => p.user)
  const allSections = useMemo(
    () => [...new Set(lines.map((l) => l.section || ''))].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b))),
    [lines],
  )

  function dayLabel(dayIndex: number): string {
    if (!event) return String(dayIndex)
    const d = new Date(event.startDate)
    d.setDate(d.getDate() + dayIndex)
    const weekday = d.toLocaleDateString(i18n.language, { weekday: 'long' })
    const date = d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })
    return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${date}`
  }

  const filtered = lines.filter((l) => {
    if (hideBought && l.bought) return false
    if (hiddenSections.has(l.section || '')) return false
    if (broughtBy === 'none' && l.broughtBy) return false
    if (broughtBy && broughtBy !== 'none' && l.broughtBy !== broughtBy) return false
    if (listFilter && !(l.lists || []).includes(listFilter)) return false
    if (search.trim() && !l.name.toLowerCase().includes(search.trim().toLowerCase())) return false
    return true
  })

  const allLists = useMemo(() => {
    const set = new Set<string>()
    for (const l of lines) for (const n of l.lists || []) set.add(n)
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [lines])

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
  }, [filtered, sortMode, byAisle, t, i18n.language, event?.startDate])

  const { share } = useShoppingShare(event, lines, participants, aiEnabled && sortMode === 'category' && byAisle)
  const boughtCount = lines.filter((l) => l.bought).length
  const activeFilters = (hideBought ? 1 : 0) + hiddenSections.size + (broughtBy ? 1 : 0) + (listFilter ? 1 : 0)

  function toggleSection(key: string) {
    setHiddenSections((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n })
  }
  function resetFilters() { setHideBought(false); setHiddenSections(new Set()); setBroughtBy(''); setListFilter('') }

  const pct = lines.length > 0 ? Math.round((boughtCount / lines.length) * 100) : 0
  const isRowBought = ({ line, dayKey }: GroupItem) => (dayKey ? isDaySegmentBought(line, dayKey) : line.bought)

  const tabs = [
    { id: 'courses', icon: ShoppingCart, label: t('mobile.tabShopping') },
    { id: 'lists', icon: ListPlus, label: t('mobile.tabLists') },
    { id: 'participants', icon: Users, label: t('mobile.tabParticipants') },
    { id: 'recipes', icon: ChefHat, label: t('mobile.tabRecipes') },
  ] as const

  return (
    <div className="min-h-screen" style={{ ...SAFE_X, paddingBottom: 'calc(5rem + env(safe-area-inset-bottom))' }}>
      <OfflineBanner />
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className={`${COLUMN} flex h-14 items-center justify-between gap-1 pl-2 pr-3`}>
          <div className="flex min-w-0 items-center gap-1">
            <button onClick={onBack} className="btn-icon" aria-label={t('mobile.back')} title={t('mobile.back')}><ArrowLeft size={22} /></button>
            <h1 className="truncate font-display text-lg font-bold">{event?.name ?? t('shopping.title')}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <PendingPill />
            {tab === 'courses' && lines.length > 0 && (
              <button onClick={share} className="btn-icon" aria-label={t('offlineShare.share')} title={t('offlineShare.share')}><Share2 size={20} /></button>
            )}
            <IbanRequestsBell />
            <button onClick={onLogout} className="btn-icon hover:text-danger" aria-label={t('mobile.logout')} title={t('mobile.logout')}><LogOut size={20} /></button>
          </div>
        </div>
        {tab === 'courses' && lines.length > 0 && (
          <div className={COLUMN}>
            <div className="flex h-7 items-center justify-between px-4 text-sm font-semibold" aria-label={t('mobile.progressAria', { n: boughtCount, total: lines.length })}>
              <span className="tnum">{t('mobile.progress', { n: boughtCount, total: lines.length })}</span>
              <span className="tnum text-muted">{pct} %</span>
            </div>
            <div className="h-1 w-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={lines.length} aria-valuenow={boughtCount}>
              <div className="h-1 bg-brand transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </header>

      <main className={`${COLUMN} px-4 py-4`}>
        {tab === 'recipes' ? (
          <MobileRecipes />
        ) : tab === 'lists' ? (
          <MobileAdhocLists eventId={eventId} syncTick={syncTick} onChanged={loadLines} />
        ) : tab === 'participants' ? (
          <MobileParticipants participants={participants} />
        ) : (
          <>
            <div className="space-y-3 pb-4">
              <div className="relative">
                <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input className="input min-h-[48px] pl-10" type="search" placeholder={t('shopping.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none">
                <button onClick={() => setHideBought((v) => !v)} aria-pressed={hideBought} className={`${chipBase} ${hideBought ? chipOn : chipOff}`}>
                  {hideBought ? <EyeOff size={16} /> : <Eye size={16} />} {t('mobile.hideBought')}
                </button>
                <button onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className={`${chipBase} ${showFilters || activeFilters ? 'border-brand bg-card text-brand' : chipOff}`}>
                  <SlidersHorizontal size={16} /> {t('mobile.filters')}{activeFilters ? ` (${activeFilters})` : ''}
                </button>
                {aiEnabled && sortMode === 'category' && (
                  <button onClick={() => setByAisle((v) => !v)} aria-pressed={byAisle} className={`${chipBase} ${byAisle ? chipOn : chipOff}`}>
                    <Store size={16} /> {t('shopping.byAisle')}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="mobile-sort" className="shrink-0 text-sm font-semibold">{t('shopping.sortBy')}</label>
                <select id="mobile-sort" className="input min-h-[44px] flex-1" value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
                  <option value="category">{t('shopping.sortCategory')}</option>
                  <option value="day">{t('shopping.sortDay')}</option>
                  <option value="alpha">{t('shopping.sortAlpha')}</option>
                  <option value="list">{t('shopping.sortList')}</option>
                </select>
              </div>
              {showFilters && (
                <div className="card space-y-4 p-4">
                  {allSections.length > 1 && (
                    <div>
                      <p className="label">{t('mobile.sections')}</p>
                      <div className="flex flex-wrap gap-2">
                        {allSections.map((sec) => {
                          const shown = !hiddenSections.has(sec)
                          return (
                            <button key={sec || '__g'} onClick={() => toggleSection(sec)} aria-pressed={shown}
                              className={`${chipBase} ${shown ? chipOn : `${chipOff} text-muted line-through`}`}>
                              {sec || t('shopping.general')}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  <Field label={t('mobile.broughtBy')}>
                    <select className="input min-h-[44px]" value={broughtBy} onChange={(e) => setBroughtBy(e.target.value)}>
                      <option value="">{t('mobile.all')}</option>
                      <option value="none">{t('mobile.unassigned')}</option>
                      {participants.map((p) => <option key={p.id} value={p.userId}>{displayName(p.user)}</option>)}
                    </select>
                  </Field>
                  {allLists.length > 0 && (
                    <Field label={t('mobile.byList')}>
                      <select className="input min-h-[44px]" value={listFilter} onChange={(e) => setListFilter(e.target.value)}>
                        <option value="">{t('mobile.all')}</option>
                        {allLists.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </Field>
                  )}
                  {activeFilters > 0 && (
                    <button onClick={resetFilters} className="btn-ghost min-h-[44px] w-full">{t('mobile.reset')}</button>
                  )}
                </div>
              )}
            </div>

            {filtered.length === 0 ? (
              <EmptyState icon={lines.length === 0 ? ShoppingCart : Search} title={lines.length === 0 ? t('mobile.emptyTitle') : t('mobile.noResultsTitle')}>
                {lines.length === 0 ? t('shopping.empty') : t('shopping.noResults')}
              </EmptyState>
            ) : (
              <div className="space-y-4">
                {groups.map(([label, items]) => {
                  const ordered = [...items].sort((a, b) => Number(isRowBought(a)) - Number(isRowBought(b)))
                  const done = items.filter(isRowBought).length
                  return (
                    <section key={label || '__general__'}>
                      {sortMode !== 'alpha' && (
                        <h2 className="sticky z-10 -mx-4 flex items-baseline justify-between gap-3 border-b border-border bg-surface px-4 py-2 font-display text-lg font-bold"
                          style={{ top: tab === 'courses' && lines.length > 0 ? 'calc(env(safe-area-inset-top) + 5.5rem)' : 'calc(env(safe-area-inset-top) + 3.5rem)' }}>
                          <span className="min-w-0 truncate">{label || t('shopping.general')}</span>
                          <span className="tnum shrink-0 text-sm font-semibold text-muted">{t('mobile.sectionProgress', { n: done, total: items.length })}</span>
                        </h2>
                      )}
                      <ul className="card mt-2 divide-y divide-border overflow-hidden">
                        {ordered.map(({ line, qty, dayKey }) => (
                          <MobileItem key={`${label}|${line.section}|${line.name}|${line.unit}|${dayKey ?? ''}`} line={line} qty={qty} dayKey={dayKey} participants={participants} onUpdate={(p) => update(line, p)} />
                        ))}
                      </ul>
                    </section>
                  )
                })}
              </div>
            )}
          </>
        )}
      </main>

      <nav aria-label={t('mobile.tabs')} className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur" style={{ ...SAFE_X, paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className={`${COLUMN} flex`}>
          {tabs.map(({ id, icon: Icon, label }) => (
            <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${tab === id ? 'text-brand' : 'text-muted'}`}>
              {tab === id && <span className="absolute inset-x-6 top-0 h-[3px] rounded-b bg-brand" />}
              <Icon size={22} /> {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

// MobileAdhocLists manages event-private "top-up" lists: free lists any
// participant can create during the event to complete the shopping. Their items
// flow straight into the shopping list and are never subject to votes.
type AdhocList = EventTab & { articles?: TabArticle[] }

function MobileAdhocLists({ eventId, syncTick, onChanged }: { eventId: string; syncTick: number; onChanged: () => void }) {
  const { t } = useTranslation()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [lists, setLists] = useState<AdhocList[]>([])
  const [units, setUnits] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const { offline } = useOfflineStatus()

  async function load() {
    try {
      setLists(overlayAdhoc(await cachedGet<AdhocList[]>(`/events/${eventId}/adhoc-lists`)))
    } catch { /* offline without a cached copy */ }
    setLoading(false)
  }
  useEffect(() => { load() }, [eventId, syncTick])
  useEffect(() => { cachedGet<{ name: string }[]>('/units').then((u) => setUnits(u.map((x) => x.name))).catch(() => {}) }, [])

  async function createList(e: FormEvent) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    try {
      await api.post(`/events/${eventId}/adhoc-lists`, { name })
    } catch (err) {
      toast(isNetworkError(err) ? t('offlineShare.needsNetwork') : (err as Error).message)
      return
    }
    setNewName('')
    await load()
    toast(t('mobile.listAdded'))
  }
  async function deleteList(l: AdhocList) {
    const ok = await confirm({ title: t('mobile.deleteList'), message: t('mobile.adhocDeleteList'), confirmLabel: t('mobile.deleteListConfirm'), danger: true })
    if (!ok) return
    try {
      await api.del(`/adhoc-lists/${l.id}`)
    } catch (err) {
      toast(isNetworkError(err) ? t('offlineShare.needsNetwork') : (err as Error).message)
      return
    }
    await load()
    onChanged()
    toast(t('mobile.listDeleted'))
  }

  if (loading) return <p className="py-6 text-center text-lg text-muted">…</p>
  return (
    <div className="space-y-4">
      <datalist id="adhoc-units">
        {units.map((u) => <option key={u} value={u} />)}
      </datalist>
      <p className="text-sm text-muted">{t('mobile.adhocIntro')}</p>
      <form onSubmit={createList} className="flex items-center gap-2">
        <input
          className="input min-h-[48px] flex-1"
          placeholder={t('mobile.adhocNewList')}
          aria-label={t('mobile.adhocNewList')}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" disabled={!newName.trim() || offline} className="btn-primary h-12 w-12 px-0" aria-label={t('mobile.addList')} title={offline ? t('offlineShare.needsNetwork') : t('mobile.addList')}>
          <Plus size={22} />
        </button>
      </form>
      {lists.length === 0 ? (
        <EmptyState icon={ListPlus} title={t('mobile.adhocEmpty')} />
      ) : (
        lists.map((l) => (
          <AdhocListCard key={l.id} list={l} offline={offline} onChanged={() => { load(); onChanged() }} onDelete={() => deleteList(l)} />
        ))
      )}
    </div>
  )
}

function AdhocListCard({ list, offline, onChanged, onDelete }: { list: AdhocList; offline: boolean; onChanged: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState('')
  const articles = list.articles ?? []

  async function addItem(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    setName(''); setQty(''); setUnit('')
    try {
      const r = await offlineWrite('POST', `/adhoc-lists/${list.id}/items`, { name: n, unit: unit.trim(), quantity: parseFloat(qty) || 0 }, newTempId())
      onChanged()
      toast(r.queued ? t('offlineShare.queuedToast') : t('mobile.itemAdded'))
    } catch (err) {
      toast((err as Error).message)
    }
  }
  async function removeItem(id: string) {
    try {
      const r = await offlineWrite('DELETE', `/adhoc-items/${id}`)
      onChanged()
      toast(r.queued ? t('offlineShare.queuedToast') : t('mobile.itemRemoved'))
    } catch (err) {
      toast((err as Error).message)
    }
  }

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="section-title min-w-0 truncate">{list.name}</h2>
        <Menu label={t('mobile.listActions')} items={[{ label: offline ? `${t('mobile.deleteList')} (${t('offlineShare.needsNetwork')})` : t('mobile.deleteList'), icon: Trash2, danger: true, disabled: offline, onSelect: onDelete }]} />
      </div>
      {articles.length > 0 && (
        <ul className="mb-3 space-y-2">
          {articles.map((a) => (
            <AdhocItemRow key={a.id} article={a} onChanged={onChanged} onRemove={() => removeItem(a.id)} />
          ))}
        </ul>
      )}
      <form onSubmit={addItem} className="flex items-center gap-2">
        <input className="input min-h-[48px] min-w-0 flex-1" placeholder={t('mobile.adhocItemName')} aria-label={t('mobile.adhocItemName')} value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input tnum min-h-[48px] w-16 px-2 text-center" placeholder={t('mobile.adhocQty')} aria-label={t('mobile.adhocQty')} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        <input list="adhoc-units" className="input min-h-[48px] w-16 px-2 text-center" placeholder={t('mobile.adhocUnit')} aria-label={t('mobile.adhocUnit')} value={unit} onChange={(e) => setUnit(e.target.value)} />
        <button type="submit" disabled={!name.trim()} className="btn-primary h-12 w-12 shrink-0 px-0" aria-label={t('mobile.addItem')} title={t('mobile.addItem')}><Plus size={22} /></button>
      </form>
    </section>
  )
}

// AdhocItemRow shows one top-up item with inline-editable name, quantity and
// unit. Edits save on blur (PATCH) and refresh the shopping list.
function AdhocItemRow({ article, onChanged, onRemove }: { article: TabArticle; onChanged: () => void; onRemove: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [name, setName] = useState(article.name)
  const [qty, setQty] = useState(article.quantity ? String(article.quantity) : '')
  const [unit, setUnit] = useState(article.unit)

  useEffect(() => {
    setName(article.name)
    setQty(article.quantity ? String(article.quantity) : '')
    setUnit(article.unit)
  }, [article.id, article.name, article.quantity, article.unit])

  async function save() {
    const n = name.trim()
    if (!n) { setName(article.name); return } // name is required; revert empties
    if (n === article.name && (parseFloat(qty) || 0) === article.quantity && unit.trim() === article.unit) return
    try {
      await offlineWrite('PATCH', `/adhoc-items/${article.id}`, { name: n, unit: unit.trim(), quantity: parseFloat(qty) || 0 })
    } catch (err) {
      toast((err as Error).message)
    }
    onChanged()
  }

  return (
    <li className="flex items-center gap-1.5 rounded-field bg-sunken px-2 py-1">
      <input
        className="input min-h-[44px] min-w-0 flex-1 border-transparent bg-transparent px-2 font-semibold focus:border-brand focus:bg-card"
        aria-label={t('mobile.adhocItemName')}
        value={name} onChange={(e) => setName(e.target.value)} onBlur={save}
      />
      <input
        className="input tnum min-h-[44px] w-14 border-transparent bg-transparent px-1 text-center font-bold focus:border-brand focus:bg-card"
        inputMode="decimal" placeholder={t('mobile.adhocQty')} aria-label={t('mobile.adhocQty')} value={qty} onChange={(e) => setQty(e.target.value)} onBlur={save}
      />
      <input
        list="adhoc-units"
        className="input min-h-[44px] w-14 border-transparent bg-transparent px-1 text-center focus:border-brand focus:bg-card"
        placeholder={t('mobile.adhocUnit')} aria-label={t('mobile.adhocUnit')} value={unit} onChange={(e) => setUnit(e.target.value)} onBlur={save}
      />
      <button onClick={onRemove} className="btn-icon h-11 w-11 hover:text-danger" aria-label={t('mobile.removeItem')} title={t('mobile.removeItem')}><Trash2 size={18} /></button>
    </li>
  )
}

function MobileParticipants({ participants }: { participants: EventParticipant[] }) {
  const { t } = useTranslation()
  const [info, setInfo] = useState<User | null>(null)
  if (participants.length === 0) return <EmptyState icon={Users} title={t('mobile.noParticipants')} />
  return (
    <>
      <ul className="space-y-2">
        {participants.map((p) => {
          const u = p.user!
          const fullName = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email
          return (
            <li key={p.id}>
              <button
                onClick={() => setInfo(u)}
                className="card flex min-h-[64px] w-full items-center gap-3 p-3 text-left transition-colors active:bg-sunken"
              >
                <Avatar user={u} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-semibold">{fullName}</span>
                  {u.nickname && <span className="block truncate text-sm text-muted">« {u.nickname} »</span>}
                </span>
                <ChevronRight size={20} className="shrink-0 text-muted" />
              </button>
            </li>
          )
        })}
      </ul>
      {info && <UserInfoModal user={info} onClose={() => setInfo(null)} />}
    </>
  )
}

// MobileRecipes is a read-only recipe browser for cooking: search a list, tap to
// read the full recipe (ingredients + steps) in a large, legible layout.
function MobileRecipes() {
  const { t } = useTranslation()
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [selected, setSelected] = useState<Recipe | null>(null)

  useEffect(() => { cachedGet<Recipe[]>('/recipes').then(setRecipes).catch(() => {}) }, [])

  if (selected) return <MobileRecipeView recipe={selected} onBack={() => setSelected(null)} />

  const tags = [...new Set(recipes.flatMap((r) => r.tags ?? []))].sort()
  const list = recipes
    .filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()) && (tag === '' || (r.tags ?? []).includes(tag)))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <div>
      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input min-h-[48px] pl-10" type="search" placeholder={t('mobile.searchRecipe')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {tags.length > 0 && (
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none">
          <button onClick={() => setTag('')} aria-pressed={tag === ''} className={`${chipBase} ${tag === '' ? chipOn : chipOff}`}>
            {t('recipes.allTags')}
          </button>
          {tags.map((tg) => (
            <button key={tg} onClick={() => setTag(tg)} aria-pressed={tag === tg} className={`${chipBase} capitalize ${tag === tg ? chipOn : chipOff}`}>
              {tg}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <EmptyState icon={ChefHat} title={t('mobile.noRecipes')} />
      ) : (
        <ul className="space-y-2">
          {list.map((r) => (
            <li key={r.id}>
              <button onClick={() => setSelected(r)} className="card flex min-h-[72px] w-full items-center gap-3 p-3 text-left transition-colors active:bg-sunken">
                {r.photoUrl
                  ? <img src={resolveAsset(r.photoUrl)} alt="" className="h-14 w-14 shrink-0 rounded-field object-cover" />
                  : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-field bg-sunken"><ChefHat size={22} className="text-muted" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-semibold">{r.name}</span>
                  <span className="tnum text-sm text-muted">{r.basePersons} {t('menu.persons')} · {r.ingredients?.length ?? 0} {t('mobile.ingrShort')}</span>
                </span>
                <ChevronRight size={20} className="shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MobileRecipeView({ recipe, onBack }: { recipe: Recipe; onBack: () => void }) {
  const { t } = useTranslation()
  const steps = (recipe.instructions ?? '').split('\n').map((s) => s.trim()).filter(Boolean)
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="btn-quiet -ml-3 min-h-[44px] text-base text-brand"><ArrowLeft size={18} /> {t('mobile.recipeBack')}</button>
      {recipe.photoUrl && <img src={resolveAsset(recipe.photoUrl)} alt="" className="max-h-56 w-full rounded-card object-cover" />}
      <div>
        <h2 className="page-title">{recipe.name}</h2>
        <p className="tnum text-base text-muted">{recipe.basePersons} {t('menu.persons')}</p>
      </div>
      <div>
        <h3 className="section-title mb-2">{t('recipes.ingredients')}</h3>
        <ul className="card divide-y divide-border px-4">
          {recipe.ingredients?.map((ri) => (
            <li key={ri.id} className="flex min-h-[48px] items-center justify-between gap-3 py-2 text-lg">
              <span>{ri.ingredient?.canonicalName}</span>
              <span className="tnum shrink-0 font-bold">{ri.quantity} {ri.unit}</span>
            </li>
          ))}
        </ul>
      </div>
      {steps.length > 0 && (
        <div>
          <h3 className="section-title mb-2">{t('recipes.instructions')}</h3>
          <ol className="list-decimal space-y-4 pl-6 text-lg leading-relaxed marker:font-bold marker:text-brand">
            {steps.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
        </div>
      )}
    </div>
  )
}

function MobileItem({ line, qty, dayKey, participants, onUpdate }: { line: ShoppingLine; qty?: number; dayKey?: string; participants: EventParticipant[]; onUpdate: (p: ShoppingPatch) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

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

  const supplyLabel = line.broughtBy
    ? t('shopping.broughtByName', { name: displayName(participants.find((p) => p.userId === line.broughtBy)?.user) })
    : line.source

  // Day mode: a single day's checkbox only covers that day's slice of the
  // shared boughtQuantity pool (FIFO by day), so checking Wednesday doesn't
  // also check Thursday. Outside day mode, checking marks the whole line.
  const rowBought = dayKey ? isDaySegmentBought(line, dayKey) : line.bought
  function onCheck(checked: boolean) {
    onUpdate({ boughtQuantity: dayKey ? toggleDaySegment(line, dayKey, checked) : (checked ? line.quantity : 0) })
  }

  const sub = [supplyLabel, line.observation].filter(Boolean).join(' · ')

  return (
    <li className={rowBought ? 'bg-sunken/60' : ''}>
      <div className="flex min-h-[60px] items-stretch">
        <button
          type="button"
          role="checkbox"
          aria-checked={rowBought}
          aria-label={`${t('mobile.markBought')} : ${line.name}`}
          onClick={() => onCheck(!rowBought)}
          className="flex w-16 shrink-0 items-center justify-center"
        >
          <span className={`grid h-8 w-8 place-items-center rounded-lg border-2 transition-colors ${rowBought ? 'border-brand bg-brand text-brand-fg' : 'border-fg/50 bg-card'}`}>
            {rowBought && <Check size={20} strokeWidth={3.5} />}
          </span>
        </button>
        <button type="button" aria-expanded={open} aria-label={`${t('mobile.toggleDetails')} : ${line.name}`} className="flex min-w-0 flex-1 items-center gap-3 py-2 pr-3 text-left" onClick={() => setOpen((v) => !v)}>
          <span className="min-w-0 flex-1">
            <span className={`block text-lg font-semibold leading-snug ${rowBought ? 'text-muted line-through decoration-2' : ''}`}>{line.name}</span>
            {sub && <span className="block text-sm text-muted">{sub}</span>}
            {!dayKey && line.boughtQuantity > 0 && !line.bought && (
              <span className="block text-sm font-semibold text-accent">{t('shopping.outOf', { n: line.quantity, unit: line.unit })}</span>
            )}
          </span>
          <span className={`tnum shrink-0 text-right text-lg font-bold ${rowBought ? 'text-muted' : ''}`}>{qty ?? line.quantity} {line.unit}</span>
          <ChevronRight size={20} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t border-border bg-surface px-4 py-3">
          <select className="input min-h-[48px]" aria-label={t('shopping.supply')} value={mode} onChange={(e) => onSelect(e.target.value)}>
            <option value="">{t('shopping.supply')} —</option>
            {STANDARD.map((s) => <option key={s} value={s}>{s}</option>)}
            {participants.map((p) => <option key={p.id} value={`user:${p.userId}`}>{t('shopping.broughtByName', { name: displayName(p.user) })}</option>)}
            <option value="__other__">{t('shopping.other')}</option>
          </select>
          {mode === '__other__' && (
            <input className="input min-h-[48px]" placeholder={t('shopping.otherPlaceholder')} aria-label={t('shopping.other')} defaultValue={otherText}
              onChange={(e) => setOtherText(e.target.value)} onBlur={(e) => onUpdate({ source: e.target.value, clearBroughtBy: true })} />
          )}
          <input className="input min-h-[48px]" placeholder={t('shopping.observation')} aria-label={t('shopping.observation')} defaultValue={line.observation} onBlur={(e) => onUpdate({ observation: e.target.value })} />
        </div>
      )}
    </li>
  )
}
