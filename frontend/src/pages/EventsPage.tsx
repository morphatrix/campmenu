import { FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarDays, Info, Plus, Users } from 'lucide-react'
import { api, resolveAsset } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import ImageUpload from '../components/ImageUpload'
import Modal from '../components/Modal'
import Field from '../components/ui/Field'
import EmptyState from '../components/ui/EmptyState'
import { useToast } from '../components/ui/Feedback'
import VenueInfoModal, { hasVenueInfo } from '../components/event/VenueInfoModal'
import { isStaff } from '../lib/types'
import type { Event } from '../lib/types'

export function dayCount(start: string, end: string): number {
  const ms = new Date(end).getTime() - new Date(start).getTime()
  return Math.max(1, Math.round(ms / 86400000) + 1)
}

// Date range parts for display. Same month: "4 – 6" / "août 2026".
// Different months: "28 – 3" / "juil. – août 2026".
export function dateRangeParts(start: string, end: string, lang: string) {
  const s = new Date(start)
  const e = new Date(end)
  const month = (d: Date, style: 'short' | 'long') => new Intl.DateTimeFormat(lang, { month: style }).format(d)
  const year = e.getFullYear()
  const sameDay = s.toDateString() === e.toDateString()
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
  const days = sameDay ? `${s.getDate()}` : `${s.getDate()} – ${e.getDate()}`
  const months = sameMonth ? month(e, 'long') : `${month(s, 'short')} – ${month(e, 'short')}`
  const text = sameMonth
    ? `${days} ${month(e, 'long')} ${year}`
    : `${s.getDate()} ${month(s, 'short')} – ${e.getDate()} ${month(e, 'short')} ${year}`
  return { days, months, year, text }
}

type Phase = 'ongoing' | 'upcoming' | 'past'

function phaseOf(ev: Event, now: number): Phase {
  const start = new Date(ev.startDate)
  start.setHours(0, 0, 0, 0)
  const end = new Date(ev.endDate)
  end.setHours(23, 59, 59, 999)
  if (now < start.getTime()) return 'upcoming'
  if (now > end.getTime()) return 'past'
  return 'ongoing'
}

