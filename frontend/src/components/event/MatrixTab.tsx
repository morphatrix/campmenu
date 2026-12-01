import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2, X, Wine, Save, Undo2, ListChecks } from 'lucide-react'
import { api } from '../../lib/api'
import IngredientInput from '../IngredientInput'
import { useLive } from '../../context/LiveContext'
import { useAuth } from '../../context/AuthContext'
import { displayName, isCocktail } from '../../lib/types'
import type { Event, EventTab, ProductList, Recipe, TabArticle, TabConsumption } from '../../lib/types'
import EmptyState from '../ui/EmptyState'

// Below md the participants x articles matrix becomes one card per article.
function useIsDesktop(): boolean {
  const query = '(min-width: 768px)'
  const [wide, setWide] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : true))
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setWide(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return wide
}

function dayCount(start: string, end: string): number {
  return Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1)
}

interface Props {
  tab: EventTab
  event: Event
  isAdmin: boolean
  effectiveParticipants: number
  onChange: () => void
}

export default function MatrixTab(props: Props) {
  return (
    <div className="space-y-3">
      <SaveListToCatalog tab={props.tab} event={props.event} isAdmin={props.isAdmin} onChange={props.onChange} />
      {props.tab.voted ? <VotedMatrix {...props} /> : <NonVotedMatrix {...props} />}
    </div>
  )
}

// SaveListToCatalog lets an organizer promote this tab's event-private source
// list into the shared catalog. It renders nothing for global lists or non-admins.
function SaveListToCatalog({
  tab, event, isAdmin, onChange,
}: {
  tab: EventTab; event: Event; isAdmin: boolean; onChange: () => void
}) {
  const { t } = useTranslation()
  const [list, setList] = useState<ProductList | null>(null)
  useEffect(() => {
    if (!tab.listId) { setList(null); return }
    api.get<ProductList[]>(`/product-lists?eventId=${event.id}`)
      .then((ls) => setList(ls.find((l) => l.id === tab.listId) ?? null))
  }, [tab.listId, event.id])

  if (!isAdmin || !list || !list.eventId) return null

  async function save() {
    await api.post(`/product-lists/${list!.id}/save`, {})
    onChange()
  }
  return (
    <div className="flex items-center justify-end gap-2">
      <span className="chip">{t('lists.eventOnlyBadge')}</span>
      <button className="btn-ghost btn-sm" onClick={save} title={t('lists.saveToCatalogHint')}>
        <Save size={14} /> {t('lists.saveToCatalog')}
      </button>
    </div>
  )
}

// ─── Voted: participants pick a per-day quantity, total = Σ × days ──────────

// A given article's choice list: "0" (aucun) + every key the admin defined in
// qtyPerLevel (as many or as few as they like) + a free-choice option when
// the article allows it. Not tied to a tab-wide count.
function levelsFor(art: TabArticle): string[] {
  const keys = Object.keys(art.qtyPerLevel ?? {}).sort((a, b) => Number(a) - Number(b))
  return ['0', ...keys, ...(art.allowCustomQty ? ['-1'] : [])]
}

function levelLabel(t: (k: string) => string, art: TabArticle, level: string): string {
  if (level === '0') return '0'
  if (level === '-1') return t('matrix.custom')
  const qty = art.qtyPerLevel?.[level]
  if (qty == null) return level
  return `${qty} ${art.unit}/j`.trim()
}

