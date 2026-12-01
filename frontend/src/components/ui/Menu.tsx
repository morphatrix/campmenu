import { ReactNode, useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export type MenuItem = {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

// Menu: a small "⋯" dropdown for secondary or destructive actions, so they
// stay out of the way of the primary content (no more X glued to a label).
export default function Menu({
  items,
  label,
  trigger,
  align = 'right',
  placement = 'down',
  className = '',
}: {
  items: MenuItem[]
  label?: string
  trigger?: ReactNode
  align?: 'left' | 'right'
  placement?: 'down' | 'up'
  className?: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent | TouchEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        className="btn-icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label ?? t('ui.actions')}
        title={label ?? t('ui.actions')}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
      >
        {trigger ?? <MoreHorizontal size={18} />}
      </button>
      {open && (
        <div
          role="menu"
          className={`anim-toast absolute z-40 ${placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-1'} min-w-[200px] overflow-hidden rounded-card border border-border bg-card py-1 shadow-float ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition-colors hover:bg-sunken disabled:opacity-50 ${it.danger ? 'text-danger' : 'text-fg'}`}
              onClick={(e) => { e.stopPropagation(); setOpen(false); it.onSelect() }}
            >
              {it.icon && <it.icon size={16} className={it.danger ? '' : 'text-muted'} />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
