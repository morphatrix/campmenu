import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UserPlus, UserMinus, Info } from 'lucide-react'
import { api } from '../../lib/api'
import { displayName } from '../../lib/types'
import type { Event, User } from '../../lib/types'
import Avatar from '../Avatar'
import UserInfoModal from '../UserInfoModal'
import Menu from '../ui/Menu'
import { useToast } from '../ui/Feedback'
import { ParticipantsToggle } from './ParticipantsReadOnly'
import { DietBadges } from './DietSummary'

export default function ParticipantsPanel({ event, onChange }: { event: Event; onChange: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [users, setUsers] = useState<User[]>([])
  const [info, setInfo] = useState<User | null>(null)
  const participants = event.participants ?? []
  const participantIds = new Set(participants.map((p) => p.userId))
  const candidates = users.filter((u) => !participantIds.has(u.id))

  useEffect(() => {
    if (open && users.length === 0) api.get<User[]>('/users').then(setUsers)
  }, [open])

  async function add(userId: string) {
    await api.post(`/events/${event.id}/participants`, { userId })
    toast(t('evs.participantAdded'))
    onChange()
  }
  async function remove(userId: string) {
    await api.del(`/events/${event.id}/participants/${userId}`)
    toast(t('evs.participantRemoved'))
    onChange()
  }
  async function toggleCounted(userId: string, counted: boolean) {
    await api.patch(`/events/${event.id}/participants/${userId}`, { counted })
    onChange()
  }

  return (
    <div className="card mb-4 px-4 py-1">
      <ParticipantsToggle participants={participants} open={open} onToggle={() => setOpen((v) => !v)} />
      {open && (
        <div className="grid gap-6 pb-4 pt-2 md:grid-cols-2">
          <div>
            <h3 className="section-title mb-1 text-base">{t('events.participants')}</h3>
            {participants.length === 0 && <p className="text-sm text-muted">{t('evs.noParticipants')}</p>}
            <ul className="divide-y divide-border">
              {participants.map((p) => (
                <li key={p.id} className="flex min-h-[48px] items-center gap-3 py-1 text-sm">
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => p.user && setInfo(p.user)}>
                    <Avatar user={p.user} size={30} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{displayName(p.user)}</span>
                      <DietBadges user={p.user} className="mt-0.5" />
                    </span>
                  </button>
                  <label className="flex min-h-[40px] shrink-0 items-center gap-1.5 text-xs text-muted" title={t('events.counted')}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[rgb(var(--brand))]"
                      checked={p.counted}
                      onChange={(e) => toggleCounted(p.userId, e.target.checked)}
                    />
                    {t('evs.countedShort')}
                  </label>
                  <Menu
                    items={[
                      ...(p.user ? [{ label: t('evs.viewProfile'), icon: Info, onSelect: () => setInfo(p.user as User) }] : []),
                      { label: t('evs.removeParticipant'), icon: UserMinus, danger: true, onSelect: () => remove(p.userId) },
                    ]}
                  />
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="section-title mb-1 text-base">{t('evs.addParticipants')}</h3>
            {candidates.length === 0 && users.length > 0 && <p className="text-sm text-muted">{t('evs.allAdded')}</p>}
            <ul className="divide-y divide-border">
              {candidates.map((u) => (
                <li key={u.id} className="flex min-h-[48px] items-center gap-3 py-1 text-sm">
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setInfo(u)}>
                    <Avatar user={u} size={30} />
                    <span className="truncate font-medium">{displayName(u)}</span>
                  </button>
                  <button className="btn-ghost btn-sm" onClick={() => add(u.id)}>
                    <UserPlus size={14} /> {t('evs.addParticipant')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {info && <UserInfoModal user={info} onClose={() => setInfo(null)} />}
    </div>
  )
}
