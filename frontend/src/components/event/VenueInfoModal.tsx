import { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MapPin, Phone, ExternalLink, Info } from 'lucide-react'
import Modal from '../Modal'
import type { Event } from '../../lib/types'

export function hasVenueInfo(event: Event): boolean {
  return !!(event.venueAddress || event.venueMapsUrl || event.venuePhone || event.venueInfo)
}

function mapsHref(event: Event): string {
  if (event.venueMapsUrl) return event.venueMapsUrl
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venueAddress)}`
}

function Row({ icon: Icon, label, children }: { icon: typeof MapPin; label: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-field bg-sunken text-brand"><Icon size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-muted">{label}</p>
        <div className="break-words text-sm">{children}</div>
      </div>
    </li>
  )
}

// Read-only popup showing the event venue info (address, map, phone, description).
export default function VenueInfoModal({ event, onClose }: { event: Event; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal title={`${t('venue.title')} · ${event.name}`} onClose={onClose}>
      {!hasVenueInfo(event) ? (
        <p className="text-sm text-muted">{t('venue.none')}</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
          {event.venueAddress && (
            <Row icon={MapPin} label={t('venue.address')}>
              <a href={mapsHref(event)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline">
                {event.venueAddress} <ExternalLink size={12} className="shrink-0" />
              </a>
            </Row>
          )}
          {!event.venueAddress && event.venueMapsUrl && (
            <Row icon={MapPin} label={t('venue.maps')}>
              <a href={event.venueMapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline">
                {t('venue.openMaps')} <ExternalLink size={12} className="shrink-0" />
              </a>
            </Row>
          )}
          {event.venuePhone && (
            <Row icon={Phone} label={t('venue.phone')}>
              <a href={`tel:${event.venuePhone}`} className="tnum font-medium text-brand hover:underline">{event.venuePhone}</a>
            </Row>
          )}
          {event.venueInfo && (
            <Row icon={Info} label={t('venue.infoTitle')}>
              <p className="whitespace-pre-wrap leading-relaxed">{event.venueInfo}</p>
            </Row>
          )}
        </ul>
      )}
    </Modal>
  )
}
