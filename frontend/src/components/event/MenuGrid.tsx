import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core'
import { Trash2, GripVertical, Eye, Plus, Search } from 'lucide-react'
import { api, resolveAsset } from '../../lib/api'
import { useLive } from '../../context/LiveContext'
import { COCKTAIL_BASES } from '../../lib/types'
import type { Event, Meal, MealRecipe, MealType, Recipe } from '../../lib/types'
import Modal from '../Modal'
import EmptyState from '../ui/EmptyState'
import { useToast } from '../ui/Feedback'
import DietSummary, { ConflictFlag, eventPeople } from './DietSummary'
import type { User } from '../../lib/types'

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'APERITIF', 'DESSERT']

function dayCount(start: string, end: string): number {
  return Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1)
}

// The side-by-side layout (library + days x meals grid) needs room: below lg
// we show one block per day instead. Only one of the two layouts is mounted at
// a time so droppable ids never collide.
function useIsWide(): boolean {
  const query = '(min-width: 1024px)'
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

type Filters = {
  search: string
  setSearch: (v: string) => void
  tagFilter: string
  setTagFilter: (v: string) => void
  baseFilter: string
  setBaseFilter: (v: string) => void
  tags: string[]
  bases: string[]
}

function RecipeFilters({ f, autoFocus }: { f: Filters; autoFocus?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="input pl-9"
          placeholder={t('eventTabs.menu.searchRecipes')}
          aria-label={t('eventTabs.menu.searchRecipes')}
          value={f.search}
          autoFocus={autoFocus}
          onChange={(e) => f.setSearch(e.target.value)}
        />
      </div>
      {f.tags.length > 0 && (
        <select
          className="input capitalize" value={f.tagFilter} aria-label={t('recipes.tags')}
          onChange={(e) => { f.setTagFilter(e.target.value); f.setBaseFilter('') }}
        >
          <option value="">{t('recipes.allTags')}</option>
          {f.tags.map((tg) => <option key={tg} value={tg}>{tg}</option>)}
        </select>
      )}
      {f.tagFilter === 'cocktail' && f.bases.length > 0 && (
        <select className="input capitalize" value={f.baseFilter} aria-label={t('recipes.base')} onChange={(e) => f.setBaseFilter(e.target.value)}>
          <option value="">{t('recipes.allBases')}</option>
          {f.bases.map((tg) => <option key={tg} value={tg}>{tg}</option>)}
        </select>
      )}
    </div>
  )
}

function RecipeChip({ recipe }: { recipe: Recipe }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `recipe:${recipe.id}` })
  const [photoPos, setPhotoPos] = useState<{ x: number; y: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  function showPhoto() {
    const rect = btnRef.current?.getBoundingClientRect()
    if (rect) setPhotoPos({ x: rect.right + 8, y: rect.top })
  }
  function hidePhoto() {
    setPhotoPos(null)
  }

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`relative flex min-h-[36px] cursor-grab touch-none items-center gap-1.5 rounded-field border border-border bg-card px-2 py-1.5 text-sm transition-colors hover:border-brand/50 ${isDragging ? 'opacity-30' : ''}`}
    >
      <GripVertical size={14} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate" title={recipe.name}>{recipe.name}</span>
      {recipe.photoUrl && (
        <button
          ref={btnRef}
          type="button"
          aria-label={recipe.name}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseEnter={showPhoto}
          onMouseLeave={hidePhoto}
          className="shrink-0 text-muted hover:text-brand"
        >
          <Eye size={14} />
        </button>
      )}
      {photoPos && recipe.photoUrl && createPortal(
        <img
          src={resolveAsset(recipe.photoUrl)}
          alt=""
          className="pointer-events-none fixed z-50 h-24 w-24 rounded-card border border-border object-cover shadow-float"
          style={{ left: photoPos.x, top: photoPos.y }}
        />,
        document.body,
      )}
    </div>
  )
}

