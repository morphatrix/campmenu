import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import type { ApiToken, NewApiToken } from '../../lib/types'
import Field from '../../components/ui/Field'
import Menu from '../../components/ui/Menu'
import EmptyState from '../../components/ui/EmptyState'
import { useDialog, useToast } from '../../components/ui/Feedback'

export default function TokensSection() {
  const { t } = useTranslation()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [tokens, setTokens] = useState<ApiToken[]>([])
  const [label, setLabel] = useState('')
  const [created, setCreated] = useState<NewApiToken | null>(null)
  const [copied, setCopied] = useState(false)

  async function load() {
    setTokens(await api.get<ApiToken[]>('/api-tokens'))
  }
  useEffect(() => { load() }, [])

  async function create() {
    if (!label.trim()) return
    const res = await api.post<NewApiToken>('/api-tokens', { label: label.trim() })
    setCreated(res)
    setLabel('')
    setCopied(false)
    load()
  }

  async function revoke(id: string) {
    if (!(await confirm({
      title: t('adminx.revokeToken'),
      message: t('admin.tokenRevokeConfirm'),
      confirmLabel: t('adminx.revokeToken'),
      danger: true,
    }))) return
    await api.del(`/api-tokens/${id}`)
    if (created?.id === id) setCreated(null)
    toast(t('adminx.tokenRevoked'))
    load()
  }

  async function copyToken() {
    if (!created) return
    try { await navigator.clipboard.writeText(created.token) } catch { /* clipboard may be blocked */ }
    setCopied(true)
    toast(t('adminx.copied'))
  }

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        <p className="mb-4 text-sm text-muted">{t('admin.tokenHint')}</p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('admin.tokenLabel')} className="w-full sm:w-72">
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} placeholder={t('admin.tokenLabelPlaceholder')} />
          </Field>
          <button className="btn-primary" onClick={create} disabled={!label.trim()}>
            <Plus size={16} /> {t('adminx.createToken')}
          </button>
        </div>

        {created && (
          <div className="mt-4 rounded-field border border-accent/50 bg-sunken p-3">
            <p className="mb-2 text-sm font-semibold">{t('admin.tokenShowOnce')}</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-field bg-card px-2.5 py-2 text-xs">{created.token}</code>
              <button className="btn-ghost shrink-0" onClick={copyToken}>
                <Copy size={15} /> {copied ? t('admin.tokenCopied') : t('admin.tokenCopy')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        {tokens.length === 0 ? (
          <EmptyState icon={KeyRound} title={t('adminx.noTokens')}>{t('adminx.noTokensHint')}</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {tokens.map((tk) => (
              <li key={tk.id} className="flex items-center gap-3 px-4 py-3">
                <KeyRound size={18} className="shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{tk.label}</p>
                  <p className="text-xs text-muted">
                    {t('admin.tokenCreatedAt', { date: new Date(tk.createdAt).toLocaleDateString() })}
                    {' · '}
                    {tk.lastUsedAt ? t('admin.tokenLastUsed', { date: new Date(tk.lastUsedAt).toLocaleDateString() }) : t('admin.tokenNeverUsed')}
                  </p>
                </div>
                <Menu items={[{ label: t('admin.tokenRevoke'), icon: Trash2, danger: true, onSelect: () => revoke(tk.id) }]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
