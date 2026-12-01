import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, FlaskConical, Rocket, XCircle } from 'lucide-react'
import { api } from '../lib/api'
import Modal from './Modal'
import type { UpgradeResult, UpgradeStatus } from '../lib/types'

// Shown only to admins (the /upgrade endpoints are admin-only). A sticky
// banner persists as long as migrations are pending; the wizard modal opens
// automatically once per browser session so it isn't missed even if the
// admin only logs in occasionally, and can be postponed without losing the
// banner reminder.
const DISMISS_KEY = 'campmenu-upgrade-wizard-dismissed'

export default function UpgradeNotice() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<UpgradeStatus | null>(null)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [dryRun, setDryRun] = useState<{ state: 'idle' | 'running' | 'ok' | 'error'; error?: string }>({ state: 'idle' })
  const [apply, setApply] = useState<{ state: 'idle' | 'running' | 'ok' | 'error'; error?: string }>({ state: 'idle' })

  async function load() {
    const s = await api.get<UpgradeStatus>('/upgrade')
    setStatus(s)
    return s
  }

  useEffect(() => {
    load().then((s) => {
      if (s.pending.length > 0 && sessionStorage.getItem(DISMISS_KEY) !== 'true') {
        setWizardOpen(true)
      }
    }).catch(() => {})
  }, [])

  const next = status?.pending[0]

  async function doDryRun() {
    if (!next) return
    setDryRun({ state: 'running' })
    setApply({ state: 'idle' })
    const res = await api.post<UpgradeResult>('/upgrade/dry-run', { version: next.version })
    setDryRun(res.ok ? { state: 'ok' } : { state: 'error', error: res.error })
  }

  async function doApply() {
    if (!next) return
    setApply({ state: 'running' })
    const res = await api.post<UpgradeResult>('/upgrade/apply', { version: next.version })
    if (res.ok) {
      setApply({ state: 'ok' })
      setDryRun({ state: 'idle' })
      await load()
    } else {
      setApply({ state: 'error', error: res.error })
    }
  }

  function dismiss() {
    sessionStorage.setItem(DISMISS_KEY, 'true')
    setWizardOpen(false)
  }

  if (!status || status.pending.length === 0) return null

  return (
    <>
      <div
        className="sticky top-0 z-30 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-accent px-4 py-2 text-sm font-semibold text-white"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <AlertTriangle size={16} className="shrink-0" />
        <span>{t('admin.upgradeBanner', { count: status.pending.length })}</span>
        <button onClick={() => setWizardOpen(true)} className="rounded-field bg-black/20 px-3 py-1 hover:bg-black/30">
          {t('admin.upgradeBannerAction')}
        </button>
      </div>

      {wizardOpen && next && (
        <Modal
          title={t('admin.upgradeWizardTitle')}
          onClose={dismiss}
          footer={
            <>
              <button className="btn-ghost" onClick={dismiss}>{t('admin.upgradeLater')}</button>
              <button className="btn-primary" onClick={doApply} disabled={dryRun.state !== 'ok' || apply.state === 'running'}>
                <Rocket size={15} /> {apply.state === 'running' ? t('admin.upgradeApplying') : t('admin.upgradeApply')}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm">
            <p>{t('admin.upgradeNextPending', { version: next.version, description: next.description })}</p>
            {next.appVersion && (
              <p className="rounded-field border border-border bg-sunken p-3 text-xs text-muted">
                {t('admin.upgradeRepoRef', { appVersion: next.appVersion })}
              </p>
            )}
            {status.pending.length > 1 && (
              <p className="text-xs text-muted">{t('admin.upgradeOtherPending', { count: status.pending.length - 1 })}</p>
            )}
            <button className="btn-ghost" onClick={doDryRun} disabled={dryRun.state === 'running'}>
              <FlaskConical size={15} /> {dryRun.state === 'running' ? t('admin.upgradeTesting') : t('admin.upgradeDryRun')}
            </button>
            {dryRun.state === 'ok' && <p className="flex items-center gap-1.5 font-semibold text-success"><CheckCircle2 size={16} /> {t('admin.upgradeDryRunOk')}</p>}
            {dryRun.state === 'error' && <p className="flex items-center gap-1.5 font-semibold text-danger"><XCircle size={16} /> {t('admin.upgradeFailed', { error: dryRun.error })}</p>}
            {apply.state === 'ok' && <p className="flex items-center gap-1.5 font-semibold text-success"><CheckCircle2 size={16} /> {t('admin.upgradeApplyOk', { version: next.version })}</p>}
            {apply.state === 'error' && <p className="flex items-center gap-1.5 font-semibold text-danger"><XCircle size={16} /> {t('admin.upgradeFailed', { error: apply.error })}</p>}
          </div>
        </Modal>
      )}
    </>
  )
}
