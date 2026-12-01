import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { displayName } from '../../lib/types'
import type { Event, EventParticipant, User } from '../../lib/types'
import Avatar from '../Avatar'
import UserInfoModal from '../UserInfoModal'

// Collapsible header: stacked avatars + count. Shared with ParticipantsPanel.
export function ParticipantsToggle({
  participants, open, onToggle,
}: {
  participants: EventParticipant[]; open: boolean; onToggle: () => void
}) {
  const { t } = useTranslation()
  const shown = participants.slice(0, 5)
  const extra = participants.length - shown.length
  return (
    <button
      type="button"
      className="flex min-h-[44px] w-full items-center gap-3 text-left"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${t('evs.participantsCount', { count: participants.length })} – ${open ? t('evs.collapse') : t('evs.expand')}`}
    >
      <span className="flex -space-x-2">
        {shown.map((p) => (
          <span key={p.id} className="rounded-full ring-2 ring-card">
            <Avatar user={p.user} size={30} />
          </span>
        ))}
        {extra > 0 && (
          <span className="tnum z-0 flex h-[30px] min-w-[30px] items-center justify-center rounded-full bg-sunken px-1 text-xs font-semibold text-muted ring-2 ring-card">
            +{extra}
          </span>
        )}
      </span>
      <span className="tnum min-w-0 flex-1 text-sm font-semibold">{t('evs.participantsCount', { count: participants.length })}</span>
      <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  )
}

// Read-only participant list shown to non-staff users.
export default function ParticipantsReadOnly({ event }: { event: Event }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [info, setInfo] = useState<User | null>(null)
  const participants = (event.participants ?? []).filter((p) => p.user)

  return (
    <div className="card mb-4 px-4 py-1">
      <ParticipantsToggle participants={participants} open={open} onToggle={() => setOpen((v) => !v)} />
      {open && (
        <ul className="grid gap-1 pb-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
          {participants.map((p) => (
            <li key={p.id}>
              <button
                className="flex min-h-[44px] w-full items-center gap-3 rounded-field px-2 text-left text-sm hover:bg-sunken"
                onClick={() => p.user && setInfo(p.user)}
              >
                <Avatar user={p.user} size={28} />
                <span className="truncate">{displayName(p.user)}</span>
              </button>
            </li>
          ))}
          {participants.length === 0 && <li className="px-2 text-sm text-muted">{t('evs.noParticipants')}</li>}
        </ul>
      )}
      {info && <UserInfoModal user={info} onClose={() => setInfo(null)} />}
    </div>
  )
}
