import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, Check, X } from 'lucide-react'
import { api } from '../lib/api'
import { useLive } from '../context/LiveContext'
import { displayName } from '../lib/types'
import type { IbanRequest } from '../lib/types'
import Modal from './Modal'
import Avatar from './Avatar'
import EmptyState from './ui/EmptyState'

// IbanRequestsBell shows incoming IBAN access requests with a badge; tapping it
// opens a list to accept or deny each one.
export default function IbanRequestsBell() {
  const { t } = useTranslation()
  const [reqs, setReqs] = useState<IbanRequest[]>([])
  const [open, setOpen] = useState(false)

  async function load() {
    try {
      setReqs(await api.get<IbanRequest[]>('/iban-requests'))
    } catch { /* ignore (e.g. transient) */ }
  }
  useEffect(() => { load() }, [])
  useLive(load)

  async function accept(id: string) { await api.post(`/iban-requests/${id}/accept`); load() }
  async function deny(id: string) { await api.post(`/iban-requests/${id}/deny`); load() }

  const count = reqs.length

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="btn-icon relative"
        title={t('iban.requestsTitle')}
        aria-label={t('iban.requestsTitle')}
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {count}
          </span>
        )}
      </button>
      {open && (
        <Modal
          title={t('iban.requestsTitle')}
          onClose={() => setOpen(false)}
          footer={<button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t('common.close')}</button>}
        >
          {reqs.length === 0 ? (
            <EmptyState icon={Bell} title={t('iban.noRequests')} className="py-6" />
          ) : (
            <ul className="divide-y divide-border">
              {reqs.map((req) => (
                <li key={req.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <Avatar user={req.requester} size={36} />
                  <span className="min-w-0 flex-1 basis-40">{t('iban.requestsFrom', { name: displayName(req.requester) })}</span>
                  <span className="flex gap-2">
                    <button onClick={() => deny(req.id)} className="btn-ghost"><X size={16} /> {t('iban.deny')}</button>
                    <button onClick={() => accept(req.id)} className="btn-primary"><Check size={16} /> {t('iban.accept')}</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  )
}
