import { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

// EmptyState: an empty screen is an invitation to act.
export default function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className = '',
}: {
  icon?: LucideIcon
  title: ReactNode
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col items-center px-6 py-10 text-center ${className}`}>
      {Icon && (
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand/10 text-brand">
          <Icon size={22} />
        </span>
      )}
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
