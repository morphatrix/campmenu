import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number } | null>(null)

  // The list is portalled to <body> with fixed coordinates so no ancestor
  // with overflow:hidden (cards, the event ticket) can clip it; it flips up
  // when there is no room below and never leaves the viewport sideways.
  useLayoutEffect(() => {
    if (!open || !ref.current) { setPos(null); return }
    function place() {
      const r = ref.current!.getBoundingClientRect()
      const h = menuRef.current?.offsetHeight ?? 0
      const w = menuRef.current?.offsetWidth ?? 200
      const vw = window.innerWidth
      const vh = window.innerHeight
      const up = placement === 'up' || (r.bottom + 4 + h > vh - 8 && r.top - 8 - h > 0)
      const p: { top?: number; bottom?: number; left?: number; right?: number } = up ? { bottom: vh - r.top + 6 } : { top: r.bottom + 4 }
      if (align === 'right') p.right = Math.max(8, Math.min(vw - r.right, vw - w - 8))
      else p.left = Math.max(8, Math.min(r.left, vw - w - 8))
      setPos(p)
    }
    place()
    const raf = requestAnimationFrame(place)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [open, align, placement])

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent | TouchEvent) {
      const tgt = e.target as Node
      if (ref.current?.contains(tgt) || menuRef.current?.contains(tgt)) return
      setOpen(false)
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
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{ position: 'fixed', ...(pos ?? { top: -9999, left: -9999 }) }}
          className="anim-toast z-[60] min-w-[200px] max-w-[calc(100vw-16px)] overflow-hidden rounded-card border border-border bg-card py-1 shadow-float"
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
        </div>,
        document.body,
      )}
    </div>
  )
}
