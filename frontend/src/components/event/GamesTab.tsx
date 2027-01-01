import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Backpack, Check, Dices, Meh, Plus, ThumbsDown, ThumbsUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from '../../lib/api'
import { useLive } from '../../context/LiveContext'
import { useAuth } from '../../context/AuthContext'
import { displayName } from '../../lib/types'
import type { Event, EventGame, GameVote, User } from '../../lib/types'
import Avatar from '../Avatar'
import GameFormModal, { GamePhoto } from '../GameFormModal'
import EmptyState from '../ui/EmptyState'
import { useToast } from '../ui/Feedback'

export default function GamesTab({ event, isAdmin }: { event: Event; isAdmin: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { toast } = useToast()
  const [games, setGames] = useState<EventGame[] | null>(null)
  const [adding, setAdding] = useState(false)
  const me = user?.id ?? ''

  // Saves run one after the other, and a reload that overlaps one is dropped:
  // its answer may predate the latest tap and would undo it on screen.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const pending = useRef(0)
  const version = useRef(0)

  async function load() {
    const started = version.current
    const res = await api.get<EventGame[]>(`/events/${event.id}/games`)
    if (pending.current === 0 && started === version.current) setGames(res)
  }
  useEffect(() => { load() }, [event.id])
  useLive(load)

  const userById = useMemo(() => {
    const m = new Map<string, User>()
    ;(event.participants ?? []).forEach((p) => { if (p.user) m.set(p.userId, p.user) })
    if (user) m.set(user.id, user)
    return m
  }, [event.participants, user])

  if (!games) return <p className="text-muted">{t('common.loading')}</p>

  // Show the change at once, then save; reload puts the truth back on failure.
  function save(next: EventGame[], call: () => Promise<unknown>) {
    setGames(next)
    version.current++
    pending.current++
    queue.current = queue.current
      .then(call)
      .catch((e: any) => toast(e?.message || t('games.voteFailed')))
      .then(() => { if (--pending.current === 0) return load() })
      .catch(() => {})
  }
  function withMyVote(g: EventGame, value: number): EventGame {
    const votes = g.votes.filter((v) => v.userId !== me)
    return { ...g, votes: value ? [...votes, { userId: me, value }] : votes }
  }
  function vote(id: string, value: number) {
    save(games!.map((g) => (g.id === id ? withMyVote(g, value) : g)), () => api.put(`/events/${event.id}/games/${id}/vote`, { value }))
  }
  function pick(g: EventGame) {
    save(games!.map((x) => (x.id === g.id ? { ...x, picked: !g.picked } : x)), () => api.put(`/events/${event.id}/games/${g.id}/pick`, { picked: !g.picked }))
  }

  const myValue = (g: EventGame) => g.votes.find((v) => v.userId === me)?.value ?? 0
  const addButton = <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> {t('games.add')}</button>

  return (
    <div>
      {games.length === 0 ? (
        <div className="card"><EmptyState icon={Dices} title={t('games.empty')} action={addButton}>{t('games.emptyHint')}</EmptyState></div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-muted">{t('games.hint')}</p>
              {addButton}
            </div>
            <VoteList games={games} myValue={myValue} onVote={vote} />
          </div>
          <Results games={games} isAdmin={isAdmin} userById={userById} onPick={pick} />
        </div>
      )}

      {adding && <GameFormModal initial={null} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load() }} />}
    </div>
  )
}

function Voters({ votes, userById, size = 22 }: { votes: GameVote[]; userById: Map<string, User>; size?: number }) {
  return (
    <span className="flex flex-wrap items-center gap-0.5">
      {votes.map((v) => (
        <span key={v.userId} title={displayName(userById.get(v.userId)) || '?'}><Avatar user={userById.get(v.userId)} size={size} /></span>
      ))}
    </span>
  )
}

const LEVELS: { value: number; key: string; icon: LucideIcon; on: string }[] = [
  { value: 2, key: 'keen', icon: ThumbsUp, on: 'border-success bg-success text-white' },
  { value: 1, key: 'maybe', icon: Meh, on: 'border-brand bg-brand text-brand-fg' },
  { value: -1, key: 'no', icon: ThumbsDown, on: 'border-danger bg-danger text-white' },
]

