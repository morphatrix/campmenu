import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DndContext, DragEndEvent, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Backpack, Check, ChevronDown, ChevronUp, Dices, GripVertical, Heart, Meh, Plus, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from '../../lib/api'
import { useLive } from '../../context/LiveContext'
import { useAuth } from '../../context/AuthContext'
import { displayName } from '../../lib/types'
import type { Event, EventGame, GameVote, GameVoteMode, User } from '../../lib/types'
import Avatar from '../Avatar'
import GameFormModal, { GamePhoto } from '../GameFormModal'
import EmptyState from '../ui/EmptyState'
import { useToast } from '../ui/Feedback'

// PROTOTYPE: the three ways of voting are switchable so they can be compared on
// the dev site. Once one is chosen, the switcher and the two others go away.
const MODES: GameVoteMode[] = ['like', 'level', 'rank']
const MODE_KEY = 'campmenu.gamesProto'

const RANK_POINTS = [5, 4, 3, 2, 1]
function pointsOf(v: GameVote): number {
  return v.mode === 'rank' ? (RANK_POINTS[v.value - 1] ?? 1) : v.value
}

export default function GamesTab({ event, isAdmin }: { event: Event; isAdmin: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { toast } = useToast()
  const [games, setGames] = useState<EventGame[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [mode, setMode] = useState<GameVoteMode>(() => {
    const saved = localStorage.getItem(MODE_KEY) as GameVoteMode
    return MODES.includes(saved) ? saved : 'like'
  })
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

  function chooseMode(m: GameVoteMode) {
    setMode(m)
    localStorage.setItem(MODE_KEY, m)
  }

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
    const votes = g.votes.filter((v) => !(v.mode === mode && v.userId === me))
    return { ...g, votes: value ? [...votes, { userId: me, mode, value }] : votes }
  }
  function vote(id: string, value: number) {
    save(games!.map((g) => (g.id === id ? withMyVote(g, value) : g)), () => api.put(`/events/${event.id}/games/${id}/vote`, { mode, value }))
  }
  function rank(ids: string[]) {
    save(games!.map((g) => withMyVote(g, ids.indexOf(g.id) + 1)), () => api.put(`/events/${event.id}/games/ranking`, { gameIds: ids }))
  }
  function pick(g: EventGame) {
    save(games!.map((x) => (x.id === g.id ? { ...x, picked: !g.picked } : x)), () => api.put(`/events/${event.id}/games/${g.id}/pick`, { picked: !g.picked }))
  }

  const myValue = (g: EventGame) => g.votes.find((v) => v.mode === mode && v.userId === me)?.value ?? 0
  const addButton = <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> {t('games.add')}</button>

  return (
    <div>
      <div className="mb-4 rounded-card border border-dashed border-brand/40 bg-brand/5 p-3">
        <p className="mb-2 text-xs text-muted">{t('games.proto')}</p>
        <div className="flex flex-wrap gap-1.5" role="group">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => chooseMode(m)}
              className={`min-h-[40px] rounded-field border px-3 text-sm font-semibold transition-colors ${mode === m ? 'border-brand bg-brand text-brand-fg' : 'border-border bg-card hover:bg-sunken'}`}
            >
              {t(`games.mode.${m}`)}
            </button>
          ))}
        </div>
      </div>

      {games.length === 0 ? (
        <div className="card"><EmptyState icon={Dices} title={t('games.empty')} action={addButton}>{t('games.emptyHint')}</EmptyState></div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-muted">{t(`games.hint.${mode}`)}</p>
              {addButton}
            </div>
            {mode === 'like' && <LikeVote games={games} myValue={myValue} onVote={vote} userById={userById} />}
            {mode === 'level' && <LevelVote games={games} myValue={myValue} onVote={vote} />}
            {mode === 'rank' && <RankVote games={games} myValue={myValue} onRank={rank} />}
          </div>
          <Results games={games} mode={mode} isAdmin={isAdmin} userById={userById} onPick={pick} />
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

type VoteProps = { games: EventGame[]; myValue: (g: EventGame) => number; onVote: (id: string, value: number) => void }

// A: compact tiles, the whole tile is a like button.
function LikeVote({ games, myValue, onVote, userById }: VoteProps & { userById: Map<string, User> }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
      {games.map((g) => {
        const on = myValue(g) > 0
        const votes = g.votes.filter((v) => v.mode === 'like')
        return (
          <button
            key={g.id}
            type="button"
            aria-pressed={on}
            onClick={() => onVote(g.id, on ? 0 : 1)}
            className={`card flex min-w-0 items-center gap-3 p-2 text-left transition-colors ${on ? 'border-brand bg-brand/5' : 'hover:border-fg/25'}`}
          >
            <GamePhoto game={g} className="h-12 w-16 shrink-0 rounded-field" icon={20} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold leading-snug">{g.name}</span>
              {votes.length > 0 && <span className="mt-1 block"><Voters votes={votes} userById={userById} size={18} /></span>}
            </span>
            <Heart size={20} className={`mr-1 shrink-0 ${on ? 'text-brand' : 'text-muted'}`} fill={on ? 'currentColor' : 'none'} />
          </button>
        )
      })}
    </div>
  )
}

const LEVELS: { value: number; key: string; icon: LucideIcon; on: string }[] = [
  { value: 2, key: 'keen', icon: ThumbsUp, on: 'border-success bg-success text-white' },
  { value: 1, key: 'maybe', icon: Meh, on: 'border-brand bg-brand text-brand-fg' },
  { value: -1, key: 'no', icon: ThumbsDown, on: 'border-danger bg-danger text-white' },
]

// B: one row per game with three answers; tapping the active one clears it.
function LevelVote({ games, myValue, onVote }: VoteProps) {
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
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-field border px-2 text-xs font-semibold transition-colors sm:px-3 sm:text-sm ${mine === l.value ? l.on : 'border-border bg-card hover:bg-sunken'}`}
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

// C: an ordered personal list, fed by tapping the remaining games.
function RankVote({ games, myValue, onRank }: { games: EventGame[]; myValue: (g: EventGame) => number; onRank: (ids: string[]) => void }) {
  const { t } = useTranslation()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const ranked = games.filter((g) => myValue(g) > 0).sort((a, b) => myValue(a) - myValue(b))
  const rest = games.filter((g) => myValue(g) === 0)
  const ids = ranked.map((g) => g.id)

  function onDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) onRank(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <div className="space-y-6">
      <section>
        <h3 className="section-title mb-2">{t('games.myRanking')}</h3>
        {ranked.length === 0 ? (
          <p className="rounded-card border border-dashed border-border px-4 py-6 text-center text-sm text-muted">{t('games.myRankingEmpty')}</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2">
                {ranked.map((g, i) => (
                  <RankRow
                    key={g.id}
                    game={g}
                    index={i}
                    last={i === ranked.length - 1}
                    onMove={(d) => onRank(arrayMove(ids, i, i + d))}
                    onRemove={() => onRank(ids.filter((x) => x !== g.id))}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </section>
      <section>
        <h3 className="section-title mb-2">{t('games.others')}</h3>
        {rest.length === 0 && <p className="text-sm text-muted">{t('games.allRanked')}</p>}
        <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
          {rest.map((g) => (
            <button key={g.id} type="button" onClick={() => onRank([...ids, g.id])} className="card flex min-w-0 items-center gap-3 p-2 text-left transition-colors hover:border-fg/25">
              <GamePhoto game={g} className="h-11 w-[58px] shrink-0 rounded-field" icon={18} />
              <span className="min-w-0 flex-1 break-words text-sm font-semibold">{g.name}</span>
              <Plus size={18} className="mr-1 shrink-0 text-brand" />
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

function RankRow({ game, index, last, onMove, onRemove }: {
  game: EventGame; index: number; last: boolean; onMove: (delta: number) => void; onRemove: () => void
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: game.id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`card relative flex items-center gap-2 p-2 ${isDragging ? 'shadow-float' : ''}`}
    >
      <button type="button" className="btn-icon w-8 cursor-grab touch-none active:cursor-grabbing" aria-label={t('games.drag', { name: game.name })} {...attributes} {...listeners}>
        <GripVertical size={16} />
      </button>
      <span className="tnum w-6 shrink-0 text-center font-display text-xl font-bold text-brand">{index + 1}</span>
      <GamePhoto game={game} className="h-11 w-[58px] shrink-0 rounded-field" icon={18} />
      <span className="min-w-0 flex-1 break-words text-sm font-semibold sm:text-base">{game.name}</span>
      <span className="flex shrink-0">
        <button type="button" className="btn-icon w-8 disabled:opacity-30" disabled={index === 0} onClick={() => onMove(-1)} aria-label={t('games.up', { name: game.name })}><ChevronUp size={18} /></button>
        <button type="button" className="btn-icon w-8 disabled:opacity-30" disabled={last} onClick={() => onMove(1)} aria-label={t('games.down', { name: game.name })}><ChevronDown size={18} /></button>
        <button type="button" className="btn-icon w-8" onClick={onRemove} aria-label={t('games.removeRank', { name: game.name })}><X size={16} /></button>
      </span>
    </li>
  )
}

// Results: the group's ordering, and what the organizers decide to take along.
function Results({ games, mode, isAdmin, userById, onPick }: {
  games: EventGame[]; mode: GameVoteMode; isAdmin: boolean; userById: Map<string, User>; onPick: (g: EventGame) => void
}) {
  const { t } = useTranslation()
  const rows = games
    .map((g) => {
      const votes = g.votes.filter((v) => v.mode === mode)
      return { game: g, votes, score: votes.reduce((sum, v) => sum + pointsOf(v), 0) }
    })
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
              <span className="tnum inline-flex shrink-0 items-center gap-1 font-display text-lg font-bold">
                {mode === 'like' ? <>{score} <Heart size={15} className="text-brand" fill="currentColor" /></> : t('games.points', { count: score })}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              {mode === 'level' ? (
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
              ) : (
                <Voters votes={[...votes].sort((a, b) => a.value - b.value)} userById={userById} size={20} />
              )}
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
