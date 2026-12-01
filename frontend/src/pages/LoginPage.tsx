import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Smartphone } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../lib/api'
import AuthShell from '../components/AuthShell'
import Field from '../components/ui/Field'

export default function LoginPage() {
  const { t } = useTranslation()
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (user) navigate('/')
  }, [user, navigate])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('authx.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={t('auth.login')}
      footer={
        <>
          <p>{t('auth.noAccount')}</p>
          <Link to="/install" className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">
            <Smartphone size={15} /> {t('install.link')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t('auth.email')}>
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label={t('auth.password')} error={error}>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <button className="btn-primary w-full" disabled={busy}>{t('auth.signIn')}</button>
        <div className="text-center">
          <Link to="/forgot" className="text-sm text-muted hover:text-fg hover:underline">{t('auth.forgot')}</Link>
        </div>
      </form>
    </AuthShell>
  )
}
