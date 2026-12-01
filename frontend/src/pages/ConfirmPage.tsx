import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { api } from '../lib/api'
import AuthShell from '../components/AuthShell'

export default function ConfirmPage() {
  const { token = '' } = useParams()
  const { t } = useTranslation()
  const [status, setStatus] = useState<'pending' | 'ok' | 'error'>('pending')

  useEffect(() => {
    api.get(`/auth/confirm/${token}`).then(() => setStatus('ok')).catch(() => setStatus('error'))
  }, [token])

  return (
    <AuthShell title={t('authx.confirmTitle')}>
      {status === 'pending' && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={18} className="animate-spin" /> {t('auth.confirming')}</p>}
      {status === 'ok' && (
        <div className="space-y-4">
          <p className="flex items-start gap-2 text-sm text-success"><CheckCircle2 size={18} className="mt-0.5 shrink-0" /> {t('auth.confirmed')}</p>
          <Link to="/login" className="btn-primary w-full">{t('auth.signIn')}</Link>
        </div>
      )}
      {status === 'error' && (
        <div className="space-y-4">
          <p className="flex items-start gap-2 text-sm text-danger"><XCircle size={18} className="mt-0.5 shrink-0" /> {t('auth.inviteInvalid')}</p>
          <Link to="/login" className="btn-ghost w-full">{t('auth.backToLogin')}</Link>
        </div>
      )}
    </AuthShell>
  )
}
