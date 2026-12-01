import { ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { resolveAsset } from '../../lib/api'
import type { Recipe } from '../../lib/types'

const DELAY = 550
const W = 288

// Hovering a recipe name for 550 ms shows a small card with its photo and
// ingredients; it disappears as soon as the pointer leaves (or a drag starts).
export default function RecipeHover({ recipe, children, className = '' }: { recipe?: Recipe | null; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const timer = useRef<number>()
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  function clear() {
    window.clearTimeout(timer.current)
    setPos(null)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!pos) return
    window.addEventListener('scroll', clear, true)
    return () => window.removeEventListener('scroll', clear, true)
  }, [pos])

  function onEnter(e: React.PointerEvent) {
    if (!recipe || e.pointerType === 'touch') return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const vw = window.innerWidth
      const left = r.right + 10 + W < vw ? r.right + 10 : Math.max(8, r.left - 10 - W)
      setPos({ left, top: Math.max(8, Math.min(r.top - 8, window.innerHeight - 360)) })
    }, DELAY)
  }

  return (
    <span ref={ref} className={className} onPointerEnter={onEnter} onPointerLeave={clear} onPointerDown={clear}>
      {children}
      {pos && recipe && createPortal(<RecipeCard recipe={recipe} style={{ left: pos.left, top: pos.top, width: W }} />, document.body)}
    </span>
  )
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

function RecipeCard({ recipe, style }: { recipe: Recipe; style: React.CSSProperties }) {
  const { t } = useTranslation()
  const ings = recipe.ingredients ?? []
  return (
    <div role="tooltip" style={style} className="anim-toast pointer-events-none fixed z-[70] overflow-hidden rounded-card border border-border bg-card shadow-float">
      {recipe.photoUrl && <img src={resolveAsset(recipe.photoUrl)} alt="" className="h-36 w-full object-cover" />}
      <div className="p-3">
        <p className="font-display text-base font-semibold leading-tight">{recipe.name}</p>
        {recipe.basePersons > 0 && <p className="mt-0.5 text-xs text-muted">{t('r2.servesBase', { count: recipe.basePersons })}</p>}
        {ings.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t('r2.noIngredients')}</p>
        ) : (
          <ul className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-0.5 text-sm">
            {ings.slice(0, 14).map((ri) => (
              <li key={ri.id} className="contents">
                <span className="tnum whitespace-nowrap text-right text-muted">{ri.quantity ? `${fmt(ri.quantity)} ${ri.unit}` : ''}</span>
                <span className="truncate">{ri.ingredient?.canonicalName}</span>
              </li>
            ))}
            {ings.length > 14 && <li className="col-start-2 text-muted">…</li>}
          </ul>
        )}
      </div>
    </div>
  )
}