// Number of people for one recipe of a meal. Kept locally while typing and
// sent (same PATCH as before) on blur or Enter.
function PersonsInput({ mr, placeholder, onCommit }: { mr: MealRecipe; placeholder: string; onCommit: (v: number) => void }) {
  const { t } = useTranslation()
  const saved = mr.participantCount || ''
  const [text, setText] = useState(String(saved))
  const [focused, setFocused] = useState(false)
  useEffect(() => { if (!focused) setText(String(saved)) }, [saved, focused])

  function commit() {
    if (+text !== (mr.participantCount || 0)) onCommit(+text)
  }
  return (
    <input
      className="input input-sm tnum w-14 text-right"
      type="number"
      min={0}
      value={text}
      placeholder={placeholder}
      title={t('menu.persons')}
      aria-label={t('menu.persons')}
      onFocus={() => setFocused(true)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { setFocused(false); commit() }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    />
  )
}

function Cell({
  meal, effective, onChange, onAdd, mobile, people,
}: {
  meal: Meal | undefined; effective: number; onChange: () => void; onAdd: (meal: Meal) => void; mobile?: boolean; people: User[]
}) {
  const { setNodeRef, isOver } = useDroppable({ id: meal ? `meal:${meal.id}` : 'none', disabled: !meal })
  const { t } = useTranslation()
  const { toast } = useToast()
  if (!meal) return <div ref={setNodeRef} className="min-h-[84px] min-w-0 rounded-field bg-sunken/30" />

  const m = meal
  async function removeRecipe(mr: MealRecipe) {
    await api.del(`/meal-recipes/${mr.id}`)
    onChange()
    toast(t('eventTabs.menu.removed'), {
      undo: async () => {
        await api.post(`/meals/${m.id}/recipes`, { recipeId: mr.recipeId, participantCount: mr.participantCount })
        onChange()
      },
    })
  }
  async function setWeight(id: string, v: number) {
    await api.patch(`/meal-recipes/${id}`, { participantCount: v })
    onChange()
  }

  const recipes = meal.recipes ?? []
  const filled = recipes.length > 0
  const addLabel = t('eventTabs.menu.add')

  return (
    <div
      ref={setNodeRef}
      className={`group min-w-0 rounded-field border transition-colors ${
        isOver
          ? 'border-brand bg-brand/10 ring-2 ring-brand/30'
          : filled
            ? 'border-border bg-card'
            : 'border-dashed border-border bg-sunken/50'
      } ${mobile ? 'p-1.5' : 'min-h-[84px] p-1.5'}`}
    >
      {recipes.map((mr) => (
        <div key={mr.id} className="mb-1 rounded-field bg-surface px-2 py-1.5 last:mb-0">
          <span className="block text-sm font-medium leading-snug [overflow-wrap:anywhere]" title={mr.recipe?.name}>
            {mr.recipe?.name}
          </span>
          <ConflictFlag recipe={mr.recipe} people={people} />
          <span className="mt-1 flex items-center gap-1.5">
            <PersonsInput mr={mr} placeholder={String(effective)} onCommit={(v) => setWeight(mr.id, v)} />
            <span className="text-xs text-muted">{t('eventTabs.menu.personsShort')}</span>
            <button
              type="button"
              onClick={() => removeRecipe(mr)}
              className="btn-icon ml-auto h-8 w-8 hover:text-danger"
              title={t('eventTabs.menu.remove')}
              aria-label={t('eventTabs.menu.remove')}
            >
              <Trash2 size={14} />
            </button>
          </span>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onAdd(m)}
        title={addLabel}
        aria-label={addLabel}
        className={
          mobile
            ? `flex w-full items-center justify-center gap-1.5 rounded-field text-sm font-semibold text-brand hover:bg-brand/10 ${filled ? 'mt-1 min-h-[40px]' : 'min-h-[48px]'}`
            : `flex w-full items-center justify-center rounded-field text-muted transition hover:bg-brand/10 hover:text-brand focus-visible:opacity-100 ${
                filled ? 'mt-1 h-7 opacity-0 group-hover:opacity-100' : 'h-[68px] opacity-0 group-hover:opacity-100'
              }`
        }
      >
        <Plus size={mobile ? 16 : 18} />
        {mobile && <span>{addLabel}</span>}
      </button>
    </div>
  )
}

export default function MenuGrid({ event, effectiveParticipants }: { event: Event; effectiveParticipants: number }) {
  const { t, i18n } = useTranslation()
  const { toast } = useToast()
  const wide = useIsWide()
  const [meals, setMeals] = useState<Meal[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [search, setSearch] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [baseFilter, setBaseFilter] = useState('')
  const [activeRecipe, setActiveRecipe] = useState<Recipe | null>(null)
  const [picker, setPicker] = useState<Meal | null>(null)
  const days = dayCount(event.startDate, event.endDate)
  const people = useMemo(() => eventPeople(event), [event])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  async function loadMeals() {
    setMeals(await api.get<Meal[]>(`/events/${event.id}/meals`))
  }
  useEffect(() => {
    loadMeals()
    api.get<Recipe[]>('/recipes').then((r) => setRecipes(r.filter((x) => x.approved)))
  }, [event.id])

  const allTags = useMemo(() => [...new Set(recipes.flatMap((r) => r.tags ?? []))], [recipes])
  // Cocktail bases (rhum, vodka…) get their own filter so they don't drown
  // the actual recipe categories (apéro, plat…) in one long flat list.
  const tags = useMemo(() => allTags.filter((tg) => !COCKTAIL_BASES.includes(tg)).sort(), [allTags])
  const bases = useMemo(() => allTags.filter((tg) => COCKTAIL_BASES.includes(tg)).sort(), [allTags])

  // Live refresh of the planned meals (other admins dropping recipes).
  useLive(loadMeals)

  const mealAt = useMemo(() => {
    const map = new Map<string, Meal>()
    meals.forEach((m) => map.set(`${m.dayIndex}:${m.type}`, m))
    return map
  }, [meals])

  // "Lundi 9 févr." computed from the start date + day offset, localized.
  function dayLabel(dayIndex: number): { weekday: string; date: string; today: boolean } {
    const d = new Date(event.startDate)
    d.setDate(d.getDate() + dayIndex)
    const weekday = d.toLocaleDateString(i18n.language, { weekday: 'long' })
    return {
      weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      date: d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }),
      today: d.toDateString() === new Date().toDateString(),
    }
  }

  // Single entry point used by both the drag-and-drop drop and the "+" picker.
  async function addRecipeToMeal(mealId: string, recipeId: string): Promise<boolean> {
    try {
      await api.post(`/meals/${mealId}/recipes`, { recipeId, participantCount: 0 })
      loadMeals()
      return true
    } catch {
      /* max 3 reached */
      return false
    }
  }

  function onDragStart(e: DragStartEvent) {
    const id = String(e.active.id).replace('recipe:', '')
    setActiveRecipe(recipes.find((r) => r.id === id) ?? null)
  }

  async function onDragEnd(e: DragEndEvent) {
    setActiveRecipe(null)
    const recipeId = String(e.active.id).replace('recipe:', '')
    const overId = e.over ? String(e.over.id) : ''
    if (!overId.startsWith('meal:')) return
    const mealId = overId.replace('meal:', '')
    await addRecipeToMeal(mealId, recipeId)
  }

  async function pickRecipe(recipe: Recipe) {
    if (!picker) return
    const mealId = picker.id
    setPicker(null)
    const ok = await addRecipeToMeal(mealId, recipe.id)
    toast(ok ? t('eventTabs.menu.added') : t('eventTabs.menu.addFailed'))
  }

  const filtered = recipes.filter((r) =>
    r.name.toLowerCase().includes(search.toLowerCase()) &&
    (tagFilter === '' || (r.tags ?? []).includes(tagFilter)) &&
    (baseFilter === '' || (r.tags ?? []).includes(baseFilter)),
  )
  const filters: Filters = { search, setSearch, tagFilter, setTagFilter, baseFilter, setBaseFilter, tags, bases }

  const todayPill = (
    <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-brand-fg">{t('eventTabs.menu.today')}</span>
  )

  const pickerTitle = picker
    ? t('eventTabs.menu.addTo', { day: (() => { const l = dayLabel(picker.dayIndex); return `${l.weekday} ${l.date}` })(), meal: t(`meals.${picker.type}`) })
    : ''

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveRecipe(null)}>
      <DietSummary event={event} />
      {wide ? (
        <div className="grid grid-cols-[250px_1fr] items-start gap-4">
          <aside className="card sticky top-20 p-3">
            <h3 className="section-title mb-0.5 text-base">{t('eventTabs.menu.library')}</h3>
            <p className="hint mb-3 mt-0">{t('eventTabs.menu.libraryHint')}</p>
            <div className="mb-3"><RecipeFilters f={filters} /></div>
            <div className="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto">
              {filtered.map((r) => <RecipeChip key={r.id} recipe={r} />)}
              {filtered.length === 0 && <p className="py-4 text-center text-sm text-muted">{t('eventTabs.menu.noRecipes')}</p>}
            </div>
          </aside>

          <div className="min-w-0">
            {/* One single grid so every column shares the same width (aligned). */}
            <div className="grid grid-cols-[96px_repeat(5,minmax(0,1fr))] gap-1.5">
              <div />
              {MEAL_TYPES.map((mt) => <div key={mt} className="py-1 text-center text-sm font-semibold text-muted">{t(`meals.${mt}`)}</div>)}
              {Array.from({ length: days }).map((_, day) => {
                const lbl = dayLabel(day)
                return (
                  <Fragment key={day}>
                    <div className="flex flex-col items-center justify-center gap-0.5 rounded-field px-1 py-2 text-center">
                      <span className={`text-sm font-semibold leading-tight ${lbl.today ? 'rounded-full bg-brand px-2.5 py-0.5 text-brand-fg' : ''}`}>
                        {lbl.weekday}
                      </span>
                      <span className="tnum text-xs text-muted">{lbl.date}</span>
                    </div>
                    {MEAL_TYPES.map((mt) => (
                      <Cell key={mt} meal={mealAt.get(`${day}:${mt}`)} effective={effectiveParticipants} onChange={loadMeals} onAdd={setPicker} people={people} />
                    ))}
                  </Fragment>
                )
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {Array.from({ length: days }).map((_, day) => {
            const lbl = dayLabel(day)
            return (
              <section key={day} className={`card overflow-hidden ${lbl.today ? 'border-brand/60' : ''}`}>
                <header className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                  <h3 className="font-display text-base font-semibold">{lbl.weekday}</h3>
                  <span className="tnum text-sm text-muted">{lbl.date}</span>
                  {lbl.today && <span className="ml-auto">{todayPill}</span>}
                </header>
                <div className="space-y-2 p-2.5">
                  {MEAL_TYPES.map((mt) => (
                    <div key={mt} className="grid grid-cols-[84px_minmax(0,1fr)] items-start gap-2">
                      <span className="pt-3 text-sm font-medium text-muted">{t(`meals.${mt}`)}</span>
                      <Cell meal={mealAt.get(`${day}:${mt}`)} effective={effectiveParticipants} onChange={loadMeals} onAdd={setPicker} people={people} mobile />
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {picker && (
        <Modal title={pickerTitle} onClose={() => setPicker(null)}>
          <RecipeFilters f={filters} autoFocus={wide} />
          <div className="mt-3 flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
            {filtered.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => pickRecipe(r)}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-field px-2 py-1.5 text-left transition-colors hover:bg-sunken"
              >
                {r.photoUrl ? (
                  <img src={resolveAsset(r.photoUrl)} alt="" className="h-10 w-10 shrink-0 rounded-field border border-border object-cover" />
                ) : (
                  <span className="h-10 w-10 shrink-0 rounded-field bg-sunken" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.name}</span>
                  {(r.tags ?? []).length > 0 && <span className="block truncate text-xs capitalize text-muted">{(r.tags ?? []).join(' · ')}</span>}
                </span>
                <Plus size={16} className="shrink-0 text-muted" />
              </button>
            ))}
            {filtered.length === 0 && <EmptyState icon={Search} title={t('eventTabs.menu.noRecipes')} className="py-8" />}
          </div>
        </Modal>
      )}

      {/* Floating clone that tracks the cursor precisely. */}
      <DragOverlay dropAnimation={null}>
        {activeRecipe ? (
          <div className="flex items-center gap-1.5 rounded-field border border-brand bg-card px-2.5 py-1.5 text-sm shadow-float">
            <GripVertical size={14} className="text-muted" />
            {activeRecipe.name}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
