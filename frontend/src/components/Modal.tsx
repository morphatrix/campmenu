import { ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// Modal: full-screen sheet on phones, centered card on larger screens.
// Closes via the X, Escape or the form's own cancel button only, never on a
// backdrop click (that used to silently discard what the user had typed).
// Rendered in a portal to <body> so a blurred sticky header cannot become the
// containing block of this fixed overlay.
// `footer` holds the action buttons: primary on the right, exact action label.
export default function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
  wider,
}: {
  title?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  wider?: boolean
}) {
  const maxW = wider ? 'sm:max-w-3xl' : wide ? 'sm:max-w-2xl' : 'sm:max-w-md'

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/45 sm:overflow-y-auto" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex h-full sm:h-auto sm:min-h-full sm:items-center sm:justify-center sm:p-6">
        <div
          className={`anim-sheet flex h-full w-full flex-col bg-card sm:h-auto sm:max-h-none sm:rounded-sheet sm:border sm:border-border sm:shadow-float ${maxW}`}
        >
          <div
            className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-card px-5 py-3 sm:rounded-t-sheet"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
          >
            {title ? <h2 className="min-w-0 flex-1 truncate font-display text-xl font-semibold">{title}</h2> : <span className="flex-1" />}
            <button type="button" onClick={onClose} className="btn-icon -mr-2" aria-label="close">
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:overflow-visible">{children}</div>
          {footer && (
            <div
              className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-card px-5 py-3 sm:rounded-b-sheet"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
