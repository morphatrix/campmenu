import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Lock } from 'lucide-react'
import { api } from '../lib/api'
import Modal from './Modal'
import Avatar from './Avatar'

type InfoUser = {
  id?: string
  firstName?: string
  lastName?: string
  nickname?: string
  email?: string
  photoUrl?: string
  iban?: string
  ibanHidden?: boolean
}

// UserInfoModal is a lightweight public profile card (name, nickname, photo,
// IBAN). The IBAN respects the owner's visibility: when withheld it offers to
// request access. Private fields (weight, birth date) are never shown.
export default function UserInfoModal({ user, onClose }: { user: InfoUser; onClose: () => void }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const [requested, setRequested] = useState(false)
  const fullName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email || ''

  async function copyIban() {
    if (!user.iban) return
    try {
      await navigator.clipboard.writeText(user.iban)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard may be blocked */ }
  }

  async function requestAccess() {
    if (!user.id) return
    try {
      await api.post(`/users/${user.id}/iban-request`)
      setRequested(true)
    } catch { /* ignore */ }
  }

  return (
    <Modal title={fullName} onClose={onClose}>
      <div className="flex flex-col items-center gap-4 text-center">
        <Avatar user={user} size={96} />
        <div>
          <p className="font-display text-xl font-semibold">{fullName}</p>
          {user.nickname && <p className="text-sm text-muted">« {user.nickname} »</p>}
        </div>
        {user.iban ? (
          <div className="w-full">
            <p className="label text-center">IBAN</p>
            <button
              onClick={copyIban}
              className="btn-ghost w-full max-w-full justify-between gap-3 px-3"
              title={t('mobile.copyIban')}
            >
              <span className="tnum truncate font-mono text-sm">{user.iban}</span>
              <span className={`flex shrink-0 items-center gap-1.5 text-xs ${copied ? 'text-success' : 'text-muted'}`}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? t('mobile.ibanCopied') : t('mobile.copyIban')}
              </span>
            </button>
          </div>
        ) : user.ibanHidden ? (
          requested ? (
            <p className="text-sm font-semibold text-success">{t('iban.requestSent')}</p>
          ) : (
            <button onClick={requestAccess} className="btn-ghost">
              <Lock size={14} /> {t('iban.requestAccess')}
            </button>
          )
        ) : null}
      </div>
    </Modal>
  )
}
