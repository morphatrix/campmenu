import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarDays, BookOpen, Martini, Dices, ListChecks, User as UserIcon, Shield, LogOut, Tent, X, Menu as MenuIcon, ChevronLeft } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api, resolveAsset } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useActiveEvent } from '../context/ActiveEventContext'
import { displayName, isAdmin, isStaff } from '../lib/types'
import type { SiteConfig } from '../lib/types'
import IbanRequestsBell from './IbanRequestsBell'
import UpgradeNotice from './UpgradeNotice'
import Avatar from './Avatar'
import Menu from './ui/Menu'

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean }

export default function Layout() {
  const { t } = useTranslation()
  const { user, logout, stopImpersonate } = useAuth()
  const { active, setActive } = useActiveEvent()
  const navigate = useNavigate()
  const location = useLocation()

  function leaveEvent() {
    setActive(null)
    navigate('/')
  }

  // Branding (site name + logo) comes from the public /config endpoint so it
  // reflects the admin settings instead of a hardcoded name/icon.
  const [site, setSite] = useState<{ siteName: string; logoUrl: string }>({ siteName: 'CampMenu', logoUrl: '' })
  useEffect(() => {
    api.get<SiteConfig>('/config')
      .then((c) => {
        const name = c.siteName?.trim() || 'CampMenu'
        setSite({ siteName: name, logoUrl: c.logoUrl ?? '' })
        document.title = name
      })
      .catch(() => {})
  }, [])

  async function exitImpersonation() {
    await stopImpersonate()
    navigate('/')
  }
  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  const onActiveEventPage = !!active && location.pathname === `/events/${active.id}`
  // With an event selected, "Événements" brings you straight back to it;
  // from that event's page, it goes to the list of all events.
  const eventsTo = active && !onActiveEventPage ? `/events/${active.id}` : '/'
  const inEvents = location.pathname === '/' || location.pathname.startsWith('/events')
  const events: NavItem = { to: eventsTo, label: t('nav.events'), icon: CalendarDays, end: true }
  const recipes: NavItem = { to: '/recipes', label: t('nav.recipes'), icon: BookOpen }
  const cocktails: NavItem = { to: '/cocktails', label: t('nav.cocktails'), icon: Martini }
  const games: NavItem = { to: '/games', label: t('nav.games'), icon: Dices }
  const lists: NavItem = { to: '/lists', label: t('nav.lists'), icon: ListChecks }
  const profile: NavItem = { to: '/profile', label: t('nav.profile'), icon: UserIcon }
  const staff = isStaff(user)
  const adminLabel = isAdmin(user) ? t('nav.admin') : t('nav.manage')

  const desktopItems = [events, recipes, cocktails, games, lists]
  const mobileItems = [events, recipes, lists, profile]

  const accountMenu = [
    { label: t('nav.profile'), icon: UserIcon, onSelect: () => navigate('/profile') },
    ...(staff ? [{ label: adminLabel, icon: Shield, onSelect: () => navigate('/admin') }] : []),
    { label: t('nav.logout'), icon: LogOut, onSelect: handleLogout, danger: true },
  ]
  const moreMenu = [
    { label: t('nav.cocktails'), icon: Martini, onSelect: () => navigate('/cocktails') },
    { label: t('nav.games'), icon: Dices, onSelect: () => navigate('/games') },
    ...(staff ? [{ label: adminLabel, icon: Shield, onSelect: () => navigate('/admin') }] : []),
    { label: t('nav.logout'), icon: LogOut, onSelect: handleLogout, danger: true },
  ]
  const moreActive = ['/cocktails', '/games', '/admin'].some((p) => location.pathname.startsWith(p))

  const wide = /^\/events\/[^/]+/.test(location.pathname)
  const container = wide ? 'max-w-[1600px]' : 'max-w-6xl'

  return (
    <div className="min-h-screen">
      {user?.impersonating && (
        <div className="sticky top-0 z-30 flex items-center justify-center gap-3 bg-accent px-4 py-1.5 text-sm font-semibold text-white" style={{ paddingTop: 'max(0.375rem, env(safe-area-inset-top))' }}>
          <span>{t('impersonate.banner', { name: displayName(user) })}</span>
          <button onClick={exitImpersonation} className="rounded-full bg-white/20 px-3 py-0.5 hover:bg-white/30">
            {t('impersonate.exit')}
          </button>
        </div>
      )}
      {isAdmin(user) && !user?.impersonating && <UpgradeNotice />}

      <header className="sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur-md" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className={`mx-auto flex h-14 ${container} items-center gap-4 px-4 sm:h-16`}>
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-brand text-brand-fg">
              {site.logoUrl
                ? <img src={resolveAsset(site.logoUrl)} alt="" className="h-6 w-6 rounded object-contain" />
                : <Tent size={20} />}
            </span>
            <span className="truncate font-display text-lg font-bold tracking-tight">{site.siteName}</span>
          </Link>

          <nav className="ml-6 hidden h-full items-stretch gap-1 md:flex" aria-label="main">
            {desktopItems.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  `relative flex items-center gap-2 px-3 text-sm font-semibold transition-colors ${
                    (it === events ? inEvents : isActive)
                      ? 'text-fg after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-brand'
                      : 'text-muted hover:text-fg'
                  }`
                }
              >
                <it.icon size={17} />
                {it.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            {user && <span className="chip hidden text-muted lg:inline-flex">{t(`roles.${user.role}`)}</span>}
            <IbanRequestsBell />
            <div className="hidden md:block">
              <Menu
                items={accountMenu}
                label={t('ui.account')}
                trigger={<Avatar user={user} size={30} />}
              />
            </div>
          </div>
        </div>

        {active && !onActiveEventPage && (
          <div className="border-t border-border bg-brand/[0.07]">
            <div className={`mx-auto flex ${container} items-center gap-2 px-4 py-1.5 text-sm`}>
              <Link to={`/events/${active.id}`} className="flex min-w-0 items-center gap-1.5 font-semibold text-brand hover:underline" title={t('ui.openEvent')}>
                <ChevronLeft size={16} className="shrink-0" />
                <span className="text-muted">{t('ui.activeEvent')}</span>
                <span className="truncate">{active.name}</span>
              </Link>
              <button onClick={leaveEvent} className="btn-quiet btn-sm ml-auto">
                <X size={14} /> {t('events.leave')}
              </button>
            </div>
          </div>
        )}
      </header>

      <main className={`mx-auto ${container} px-4 pb-28 pt-6 sm:pt-8 md:pb-10`}>
        <Outlet />
      </main>

      <footer className={`mx-auto hidden ${container} px-4 pb-6 text-right text-[11px] text-muted/70 md:block`}>
        <span title={t('common.version')}>{__APP_VERSION__}</span>
      </footer>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="main"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {mobileItems.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-semibold transition-colors ${(it === events ? inEvents : isActive) ? 'text-brand' : 'text-muted'}`
              }
            >
              {({ isActive: navActive }) => { const isActive = it === events ? inEvents : navActive; return (
                <>
                  <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-brand/[0.12]' : ''}`}>
                    <it.icon size={20} />
                  </span>
                  {it.label}
                </>
              ) }}
            </NavLink>
          ))}
          <div className={`flex flex-col items-center pb-2 pt-1 text-[11px] font-semibold ${moreActive ? 'text-brand' : 'text-muted'}`}>
            <Menu items={moreMenu} label={t('ui.more')} trigger={<MenuIcon size={20} />} placement="up" />
            <span className="-mt-1.5">{t('ui.more')}</span>
          </div>
        </div>
      </nav>
    </div>
  )
}
