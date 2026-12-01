import { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BedDouble, ShoppingBasket, Tent, UtensilsCrossed } from 'lucide-react'

// AuthShell: shared layout for the public pages (login, reset, invite, ...).
// Centered card on the left/center, a sober brand panel on large screens.
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
  width = 'max-w-sm',
}: {
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  const { t } = useTranslation()
  const points = [
    { icon: UtensilsCrossed, text: t('authx.pointMenus') },
    { icon: ShoppingBasket, text: t('authx.pointShopping') },
    { icon: BedDouble, text: t('authx.pointStay') },
  ]
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10 lg:min-h-0">
        <div className={`w-full ${width}`}>
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field bg-brand text-brand-fg">
              <Tent size={24} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-xl font-bold leading-tight">CampMenu</p>
              <p className="text-sm text-muted">{t('app.tagline')}</p>
            </div>
          </div>
          <div className="card p-6 sm:p-8">
            <h1 className="page-title">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-4 space-y-2 text-center text-sm text-muted">{footer}</div>}
        </div>
      </div>
      <aside className="hidden flex-col justify-center bg-brand p-16 text-brand-fg lg:flex">
        <div className="max-w-md">
          <p className="font-display text-3xl font-bold">{t('authx.panelTitle')}</p>
          <ul className="mt-8 space-y-5">
            {points.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-lg">
                <p.icon size={22} className="mt-0.5 shrink-0 opacity-90" />
                <span>{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  )
}