function VotedMatrix({ tab, event, isAdmin, onChange }: Props) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [cons, setCons] = useState<TabConsumption[]>([])
  const articles = tab.articles ?? []
  const days = dayCount(event.startDate, event.endDate)
  const participants = (event.participants ?? []).filter((p) => p.user)

  async function loadCons() {
    setCons(await api.get<TabConsumption[]>(`/tabs/${tab.id}/consumption`))
  }
  useEffect(() => { loadCons() }, [tab.id])
  useLive(loadCons)

  const consOf = useMemo(() => {
    const map = new Map<string, TabConsumption>()
    cons.forEach((c) => map.set(`${c.articleId}:${c.userId}`, c))
    return map
  }, [cons])

  async function setLevel(articleId: string, level: number, customQty?: number) {
    await api.put(`/tabs/${tab.id}/articles/${articleId}/consumption`, { level, customQty: customQty ?? null })
    loadCons()
  }

  function total(art: TabArticle): number {
    let sum = 0
    participants.forEach((p) => {
      const c = consOf.get(`${art.id}:${p.userId}`)
      const lvl = c?.level ?? 0
      if (lvl === -1) sum += c?.customQty ?? 0
      else if (lvl > 0) sum += art.qtyPerLevel?.[String(lvl)] ?? 0
    })
    return Math.round(sum * days * 100) / 100
  }

  const desktop = useIsDesktop()

  // One participant's control for an article: dropdown of presets or the
  // free-value cell. Same calls as before (setLevel).
  function control(art: TabArticle, p: (typeof participants)[number], compact: boolean) {
    const mine = p.userId === user?.id
    const c = consOf.get(`${art.id}:${p.userId}`)
    const lvl = c?.level ?? 0
    return lvl === -1 ? (
      <CustomQtyCell
        art={art} mine={mine} value={c?.customQty} compact={compact}
        onSave={(v) => setLevel(art.id, -1, v)}
        onBack={() => setLevel(art.id, 0)}
      />
    ) : (
      <select
        className={`input w-full ${compact ? 'input-sm text-xs' : ''} ${mine ? '' : 'text-muted'}`}
        value={lvl} disabled={!mine} aria-label={displayName(p.user)}
        onChange={(e) => { const v = +e.target.value; setLevel(art.id, v, v === -1 ? 0 : undefined) }}
      >
        {levelsFor(art).map((l) => <option key={l} value={l}>{levelLabel(t, art, l)}</option>)}
      </select>
    )
  }

  function removeBtn(art: TabArticle) {
    return (
      <button
        className="btn-icon h-8 w-8 hover:text-danger" title={t('eventTabs.matrix.removeArticle')} aria-label={t('eventTabs.matrix.removeArticle')}
        onClick={async () => { await api.del(`/articles/${art.id}`); onChange() }}
      >
        <Trash2 size={15} />
      </button>
    )
  }

  // Read-only summary of what another participant picked (mobile cards).
  function summary(art: TabArticle, userId: string): string {
    const c = consOf.get(`${art.id}:${userId}`)
    const lvl = c?.level ?? 0
    if (lvl === -1) return `${c?.customQty ?? 0} ${art.unit}${t('eventTabs.matrix.perDay')}`.trim()
    return levelLabel(t, art, String(lvl))
  }

  return (
    <div className="space-y-4">
      {articles.length === 0 ? (
        <EmptyState icon={ListChecks} title={t('eventTabs.matrix.noArticles')} className="card" />
      ) : desktop ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="sticky left-0 z-10 border-b border-border bg-card p-3 font-semibold">{t('matrix.article')}</th>
                {participants.map((p) => (
                  <th key={p.id} className={`border-b border-border p-2 text-center font-medium ${p.userId === user?.id ? 'text-fg' : ''}`}>{displayName(p.user)}</th>
                ))}
                <th className="border-b border-border bg-sunken p-3 text-right font-semibold">{t('matrix.total')}</th>
                {isAdmin && <th className="border-b border-border" />}
              </tr>
            </thead>
            <tbody>
              {articles.map((art) => (
                <tr key={art.id} className="group">
                  <td className="sticky left-0 z-10 border-t border-border bg-card p-3 font-medium">{art.name} <span className="text-xs font-normal text-muted">{art.unit}</span></td>
                  {participants.map((p) => (
                    <td key={p.id} className="border-t border-border p-1.5 text-center">
                      {/* Fixed width so every cell in the column lines up whether it
                          shows the preset dropdown or the free-value input. */}
                      <div className="mx-auto w-28">{control(art, p, true)}</div>
                    </td>
                  ))}
                  <td className="tnum whitespace-nowrap border-t border-border bg-sunken p-3 text-right font-display text-base font-semibold">
                    {total(art)} <span className="text-xs font-normal text-muted">{art.unit}</span>
                  </td>
                  {isAdmin && <td className="border-t border-border p-1">{removeBtn(art)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {articles.map((art) => {
            const me = participants.find((p) => p.userId === user?.id)
            const others = participants.filter((p) => p.userId !== user?.id && (consOf.get(`${art.id}:${p.userId}`)?.level ?? 0) !== 0)
            return (
              <article key={art.id} className="card p-3">
                <header className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-semibold leading-tight">{art.name}</h3>
                    <p className="text-xs text-muted">{art.unit}</p>
                  </div>
                  <div className="rounded-field bg-sunken px-3 py-1 text-right">
                    <span className="tnum font-display text-lg font-semibold">{total(art)}</span>
                    <span className="ml-1 text-xs text-muted">{art.unit}</span>
                  </div>
                  {isAdmin && removeBtn(art)}
                </header>
                {me && (
                  <div className="mt-3">
                    <p className="mb-1 text-xs font-semibold text-muted">{t('eventTabs.matrix.yourChoice')}</p>
                    {control(art, me, false)}
                  </div>
                )}
                <div className="mt-3">
                  <p className="mb-1 text-xs font-semibold text-muted">{t('eventTabs.matrix.others')}</p>
                  {others.length === 0 ? (
                    <p className="text-sm text-muted">{t('eventTabs.matrix.nobodyYet')}</p>
                  ) : (
                    <ul className="flex flex-wrap gap-1.5">
                      {others.map((p) => (
                        <li key={p.id} className="chip">
                          {displayName(p.user)} <span className="tnum font-normal text-muted">{summary(art, p.userId)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
      <p className="hint">{t('eventTabs.matrix.votedHint', { days })}</p>
      {isAdmin && <AddVotedArticle tab={tab} event={event} existing={articles} onAdded={onChange} />}
    </div>
  )
}

// One participant's free-choice cell: a single bordered box (matching the
// dropdown's look) with the number field and unit inline — the unit hides
// while typing so it doesn't clutter the value, and reappears once the
// figure is saved on blur.
function CustomQtyCell({
  art, mine, value, onSave, onBack, compact,
}: {
  art: TabArticle
  mine: boolean
  compact?: boolean
  value: number | null | undefined
  onSave: (v: number) => void
  onBack: () => void
}) {
  const { t } = useTranslation()
  const [focused, setFocused] = useState(false)
  const [text, setText] = useState(value != null ? String(value) : '')
  // Only resync from the saved value while the user isn't actively editing,
  // so a reload after saving doesn't clobber what they're typing.
  useEffect(() => { if (!focused) setText(value != null ? String(value) : '') }, [value, focused])

  return (
    // Same box, width and text size as the dropdown (input h-7 w-full text-xs)
    // so "4 pièce/j" reads exactly like "3 pièce/j" above/below it, and the
    // undo icon sits in the same spot as the select's native chevron. Width
    // is set in `ch` via inline style — a real CSS dimension that tracks the
    // typed length exactly, unlike the HTML size attribute (unreliable in
    // flex) or any fixed Tailwind width (leaves a gap for short numbers).
    <div className={`input relative flex w-full items-center gap-0.5 pl-3 pr-9 ${compact ? 'input-sm text-xs' : ''}`}>
      <input
        type="number" step="0.1" disabled={!mine} autoFocus={mine && !value}
        style={{ width: `${Math.max(1, text.length)}ch` }}
        className="tnum shrink-0 grow-0 border-none bg-transparent p-0 text-left focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        value={text}
        placeholder={t('matrix.custom')}
        onFocus={() => setFocused(true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => { setFocused(false); const v = +e.target.value || 0; if (v !== (value ?? 0)) onSave(v) }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      />
      {!focused && <span className="shrink-0 truncate">{art.unit}/j</span>}
      {mine && (
        <button type="button" className="absolute right-0.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-field text-muted hover:text-fg" title={t('matrix.backToChoices')} aria-label={t('matrix.backToChoices')} onClick={onBack}>
          <Undo2 size={14} />
        </button>
      )}
    </div>
  )
}

function AddVotedArticle({ tab, event, existing, onAdded }: { tab: EventTab; event: Event; existing: TabArticle[]; onAdded: () => void }) {
  const { t } = useTranslation()
  const [list, setList] = useState<ProductList | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('pièce')
  const [choices, setChoices] = useState<number[]>([1, 2, 3])
  const [allowCustom, setAllowCustom] = useState(false)

  async function loadList() {
    if (!tab.listId) return
    const lists = await api.get<ProductList[]>(`/product-lists?eventId=${event.id}`)
    setList(lists.find((l) => l.id === tab.listId) ?? null)
  }
  useEffect(() => { loadList() }, [tab.listId, event.id])

  const existingNames = new Set(existing.map((a) => a.name.toLowerCase()))
  const available = (list?.items ?? []).filter((it) => !existingNames.has(it.name.toLowerCase()))

  async function addSelection() {
    for (const it of available.filter((i) => selected.has(i.id))) {
      await api.post(`/tabs/${tab.id}/articles`, { name: it.name, unit: it.unit, qtyPerLevel: it.qtyPerLevel, allowCustomQty: it.allowCustomQty })
    }
    setSelected(new Set())
    onAdded()
  }
  async function addManual() {
    if (!name.trim()) return
    const qtyPerLevel: Record<string, number> = {}
    choices.forEach((v, i) => { qtyPerLevel[String(i + 1)] = v })
    await api.post(`/tabs/${tab.id}/articles`, { name, unit, qtyPerLevel, allowCustomQty: allowCustom })
    if (tab.listId) await api.post(`/product-lists/${tab.listId}/items`, { name, unit, qtyPerLevel, allowCustomQty: allowCustom })
    setName('')
    setChoices([1, 2, 3])
    setAllowCustom(false)
    onAdded()
  }

  return (
    <div className="card space-y-5 p-4">
      {tab.listId && available.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{t('matrix.fromList')} · {list?.name}</p>
            <button
              type="button" className="btn-quiet btn-sm text-brand"
              onClick={() => setSelected((s) => (s.size === available.length ? new Set() : new Set(available.map((it) => it.id))))}
            >
              {selected.size === available.length ? t('matrix.deselectAll') : t('matrix.selectAll')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {available.map((it) => (
              <label key={it.id} className={`chip min-h-[32px] cursor-pointer px-3 ${selected.has(it.id) ? 'bg-brand text-brand-fg' : 'hover:bg-border'}`}>
                <input type="checkbox" className="hidden" checked={selected.has(it.id)}
                  onChange={() => setSelected((s) => { const n = new Set(s); n.has(it.id) ? n.delete(it.id) : n.add(it.id); return n })} />
                {it.name}
              </label>
            ))}
          </div>
          <button className="btn-primary mt-3" disabled={selected.size === 0} onClick={addSelection}>
            <Plus size={15} /> {t('matrix.addSelection')} ({selected.size})
          </button>
        </div>
      )}
      <div className={`flex flex-wrap items-end gap-3 ${tab.listId && available.length > 0 ? 'border-t border-border pt-4' : ''}`}>
        <div className="w-full sm:w-auto"><label className="label">{t('matrix.newArticle')}</label><IngredientInput className="input sm:w-48" value={name} onChange={setName} onPickUnit={setUnit} onKeyDown={(e) => e.key === 'Enter' && addManual()} /></div>
        <div><label className="label">{t('eventTabs.matrix.unit')}</label><input className="input w-24" value={unit} onChange={(e) => setUnit(e.target.value)} /></div>
        <div>
          <label className="label">{t('matrix.possibleChoices')}</label>
          <div className="flex flex-wrap items-center gap-1.5">
            {choices.map((v, i) => (
              <span key={i} className="flex min-h-[40px] items-center gap-0.5 rounded-field border border-border bg-card py-0.5 pl-2 pr-1">
                <input
                  className="tnum w-12 border-none bg-transparent p-0 text-sm focus:outline-none" type="number" step="0.1" value={v}
                  onChange={(e) => setChoices((c) => c.map((x, idx) => (idx === i ? +e.target.value : x)))}
                />
                {choices.length > 1 && (
                  <button type="button" className="flex h-8 w-8 items-center justify-center rounded-field text-muted hover:text-danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => setChoices((c) => c.filter((_, idx) => idx !== i))}>
                    <X size={14} />
                  </button>
                )}
              </span>
            ))}
            <button type="button" className="btn-ghost px-2.5" aria-label={t('matrix.addArticle')} onClick={() => setChoices((c) => [...c, (c[c.length - 1] ?? 0) + 1])}>
              <Plus size={14} />
            </button>
          </div>
          <label className="mt-2 flex min-h-[32px] items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="h-4 w-4 accent-brand" checked={allowCustom} onChange={(e) => setAllowCustom(e.target.checked)} /> {t('matrix.allowCustom')}
          </label>
        </div>
        <button className="btn-ghost" onClick={addManual}><Plus size={15} /> {t('matrix.addArticle')}</button>
      </div>
    </div>
  )
}

// ─── Non-voted: organizers set total quantities, grouped by section ─────────

function NonVotedMatrix({ tab, isAdmin, effectiveParticipants, onChange }: Props) {
  const { t } = useTranslation()
  const articles = tab.articles ?? []
  const recipes = tab.recipes ?? []
  const [cocktails, setCocktails] = useState<Recipe[]>([])
  const [units, setUnits] = useState<string[]>([])
  const [newSection, setNewSection] = useState('')

  useEffect(() => {
    api.get<Recipe[]>('/recipes').then((r) => setCocktails(r.filter((x) => isCocktail(x) && x.approved)))
    api.get<{ name: string }[]>('/units').then((u) => setUnits(u.map((x) => x.name))).catch(() => {})
  }, [])

  // Ordered groups: tab.sections first, then any leftover sections, then unsectioned.
  const groups = useMemo(() => {
    const ordered = [...(tab.sections ?? [])]
    const extra = new Set<string>()
    articles.forEach((a) => { if (a.section && !ordered.includes(a.section)) extra.add(a.section) })
    recipes.forEach((r) => { if (r.section && !ordered.includes(r.section)) extra.add(r.section) })
    return [...ordered, ...extra, ''] // '' = sans section
  }, [tab.sections, articles, recipes])

  async function setQuantity(art: TabArticle, quantity: number) {
    await api.patch(`/articles/${art.id}`, { name: art.name, unit: art.unit, section: art.section, quantity })
    onChange()
  }
  async function setArticleUnit(art: TabArticle, unit: string) {
    if (unit === art.unit) return
    await api.patch(`/articles/${art.id}`, { name: art.name, unit, section: art.section, quantity: art.quantity })
    onChange()
  }
  async function removeArticle(id: string) { await api.del(`/articles/${id}`); onChange() }
  async function removeRecipe(id: string) { await api.del(`/tab-recipes/${id}`); onChange() }
  async function setRecipeCount(id: string, count: number) { await api.patch(`/tab-recipes/${id}`, { participantCount: count }); onChange() }

  async function addSection() {
    if (!newSection.trim()) return
    await api.patch(`/tabs/${tab.id}`, { sections: [...(tab.sections ?? []), newSection.trim()] })
    setNewSection('')
    onChange()
  }
  async function removeSection(name: string) {
    await api.patch(`/tabs/${tab.id}`, { sections: (tab.sections ?? []).filter((s) => s !== name) })
    onChange()
  }

  const hasContent = articles.length > 0 || recipes.length > 0 || (tab.sections ?? []).length > 0
  const enterBlurs = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur() }

  return (
    <div className="space-y-4">
      <datalist id="matrix-units">
        {units.map((u) => <option key={u} value={u} />)}
      </datalist>
      {!hasContent && <EmptyState icon={ListChecks} title={t('eventTabs.matrix.noSections')} className="card" />}
      {groups.map((section) => {
        const arts = articles.filter((a) => (a.section || '') === section)
        const recs = recipes.filter((r) => (r.section || '') === section)
        if (section === '' && arts.length === 0 && recs.length === 0) return null
        return (
          <section key={section || '__none__'} className="card p-4">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="section-title">{section || t('shopping.other')}</h3>
              {isAdmin && section && (tab.sections ?? []).includes(section) && (
                <button className="btn-icon -mr-2 h-8 w-8 hover:text-danger" title={t('eventTabs.matrix.removeSection')} aria-label={t('eventTabs.matrix.removeSection')} onClick={() => removeSection(section)}><X size={16} /></button>
              )}
            </div>

            {arts.length === 0 && recs.length === 0 && <p className="py-2 text-sm text-muted">{t('eventTabs.matrix.sectionEmpty')}</p>}
            <ul className="divide-y divide-border">
              {arts.map((art) => (
                <li key={art.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2 text-sm">
                  <span className="min-w-[8rem] flex-1 font-medium">{art.name}</span>
                  <span className="flex items-center gap-2">
                    {isAdmin ? (
                      <input className="input input-sm tnum w-20 text-right" type="number" step="0.1" defaultValue={art.quantity || ''}
                        aria-label={`${art.name} - ${t('eventTabs.matrix.quantity')}`}
                        onKeyDown={enterBlurs} onBlur={(e) => setQuantity(art, +e.target.value)} />
                    ) : (
                      <span className="tnum inline-block w-20 text-right font-display text-base font-semibold">{art.quantity}</span>
                    )}
                    {isAdmin ? (
                      <input list="matrix-units" className="input input-sm w-20" defaultValue={art.unit}
                        aria-label={`${art.name} - ${t('eventTabs.matrix.unit')}`}
                        onKeyDown={enterBlurs} onBlur={(e) => setArticleUnit(art, e.target.value.trim())} />
                    ) : (
                      <span className="w-12 text-muted">{art.unit}</span>
                    )}
                    {isAdmin && <button className="btn-icon h-8 w-8 hover:text-danger" title={t('eventTabs.matrix.removeArticle')} aria-label={t('eventTabs.matrix.removeArticle')} onClick={() => removeArticle(art.id)}><Trash2 size={15} /></button>}
                  </span>
                </li>
              ))}
              {recs.map((tr) => (
                <li key={tr.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2 text-sm">
                  <span className="flex min-w-[8rem] flex-1 items-center gap-1.5 font-medium"><Wine size={15} className="shrink-0 text-accent" /> {tr.recipe?.name}</span>
                  <span className="flex items-center gap-2">
                    {isAdmin ? (
                      <input className="input input-sm tnum w-20 text-right" type="number" min={0} defaultValue={tr.participantCount || ''}
                        aria-label={`${tr.recipe?.name ?? ''} - ${t('eventTabs.matrix.persons')}`}
                        placeholder={String(effectiveParticipants)} onKeyDown={enterBlurs} onBlur={(e) => setRecipeCount(tr.id, +e.target.value)} />
                    ) : (
                      <span className="tnum inline-block w-20 text-right font-display text-base font-semibold">{tr.participantCount || effectiveParticipants}</span>
                    )}
                    <span className="w-12 text-muted">{t('menu.persons')}</span>
                    {isAdmin && <button className="btn-icon h-8 w-8 hover:text-danger" title={t('eventTabs.matrix.removeArticle')} aria-label={t('eventTabs.matrix.removeArticle')} onClick={() => removeRecipe(tr.id)}><Trash2 size={15} /></button>}
                  </span>
                </li>
              ))}
            </ul>

            {isAdmin && <AddToSection tab={tab} section={section} cocktails={cocktails} onAdded={onChange} />}
          </section>
        )
      })}

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2">
          <input className="input w-full sm:w-56" placeholder={t('lists.addSection')} aria-label={t('lists.addSection')} value={newSection}
            onChange={(e) => setNewSection(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSection()} />
          <button className="btn-ghost" onClick={addSection}><Plus size={15} /> {t('lists.addSection')}</button>
        </div>
      )}
    </div>
  )
}

function AddToSection({ tab, section, cocktails, onAdded }: { tab: EventTab; section: string; cocktails: Recipe[]; onAdded: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('pièce')
  const [qty, setQty] = useState(1)
  const [cocktailId, setCocktailId] = useState('')

  async function addArticle() {
    if (!name.trim()) return
    await api.post(`/tabs/${tab.id}/articles`, { name, unit, section, quantity: qty })
    setName('')
    onAdded()
  }
  async function addCocktail() {
    if (!cocktailId) return
    await api.post(`/tabs/${tab.id}/recipes`, { recipeId: cocktailId, section, participantCount: 0 })
    setCocktailId('')
    onAdded()
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <IngredientInput className="input w-44" value={name} onChange={setName} onPickUnit={setUnit} onKeyDown={(e) => e.key === 'Enter' && addArticle()} />
      <input list="matrix-units" className="input w-20" placeholder={t('eventTabs.matrix.unit')} aria-label={t('eventTabs.matrix.unit')} value={unit} onChange={(e) => setUnit(e.target.value)} />
      <input className="input tnum w-20" type="number" step="0.1" placeholder={t('eventTabs.matrix.quantity')} aria-label={t('eventTabs.matrix.quantity')} value={qty || ''} onChange={(e) => setQty(+e.target.value)} />
      <button className="btn-ghost" onClick={addArticle}><Plus size={15} /> {t('matrix.addArticle')}</button>
      {cocktails.length > 0 && section.toLowerCase().includes('cocktail') && (
        <span className="flex items-center gap-1 sm:ml-auto">
          <select className="input w-40" value={cocktailId} onChange={(e) => setCocktailId(e.target.value)}>
            <option value="">{t('eventTabs.matrix.addCocktailPick')}…</option>
            {cocktails.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn-ghost" disabled={!cocktailId} onClick={addCocktail} aria-label={t('lists.addCocktail')} title={t('lists.addCocktail')}><Wine size={15} /></button>
        </span>
      )}
    </div>
  )
}
