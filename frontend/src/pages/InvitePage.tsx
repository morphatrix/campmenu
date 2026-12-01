import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Mail, XCircle } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import Field from '../components/ui/Field'
import PasswordFields, { isStrongPassword } from '../components/PasswordFields'

export default function InvitePage() {
  const { code = '' } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const [valid, setValid] = useState<boolean | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState<'confirm' | 'in' | null>(null)

  useEffect(() => {
    api
      .get<{ email: string; valid: boolean }>(`/invite/${code}`)
      .then((r) => {
        setValid(true)
        if (r.email) setEmail(r.email)
      })
      .catch(() => setValid(false))
  }, [code])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const res = await api.post<{ emailConfirmRequired?: boolean }>('/auth/register', {
        code, email, password, firstName, lastName,
      })
      if (res.emailConfirmRequired) {
        setDone('confirm')
      } else {
        await refresh()
        setDone('in')
        navigate('/')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('authx.error'))
    }
  }

  if (valid === false) {
    return (
      <AuthShell title={t('authx.inviteInvalidTitle')} footer={<Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.backToLogin')}</Link>}>
        <p className="flex items-start gap-2 text-sm text-danger"><XCircle size={18} className="mt-0.5 shrink-0" /> {t('auth.inviteInvalid')}</p>
      </AuthShell>
    )
  }
  if (done === 'confirm') {
    return (
      <AuthShell title={t('authx.checkMailTitle')}>
        <p className="flex items-start gap-2 text-sm"><Mail size={18} className="mt-0.5 shrink-0 text-brand" /> {t('auth.confirmRequired')}</p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={t('auth.register')}
      subtitle={t('authx.inviteSubtitle')}
      footer={<Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.backToLogin')}</Link>}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('auth.firstName')}>
            <input className="input" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          </Field>
          <Field label={t('auth.lastName')}>
            <input className="input" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Field>
        </div>
        <Field label={t('auth.email')}>
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <PasswordFields password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} />
        {error && <p className="field-error">{error}</p>}
        <button className="btn-primary w-full" disabled={!isStrongPassword(password) || password !== confirm}>{t('authx.createAccount')}</button>
      </form>
    </AuthShell>
  )
}
