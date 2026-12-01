import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChefHat, ExternalLink, GripVertical, Loader2, Pencil, Plus, Search, Sparkles, Trash2, Users, Wine, X } from 'lucide-react'
import { DndContext, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { api, resolveAsset } from '../lib/api'
import { useLive } from '../context/LiveContext'
import { useAuth } from '../context/AuthContext'
import IngredientInput from '../components/IngredientInput'
import UnitInput from '../components/UnitInput'
import ImageUpload from '../components/ImageUpload'
import Modal from '../components/Modal'
import Field from '../components/ui/Field'
import Menu from '../components/ui/Menu'
import EmptyState from '../components/ui/EmptyState'
import { useDialog, useToast } from '../components/ui/Feedback'
import { COCKTAIL_BASES, isCocktail, isStaff } from '../lib/types'
import type { Recipe, SiteConfig } from '../lib/types'

interface DraftIngredient { name: string; quantity: number; unit: string }
interface Step { id: string; text: string }
let stepSeq = 0
const newStep = (text = ''): Step => ({ id: `s${Date.now()}_${stepSeq++}`, text })
interface ImportDraft { name: string; basePersons: number; photoUrl?: string; ingredients: DraftIngredient[]; steps: string[] }

const PREDEFINED_TAGS = ['apéro', 'entrée', 'plat', 'accompagnement', 'assaisonnement', 'dessert', 'petit-déjeuner', 'boisson']

// SortableStep is one draggable instruction row (drag handle + numbered input).
function SortableStep({
  step, index, placeholder, onChange, onRemove,
}: {
  step: Step; index: number; placeholder: string; onChange: (v: string) => void; onRemove: () => void
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id })
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }
  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-1.5">
      <button type="button" className="btn-icon h-10 w-8 cursor-grab touch-none active:cursor-grabbing" aria-label={t('recipesx.dragStep')} {...attributes} {...listeners}>
        <GripVertical size={16} />
      </button>
      <span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-semibold text-brand">{index + 1}</span>
      <input className="input" value={step.text} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <button type="button" className="btn-icon" onClick={onRemove} aria-label={t('recipesx.removeStep')}><X size={16} /></button>
    </div>
  )
}

