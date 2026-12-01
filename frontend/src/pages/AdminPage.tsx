import { ReactNode, useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, Ban, Copy, Database, Eye, KeyRound, Loader2, Mail, MailPlus, Pencil, Plus, Rocket, Settings, ShieldCheck, Sparkles, Trash2, UserCog, Users, ArrowLeftRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import Modal from '../components/Modal'
import Avatar from '../components/Avatar'
import Field from '../components/ui/Field'
import Menu from '../components/ui/Menu'
import type { MenuItem } from '../components/ui/Menu'
import EmptyState from '../components/ui/EmptyState'
import { useDialog, useToast } from '../components/ui/Feedback'
import PasswordFields, { isStrongPassword } from '../components/PasswordFields'
import { isAdmin as roleIsAdmin, isStaff } from '../lib/types'
import { PALETTES } from '../lib/appearance'
import type { Invite, Role, User } from '../lib/types'
import TransferSection from './admin/TransferSection'
import UpgradeSection from './admin/UpgradeSection'
import TokensSection from './admin/TokensSection'

type Section = 'invites' | 'users' | 'settings' | 'transfer' | 'upgrade' | 'tokens'

export default function AdminPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const admin = roleIsAdmin(user)
  const [section, setSection] = useState<Section>('invites')

  if (!isStaff(user)) return <Navigate to="/" replace />

  const tabs: { id: Section; label: string; icon: LucideIcon }[] = [
    { id: 'invites', label: t('admin.invites'), icon: MailPlus },
    { id: 'users', label: t('admin.users'), icon: Users },
    ...(admin ? [{ id: 'settings' as Section, label: t('admin.settings'), icon: Settings }] : []),
    ...(admin ? [{ id: 'transfer' as Section, label: t('admin.transfer'), icon: ArrowLeftRight }] : []),
    ...(admin ? [{ id: 'upgrade' as Section, label: t('admin.upgrade'), icon: Rocket }] : []),
    ...(admin ? [{ id: 'tokens' as Section, label: t('admin.tokens'), icon: KeyRound }] : []),
  ]

  return (
    <div className="space-y-5">
      <h1 className="page-title">{t('admin.title')}</h1>
      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <nav
          aria-label={t('adminx.sections')}
          className="scrollbar-none -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 lg:sticky lg:top-20 lg:mx-0 lg:mb-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0"
        >
          {tabs.map((tb) => {
            const on = section === tb.id
            return (
              <button
                key={tb.id}
                onClick={() => setSection(tb.id)}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors lg:rounded-field lg:px-3 ${
                  on ? 'bg-brand text-brand-fg lg:bg-brand/10 lg:text-brand' : 'border border-border bg-card text-muted hover:text-fg lg:border-transparent lg:bg-transparent lg:hover:bg-sunken'
                }`}
              >
                <tb.icon size={16} className="shrink-0" />
                {tb.label}
              </button>
            )
          })}
        </nav>
        <div className="min-w-0">
          {section === 'invites' && <InvitesSection admin={admin} />}
          {section === 'users' && <UsersSection admin={admin} />}
          {admin && section === 'settings' && <SettingsSection />}
          {admin && section === 'transfer' && <TransferSection />}
          {admin && section === 'upgrade' && <UpgradeSection />}
          {admin && section === 'tokens' && <TokensSection />}
        </div>
      </div>
    </div>
  )
}

function isExhausted(inv: Invite): boolean {
  if (inv.revoked) return true
  if (inv.maxUses > 0 && inv.useCount >= inv.maxUses) return true
  if (inv.expiresAt && new Date(inv.expiresAt).getTime() < Date.now()) return true
  return false
}

function InvitesSection({ admin }: { admin: boolean }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { confirm } = useDialog()
  const [invites, setInvites] = useState<Invite[]>([])
  const [role, setRole] = useState<Role>('USER')
  const [maxUses, setMaxUses] = useState(0)
  const [expiresInDays, setExpiresInDays] = useState(0)
  const [lastLink, setLastLink] = useState('')

  async function load() {
    setInvites(await api.get<Invite[]>('/invites'))
  }
  useEffect(() => { load() }, [])

  async function createInvite() {
    const res = await api.post<{ link: string }>('/invites', { role, maxUses, expiresInDays })
    setLastLink(res.link)
    toast(t('adminx.inviteCreated'))
    load()
  }
  async function revoke(inv: Invite) {
    if (!(await confirm({ title: t('admin.revoke'), message: inv.code, confirmLabel: t('admin.revoke'), danger: true }))) return
    await api.post(`/invites/${inv.id}/revoke`)
    toast(t('adminx.inviteRevoked'))
    load()
  }
  async function showAndCopy(inv: Invite) {
    const link = `${window.location.origin}/invite/${inv.code}`
    setLastLink(link)
    try { await navigator.clipboard.writeText(link); toast(t('adminx.linkCopied')) } catch { /* clipboard may be blocked */ }
  }
  async function copyLast() {
    try { await navigator.clipboard.writeText(lastLink); toast(t('adminx.linkCopied')) } catch { /* clipboard may be blocked */ }
  }

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        <h2 className="section-title mb-4">{t('adminx.newInvite')}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('admin.role')}>
            <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="USER">{t('roles.USER')}</option>
              <option value="COLLABORATOR">{t('roles.COLLABORATOR')}</option>
              {admin && <option value="ADMIN">{t('roles.ADMIN')}</option>}
            </select>
          </Field>
          <Field label={t('admin.maxUses')}>
            <input className="input" type="number" min={0} value={maxUses} onChange={(e) => setMaxUses(+e.target.value)} />
          </Field>
          <Field label={t('admin.expiresDays')}>
            <input className="input" type="number" min={0} value={expiresInDays} onChange={(e) => setExpiresInDays(+e.target.value)} />
          </Field>
        </div>
        <div className="mt-4">
          <button className="btn-primary" onClick={createInvite}>
            <Plus size={16} /> {t('admin.createInvite')}
          </button>
        </div>
        {lastLink && (
          <div className="mt-4 rounded-field border border-border bg-sunken p-3">
            <p className="mb-1.5 text-xs font-semibold text-muted">{t('adminx.inviteLinkLabel')}</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate text-sm">{lastLink}</code>
              <button className="btn-ghost btn-sm shrink-0" onClick={copyLast}>
                <Copy size={14} /> {t('admin.copyLink')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        {invites.length === 0 ? (
          <EmptyState icon={MailPlus} title={t('adminx.noInvites')}>{t('adminx.noInvitesHint')}</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {invites.map((inv) => {
              const dead = isExhausted(inv)
              const items: MenuItem[] = [
                { label: t('admin.copyLink'), icon: Copy, onSelect: () => showAndCopy(inv) },
                { label: t('admin.revoke'), icon: Ban, danger: true, onSelect: () => revoke(inv) },
              ]
              return (
                <li key={inv.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="truncate text-sm font-semibold">{inv.code}</code>
                      <span className="chip">{t(`roles.${inv.role}`)}</span>
                      <span className={`text-xs font-semibold ${dead ? 'text-danger' : 'text-success'}`}>
                        {inv.revoked ? t('admin.revoked') : dead ? t('admin.exhausted') : t('admin.active')}
                      </span>
                    </div>
                    <p className="tnum mt-0.5 text-xs text-muted">
                      {inv.maxUses > 0
                        ? t('adminx.usesCountMax', { count: inv.useCount, max: inv.maxUses })
                        : t('adminx.usesCount', { count: inv.useCount })}
                      {' · '}
                      {inv.expiresAt ? t('adminx.expiresOn', { date: new Date(inv.expiresAt).toLocaleDateString() }) : t('adminx.noExpiry')}
                    </p>
                  </div>
                  {!dead && <Menu items={items} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

const ROLE_TONE: Record<string, string> = { ADMIN: 'text-danger', COLLABORATOR: 'text-brand', USER: 'text-muted' }

function UsersSection({ admin }: { admin: boolean }) {
  const { t } = useTranslation()
  const { user: me, impersonate } = useAuth()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [users, setUsers] = useState<User[]>([])
  const [editing, setEditing] = useState<User | null>(null)
  const [resetting, setResetting] = useState<User | null>(null)
  const [viewing, setViewing] = useState<User | null>(null)

  async function load() {
    setUsers(await api.get<User[]>('/users'))
  }
  useEffect(() => { load() }, [])

  async function remove(u: User) {
    if (!(await confirm({
      title: t('adminx.deleteUserTitle'),
      message: `${t('admin.confirmDelete')} ${u.firstName} ${u.lastName} (${u.email})`,
      confirmLabel: t('adminx.deleteUserConfirm'),
      danger: true,
    }))) return
    await api.del(`/users/${u.id}`)
    toast(t('adminx.userDeleted'))
    load()
  }
  async function resend(u: User) {
    await api.post(`/users/${u.id}/resend-confirmation`)
    toast(t('admin.resent'))
  }
  async function confirmAccount(u: User) {
    await api.post(`/users/${u.id}/confirm`)
    toast(t('adminx.confirmed'))
    load()
  }
  async function promoteCollaborator(u: User) {
    await api.post(`/users/${u.id}/promote-collaborator`)
    toast(t('adminx.promoted'))
    load()
  }
  async function impersonateUser(u: User) {
    await impersonate(u.id)
    navigate('/')
  }

  function menuFor(u: User): MenuItem[] {
    if (!admin) {
      return [
        { label: t('admin.viewProfile'), icon: Eye, onSelect: () => setViewing(u) },
        ...(u.role === 'USER' ? [{ label: t('admin.promoteCollaborator'), icon: ShieldCheck, onSelect: () => promoteCollaborator(u) }] : []),
      ]
    }
    return [
      { label: t('common.edit'), icon: Pencil, onSelect: () => setEditing(u) },
      { label: t('admin.resetPassword'), icon: KeyRound, onSelect: () => setResetting(u) },
      ...(u.id !== me?.id ? [{ label: t('impersonate.as'), icon: UserCog, onSelect: () => impersonateUser(u) }] : []),
      ...(!u.emailConfirmed ? [
        { label: t('admin.confirmAccount'), icon: BadgeCheck, onSelect: () => confirmAccount(u) },
        { label: t('admin.resendConfirmation'), icon: Mail, onSelect: () => resend(u) },
      ] : []),
      { label: t('common.delete'), icon: Trash2, danger: true, onSelect: () => remove(u) },
    ]
  }

  return (
    <section className="card">
      <ul className="divide-y divide-border">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-3 px-4 py-3">
            <Avatar user={u} size={40} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold">{u.firstName} {u.lastName}</span>
                {u.nickname && <span className="text-sm text-muted">« {u.nickname} »</span>}
              </p>
              <p className="truncate text-sm text-muted">{u.email}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <span className={`chip ${ROLE_TONE[u.role] ?? ''}`}>{t(`roles.${u.role}`)}</span>
                {!u.emailConfirmed && <span className="chip text-accent">{t('adminx.unconfirmed')}</span>}
              </div>
            </div>
            <Menu items={menuFor(u)} />
          </li>
        ))}
      </ul>

      {editing && <EditUserModal user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast(t('adminx.userSaved')); load() }} />}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
      {viewing && <ViewUserModal user={viewing} onClose={() => setViewing(null)} />}
    </section>
  )
}

function ViewUserModal({ user, onClose }: { user: User; onClose: () => void }) {
  const { t } = useTranslation()
  const row = (label: string, value?: string | number | null) =>
    value ? <div className="flex justify-between gap-4 py-2"><span className="text-muted">{label}</span><span className="min-w-0 break-words text-right font-semibold">{value}</span></div> : null
  return (
    <Modal
      title={`${user.firstName} ${user.lastName}`}
      onClose={onClose}
      footer={<button type="button" className="btn-ghost" onClick={onClose}>{t('adminx.close')}</button>}
    >
      <div className="divide-y divide-border text-sm">
        {row(t('profile.nickname'), user.nickname)}
        {row(t('auth.email'), user.email)}
        {row(t('admin.role'), t(`roles.${user.role}`))}
        {row(t('profile.birthDate'), user.birthDate ? new Date(user.birthDate).toLocaleDateString() : null)}
        {row(t('profile.shoeSize'), user.shoeSize)}
        {row(t('profile.weight'), user.weight)}
        {row(t('profile.iban'), user.iban)}
      </div>
    </Modal>
  )
}

function EditUserModal({ user, onClose, onSaved }: { user: User; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const [firstName, setFirstName] = useState(user.firstName)
  const [lastName, setLastName] = useState(user.lastName)
  const [nickname, setNickname] = useState(user.nickname)
  const [iban, setIban] = useState(user.iban)
  const [email, setEmail] = useState(user.email)
  const [role, setRole] = useState<Role>(user.role)
  const [error, setError] = useState('')

  async function save() {
    try {
      await api.patch(`/users/${user.id}`, { firstName, lastName, nickname, iban, email, role })
      onSaved()
    } catch (e: any) {
      setError(e?.message ?? t('authx.error'))
    }
  }

  return (
    <Modal
      title={t('admin.editUser')}
      onClose={onClose}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn-primary" onClick={save}>{t('adminx.saveUser')}</button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('auth.firstName')}><input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></Field>
          <Field label={t('auth.lastName')}><input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} /></Field>
        </div>
        <Field label={t('profile.nickname')}><input className="input" value={nickname} onChange={(e) => setNickname(e.target.value)} /></Field>
        <Field label={t('auth.email')}><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t('profile.iban')}><input className="input" value={iban} onChange={(e) => setIban(e.target.value)} /></Field>
        <Field label={t('admin.role')} error={error}>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="USER">{t('roles.USER')}</option>
            <option value="COLLABORATOR">{t('roles.COLLABORATOR')}</option>
            <option value="ADMIN">{t('roles.ADMIN')}</option>
          </select>
        </Field>
      </div>
    </Modal>
  )
}

function ResetPasswordModal({ user, onClose }: { user: User; onClose: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    try {
      await api.post(`/users/${user.id}/reset-password`, { password })
      setDone(true)
      toast(t('adminx.passwordSaved'))
    } catch (e: any) {
      setError(e?.message ?? t('authx.error'))
    }
  }

  return (
    <Modal
      title={`${t('admin.resetPassword')} · ${user.firstName}`}
      onClose={onClose}
      footer={
        done ? (
          <button className="btn-primary" onClick={onClose}>{t('adminx.close')}</button>
        ) : (
          <>
            <button className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
            <button className="btn-primary" onClick={save} disabled={!isStrongPassword(password) || password !== confirm}>{t('adminx.savePassword')}</button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {done ? (
          <p className="text-sm font-semibold text-success">{t('admin.saved')}</p>
        ) : (
          <PasswordFields password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} />
        )}
        {error && <p className="field-error">{error}</p>}
      </div>
    </Modal>
  )
}

function SettingsSection() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [s, setS] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const [testEmail, setTestEmail] = useState<{ state: 'idle' | 'sending' | 'sent' | 'error'; msg?: string }>({ state: 'idle' })
  const [testEmailTo, setTestEmailTo] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiTest, setAiTest] = useState<{ state: 'idle' | 'testing' | 'done' | 'error'; text?: string }>({ state: 'idle' })

  useEffect(() => {
    api.get<Record<string, string>>('/settings').then(setS)
  }, [])

  function set(key: string, value: string) {
    setS((cur) => ({ ...cur, [key]: value }))
    setSaved(false)
  }

  async function save() {
    const updated = await api.patch<Record<string, string>>('/settings', s)
    setS(updated)
    setSaved(true)
    toast(t('adminx.settingsSaved'))
  }

  async function sendTestEmail() {
    setTestEmail({ state: 'sending' })
    try {
      const res = await api.post<{ ok: boolean; to?: string; error?: string }>('/settings/test-email', { to: testEmailTo.trim() })
      if (res.ok) {
        setTestEmail({ state: 'sent', msg: t('settings.testEmailSent', { to: res.to }) })
      } else {
        setTestEmail({ state: 'error', msg: res.error ?? t('settings.testEmailFailed') })
      }
    } catch (e: any) {
      setTestEmail({ state: 'error', msg: e?.message ?? t('settings.testEmailFailed') })
    }
  }

  async function testAI() {
    setAiTest({ state: 'testing' })
    try {
      const res = await api.post<{ ok: boolean; response?: string; error?: string }>('/settings/ai-test', { prompt: aiPrompt })
      if (res.ok) setAiTest({ state: 'done', text: res.response ?? '' })
      else setAiTest({ state: 'error', text: res.error ?? t('settings.aiTestFailed') })
    } catch (e: any) {
      setAiTest({ state: 'error', text: e?.message ?? t('settings.aiTestFailed') })
    }
  }

  const field = (key: string, label: string, type = 'text', hint?: string) => (
    <Field label={label} hint={hint}>
      <input className="input" type={type} value={s[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
    </Field>
  )

  return (
    <div className="space-y-5">
      <Block title={t('settings.branding')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('SITE_NAME', t('settings.siteName'), 'text', t('adminx.siteNameHint'))}
          {field('LOGO_URL', t('settings.logoUrl'), 'text', t('adminx.logoUrlHint'))}
          <Field label={t('settings.defaultTheme')}>
            <select className="input" value={s['DEFAULT_THEME'] ?? 'auto'} onChange={(e) => set('DEFAULT_THEME', e.target.value)}>
              <option value="light">{t('themes.light')}</option>
              <option value="dark">{t('themes.dark')}</option>
              <option value="auto">{t('themes.auto')}</option>
            </select>
          </Field>
          <Field label={t('settings.defaultPalette')}>
            <select className="input" value={s['DEFAULT_PALETTE'] ?? 'default'} onChange={(e) => set('DEFAULT_PALETTE', e.target.value)}>
              {PALETTES.map((p) => <option key={p} value={p}>{t(`palettes.${p}`)}</option>)}
            </select>
          </Field>
        </div>
      </Block>

      <Block title={t('settings.access')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('APP_URL', t('settings.appUrl'), 'text', t('adminx.appUrlHint'))}
          {field('CORS_ORIGINS', t('settings.corsOrigins'), 'text', t('adminx.corsHint'))}
        </div>
        <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-field border border-border p-3">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={s['EMAIL_CONFIRM_REQUIRED'] === 'true'} onChange={(e) => set('EMAIL_CONFIRM_REQUIRED', String(e.target.checked))} />
          <span className="text-sm font-semibold">{t('settings.emailConfirm')}</span>
        </label>
      </Block>

      <Block title={t('settings.transferTitle')} hint={t('settings.transferHint')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('settings.maxImportSizeMB')}>
            <input
              className="input" type="number" min={1} max={95}
              value={s['MAX_IMPORT_SIZE_MB'] ?? ''}
              onChange={(e) => set('MAX_IMPORT_SIZE_MB', e.target.value)}
            />
          </Field>
        </div>
      </Block>

      <Block title={t('settings.smtp')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('SMTP_HOST', t('settings.smtpHost'))}
          {field('SMTP_PORT', t('settings.smtpPort'), 'text', t('adminx.smtpPortHint'))}
          {field('SMTP_USER', t('settings.smtpUser'))}
          {field('SMTP_PASS', t('settings.smtpPass'), 'password')}
          {field('SMTP_FROM', t('settings.smtpFrom'), 'text', t('adminx.smtpFromHint'))}
        </div>
        <div className="mt-5 border-t border-border pt-4">
          <Field label={t('settings.testEmailTo')} className="sm:max-w-sm">
            <input
              className="input" type="email"
              value={testEmailTo}
              onChange={(e) => { setTestEmailTo(e.target.value); setTestEmail({ state: 'idle' }) }}
            />
          </Field>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button className="btn-ghost" onClick={sendTestEmail} disabled={testEmail.state === 'sending'}>
              <Mail size={15} /> {testEmail.state === 'sending' ? t('settings.testEmailSending') : t('settings.testEmail')}
            </button>
            {testEmail.state === 'sent' && <span className="text-sm font-semibold text-success">{testEmail.msg}</span>}
            {testEmail.state === 'error' && <span className="text-sm font-semibold text-danger">{testEmail.msg}</span>}
          </div>
        </div>
      </Block>

      <Block title={t('settings.aiTitle')} hint={t('settings.aiHint')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('settings.aiProvider')}>
            <select className="input" value={s['AI_PROVIDER'] ?? ''} onChange={(e) => set('AI_PROVIDER', e.target.value)}>
              <option value="">{t('settings.aiDisabled')}</option>
              <option value="ollama">Ollama</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Claude (Anthropic)</option>
            </select>
          </Field>
          {field('AI_MODEL', t('settings.aiModel'), 'text', t('adminx.aiModelHint'))}
          {field('AI_BASE_URL', t('settings.aiBaseUrl'))}
          {field('AI_API_KEY', t('settings.aiApiKey'), 'password')}
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <Field label={t('settings.aiTestPrompt')} hint={t('settings.aiTestHint')}>
            <textarea className="input min-h-20" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder={t('settings.aiTestPlaceholder')} />
          </Field>
          <div className="mt-3">
            <button className="btn-ghost" onClick={testAI} disabled={aiTest.state === 'testing'}>
              {aiTest.state === 'testing' ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {t('settings.aiTest')}
            </button>
          </div>
          {aiTest.state === 'error' && <p className="field-error">{aiTest.text}</p>}
          {aiTest.state === 'done' && <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-field bg-sunken p-3 text-sm">{aiTest.text}</pre>}
        </div>
      </Block>

      <div className="flex items-center gap-3">
        <button className="btn-primary" onClick={save}>{t('adminx.saveSettings')}</button>
        {saved && <span className="text-sm font-semibold text-success">{t('admin.saved')}</span>}
      </div>

      <DatabaseSection />
    </div>
  )
}

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title">{title}</h2>
      {hint ? <p className="mb-4 mt-0.5 text-sm text-muted">{hint}</p> : <div className="mb-4" />}
      {children}
    </section>
  )
}

// DatabaseSection configures an optional external database. The DSN is stored in
// the primary database and applied on the next restart (the connection is bound
// at boot), so saving here shows a "restart required" hint.
function DatabaseSection() {
  const { t } = useTranslation()
  const [dsn, setDsn] = useState('')
  const [usingExternal, setUsingExternal] = useState(false)
  const [status, setStatus] = useState<{ state: 'idle' | 'saving' | 'saved' | 'error'; msg?: string }>({ state: 'idle' })

  useEffect(() => {
    api.get<{ externalDsn: string; usingExternal: boolean }>('/settings/db').then((d) => {
      setDsn(d.externalDsn ?? '')
      setUsingExternal(d.usingExternal)
    })
  }, [])

  async function save() {
    setStatus({ state: 'saving' })
    try {
      await api.patch('/settings/db', { externalDsn: dsn })
      setStatus({ state: 'saved', msg: t('settings.dbRestartNote') })
    } catch (e: any) {
      setStatus({ state: 'error', msg: e?.message ?? t('authx.error') })
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title flex items-center gap-2"><Database size={18} /> {t('settings.dbTitle')}</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted">{t('settings.dbHint')}</p>
      <div className="mb-4">
        {usingExternal
          ? <span className="chip text-success">{t('settings.dbUsingExternal')}</span>
          : <span className="chip text-muted">{t('settings.dbUsingPrimary')}</span>}
      </div>
      <Field label={t('settings.dbExternalDsn')}>
        <input
          className="input font-mono !text-xs"
          value={dsn}
          onChange={(e) => setDsn(e.target.value)}
          placeholder="host=db.example.com port=5432 user=campmenu password=… dbname=campmenu sslmode=require"
        />
      </Field>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={save} disabled={status.state === 'saving'}>{t('common.save')}</button>
        {status.state === 'saved' && <span className="text-sm font-semibold text-success">{status.msg}</span>}
        {status.state === 'error' && <span className="text-sm font-semibold text-danger">{status.msg}</span>}
      </div>
    </section>
  )
}
