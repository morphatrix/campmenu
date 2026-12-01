import { useTranslation } from 'react-i18next'
import { AlertTriangle, Salad } from 'lucide-react'
import { displayName } from '../../lib/types'
import type { Event, Recipe, User } from '../../lib/types'
import { recipeConflicts } from '../../lib/diets'
import type { DietConflict } from '../../lib/diets'

export function hasNeeds(u?: User | null): boolean {
  return !!u && ((u.diets?.length ?? 0) > 0 || (u.allergies?.length ?? 0) > 0)
}

export function eventPeople(event: Event): User[] {
  return (event.participants ?? []).map((p) => p.user).filter((u): u is User => !!u)
}

// Compact chips listing one person's diets and allergies.
export function DietBadges({ user, className = '' }: { user?: User | null; className?: string }) {
  const { t } = useTranslation()
  if (!hasNeeds(user)) return null
  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {(user!.diets ?? []).map((d) => (
        <span key={d} className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">{t(`diets.${d}`)}</span>
      ))}
      {(user!.allergies ?? []).map((a) => (
        <span key={a} className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">{t('diets.allergy', { name: a })}</span>
      ))}
    </span>
  )
}

// Group summary shown above the menu grid; nothing when nobody has needs.
export default function DietSummary({ event }: { event: Event }) {
  const { t } = useTranslation()
  const people = eventPeople(event).filter(hasNeeds)
  if (people.length === 0) return null
  return (
    <section className="card mb-4 p-4">
      <h3 className="flex items-center gap-2 font-display text-base font-semibold">
        <Salad size={18} className="text-success" /> {t('diets.summaryTitle')}
      </h3>
      <p className="hint mb-3 mt-0.5">{t('diets.summaryHint')}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {people.map((u) => (
          <li key={u.id} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{displayName(u)}</span>
            <DietBadges user={u} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function conflictText(t: (k: string, o?: any) => string, c: DietConflict): string {
  const what = c.reason === 'diet' ? t(`diets.${c.what}`) : c.what
  return t('diets.conflictLine', { name: displayName(c.user), what, ingredient: c.ingredient })
}

// Warning icon on a planned recipe when some participants may not eat it.
export function ConflictFlag({ recipe, people }: { recipe?: Recipe | null; people: User[] }) {
  const { t } = useTranslation()
  const conflicts = recipeConflicts(recipe, people)
  if (conflicts.length === 0) return null
  const count = new Set(conflicts.map((c) => c.user.id)).size
  const title = [t('diets.conflictTitle', { count }), ...conflicts.map((c) => conflictText(t, c))].join('\n')
  return (
    <details className="group/diet mt-1">
      <summary
        className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent [&::-webkit-details-marker]:hidden"
        title={title}
      >
        <AlertTriangle size={12} />
        <span className="tnum">{count}</span>
        <span className="sr-only">{t('diets.conflictTitle', { count })}</span>
      </summary>
      <ul className="mt-1 space-y-0.5 text-xs text-muted">
        {conflicts.map((c, i) => <li key={i}>{conflictText(t, c)}</li>)}
      </ul>
    </details>
  )
}
