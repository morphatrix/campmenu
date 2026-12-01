import { FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2 } from 'lucide-react'
import { api } from '../lib/api'
import AuthShell from '../components/AuthShell'
import Field from '../components/ui/Field'

export default function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    await api.post('/auth/forgot-password', { email })
    setSent(true)
  }

  return (
    <AuthShell
      title={t('auth.forgotTitle')}
      subtitle={sent ? undefined : t('authx.forgotSubtitle')}
      footer={<Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.backToLogin')}</Link>}
    >
      {sent ? (
        <p className="flex items-start gap-2 text-sm text-success"><CheckCircle2 size={18} className="mt-0.5 shrink-0" /> {t('auth.forgotSent')}</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={t('auth.email')}>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <button className="btn-primary w-full">{t('authx.sendLink')}</button>
        </form>
      )}
    </AuthShell>
  )
}