// VoteList: one row per game with three answers; tapping the active one clears it.
function VoteList({ games, myValue, onVote }: {
  games: EventGame[]; myValue: (g: EventGame) => number; onVote: (id: string, value: number) => void
}) {
  const { t } = useTranslation()
  return (
    <ul className="card divide-y divide-border">
      {games.map((g) => {
        const mine = myValue(g)
        return (
          <li key={g.id} className="flex flex-wrap items-center gap-3 p-3">
            <GamePhoto game={g} className="h-12 w-16 shrink-0 rounded-field" icon={20} />
            <span className="min-w-0 flex-1 break-words font-display text-base font-semibold leading-snug">{g.name}</span>
            <div className="grid w-full grid-cols-3 gap-1.5 sm:w-auto" role="group" aria-label={g.name}>
              {LEVELS.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  aria-pressed={mine === l.value}
                  onClick={() => onVote(g.id, mine === l.value ? 0 : l.value)}
                  className={`inline-flex min-h-[40px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-field border px-1 py-1 text-xs font-semibold transition-colors sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm ${mine === l.value ? l.on : 'border-border bg-card hover:bg-sunken'}`}
                >
                  <l.icon size={14} className="shrink-0" /> {t(`games.level.${l.key}`)}
                </button>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// Results: the group's ordering, and what the organizers decide to take along.
function Results({ games, isAdmin, userById, onPick }: {
  games: EventGame[]; isAdmin: boolean; userById: Map<string, User>; onPick: (g: EventGame) => void
}) {
  const { t } = useTranslation()
  const rows = games
    .map((g) => ({ game: g, votes: g.votes, score: g.votes.reduce((sum, v) => sum + v.value, 0) }))
    .filter((r) => r.votes.length > 0 || r.game.picked)
    .sort((a, b) => b.score - a.score || a.game.name.localeCompare(b.game.name))
  const voters = new Set(rows.flatMap((r) => r.votes.map((v) => v.userId))).size
  const taken = games.filter((g) => g.picked).length

  return (
    <aside className="card p-4 lg:sticky lg:top-20">
      <h3 className="section-title">{t('games.results')}</h3>
      <p className="mb-3 text-sm text-muted">
        {t('games.voters', { count: voters })}{taken > 0 && <> · <span className="font-semibold text-success">{t('games.takenCount', { count: taken })}</span></>}
      </p>
      {rows.length === 0 && <p className="text-sm text-muted">{t('games.noVotes')}</p>}
      <ol className="divide-y divide-border">
        {rows.map(({ game, votes, score }) => (
          <li key={game.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-center gap-3">
              <GamePhoto game={game} className="h-11 w-[58px] shrink-0 rounded-field" icon={18} />
              <span className="min-w-0 flex-1 break-words text-sm font-semibold">{game.name}</span>
              <span className="tnum shrink-0 font-display text-lg font-bold">{t('games.points', { count: score })}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="flex flex-wrap gap-x-3 gap-y-1">
                {LEVELS.map((l) => {
                  const vs = votes.filter((v) => v.value === l.value)
                  return vs.length > 0 && (
                    <span key={l.key} className="inline-flex items-center gap-1 text-muted" title={t(`games.level.${l.key}`)}>
                      <l.icon size={13} /> <Voters votes={vs} userById={userById} size={20} />
                    </span>
                  )
                })}
              </span>
              {isAdmin ? (
                <button
                  type="button"
                  aria-pressed={game.picked}
                  aria-label={t('games.takeAria', { name: game.name })}
                  onClick={() => onPick(game)}
                  className={`btn btn-sm shrink-0 border ${game.picked ? 'border-success bg-success text-white' : 'border-border bg-card hover:bg-sunken'}`}
                >
                  {game.picked ? <Check size={13} /> : <Backpack size={13} />} {game.picked ? t('games.taken') : t('games.take')}
                </button>
              ) : game.picked && (
                <span className="chip shrink-0 bg-success/15 text-success"><Check size={12} /> {t('games.taken')}</span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </aside>
  )
}
