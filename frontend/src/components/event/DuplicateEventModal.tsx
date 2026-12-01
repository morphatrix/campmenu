import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import type { Event } from '../../lib/types'
import Modal from '../Modal'
import Field from '../ui/Field'
import { useToast } from '../ui/Feedback'
import { dayCount } from '../../pages/EventsPage'

function ymd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Same weekday one year later, so a "Saturday to Saturday" stay stays one.
function nextYear(iso: string): Date {
  const d = new Date(iso)
  d.setDate(d.getDate() + 364)
  return d
}

export default function DuplicateEventModal({ event, onClose }: { event: Event; onClose: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const navigate = useNavigate()
  const srcDays = dayCount(event.startDate, event.endDate)
  const [name, setName] = useState(`${event.name} ${t('dup.copySuffix')}`)
  const [startDate, setStartDate] = useState(ymd(nextYear(event.startDate)))
  const [endDate, setEndDate] = useState(ymd(nextYear(event.endDate)))
  const [participants, setParticipants] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function onStart(v: string) {
    // Keep the original length when the start moves.
    if (v) {
      const end = new Date(`${v}T00:00:00`)
      end.setDate(end.getDate() + srcDays - 1)
      setEndDate(ymd(end))
    }
    setStartDate(v)
  }

  const newDays = startDate && endDate ? dayCount(startDate, endDate) : srcDays
  const invalid = !name.trim() || !startDate || !endDate || endDate < startDate

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (invalid) return
    setBusy(true)
    setError('')
    try {
      const created = await api.post<Event>(`/events/${event.id}/duplicate`, {
        name: name.trim(),
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        participants,
      })
      toast(t('dup.done'))
      onClose()
      navigate(`/events/${created.id}`)
    } catch (err: any) {
      setError(err?.message || t('dup.failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={t('dup.title', { name: event.name })}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="dup-form" className="btn-primary" disabled={busy || invalid}>{t('dup.submit')}</button>
        </>
      }
    >
      <form id="dup-form" onSubmit={onSubmit} className="space-y-4">
        <p className="text-sm text-muted">{t('dup.intro')}</p>
        <Field label={t('dup.nameLabel')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('dup.start')}>
            <input className="input" type="date" value={startDate} onChange={(e) => onStart(e.target.value)} required />
          </Field>
          <Field label={t('dup.end')}>
            <input className="input" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
          </Field>
        </div>
        {newDays < srcDays && <p className="hint">{t('dup.menusNote', { count: srcDays })}</p>}
        <label className="flex min-h-[40px] items-start gap-2.5 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[rgb(var(--brand))]" checked={participants} onChange={(e) => setParticipants(e.target.checked)} />
          <span>
            <span className="block font-semibold">{t('dup.participants')}</span>
            <span className="text-muted">{t('dup.participantsHint')}</span>
          </span>
        </label>
        {error && <p className="field-error">{error}</p>}
      </form>
    </Modal>
  )
}
