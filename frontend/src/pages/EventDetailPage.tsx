import { ReactNode, useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Info, Pencil, LogOut, Users, CalendarDays, Copy, ChevronLeft } from 'lucide-react'
import { api, resolveAsset } from '../lib/api'
import { useLive } from '../context/LiveContext'
import { useAuth } from '../context/AuthContext'
import { useActiveEvent } from '../context/ActiveEventContext'
import { isStaff } from '../lib/types'
import Menu from '../components/ui/Menu'
import { dateRangeParts, dayCount } from './EventsPage'
import type { Event, EventTab } from '../lib/types'
import TabBar from '../components/event/TabBar'
import MenuGrid from '../components/event/MenuGrid'
import MatrixTab from '../components/event/MatrixTab'
import ShoppingTab from '../components/event/ShoppingTab'
import LocationsTab from '../components/event/LocationsTab'
import GamesTab from '../components/event/GamesTab'
import ParticipantsPanel from '../components/event/ParticipantsPanel'
import ParticipantsReadOnly from '../components/event/ParticipantsReadOnly'
import EditEventModal from '../components/event/EditEventModal'
import VenueInfoModal, { hasVenueInfo } from '../components/event/VenueInfoModal'
import DuplicateEventModal from '../components/event/DuplicateEventModal'

interface EventResponse {
  event: Event
  effectiveParticipants: number
}

export default function EventDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { setActive } = useActiveEvent()
  const isAdmin = isStaff(user) // staff (admin or collaborator) manage events
  const [data, setData] = useState<EventResponse | null>(null)
  const [activeTab, setActiveTab] = useState<string>('')
  const [editing, setEditing] = useState(false)
  const [showVenue, setShowVenue] = useState(false)
  const [duplicating, setDuplicating] = useState(false)

  const load = useCallback(async () => {
    const res = await api.get<EventResponse>(`/events/${id}`)
    setData(res)
    setActiveTab((prev) => prev || res.event.tabs?.[0]?.id || '')
  }, [id])

  useEffect(() => { load() }, [load])
  useLive(load)

  // Mark this event as the active one (persists across navigation to other sections).
  useEffect(() => {
    if (data?.event) setActive({ id: data.event.id, name: data.event.name })
  }, [data?.event?.id, data?.event?.name, setActive])

  if (!data) return <p className="text-muted">{t('common.loading')}</p>

  const { event, effectiveParticipants } = data
  const tab: EventTab | undefined = event.tabs?.find((x) => x.id === activeTab)

  return (
    <div>
      <Link to="/" className="mb-3 inline-flex min-h-[32px] items-center gap-1 text-sm font-semibold text-muted hover:text-brand">
        <ChevronLeft size={16} /> {t('r2.allEvents')}
      </Link>
      <EventTicket
        event={event}
        people={effectiveParticipants}
        lang={i18n.language}
        actions={
          <>
            {isAdmin && (
              <button className="btn-ghost" onClick={() => setEditing(true)}>
                <Pencil size={15} /> {t('events.edit')}
              </button>
            )}
            <Menu
              items={[
                ...(hasVenueInfo(event) ? [{ label: t('venue.button'), icon: Info, onSelect: () => setShowVenue(true) }] : []),
                ...(isAdmin ? [{ label: t('dup.action'), icon: Copy, onSelect: () => setDuplicating(true) }] : []),
                { label: t('evs.leave'), icon: LogOut, onSelect: () => { setActive(null); navigate('/') } },
              ]}
            />
          </>
        }
      />

      {isAdmin ? <ParticipantsPanel event={event} onChange={load} /> : <ParticipantsReadOnly event={event} />}

      <TabBar
        tabs={event.tabs ?? []}
        active={activeTab}
        isAdmin={isAdmin}
        onSelect={setActiveTab}
        eventId={event.id}
        onChange={load}
      />

      <div className="mt-4">
        {tab?.kind === 'MENUS' && <MenuGrid event={event} effectiveParticipants={effectiveParticipants} />}
        {tab?.kind === 'MATRIX' && <MatrixTab tab={tab} event={event} isAdmin={isAdmin} effectiveParticipants={effectiveParticipants} onChange={load} />}
        {tab?.kind === 'LOCATIONS' && <LocationsTab event={event} isAdmin={isAdmin} effectiveParticipants={effectiveParticipants} />}
        {tab?.kind === 'GAMES' && <GamesTab event={event} isAdmin={isAdmin} />}
        {tab?.kind === 'SHOPPING' && <ShoppingTab event={event} />}
      </div>

      {editing && <EditEventModal event={event} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} onDeleted={() => navigate('/')} />}
      {showVenue && <VenueInfoModal event={event} onClose={() => setShowVenue(false)} />}
      {duplicating && <DuplicateEventModal event={event} onClose={() => setDuplicating(false)} />}
    </div>
  )
}

// Event header styled as a lift pass: main part (name, facts, actions) and a
// stub with the dates, split by a dashed line with two half-circle notches.
function EventTicket({
  event, people, lang, actions,
}: {
  event: Event; people: number; lang: string; actions: ReactNode
}) {
  const { t } = useTranslation()
  const range = dateRangeParts(event.startDate, event.endDate, lang)
  return (
    <div className="relative mb-4 flex flex-col overflow-hidden rounded-card border-0 bg-card shadow-[0_0_0_1px_rgb(var(--border))] sm:flex-row">
      <div className="flex min-w-0 flex-1 items-start gap-4 p-5 sm:p-6">
        {event.photoUrl && (
          <img src={resolveAsset(event.photoUrl)} alt="" className="hidden h-24 w-24 shrink-0 rounded-field object-cover sm:block" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3 sm:items-start">
            {event.photoUrl && (
              <img src={resolveAsset(event.photoUrl)} alt="" className="h-14 w-14 shrink-0 rounded-field object-cover sm:hidden" />
            )}
            <h1 className="page-title min-w-0 flex-1 break-words !text-3xl sm:!text-4xl">{event.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="chip tnum"><CalendarDays size={13} /> {t('evs.days', { count: dayCount(event.startDate, event.endDate) })}</span>
            <span className="chip tnum"><Users size={13} /> {t('evs.people', { count: people })}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      </div>
      <div className="relative flex shrink-0 flex-row items-baseline justify-center gap-3 border-t border-dashed border-border px-6 py-4 sm:min-w-[11rem] sm:flex-col sm:items-center sm:justify-center sm:gap-0 sm:border-l sm:border-t-0 sm:py-6">
        <span aria-hidden className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full bg-surface shadow-[inset_0_0_0_1px_rgb(var(--border))]" />
        <span aria-hidden className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full bg-surface shadow-[inset_0_0_0_1px_rgb(var(--border))] sm:-bottom-2.5 sm:-left-2.5 sm:right-auto sm:top-auto" />
        <span className="tnum font-display text-4xl font-bold leading-none text-brand sm:text-5xl">{range.days}</span>
        <span className="text-sm font-semibold sm:mt-2">{range.months}</span>
        <span className="tnum hidden text-xs text-muted sm:block">{range.year}</span>
      </div>
    </div>
  )
}
