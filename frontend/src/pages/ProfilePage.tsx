import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, KeyRound, Monitor, Moon, Smartphone, Sun, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { PALETTES, THEMES } from '../lib/appearance'
import { DIETS } from '../lib/diets'
import ImageUpload from '../components/ImageUpload'
import Field from '../components/ui/Field'
import { useToast } from '../components/ui/Feedback'
import type { User } from '../lib/types'

export default function ProfilePage() {
  const { t } = useTranslation()
  const { user, setUser } = useAuth()
  const { toast } = useToast()
  const [form, setForm] = useState(() => ({ ...user! }))
  const [, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)

  function set<K extends keyof User>(key: K, value: User[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setSaved(false)
    setDirty(true)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const updated = await api.patch<User>('/me', {
        firstName: form.firstName,
        lastName: form.lastName,
        nickname: form.nickname,
        iban: form.iban,
        // Send ISO (the backend expects RFC3339); the date input is YYYY-MM-DD.
        birthDate: form.birthDate ? new Date(`${form.birthDate.slice(0, 10)}T00:00:00Z`).toISOString() : null,
        shoeSize: form.shoeSize ?? null,
        weight: form.weight ?? null,
        photoUrl: form.photoUrl,
        theme: form.theme,
        colorPalette: form.colorPalette,
        colorblindMode: form.colorblindMode,
        language: form.language,
        diets: form.diets ?? [],
        allergies: form.allergies ?? [],
      })
      setUser(updated)
      setForm({ ...updated })
      setSaved(true)
      setDirty(false)
      toast(t('profx.savedToast'))
    } catch (err: any) {
      setError(err?.message ?? t('authx.error'))
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <form onSubmit={onSubmit} className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="page-title">{t('profile.title')}</h1>
          {user && <span className="chip text-brand">{t(`roles.${user.role}`)}</span>}
          <Link to="/install" className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
            <Smartphone size={15} /> {t('install.link')}
          </Link>
        </div>

        <Section title={t('profx.sectionIdentity')} hint={t('profx.sectionIdentityHint')}>
          <div className="mb-5">
            <p className="label">{t('profile.photo')}</p>
            <ImageUpload value={form.photoUrl} onChange={(url) => set('photoUrl', url)} circle />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('auth.firstName')}>
              <input className="input" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
            </Field>
            <Field label={t('auth.lastName')}>
              <input className="input" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} />
            </Field>
            <Field label={t('profile.nickname')} hint={t('profx.nicknameHint')} className="sm:col-span-2">
              <input className="input" value={form.nickname} onChange={(e) => set('nickname', e.target.value)} placeholder={`${form.firstName} ${form.lastName}`.trim()} />
            </Field>
          </div>
        </Section>

        <Section title={t('profx.sectionPractical')} hint={t('profx.sectionPracticalHint')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('profile.iban')} hint={t('profx.ibanHint')} className="sm:col-span-2">
              <input className="input" value={form.iban} onChange={(e) => set('iban', e.target.value)} placeholder="FR76…" />
            </Field>
            <Field label={t('profile.birthDate')}>
              <input className="input" type="date" value={form.birthDate?.slice(0, 10) ?? ''} onChange={(e) => set('birthDate', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('profile.shoeSize')}>
                <input className="input" type="number" inputMode="decimal" step="0.5" value={form.shoeSize ?? ''} onChange={(e) => set('shoeSize', e.target.value ? +e.target.value : null)} />
              </Field>
              <Field label={t('profile.weight')}>
                <input className="input" type="number" inputMode="decimal" step="0.5" value={form.weight ?? ''} onChange={(e) => set('weight', e.target.value ? +e.target.value : null)} />
              </Field>
            </div>
          </div>
        </Section>

        <Section title={t('diets.section')} hint={t('diets.sectionHint')}>
          <DietSettings
            diets={form.diets ?? []}
            allergies={form.allergies ?? []}
            onDiets={(v) => set('diets', v)}
            onAllergies={(v) => set('allergies', v)}
          />
        </Section>

        <Section title={t('profx.sectionAppearance')} hint={t('profx.sectionAppearanceHint')}>
          <div className="space-y-5">
            <div>
              <p className="label">{t('profx.themePicker')}</p>
              <Segmented
                value={form.theme}
                onChange={(v) => set('theme', v)}
                options={THEMES.map((th) => ({ value: th, label: t(`themes.${th}`), icon: THEME_ICONS[th] }))}
              />
            </div>
            <div>
              <p className="label" id="palette-label">{t('profx.palettePicker')}</p>
              <div role="radiogroup" aria-labelledby="palette-label" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PALETTES.map((p) => {
                  const on = form.colorPalette === p
                  return (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set('colorPalette', p)}
                      className={`flex min-h-[44px] items-center gap-2.5 rounded-field border px-2.5 text-left text-sm font-medium transition-colors ${
                        on ? 'border-brand bg-brand/10 text-fg ring-2 ring-brand/30' : 'border-border bg-card text-fg hover:border-fg/25'
                      }`}
                    >
                      <PaletteDot palette={p} />
                      <span className="min-w-0 flex-1 truncate">{t(`palettes.${p}`)}</span>
                      {on && <Check size={16} className="shrink-0 text-brand" />}
                    </button>
                  )
                })}
              </div>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-field border border-border p-3">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[rgb(var(--brand))]" checked={form.colorblindMode} onChange={(e) => set('colorblindMode', e.target.checked)} />
              <span>
                <span className="block text-sm font-semibold">{t('profile.colorblind')}</span>
                <span className="hint !mt-0 block">{t('profx.colorblindHint')}</span>
              </span>
            </label>
          </div>
        </Section>

        <Section title={t('profx.sectionLanguage')}>
          <Segmented
            value={form.language}
            onChange={(v) => set('language', v)}
            options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]}
          />
        </Section>

        {/* Save bar stays in view while scrolling the long form. */}
        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 md:bottom-4">
          <div className={`flex flex-wrap items-center gap-3 rounded-card border px-4 py-3 shadow-float transition-colors ${dirty ? 'border-brand/50 bg-card' : 'border-border bg-card/95'}`}>
            <span className={`flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold ${dirty ? 'text-fg' : 'text-muted'}`}>
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dirty ? 'bg-accent' : 'bg-success'}`} />
              {error ? <span className="field-error !mt-0">{error}</span> : dirty ? t('r2.unsaved') : t('r2.allSaved')}
            </span>
            {dirty && (
              <button type="button" className="btn-quiet btn-sm" onClick={() => { setForm({ ...user! }); setDirty(false); setError('') }}>
                {t('r2.discard')}
              </button>
            )}
            <button className="btn-primary" disabled={!dirty}>{t('profile.save')}</button>
          </div>
        </div>
      </form>

      <IbanVisibilitySettings />

      <Section title={t('profx.sectionSecurity')} hint={t('profx.sectionSecurityHint')}>
        <Link to="/forgot" className="btn-ghost"><KeyRound size={16} /> {t('profx.changePassword')}</Link>
      </Section>
    </div>
  )
}

const THEME_ICONS: Record<string, LucideIcon> = { light: Sun, dark: Moon, auto: Monitor }

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title">{title}</h2>
      {hint && <p className="mb-4 mt-0.5 text-sm text-muted">{hint}</p>}
      {!hint && <div className="mb-4" />}
      {children}
    </section>
  )
}

function Segmented({ value, onChange, options }: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string; icon?: LucideIcon }[]
}) {
  return (
    <div role="radiogroup" className="inline-flex w-full rounded-field bg-sunken p-1 sm:w-auto">
      {options.map((o) => {
        const on = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-[8px] px-4 text-sm font-semibold transition-colors sm:flex-none ${
              on ? 'bg-card text-fg shadow-sm' : 'text-muted hover:text-fg'
            }`}
          >
            {o.icon && <o.icon size={16} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// Default palette has no [data-palette] rule of its own (it inherits :root),
// so its two values are spelled out here, mirroring index.css.
const DEFAULT_SWATCH: Record<string, string> = {
  '--brand': '29 95 209',
  '--accent': '229 72 77',
}

// PaletteDot reads its colors from the real CSS variables: data-palette on the
// element makes bg-brand / bg-accent resolve to that palette.
function PaletteDot({ palette }: { palette: string }) {
  return (
    <span
      data-palette={palette}
      style={palette === 'default' ? (DEFAULT_SWATCH as React.CSSProperties) : undefined}
      className="relative flex h-7 w-7 shrink-0 overflow-hidden rounded-full border border-border"
      aria-hidden="true"
    >
      <span className="h-full w-2/3 bg-brand" />
      <span className="h-full w-1/3 bg-accent" />
    </span>
  )
}

// IbanVisibilitySettings lets the user choose who can see their IBAN: everyone,
// a selected list, or only on accepted request (with the granted list shown).
function IbanVisibilitySettings() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [visibility, setVisibility] = useState('request')
  const [granted, setGranted] = useState<User[]>([])
  const [directory, setDirectory] = useState<User[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [, setSaved] = useState(false)
  const { toast } = useToast()

  async function load() {
    const a = await api.get<{ visibility: string; granted: User[] }>('/me/iban-access')
    setVisibility(a.visibility || 'request')
    setGranted(a.granted ?? [])
    setSelected(new Set((a.granted ?? []).map((u) => u.id)))
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    if (visibility === 'selected' && directory.length === 0) api.get<User[]>('/users/directory').then(setDirectory)
  }, [visibility])

  async function save() {
    await api.patch('/me/iban-visibility', {
      visibility,
      viewerIds: visibility === 'selected' ? [...selected] : undefined,
    })
    setSaved(true)
    toast(t('profx.ibanSavedToast'))
    load()
  }
  async function revoke(id: string) { await api.del(`/me/iban-grants/${id}`); toast(t('profx.ibanRevokedToast')); load() }
  function toggle(id: string) {
    setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
    setSaved(false)
  }

  const fullName = (u: User) => `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.nickname || u.email

  return (
    <Section title={t('iban.title')} hint={t('iban.subtitle')}>
      <Field label={t('iban.title')} className="sm:w-80">
        <select
          className="input"
          value={visibility}
          onChange={(e) => { setVisibility(e.target.value); setSaved(false) }}
        >
          <option value="public">{t('iban.public')}</option>
          <option value="selected">{t('iban.selected')}</option>
          <option value="request">{t('iban.request')}</option>
        </select>
      </Field>

      {visibility === 'selected' && (
        <div className="mt-4">
          <p className="label">{t('iban.choosePeople')}</p>
          <p className="hint mb-2 !mt-0">{t('profx.ibanPickHint')}</p>
          <div className="grid max-h-60 grid-cols-1 gap-1 overflow-y-auto rounded-field border border-border p-1 sm:grid-cols-2">
            {directory.filter((u) => u.id !== user?.id).map((u) => (
              <label key={u.id} className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-field px-2 text-sm hover:bg-sunken">
                <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={selected.has(u.id)} onChange={() => toggle(u.id)} />
                {fullName(u)}
              </label>
            ))}
          </div>
        </div>
      )}

      {visibility !== 'selected' && (
        <div className="mt-4">
          <p className="label">{t('iban.authorized')}</p>
          {granted.length === 0 ? (
            <p className="text-sm text-muted">{t('profx.noGranted')}</p>
          ) : (
            <ul className="divide-y divide-border rounded-field border border-border">
              {granted.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 py-0.5 pl-3 pr-1 text-sm">
                  <span className="min-w-0 truncate">{fullName(u)}</span>
                  <button type="button" className="btn-icon" onClick={() => revoke(u.id)} title={t('iban.revoke')} aria-label={t('iban.revoke')}><X size={16} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-5">
        <button type="button" className="btn-primary" onClick={save}>{t('profx.saveVisibility')}</button>
      </div>
    </Section>
  )
}

function DietSettings({ diets, allergies, onDiets, onAllergies }: {
  diets: string[]; allergies: string[]; onDiets: (v: string[]) => void; onAllergies: (v: string[]) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  function addAllergy() {
    const w = draft.trim()
    if (w && !allergies.some((a) => a.toLowerCase() === w.toLowerCase())) onAllergies([...allergies, w])
    setDraft('')
  }
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="label">{t('diets.dietsLabel')}</legend>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => {
            const on = diets.includes(d)
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => onDiets(on ? diets.filter((x) => x !== d) : [...diets, d])}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
                  on ? 'border-brand bg-brand text-brand-fg' : 'border-border bg-card text-fg hover:border-brand/50'
                }`}
              >
                {on && <Check size={15} />}
                {t(`diets.${d}`)}
              </button>
            )
          })}
        </div>
      </fieldset>
      <Field label={t('diets.allergiesLabel')} hint={t('diets.allergiesHint')}>
        <input
          className="input"
          value={draft}
          placeholder={t('diets.allergiesPlaceholder')}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addAllergy() } }}
          onBlur={addAllergy}
        />
      </Field>
      {allergies.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {allergies.map((a) => (
            <li key={a} className="chip gap-1 pr-1">
              {a}
              <button
                type="button"
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-danger"
                aria-label={t('diets.removeAllergy', { name: a })}
                onClick={() => onAllergies(allergies.filter((x) => x !== a))}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