export default function EventsPage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { toast } = useToast()
  const [events, setEvents] = useState<Event[]>([])
  const [loaded, setLoaded] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [venueEvent, setVenueEvent] = useState<Event | null>(null)

  async function load() {
    setEvents(await api.get<Event[]>('/events'))
    setLoaded(true)
  }
  useEffect(() => { load() }, [])

  const now = Date.now()
  const byStart = (a: Event, b: Event) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  const groups: { phase: Phase; items: Event[] }[] = [
    { phase: 'ongoing', items: events.filter((e) => phaseOf(e, now) === 'ongoing').sort(byStart) },
    { phase: 'upcoming', items: events.filter((e) => phaseOf(e, now) === 'upcoming').sort(byStart) },
    { phase: 'past', items: events.filter((e) => phaseOf(e, now) === 'past').sort((a, b) => byStart(b, a)) },
  ]

  const createButton = (
    <button className="btn-primary" onClick={() => setShowForm(true)}>
      <Plus size={16} /> {t('events.create')}
    </button>
  )

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="page-title">{t('events.title')}</h1>
        {isStaff(user) && events.length > 0 && createButton}
      </div>

      {loaded && events.length === 0 ? (
        <div className="card">
          <EmptyState icon={CalendarDays} title={t('events.none')} action={isStaff(user) ? createButton : undefined}>
            {isStaff(user) ? t('evs.noneHint') : undefined}
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.filter((g) => g.items.length > 0).map((g) => (
            <section key={g.phase}>
              <h2 className="section-title mb-3">{t(`evs.${g.phase}`)}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((ev) => (
                  <EventCard key={ev.id} ev={ev} phase={g.phase} lang={i18n.language} onVenue={() => setVenueEvent(ev)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {showForm && (
        <CreateEventModal
          onClose={() => setShowForm(false)}
          onCreated={() => { setShowForm(false); toast(t('evs.created')); load() }}
        />
      )}
      {venueEvent && <VenueInfoModal event={venueEvent} onClose={() => setVenueEvent(null)} />}
    </div>
  )
}

function EventCard({ ev, phase, lang, onVenue }: { ev: Event; phase: Phase; lang: string; onVenue: () => void }) {
  const { t } = useTranslation()
  const range = dateRangeParts(ev.startDate, ev.endDate, lang)
  const highlight = phase === 'ongoing'
  const startIn = Math.ceil((new Date(ev.startDate).setHours(0, 0, 0, 0) - Date.now()) / 86400000)
  return (
    <div className={`card group relative overflow-hidden transition-colors hover:border-brand ${highlight ? 'border-brand ring-1 ring-brand' : ''}`}>
      <Link to={`/events/${ev.id}`} className="block">
        <div className="relative aspect-[16/9] bg-brand/10">
          {ev.photoUrl ? (
            <img src={resolveAsset(ev.photoUrl)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-brand/60">
              <CalendarDays size={36} />
            </div>
          )}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-xl font-semibold leading-tight">{ev.name}</h3>
            {highlight && <span className="chip shrink-0 bg-brand text-brand-fg">{t('evs.ongoing')}</span>}
            {phase === 'upcoming' && startIn > 0 && startIn <= 60 && (
              <span className="chip shrink-0 tnum">{t('evs.inDays', { count: startIn })}</span>
            )}
          </div>
          <p className="tnum mt-1 text-sm text-muted">{range.text}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="chip tnum">{t('evs.days', { count: dayCount(ev.startDate, ev.endDate) })}</span>
            <span className="chip tnum"><Users size={12} /> {ev.initialParticipants}</span>
          </div>
        </div>
      </Link>
      {hasVenueInfo(ev) && (
        <button
          onClick={onVenue}
          className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full bg-card/90 text-brand shadow-float hover:bg-card"
          title={t('venue.button')}
          aria-label={t('venue.button')}
        >
          <Info size={18} />
        </button>
      )}
    </div>
  )
}

function CreateEventModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [startDate, setStart] = useState('')
  const [endDate, setEnd] = useState('')
  const [participants, setParticipants] = useState(6)
  const [photoUrl, setPhotoUrl] = useState('')
  const [tabs, setTabs] = useState({ menus: true, breakfast: true, slopes: false, locations: false, games: false })

  function toggle(key: keyof typeof tabs) {
    setTabs((s) => ({ ...s, [key]: !s[key] }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    await api.post('/events', {
      name,
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
      initialParticipants: participants,
      photoUrl,
      includeMenus: tabs.menus,
      includeBreakfast: tabs.breakfast,
      includeSlopes: tabs.slopes,
      includeLocations: tabs.locations,
      includeGames: tabs.games,
    })
    onCreated()
  }

  const checkbox = (key: keyof typeof tabs, label: string) => (
    <label className="flex min-h-[40px] items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={tabs[key]} onChange={() => toggle(key)} /> {label}
    </label>
  )

  return (
    <Modal
      title={t('events.create')}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="create-event-form" className="btn-primary">{t('evs.create')}</button>
        </>
      }
    >
      <form id="create-event-form" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label={t('events.name')} className="sm:col-span-2">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </Field>
        <Field label={t('events.start')}>
          <input className="input" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} required />
        </Field>
        <Field label={t('events.end')}>
          <input className="input" type="date" value={endDate} onChange={(e) => setEnd(e.target.value)} required />
        </Field>
        <Field label={t('events.participants')} className="sm:col-span-2">
          <input className="input sm:max-w-[10rem]" type="number" min={1} value={participants} onChange={(e) => setParticipants(+e.target.value)} />
        </Field>
        <Field label={t('events.photo')} className="sm:col-span-2">
          <ImageUpload value={photoUrl} onChange={setPhotoUrl} />
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="label">{t('events.tabsLabel')}</legend>
          <div className="grid grid-cols-2 gap-x-4 rounded-field border border-border px-3 py-1">
            {checkbox('menus', t('events.includeMenus'))}
            {checkbox('breakfast', t('events.includeBreakfast'))}
            {checkbox('slopes', t('events.includeSlopes'))}
            {checkbox('locations', t('events.includeLocations'))}
            {checkbox('games', t('nav.games'))}
          </div>
          <p className="hint">{t('evs.tabsLabelHint')}</p>
        </fieldset>
      </form>
    </Modal>
  )
}
