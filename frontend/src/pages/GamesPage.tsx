import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dices, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { useLive } from '../context/LiveContext'
import { useAuth } from '../context/AuthContext'
import GameFormModal, { GamePhoto } from '../components/GameFormModal'
import Menu from '../components/ui/Menu'
import EmptyState from '../components/ui/EmptyState'
import { useDialog, useToast } from '../components/ui/Feedback'
import { isStaff } from '../lib/types'
import type { Game } from '../lib/types'

// GamesPage: the permanent game catalog, laid out like the cocktails page.
export default function GamesPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [games, setGames] = useState<Game[] | null>(null)
  const [form, setForm] = useState<{ game: Game | null } | null>(null)
  const [query, setQuery] = useState('')

  async function load() { setGames(await api.get<Game[]>('/games')) }
  useEffect(() => { load() }, [])
  useLive(load)

  async function remove(g: Game) {
    const ok = await confirm({
      title: t('games.deleteTitle'),
      message: t('games.deleteMessage', { name: g.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/games/${g.id}`)
    toast(t('games.deleted'))
    load()
  }

  if (!games) return <p className="text-muted">{t('common.loading')}</p>

  const q = query.trim().toLowerCase()
  const shown = games.filter((g) => g.name.toLowerCase().includes(q))
  const addButton = <button className="btn-primary" onClick={() => setForm({ game: null })}><Plus size={16} /> {t('games.add')}</button>

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{t('nav.games')}</h1>
          <p className="text-muted">{t('games.subtitle')}</p>
        </div>
        {games.length > 0 && addButton}
      </div>

      {games.length === 0 ? (
        <div className="card"><EmptyState icon={Dices} title={t('games.empty')} action={addButton}>{t('games.emptyHint')}</EmptyState></div>
      ) : (
        <>
          <div className="relative mb-5">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input pl-9" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('games.search')} aria-label={t('games.search')} />
          </div>
          {shown.length === 0 && <div className="card"><EmptyState icon={Search} title={t('games.noResults')} /></div>}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((g) => (
              <article key={g.id} className="card relative flex flex-col overflow-hidden">
                <GamePhoto game={g} className="aspect-[4/3] w-full" />
                {(isStaff(user) || g.createdBy === user?.id) && (
                  <div className="absolute right-1.5 top-1.5 rounded-field bg-card/90 backdrop-blur-sm">
                    <Menu
                      items={[
                        { label: t('common.edit'), icon: Pencil, onSelect: () => setForm({ game: g }) },
                        { label: t('common.delete'), icon: Trash2, danger: true, onSelect: () => remove(g) },
                      ]}
                    />
                  </div>
                )}
                <h2 className="break-words p-3 font-display text-base font-semibold leading-snug">{g.name}</h2>
              </article>
            ))}
          </div>
        </>
      )}

      {form && <GameFormModal initial={form.game} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}
    </div>
  )
}
