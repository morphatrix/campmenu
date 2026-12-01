import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { isAdmin } from '../../lib/types'
import Modal from '../Modal'
import Field from '../ui/Field'
import { useDialog, useToast } from '../ui/Feedback'
import ImageUpload from '../ImageUpload'
import type { Event } from '../../lib/types'

export default function EditEventModal({
  event, onClose, onSaved, onDeleted,
}: {
  event: Event; onClose: () => void; onSaved: () => void; onDeleted: () => void
}) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [name, setName] = useState(event.name)
  const [startDate, setStart] = useState(event.startDate.slice(0, 10))
  const [endDate, setEnd] = useState(event.endDate.slice(0, 10))
  const [participants, setParticipants] = useState(event.initialParticipants)
  const [photoUrl, setPhotoUrl] = useState(event.photoUrl)
  const [voteWeights, setVoteWeights] = useState(event.voteWeights || '3,2,1')
  const [venueAddress, setVenueAddress] = useState(event.venueAddress)
  const [venueMapsUrl, setVenueMapsUrl] = useState(event.venueMapsUrl)
  const [venuePhone, setVenuePhone] = useState(event.venuePhone)
  const [venueInfo, setVenueInfo] = useState(event.venueInfo)

  async function save() {
    await api.patch(`/events/${event.id}`, {
      name,
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
      initialParticipants: participants,
      photoUrl,
      voteWeights,
      venueAddress,
      venueMapsUrl,
      venuePhone,
      venueInfo,
    })
    toast(t('evs.savedToast'))
    onSaved()
  }

  async function remove() {
    const ok = await confirm({
      title: t('common.confirmDelete', { name: event.name }),
      confirmLabel: t('events.deleteEvent'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/events/${event.id}`)
    onDeleted()
  }

  return (
    <Modal
      title={t('events.edit')}
      onClose={onClose}
      wide
      footer={
        <>
          {isAdmin(user) && (
            <button type="button" className="btn-quiet mr-auto text-danger hover:text-danger" onClick={remove}>
              <Trash2 size={15} /> {t('events.deleteEvent')}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn-primary" onClick={save}>{t('evs.save')}</button>
        </>
      }
    >
      <div className="space-y-8">
        <section>
          <h3 className="section-title mb-3">{t('evs.sectionGeneral')}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('events.name')} className="sm:col-span-2">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t('events.start')}>
              <input className="input" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={t('events.end')}>
              <input className="input" type="date" value={endDate} onChange={(e) => setEnd(e.target.value)} />
            </Field>
            <Field label={t('events.participants')}>
              <input className="input" type="number" min={1} value={participants} onChange={(e) => setParticipants(+e.target.value)} />
            </Field>
            <Field label={t('events.voteWeights')} hint={t('evs.voteWeightsHint')}>
              <input className="input" value={voteWeights} onChange={(e) => setVoteWeights(e.target.value)} placeholder="3,2,1" />
            </Field>
            <Field label={t('events.photo')} className="sm:col-span-2">
              <ImageUpload value={photoUrl} onChange={setPhotoUrl} />
            </Field>
          </div>
        </section>

        <section>
          <h3 className="section-title mb-3">{t('evs.sectionVenue')}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('venue.address')} className="sm:col-span-2">
              <input className="input" value={venueAddress} onChange={(e) => setVenueAddress(e.target.value)} />
            </Field>
            <Field label={t('evs.mapsUrl')}>
              <input className="input" value={venueMapsUrl} onChange={(e) => setVenueMapsUrl(e.target.value)} placeholder="https://maps…" />
            </Field>
            <Field label={t('venue.phone')}>
              <input className="input" value={venuePhone} onChange={(e) => setVenuePhone(e.target.value)} />
            </Field>
            <Field label={t('venue.info')} className="sm:col-span-2">
              <textarea className="input min-h-24" value={venueInfo} onChange={(e) => setVenueInfo(e.target.value)} />
            </Field>
          </div>
        </section>
      </div>
    </Modal>
  )
}
