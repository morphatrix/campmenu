import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'

// UnitInput autocompletes an ingredient's unit: units already used for this
// exact ingredient first, falling back to every unit ever used anywhere only
// when none of the ingredient-specific ones match what's being typed.
export default function UnitInput({
  value,
  onChange,
  ingredientName,
  className,
}: {
  value: string
  onChange: (v: string) => void
  ingredientName: string
  className?: string
}) {
  const { t } = useTranslation()
  const [active, setActive] = useState(-1)
  const [forIngredient, setForIngredient] = useState<string[]>([])
  const [allKnown, setAllKnown] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const timer = useRef<number>()

  useEffect(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      try {
        const res = await api.get<{ forIngredient: string[]; allKnown: string[] }>(
          `/ingredients/units?name=${encodeURIComponent(ingredientName.trim())}`,
        )
        setForIngredient(res.forIngredient ?? [])
        setAllKnown(res.allKnown ?? [])
      } catch {
        setForIngredient([])
        setAllKnown([])
      }
    }, 200)
    return () => window.clearTimeout(timer.current)
  }, [ingredientName])

  const q = value.trim().toLowerCase()
  const specific = forIngredient.filter((u) => q === '' || u.toLowerCase().includes(q))
  const list = (specific.length > 0 ? specific : allKnown.filter((u) => q === '' || u.toLowerCase().includes(q)))
    .filter((u) => u.toLowerCase() !== q)
    .slice(0, 8)

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    const showing = open && list.length > 0
    if (!showing) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % list.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a <= 0 ? list.length - 1 : a - 1))
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      onChange(list[active])
      setOpen(false)
      setActive(-1)
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        className={className ?? 'input'}
        placeholder={t('recipesx.unitPlaceholder')}
        autoComplete="off"
        onKeyDown={handleKey}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && list.length > 0 && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-60 w-full min-w-[120px] overflow-y-auto rounded-card border border-border bg-card py-1 shadow-float">
          {list.map((u, i) => (
            <li key={u} role="option" aria-selected={i === active}>
              <button
                type="button"
                tabIndex={-1}
                className={`block w-full px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-sunken ${i === active ? 'bg-brand/10 text-brand' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); onChange(u); setOpen(false) }}
              >
                {u}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
