import { FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dices } from 'lucide-react'
import { api, resolveAsset } from '../lib/api'
import type { Game } from '../lib/types'
import ImageUpload from './ImageUpload'
import Modal from './Modal'
import Field from './ui/Field'
import { useToast } from './ui/Feedback'

// GamePhoto: picture of a game, or the dice placeholder when it has none.
export function GamePhoto({ game, className = '', icon = 34 }: { game: Game; className?: string; icon?: number }) {
  return game.photoUrl ? (
    <img src={resolveAsset(game.photoUrl)} alt="" loading="lazy" className={`bg-sunken object-cover ${className}`} />
  ) : (
    <span className={`grid place-items-center bg-sunken text-muted/70 ${className}`}><Dices size={icon} /></span>
  )
}

// GameFormModal creates or edits a catalog game: a title and a picture.
export default function GameFormModal({ initial, onClose, onSaved }: { initial: Game | null; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [name, setName] = useState(initial?.name ?? '')
  const [photoUrl, setPhotoUrl] = useState(initial?.photoUrl ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      if (initial) await api.patch(`/games/${initial.id}`, { name, photoUrl })
      else await api.post('/games', { name, photoUrl })
      toast(initial ? t('games.saved') : t('games.added'))
      onSaved()
    } catch (err: any) {
      setError(err?.message || t('games.failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={initial ? t('games.editTitle') : t('games.add')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="game-form" className="btn-primary" disabled={saving || !name.trim()}>
            {initial ? t('games.saveBtn') : t('games.addBtn')}
          </button>
        </>
      }
    >
      <form id="game-form" onSubmit={onSubmit} className="space-y-4">
        <Field label={t('games.name')} hint={initial ? undefined : t('games.permanentHint')} error={error}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </Field>
        <Field label={t('games.photo')}>
          <div><ImageUpload value={photoUrl} onChange={setPhotoUrl} /></div>
        </Field>
      </form>
    </Modal>
  )
}
