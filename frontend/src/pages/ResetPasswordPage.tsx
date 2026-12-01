import { FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2 } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import AuthShell from '../components/AuthShell'
import PasswordFields, { isStrongPassword } from '../components/PasswordFields'

export default function ResetPasswordPage() {
  const { token = '' } = useParams()
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await api.post('/auth/reset-password', { token, password })
      setDone(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('auth.resetInvalid'))
    }
  }

  return (
    <AuthShell
      title={t('auth.resetTitle')}
      subtitle={done ? undefined : t('authx.resetSubtitle')}
      footer={done ? undefined : <Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.backToLogin')}</Link>}
    >
      {done ? (
        <div className="space-y-4">
          <p className="flex items-start gap-2 text-sm text-success"><CheckCircle2 size={18} className="mt-0.5 shrink-0" /> {t('auth.resetDone')}</p>
          <Link to="/login" className="btn-primary w-full">{t('auth.signIn')}</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <PasswordFields password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} />
          {error && <p className="field-error">{error}</p>}
          <button className="btn-primary w-full" disabled={!isStrongPassword(password) || password !== confirm}>{t('authx.saveNewPassword')}</button>
        </form>
      )}
    </AuthShell>
  )
}
