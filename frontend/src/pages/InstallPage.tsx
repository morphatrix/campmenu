import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Apple, Smartphone } from 'lucide-react'
import AuthShell from '../components/AuthShell'

export default function InstallPage() {
  const { t } = useTranslation()
  const appUrl = `${window.location.origin}/m`
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(appUrl)}`

  return (
    <AuthShell
      title={t('install.title')}
      subtitle={t('install.subtitle')}
      width="max-w-md"
      footer={<Link to="/login" className="font-semibold text-brand hover:underline">{t('auth.backToLogin')}</Link>}
    >
      <div className="flex flex-col items-center gap-1.5">
        <img src={qr} alt="QR" className="rounded-card border border-border bg-white p-1" width={200} height={200} />
        <p className="text-xs text-muted">{t('install.scan')}</p>
        <a href={appUrl} className="text-sm font-semibold text-brand hover:underline">{appUrl}</a>
      </div>
      <div className="mt-6 space-y-3">
        <section className="rounded-card border border-border bg-sunken p-4">
          <h2 className="mb-1 flex items-center gap-2 text-base font-semibold"><Apple size={18} /> {t('install.ios')}</h2>
          <p className="text-sm text-muted">{t('install.iosSteps')}</p>
        </section>
        <section className="rounded-card border border-border bg-sunken p-4">
          <h2 className="mb-1 flex items-center gap-2 text-base font-semibold"><Smartphone size={18} /> {t('install.android')}</h2>
          <p className="text-sm text-muted">{t('install.androidSteps')}</p>
        </section>
      </div>
    </AuthShell>
  )
}