export default function RecipesPage({ cocktails = false }: { cocktails?: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Recipe | null>(null)
  const [selected, setSelected] = useState<Recipe | null>(null)
  const [tagFilter, setTagFilter] = useState('')
  const [query, setQuery] = useState('')

  async function load() {
    setRecipes(await api.get<Recipe[]>('/recipes'))
  }
  useEffect(() => { load() }, [])
  useLive(load)

  const visible = recipes.filter((r) => (cocktails ? isCocktail(r) : !isCocktail(r)))
  const tags = useMemo(() => [...new Set(visible.flatMap((r) => r.tags ?? []))].filter((tg) => tg !== 'cocktail').sort(), [visible])
  const q = query.trim().toLowerCase()
  const displayed = visible.filter((r) => (tagFilter === '' || (r.tags ?? []).includes(tagFilter)) && (q === '' || r.name.toLowerCase().includes(q)))
  const filtering = tagFilter !== '' || q !== ''

  function openCreate() { setEditing(null); setShowForm(true) }

  async function removeRecipe(r: Recipe) {
    const ok = await confirm({
      title: t('recipesx.deleteTitle'),
      message: t('common.confirmDelete', { name: r.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/recipes/${r.id}`)
    toast(t('recipesx.deleted'))
    load()
  }
  async function approveRecipe(r: Recipe) {
    await api.post(`/recipes/${r.id}/approve`)
    toast(t('recipesx.approvedToast'))
    load()
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{cocktails ? t('nav.cocktails') : t('recipes.title')}</h1>
          <p className="text-muted">{cocktails ? t('recipesx.subtitleCocktails') : t('recipesx.subtitleRecipes')}</p>
        </div>
        <button className="btn-primary" onClick={openCreate}>
          <Plus size={16} /> {cocktails ? t('recipes.createCocktail') : t('recipes.create')}
        </button>
      </div>

      {visible.length > 0 && (
        <div className="mb-5 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input pl-9"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={cocktails ? t('recipesx.searchCocktail') : t('recipesx.search')}
              aria-label={cocktails ? t('recipesx.searchCocktail') : t('recipesx.search')}
            />
          </div>
          {tags.length > 0 && (
            <select
              className="input sm:w-56"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              aria-label={cocktails ? t('recipes.base') : t('recipes.tags')}
            >
              <option value="">{cocktails ? t('recipes.allBases') : t('recipes.allTags')}</option>
              {tags.map((tg) => <option key={tg} value={tg}>{tg}</option>)}
            </select>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={cocktails ? Wine : ChefHat}
            title={cocktails ? t('recipesx.emptyCocktails') : t('recipesx.emptyRecipes')}
            action={<button className="btn-primary" onClick={openCreate}><Plus size={16} /> {cocktails ? t('recipes.createCocktail') : t('recipes.create')}</button>}
          >
            {cocktails ? t('recipesx.emptyCocktailsHint') : t('recipesx.emptyRecipesHint')}
          </EmptyState>
        </div>
      ) : displayed.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Search}
            title={t('recipesx.noResults')}
            action={filtering ? <button className="btn-ghost" onClick={() => { setQuery(''); setTagFilter('') }}>{t('recipesx.resetFilters')}</button> : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {displayed.map((r) => {
            const canEdit = isStaff(user) || r.createdBy === user?.id
            const items = [
              ...(isStaff(user) && !r.approved ? [{ label: t('recipes.approve'), icon: Check, onSelect: () => approveRecipe(r) }] : []),
              { label: t('common.edit'), icon: Pencil, onSelect: () => { setEditing(r); setShowForm(true) } },
              { label: t('common.delete'), icon: Trash2, danger: true, onSelect: () => removeRecipe(r) },
            ]
            const cats = (r.tags ?? []).filter((tg) => tg !== 'cocktail')
            return (
              <article key={r.id} className="card relative flex flex-col overflow-hidden transition-colors hover:border-fg/25">
                <button type="button" onClick={() => setSelected(r)} className="block w-full text-left" aria-label={r.name}>
                  <div className="aspect-[4/3] w-full bg-sunken">
                    {r.photoUrl ? (
                      <img src={resolveAsset(r.photoUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full place-items-center text-muted/70">{isCocktail(r) ? <Wine size={34} /> : <ChefHat size={34} />}</div>
                    )}
                  </div>
                </button>
                {canEdit && (
                  <div className="absolute right-1.5 top-1.5 rounded-field bg-card/90 backdrop-blur-sm">
                    <Menu items={items} />
                  </div>
                )}
                <button type="button" onClick={() => setSelected(r)} className="flex flex-1 flex-col gap-2 p-3 text-left">
                  <h2 className="font-display text-base font-semibold leading-snug">{r.name}</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {cats.slice(0, 2).map((tg) => <span key={tg} className="chip capitalize">{tg}</span>)}
                    <span className={`chip ${r.approved ? 'text-success' : 'text-accent'}`}>{r.approved ? t('recipes.approved') : t('recipes.pending')}</span>
                  </div>
                  <p className="tnum mt-auto flex items-center gap-3 text-xs text-muted">
                    <span className="flex items-center gap-1"><Users size={12} /> {t('recipesx.persons', { count: r.basePersons })}</span>
                    <span>{t('recipesx.ingredientsCount', { count: r.ingredients?.length ?? 0 })}</span>
                  </p>
                </button>
              </article>
            )
          })}
        </div>
      )}

      {selected && (
        <RecipeDetail recipe={selected} onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); setShowForm(true) }}
          onChanged={() => { setSelected(null); load() }} />
      )}
      {showForm && (
        <RecipeFormModal initial={editing} forceCocktail={cocktails} knownTags={tags}
          onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load() }} />
      )}
    </div>
  )
}

function RecipeDetail({ recipe, onClose, onEdit, onChanged }: { recipe: Recipe; onClose: () => void; onEdit: () => void; onChanged: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const canEdit = isStaff(user) || recipe.createdBy === user?.id
  const steps = (recipe.instructions ?? '').split('\n').map((l) => l.trim()).filter(Boolean)

  async function approve() { await api.post(`/recipes/${recipe.id}/approve`); toast(t('recipesx.approvedToast')); onChanged() }
  async function remove() {
    const ok = await confirm({
      title: t('recipesx.deleteTitle'),
      message: t('common.confirmDelete', { name: recipe.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/recipes/${recipe.id}`)
    toast(t('recipesx.deleted'))
    onChanged()
  }

  return (
    <Modal
      title={recipe.name}
      onClose={onClose}
      wider
      footer={canEdit ? (
        <>
          <button className="btn-danger" onClick={remove}><Trash2 size={15} /> {t('common.delete')}</button>
          <span className="flex-1" />
          {isStaff(user) && !recipe.approved && (
            <button className="btn-ghost text-success" onClick={approve}><Check size={15} /> {t('recipes.approve')}</button>
          )}
          <button className="btn-primary" onClick={onEdit}><Pencil size={15} /> {t('common.edit')}</button>
        </>
      ) : undefined}
    >
      {recipe.photoUrl && <img src={resolveAsset(recipe.photoUrl)} alt="" className="mb-4 aspect-[4/3] w-full rounded-card object-cover sm:max-h-80" />}
      <div className="mb-5 flex flex-wrap gap-2">
        <span className="chip tnum"><Users size={12} /> {recipe.basePersons} {t('menu.persons')}</span>
        {(recipe.tags ?? []).map((tg) => <span key={tg} className="chip capitalize">{tg}</span>)}
        <span className={`chip ${recipe.approved ? 'text-success' : 'text-accent'}`}>{recipe.approved ? t('recipes.approved') : t('recipes.pending')}</span>
        {recipe.sourceUrl && (
          <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" className="chip text-brand hover:underline">
            <ExternalLink size={12} /> {t('recipes.sourceUrl')}
          </a>
        )}
      </div>

      <h3 className="section-title mb-2">{t('recipes.ingredients')}</h3>
      <ul className="mb-6 grid gap-x-8 sm:grid-cols-2">
        {recipe.ingredients?.map((ri) => (
          <li key={ri.id} className="flex justify-between gap-3 border-b border-border py-2 text-sm">
            <span>{ri.ingredient?.canonicalName}</span>
            <span className="tnum shrink-0 text-muted">{ri.quantity} {ri.unit}</span>
          </li>
        ))}
      </ul>

      {steps.length > 0 && (
        <>
          <h3 className="section-title mb-2">{t('recipes.instructions')}</h3>
          <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed marker:font-semibold marker:text-brand">
            {steps.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        </>
      )}
    </Modal>
  )
}

function TagSelector({ tags, onChange, options = PREDEFINED_TAGS }: { tags: string[]; onChange: (t: string[]) => void; options?: string[] }) {
  const { t } = useTranslation()
  const [custom, setCustom] = useState('')
  function toggle(tag: string) { onChange(tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag]) }
  function addCustom() { if (custom.trim()) { toggle(custom.trim().toLowerCase()); setCustom('') } }
  const all = [...options, ...tags.filter((x) => x !== 'cocktail' && !options.includes(x))]
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {all.map((tag) => {
          const on = tags.includes(tag)
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(tag)}
              className={`chip min-h-[34px] cursor-pointer px-3 capitalize transition-colors ${on ? 'bg-brand text-brand-fg' : 'hover:bg-border'}`}
            >
              {on && <Check size={12} />} {tag}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className="input input-sm w-40"
          placeholder={t('recipes.addTag')}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }}
        />
        <button type="button" className="btn-ghost btn-sm" onClick={addCustom} aria-label={t('recipesx.addTagBtn')}><Plus size={15} /></button>
      </div>
    </div>
  )
}

function RecipeFormModal({ initial, forceCocktail, knownTags, onClose, onSaved }: { initial: Recipe | null; forceCocktail: boolean; knownTags: string[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState(initial?.name ?? '')
  const [basePersons, setBasePersons] = useState(initial?.basePersons ?? (forceCocktail ? 1 : 6))
  const [photoUrl, setPhotoUrl] = useState(initial?.photoUrl ?? '')
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl ?? '')
  const [tags, setTags] = useState<string[]>(initial?.tags ?? (forceCocktail ? ['cocktail'] : ['plat']))
  const [steps, setSteps] = useState<Step[]>(() => {
    const list = (initial?.instructions ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
    return (list.length ? list : ['']).map((s) => newStep(s))
  })
  const stepSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  function onStepDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    setSteps((list) => {
      const from = list.findIndex((s) => s.id === active.id)
      const to = list.findIndex((s) => s.id === over.id)
      return from < 0 || to < 0 ? list : arrayMove(list, from, to)
    })
  }
  const [ingredients, setIngredients] = useState<DraftIngredient[]>(
    initial?.ingredients?.length
      ? initial.ingredients.map((ri) => ({ name: ri.ingredient?.canonicalName ?? '', quantity: ri.quantity, unit: ri.unit }))
      : [{ name: '', quantity: 0, unit: '' }],
  )
  // Keep one empty row at the end of the list, always ready for the next ingredient.
  const spare = (list: DraftIngredient[]) => (list.length && !list[list.length - 1].name.trim() ? list : [...list, { name: '', quantity: 0, unit: '' }])
  useEffect(() => { setIngredients((l) => spare(l)) }, [])

  // AI import from a URL (only when an AI provider is configured, on creation).
  const [aiEnabled, setAiEnabled] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [importError, setImportError] = useState('')

  useEffect(() => {
    if (!initial) api.get<SiteConfig>('/config').then((c) => setAiEnabled(!!c.aiEnabled)).catch(() => {})
  }, [initial])

  async function importFromUrl() {
    if (!importUrl.trim()) return
    setImporting(true)
    setImportError('')
    setProgress(8)
    // No real percentage is available from an LLM call, so advance smoothly and
    // snap to 100% on completion.
    // Asymptotic climb toward 95% — a local model can take minutes, so keep it
    // visibly alive instead of stalling at a fixed value.
    const timer = setInterval(() => setProgress((p) => (p < 95 ? p + Math.max(0.4, (95 - p) * 0.04) : p)), 900)
    try {
      const res = await api.post<{ ok: boolean; draft?: ImportDraft; error?: string }>('/recipes/import', { url: importUrl.trim() })
      if (res.ok && res.draft) {
        const d = res.draft
        if (d.name) setName(d.name)
        if (d.basePersons) setBasePersons(d.basePersons)
        if (d.photoUrl) setPhotoUrl(d.photoUrl)
        if (d.ingredients?.length) setIngredients(spare(d.ingredients.map((i) => ({ name: i.name ?? '', quantity: i.quantity ?? 0, unit: i.unit ?? '' }))))
        if (d.steps?.length) setSteps(d.steps.map((s) => newStep(s)))
      } else {
        setImportError(res.error ?? t('recipes.importFailed'))
      }
    } catch (e: any) {
      setImportError(e?.message ?? t('recipes.importFailed'))
    } finally {
      clearInterval(timer)
      setProgress(100)
      setTimeout(() => setImporting(false), 500)
    }
  }

  function setIng(i: number, patch: Partial<DraftIngredient>) {
    setIngredients((list) => spare(list.map((it, idx) => (idx === i ? { ...it, ...patch } : it))))
  }
  function setStep(id: string, val: string) { setSteps((list) => list.map((s) => (s.id === id ? { ...s, text: val } : s))) }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const finalTags = forceCocktail && !tags.includes('cocktail') ? ['cocktail', ...tags] : tags
    const body = {
      name, basePersons, coefficient: 1, photoUrl, sourceUrl, tags: finalTags,
      instructions: steps.map((s) => s.text.trim()).filter(Boolean).join('\n'),
      ingredients: ingredients.filter((i) => i.name.trim()),
    }
    setSaving(true)
    try {
      if (initial) await api.patch(`/recipes/${initial.id}`, body)
      else await api.post('/recipes', body)
    } finally {
      setSaving(false)
    }
    toast(initial ? t('recipesx.saved') : t('recipesx.created'))
    onSaved()
  }

  const title = initial
    ? (forceCocktail ? t('recipesx.editCocktailTitle') : t('recipesx.editTitle'))
    : forceCocktail ? t('recipes.createCocktail') : t('recipes.create')
  const submitLabel = initial
    ? (forceCocktail ? t('recipesx.saveCocktail') : t('recipesx.save'))
    : !isStaff(user) ? t('recipes.submitForApproval')
    : forceCocktail ? t('recipesx.createCocktailBtn') : t('recipesx.createBtn')

  return (
    <Modal
      title={title}
      onClose={onClose}
      wide
      footer={
        <>
          {!initial && !isStaff(user) && <p className="mr-auto text-xs text-muted">{t('recipesx.approvalNote')}</p>}
          <button type="button" className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="recipe-form" className="btn-primary" disabled={saving}>
            {saving && <Loader2 size={15} className="animate-spin" />} {submitLabel}
          </button>
        </>
      }
    >
      <form id="recipe-form" onSubmit={onSubmit} className="space-y-8">
        {aiEnabled && !initial && (
          <section className="rounded-card border border-brand/30 bg-brand/5 p-4">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold">
              <Sparkles size={16} className="text-brand" /> {t('recipes.importTitle')}
            </h3>
            <p className="mb-3 mt-0.5 text-sm text-muted">{t('recipesx.importHint')}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input className="input" type="url" aria-label={t('recipes.importTitle')} placeholder="https://…" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} disabled={importing} />
              <button type="button" className="btn-primary" onClick={importFromUrl} disabled={importing || !importUrl.trim()}>
                {importing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {t('recipes.import')}
              </button>
            </div>
            {importing && (
              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-sunken">
                  <div className="h-2 rounded-full bg-brand transition-all duration-500" style={{ width: `${Math.round(progress)}%` }} />
                </div>
                <p className="tnum mt-1 text-xs text-muted">{t('recipes.importing')} {Math.round(progress)}%</p>
              </div>
            )}
            {importError && <p className="field-error">{importError}</p>}
          </section>
        )}

        <section className="space-y-4">
          <h3 className="section-title">{t('recipesx.sectionInfo')}</h3>
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field label={t('recipes.name')} hint={t('recipesx.nameHint')}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label={t('recipes.basePersons')} hint={t('recipesx.personsHint')}>
              <input className="input tnum" type="number" inputMode="numeric" min={1} value={basePersons} onChange={(e) => setBasePersons(+e.target.value)} />
            </Field>
          </div>
          <Field label={forceCocktail ? t('recipes.base') : t('recipes.tags')} hint={forceCocktail ? t('recipesx.basesHint') : t('recipesx.tagsHint')}>
            <div>
              <TagSelector
                tags={tags} onChange={setTags}
                options={[...new Set([...(forceCocktail ? COCKTAIL_BASES : PREDEFINED_TAGS), ...knownTags])]}
              />
            </div>
          </Field>
        </section>

        <section className="space-y-4">
          <h3 className="section-title">{t('recipesx.sectionPhoto')}</h3>
          <Field label={t('profile.photo')}>
            <div><ImageUpload value={photoUrl} onChange={setPhotoUrl} /></div>
          </Field>
          <Field label={t('recipes.sourceUrl')} hint={t('recipesx.sourceHint')}>
            <input className="input" type="url" placeholder="https://…" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
          </Field>
        </section>

        <section>
          <h3 className="section-title">{t('recipesx.sectionIngredients')}</h3>
          <p className="mb-3 text-sm text-muted">{t('recipesx.ingredientsHint')}</p>
          <div className="mb-1 hidden grid-cols-[1fr_88px_120px_40px] gap-2 px-0.5 text-xs font-semibold text-muted sm:grid">
            <span>{t('recipesx.ingredientName')}</span><span>{t('recipesx.quantity')}</span><span>{t('recipesx.unit')}</span><span />
          </div>
          <div className="space-y-3 sm:space-y-2">
            {ingredients.map((ing, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_40px] gap-2 sm:grid-cols-[1fr_88px_120px_40px]">
                <div className="col-span-3 sm:col-span-1">
                  <IngredientInput value={ing.name} onChange={(v) => setIng(i, { name: v })} onPickUnit={(u) => setIng(i, { unit: u })} />
                </div>
                <input
                  className="input tnum"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  placeholder={t('recipesx.quantity')}
                  aria-label={t('recipesx.quantity')}
                  value={ing.quantity || ''}
                  onChange={(e) => setIng(i, { quantity: +e.target.value })}
                />
                <UnitInput value={ing.unit} onChange={(v) => setIng(i, { unit: v })} ingredientName={ing.name} />
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={t('recipesx.removeIngredient')}
                  onClick={() => setIngredients((l) => spare(l.filter((_, idx) => idx !== i)))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="section-title">{t('recipesx.sectionSteps')}</h3>
          <p className="mb-3 text-sm text-muted">{t('recipesx.stepsHint')}</p>
          <DndContext sensors={stepSensors} onDragEnd={onStepDragEnd}>
            <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {steps.map((step, i) => (
                  <SortableStep
                    key={step.id}
                    step={step}
                    index={i}
                    placeholder={`${t('recipes.step')} ${i + 1}`}
                    onChange={(v) => setStep(step.id, v)}
                    onRemove={() => setSteps((l) => (l.length > 1 ? l.filter((s) => s.id !== step.id) : [newStep('')]))}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          <button type="button" className="btn-quiet mt-2" onClick={() => setSteps((l) => [...l, newStep('')])}><Plus size={15} /> {t('recipes.addStep')}</button>
        </section>
      </form>
    </Modal>
  )
}
