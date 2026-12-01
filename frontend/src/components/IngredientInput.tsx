import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'

interface Suggestion {
  id: string
  name: string
  defaultUnit: string
  distance: number
}

// IngredientInput is a fuzzy autocomplete over the central ingredient
// referential to avoid duplicates (e.g. "beurre salé" -> "beurre demi-sel").
export default function IngredientInput({
  value,
  onChange,
  onPickUnit,
  className,
  onKeyDown,
}: {
  value: string
  onChange: (v: string) => void
  onPickUnit?: (unit: string) => void
  className?: string
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
}) {
  const { t } = useTranslation()
  const [active, setActive] = useState(-1)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const timer = useRef<number>()

  useEffect(() => {
    window.clearTimeout(timer.current)
    if (!value.trim()) {
      setSuggestions([])
      return
    }
    timer.current = window.setTimeout(async () => {
      try {
        const res = await api.get<Suggestion[]>(`/ingredients/suggest?q=${encodeURIComponent(value)}`)
        setSuggestions(res.filter((s) => s.name.toLowerCase() !== value.trim().toLowerCase()))
        setActive(-1)
      } catch {
        setSuggestions([])
      }
    }, 180)
    return () => window.clearTimeout(timer.current)
  }, [value])

  function pick(s: Suggestion) {
    onChange(s.name)
    if (s.defaultUnit && onPickUnit) onPickUnit(s.defaultUnit)
    setOpen(false)
    setActive(-1)
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    const showing = open && suggestions.length > 0
    if (showing && e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % suggestions.length)
      return
    }
    if (showing && e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1))
      return
    }
    if (showing && e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      pick(suggestions[active])
      return
    }
    if (showing && e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
      return
    }
    onKeyDown?.(e)
  }

  return (
    <div className="relative">
      <input
        className={className ?? 'input'}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={handleKey}
        placeholder={t('recipesx.ingredientPlaceholder')}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-autocomplete="list"
      />
      {open && suggestions.length > 0 && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-60 w-full min-w-[200px] overflow-y-auto rounded-card border border-border bg-card py-1 shadow-float">
          {suggestions.map((s, i) => (
            <li key={s.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                tabIndex={-1}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-sunken ${i === active ? 'bg-brand/10 text-brand' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); pick(s) }}
              >
                <span className="min-w-0 truncate font-medium">{s.name}</span>
                {s.defaultUnit && <span className="shrink-0 text-xs text-muted">{s.defaultUnit}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
