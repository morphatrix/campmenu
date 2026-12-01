import { lazy, ReactNode, Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BedDouble, Bath, Ban, ChevronLeft, ChevronRight, Images, Map as MapIcon, MapPin, Mountain, ExternalLink, Loader2, Pencil, Plus, Sparkles, Star, ThumbsDown, ThumbsUp, Trash2, Trophy, Phone, Vote, X, Building2 } from 'lucide-react'
import { api, resolveAsset } from '../../lib/api'
import { useLive } from '../../context/LiveContext'
import { useAuth } from '../../context/AuthContext'
import { displayName } from '../../lib/types'
import Modal from '../Modal'
import Avatar from '../Avatar'
import ImageUpload from '../ImageUpload'
import Field from '../ui/Field'
import Menu, { MenuItem } from '../ui/Menu'
import EmptyState from '../ui/EmptyState'
import { useDialog, useToast } from '../ui/Feedback'
const LocationMap = lazy(() => import('../LocationMap'))
import LocationPointPicker, { LocationPoint } from './LocationPointPicker'
import type { Event, Location, LocationsResponse, SiteConfig, User } from '../../lib/types'

interface ImportLocationDraft {
  title?: string; address?: string; websiteUrl?: string; mapsUrl?: string
  beds?: number; singleBeds?: number; doubleBeds?: number; toilets?: number
  price?: number; phone?: string; description?: string; amenities?: string[]; images?: string[]
}

const AMENITIES = [
  'Machine à laver', 'Lave-vaisselle', 'Barbecue', 'Voiture de prêt', 'Wifi',
  'Cheminée', 'Jacuzzi', 'Parking', 'Animaux acceptés', 'Télévision', 'Terrasse', 'Vue montagne',
]

function mapsHref(loc: Location): string {
  if (loc.mapsUrl) return loc.mapsUrl
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address || loc.title)}`
}

export default function LocationsTab({ event, isAdmin, effectiveParticipants }: { event: Event; isAdmin: boolean; effectiveParticipants: number }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [data, setData] = useState<LocationsResponse | null>(null)
  const [editing, setEditing] = useState<Location | null>(null)
  const [creating, setCreating] = useState(false)
  const [gallery, setGallery] = useState<Location | null>(null)
  const [mapOf, setMapOf] = useState<Location | null>(null)

  async function load() {
    setData(await api.get<LocationsResponse>(`/events/${event.id}/locations`))
  }
  useEffect(() => { load() }, [event.id])
  useLive(load)

  // Resolve voter ids to participant users (for avatars, like the participants list).
  const userById = useMemo(() => {
    const m = new Map<string, User>()
    ;(event.participants ?? []).forEach((p) => { if (p.user) m.set(p.userId, p.user) })
    return m
  }, [event.participants])

  if (!data) return <p className="text-muted">{t('common.loading')}</p>

  const weights = data.voteWeights
  const locations = [...data.locations].sort((a, b) => Number(b.isWinner) - Number(a.isWinner) || b.score - a.score)

  function rankOf(locId: string): number | null {
    const entry = Object.entries(data!.myVotes).find(([, id]) => id === locId)
    return entry ? +entry[0] : null
  }

  async function applyVote(locId: string, rank: number | null) {
    const mv: Record<string, string> = { ...data!.myVotes }
    for (const k of Object.keys(mv)) if (mv[k] === locId) delete mv[k]
    if (rank) mv[String(rank)] = locId
    setData({ ...data!, myVotes: mv })
    const votes = Object.entries(mv).map(([r, id]) => ({ rank: +r, locationId: id }))
    await api.put(`/events/${event.id}/votes`, { votes })
    load()
  }

  async function promote(loc: Location) {
    await api.post(`/locations/${loc.id}/promote`)
    load()
  }
  async function remove(loc: Location) {
    const ok = await confirm({
      title: t('locations.deleteTitle'),
      message: t('locations.deleteMessage', { name: loc.title }),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/locations/${loc.id}`)
    toast(t('locations.deleted'))
    load()
  }

  function voteLabel(rank: number | null): string {
    if (rank === -1) return t('locations.myVoteAvoid')
    if (rank && weights[rank - 1] != null) return t('locations.points', { count: weights[rank - 1] })
    return t('locations.myVoteNone')
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-muted">{t('locations.scoreRule', { weights: weights.join(' / ') })}</p>
        <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> {t('locations.add')}</button>
      </div>

      {locations.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Building2}
            title={t('locations.emptyTitle')}
            action={<button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> {t('locations.add')}</button>}
          >
            {t('locations.emptyHint')}
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {locations.map((loc, idx) => {
            const canManage = isAdmin || loc.createdBy === user?.id
            const myRank = rankOf(loc.id)
            const hasPhoto = (loc.images?.length ?? 0) > 0
            const hasPros = (loc.pros?.length ?? 0) > 0
            const hasCons = (loc.cons?.length ?? 0) > 0
            const menuItems: MenuItem[] = []
            if (canManage) {
              menuItems.push({ label: t('common.edit'), icon: Pencil, onSelect: () => setEditing(loc) })
            }
            if (isAdmin) {
              menuItems.push({ label: loc.isWinner ? t('locations.unpromote') : t('locations.promote'), icon: Trophy, onSelect: () => promote(loc) })
            }
            if (canManage) {
              menuItems.push({ label: t('common.delete'), icon: Trash2, danger: true, onSelect: () => remove(loc) })
            }
            return (
              <article key={loc.id} className={`card flex min-w-0 flex-col overflow-hidden ${loc.isWinner ? 'border-success ring-2 ring-success' : ''}`}>
                {hasPhoto && (
                  <button type="button" onClick={() => setGallery(loc)} className="relative block w-full" aria-label={t('locations.gallery')}>
                    <img src={resolveAsset(loc.images[0])} alt="" className="aspect-[16/10] w-full object-cover" />
                    <span className="tnum absolute left-3 top-3 inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-card px-2 text-sm font-bold text-fg">
                      {loc.number}
                    </span>
                    <span className="tnum absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-fg">
                      <Images size={13} /> {loc.images.length}
                    </span>
                  </button>
                )}

                <div className="flex flex-1 flex-col gap-4 p-4">
                  {/* Title + vote standing + menu */}
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      {loc.isWinner && (
                        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                          <Trophy size={13} /> {t('locations.chosen')}
                        </span>
                      )}
                      <h3 className="break-words text-lg font-semibold leading-snug">
                        {!hasPhoto && <span className="tnum text-muted">{loc.number} - </span>}{loc.title}
                      </h3>
                      {loc.address && (
                        <a href={mapsHref(loc)} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 text-sm text-brand hover:underline">
                          <MapPin size={14} className="shrink-0" /> <span className="truncate">{loc.address}</span> <ExternalLink size={11} className="shrink-0" />
                        </a>
                      )}
                    </div>
                    <div className="flex shrink-0 items-start gap-1">
                      <div className="text-right">
                        <p className="tnum font-display text-2xl font-bold leading-none">{loc.score}</p>
                        <p className="mt-0.5 text-xs text-muted">{t('locations.ptsLabel')}</p>
                        <p className="tnum text-xs text-muted">{t('locations.rankPos', { pos: idx + 1, total: locations.length })}</p>
                      </div>
                      {menuItems.length > 0 && <Menu items={menuItems} label={t('locations.actions')} className="-mr-2 -mt-1" />}
                    </div>
                  </div>

                  {/* Key facts */}
                  {(loc.price > 0 || loc.beds > 0 || loc.toilets > 0 || loc.altitude != null || loc.phone) && (
                    <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
                      {loc.price > 0 && (
                        <div>
                          <p className="tnum font-display text-xl font-bold leading-tight">{loc.price} €</p>
                          {effectiveParticipants > 0 && (
                            <p className="tnum text-xs text-muted">
                              {t('locations.perPersonFull', { amount: Math.round((loc.price / effectiveParticipants) * 100) / 100 })}
                            </p>
                          )}
                        </div>
                      )}
                      <div className="tnum flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                        {loc.beds > 0 && <span className="inline-flex items-center gap-1.5" title={t('locations.beds')}><BedDouble size={15} /> {loc.beds}</span>}
                        {loc.toilets > 0 && <span className="inline-flex items-center gap-1.5" title={t('locations.bathrooms')}><Bath size={15} /> {loc.toilets}</span>}
                        {loc.altitude != null && <span className="inline-flex items-center gap-1.5" title={t('locations.altitude')}><Mountain size={15} /> {loc.altitude} m</span>}
                        {loc.phone && <a href={`tel:${loc.phone}`} className="inline-flex items-center gap-1.5 hover:text-fg"><Phone size={15} /> {loc.phone}</a>}
                      </div>
                      {(loc.singleBeds > 0 || loc.doubleBeds > 0) && (
                        <p className="tnum w-full text-xs text-muted">{t('locations.singleDouble', { single: loc.singleBeds, double: loc.doubleBeds })}</p>
                      )}
                    </div>
                  )}

                  {(loc.amenities?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {loc.amenities.map((a) => <span key={a} className="chip">{a}</span>)}
                    </div>
                  )}

                  {(hasPros || hasCons) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {hasPros && (
                        <ul className="space-y-1.5">
                          {loc.pros.map((p, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm">
                              <ThumbsUp size={14} className="mt-0.5 shrink-0 text-success" /> <span className="min-w-0 break-words">{p}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {hasCons && (
                        <ul className="space-y-1.5">
                          {loc.cons.map((c, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm">
                              <ThumbsDown size={14} className="mt-0.5 shrink-0 text-danger" /> <span className="min-w-0 break-words">{c}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {loc.description && <p className="line-clamp-5 whitespace-pre-wrap text-sm" title={loc.description}>{loc.description}</p>}
                  {loc.usefulInfo && <p className="text-sm text-muted">{loc.usefulInfo}</p>}
                  {loc.observation && (
                    <p className="rounded-field bg-sunken px-3 py-2 text-sm">
                      <span className="font-semibold text-muted">{t('locations.observation')} : </span>{loc.observation}
                    </p>
                  )}

                  {(loc.websiteUrl || (loc.latitude != null && loc.longitude != null)) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {loc.websiteUrl && (
                        <a href={loc.websiteUrl} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">
                          <ExternalLink size={13} /> {t('locations.website')}
                        </a>
                      )}
                      {loc.latitude != null && loc.longitude != null && (
                        <button className="btn-ghost btn-sm" onClick={() => setMapOf(loc)} title={t('locations.viewOnMap')}>
                          <MapIcon size={13} /> {t('locations.map')}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Vote block */}
                  <div className={`mt-auto rounded-card border p-3 ${myRank ? 'border-brand/40 bg-brand/5' : 'border-border bg-sunken'}`}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
                        <Vote size={15} className="text-brand" /> {t('locations.myVoteIs', { value: voteLabel(myRank) })}
                      </p>
                      {loc.voters && loc.voters.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="tnum mr-0.5 text-xs text-muted">{loc.voters.length}</span>
                          {[...loc.voters].sort((a, b) => a.rank - b.rank).map((v) => (
                            <span key={v.userId} title={t('locations.voterTitle', { name: displayName(userById.get(v.userId)) || '?', rank: v.rank })}>
                              <Avatar user={userById.get(v.userId)} size={24} />
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('locations.myVoteLabel')}>
                      <VoteBtn active={!myRank} onClick={() => applyVote(loc.id, null)}>{t('locations.noVote')}</VoteBtn>
                      {weights.map((wgt, i) => (
                        <VoteBtn key={i} active={myRank === i + 1} onClick={() => applyVote(loc.id, i + 1)}>
                          <span className="tnum">{t('locations.points', { count: wgt })}</span>
                        </VoteBtn>
                      ))}
                      <VoteBtn active={myRank === -1} danger onClick={() => applyVote(loc.id, -1)}>
                        <Ban size={13} /> {t('locations.avoidShort')}
                      </VoteBtn>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {(creating || editing) && (
        <LocationForm
          eventId={event.id}
          initial={editing}
          showVenueInfo={isAdmin}
          participants={effectiveParticipants}
          onClose={() => { setCreating(false); setEditing(null) }}
          onSaved={() => { setCreating(false); setEditing(null); load() }}
        />
      )}

      {gallery && <GalleryModal images={gallery.images} title={gallery.title} onClose={() => setGallery(null)} />}
      {mapOf && mapOf.latitude != null && mapOf.longitude != null && (
        <Modal title={`${mapOf.number} - ${mapOf.title}`} onClose={() => setMapOf(null)} wider>
          <Suspense fallback={<div className="grid h-[460px] w-full place-items-center rounded-card border border-border text-muted"><Loader2 size={20} className="animate-spin" /></div>}>
            <LocationMap value={{ lat: mapOf.latitude, lon: mapOf.longitude }} height={460} />
          </Suspense>
          <p className="tnum mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5"><MapPin size={14} className="text-brand" />{mapOf.latitude.toFixed(5)}, {mapOf.longitude.toFixed(5)}</span>
            {mapOf.altitude != null && <span className="inline-flex items-center gap-1.5"><Mountain size={14} className="text-brand" />{mapOf.altitude} m</span>}
            <a className="inline-flex items-center gap-1.5 text-brand hover:underline"
               href={`https://www.google.com/maps/search/?api=1&query=${mapOf.latitude},${mapOf.longitude}`} target="_blank" rel="noreferrer">
              <ExternalLink size={13} /> Google Maps
            </a>
          </p>
        </Modal>
      )}
    </div>
  )
}

function VoteBtn({ active, danger, onClick, children }: { active: boolean; danger?: boolean; onClick: () => void; children: ReactNode }) {
  const on = danger ? 'border-danger bg-danger text-white' : 'border-brand bg-brand text-brand-fg'
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-field border px-3 text-sm font-semibold transition-colors ${active ? on : 'border-border bg-card text-fg hover:border-fg/25 hover:bg-sunken'}`}
    >
      {children}
    </button>
  )
}

// GalleryModal shows a location's photos by URL (no download, just <img> links),
// with a large view, prev/next and a thumbnail strip.
function GalleryModal({ images, title, onClose }: { images: string[]; title: string; onClose: () => void }) {
  const [i, setI] = useState(0)
  const n = images.length
  const go = (d: number) => setI((c) => (c + d + n) % n)
  return (
    <Modal title={title} onClose={onClose} wider>
      <div className="space-y-3">
        <div className="relative">
          <img src={resolveAsset(images[i])} alt="" className="max-h-[70vh] w-full rounded-card bg-sunken object-contain" />
          {n > 1 && (
            <>
              <button onClick={() => go(-1)} className="absolute left-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-card text-fg shadow-float hover:bg-sunken" aria-label="prev"><ChevronLeft size={18} /></button>
              <button onClick={() => go(1)} className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-card text-fg shadow-float hover:bg-sunken" aria-label="next"><ChevronRight size={18} /></button>
              <span className="tnum absolute bottom-2 right-2 rounded-full bg-card px-2.5 py-0.5 text-xs font-semibold text-fg">{i + 1} / {n}</span>
            </>
          )}
        </div>
        {n > 1 && (
          <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1">
            {images.map((img, idx) => (
              <button key={idx} onClick={() => setI(idx)} className={`shrink-0 overflow-hidden rounded-field border-2 ${idx === i ? 'border-brand' : 'border-transparent'}`}>
                <img src={resolveAsset(img)} alt="" className="h-16 w-24 object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="border-b border-border pb-1.5 font-display text-base font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function LocationForm({
  eventId, initial, showVenueInfo, participants, onClose, onSaved,
}: {
  eventId: string; initial: Location | null; showVenueInfo: boolean; participants: number; onClose: () => void; onSaved: () => void
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [f, setF] = useState(() => ({
    title: initial?.title ?? '',
    address: initial?.address ?? '',
    websiteUrl: initial?.websiteUrl ?? '',
    mapsUrl: initial?.mapsUrl ?? '',
    beds: initial?.beds ?? 0,
    singleBeds: initial?.singleBeds ?? 0,
    doubleBeds: initial?.doubleBeds ?? 0,
    toilets: initial?.toilets ?? 0,
    price: initial?.price ?? 0,
    phone: initial?.phone ?? '',
    usefulInfo: initial?.usefulInfo ?? '',
    description: initial?.description ?? '',
    observation: initial?.observation ?? '',
  }))
  const [amenities, setAmenities] = useState<string[]>(initial?.amenities ?? [])
  const [point, setPoint] = useState<LocationPoint | null>(
    initial?.latitude != null && initial?.longitude != null
      ? { lat: initial.latitude, lon: initial.longitude, alt: initial.altitude ?? null }
      : null,
  )
  const [pros, setPros] = useState<string[]>(initial?.pros ?? [])
  const [cons, setCons] = useState<string[]>(initial?.cons ?? [])
  const [newPro, setNewPro] = useState('')
  const [newCon, setNewCon] = useState('')
  const [images, setImages] = useState<string[]>(initial?.images?.length ? initial.images : [''])
  const [customAmenity, setCustomAmenity] = useState('')
  const [titleError, setTitleError] = useState(false)

  // AI import from a URL (only on creation, when an AI provider is configured).
  const [aiEnabled, setAiEnabled] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [importError, setImportError] = useState('')

  useEffect(() => {
    if (!initial) api.get<SiteConfig>('/config').then((c) => setAiEnabled(!!c.aiEnabled)).catch(() => {})
  }, [initial])

  async function importFromUrl() {
    if (!importUrl.trim()) return
    setImporting(true)
    setImportError('')
    setProgress(8)
    const timer = setInterval(() => setProgress((p) => (p < 95 ? p + Math.max(0.4, (95 - p) * 0.04) : p)), 900)
    try {
      const res = await api.post<{ ok: boolean; draft?: ImportLocationDraft; error?: string }>('/locations/import', { url: importUrl.trim() })
      if (res.ok && res.draft) {
        const d = res.draft
        setF((prev) => ({
          ...prev,
          title: d.title || prev.title,
          address: d.address || prev.address,
          websiteUrl: d.websiteUrl || prev.websiteUrl,
          mapsUrl: d.mapsUrl || prev.mapsUrl,
          beds: d.beds || prev.beds,
          singleBeds: d.singleBeds || prev.singleBeds,
          doubleBeds: d.doubleBeds || prev.doubleBeds,
          toilets: d.toilets || prev.toilets,
          price: d.price || prev.price,
          phone: d.phone || prev.phone,
          description: d.description || prev.description,
        }))
        if (d.amenities?.length) setAmenities(d.amenities)
        if (d.images?.length) setImages(d.images)
      } else {
        setImportError(res.error ?? t('recipes.importFailed'))
      }
    } catch (e: any) {
      setImportError(e?.message ?? t('recipes.importFailed'))
    } finally {
      clearInterval(timer)
      setProgress(100)
      setTimeout(() => setImporting(false), 500)
    }
  }

  function set<K extends keyof typeof f>(k: K, v: (typeof f)[K]) { setF((s) => ({ ...s, [k]: v })) }
  function toggleAmenity(a: string) {
    setAmenities((s) => (s.includes(a) ? s.filter((x) => x !== a) : [...s, a]))
  }
  function setImage(i: number, url: string) { setImages((s) => s.map((u, idx) => (idx === i ? url : u))) }
  // The thumbnail shown on the location card is always images[0] — promote
  // whichever image the user picks to the front instead of adding a
  // separate "cover" field.
  function setCover(i: number) {
    setImages((s) => {
      if (i === 0) return s
      const copy = [...s]
      const [chosen] = copy.splice(i, 1)
      copy.unshift(chosen)
      return copy
    })
  }

  async function save() {
    if (!f.title.trim()) { setTitleError(true); return }
    const body = {
      ...f, amenities, pros, cons, images: images.filter((u) => u.trim()),
      latitude: point?.lat ?? null, longitude: point?.lon ?? null, altitude: point?.alt ?? null,
    }
    if (initial) await api.patch(`/locations/${initial.id}`, body)
    else await api.post(`/events/${eventId}/locations`, body)
    toast(initial ? t('locations.saved') : t('locations.created'))
    onSaved()
  }

  const num = (k: 'beds' | 'singleBeds' | 'doubleBeds' | 'toilets', label: string) => (
    <Field label={label}>
      <input className="input tnum" type="number" inputMode="numeric" min={0} value={f[k] || ''} onChange={(e) => set(k, +e.target.value)} />
    </Field>
  )

  const addPro = () => { if (newPro.trim()) { setPros((s) => [...s, newPro.trim()]); setNewPro('') } }
  const addCon = () => { if (newCon.trim()) { setCons((s) => [...s, newCon.trim()]); setNewCon('') } }

  return (
    <Modal
      title={initial ? t('locations.edit') : t('locations.add')}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn-primary" onClick={save}>{initial ? t('locations.saveAction') : t('locations.addAction')}</button>
        </>
      }
    >
      <div className="space-y-7">
        {aiEnabled && !initial && (
          <div className="rounded-card border border-dashed border-border bg-sunken p-3">
            <Field label={<span className="inline-flex items-center gap-1.5"><Sparkles size={14} className="text-brand" /> {t('recipes.importTitle')}</span>} hint={t('locations.importHint')}>
              <div className="flex gap-2">
                <input className="input" type="url" placeholder="https://…" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} disabled={importing} />
                <button type="button" className="btn-ghost" onClick={importFromUrl} disabled={importing || !importUrl.trim()}>
                  {importing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {t('recipes.import')}
                </button>
              </div>
            </Field>
            {importing && (
              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                  <div className="h-2 rounded-full bg-brand transition-all duration-500" style={{ width: `${Math.round(progress)}%` }} />
                </div>
                <p className="tnum mt-1 text-xs text-muted">{t('recipes.importing')} {Math.round(progress)}%</p>
              </div>
            )}
            {importError && <p className="field-error">{importError}</p>}
          </div>
        )}

        <FormSection title={t('locations.sectionBasics')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('locations.intitule')} error={titleError && !f.title.trim() ? t('locations.titleRequired') : undefined}>
              <input className="input" value={f.title} onChange={(e) => { set('title', e.target.value); setTitleError(false) }} required />
            </Field>
            <Field label={t('locations.address')}>
              <input className="input" value={f.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
          </div>
          <LocationPointPicker value={point} onChange={setPoint} />
        </FormSection>

        <FormSection title={t('locations.sectionCapacity')}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {num('beds', t('locations.beds'))}
            {num('singleBeds', t('locations.singleBeds'))}
            {num('doubleBeds', t('locations.doubleBeds'))}
            {num('toilets', t('locations.toilets'))}
          </div>
          <Field
            label={t('locations.price')}
            hint={f.price > 0 && participants > 0 ? t('locations.pricePerPerson', { amount: Math.round((f.price / participants) * 100) / 100, count: participants }) : undefined}
            className="sm:w-1/2"
          >
            <input className="input tnum" type="number" inputMode="decimal" min={0} step="0.01" value={f.price || ''} onChange={(e) => set('price', +e.target.value)} />
          </Field>
        </FormSection>

        <FormSection title={t('locations.sectionLinks')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('locations.website')}>
              <input className="input" value={f.websiteUrl} onChange={(e) => set('websiteUrl', e.target.value)} placeholder="https://…" />
            </Field>
            <Field label={t('locations.mapsUrl')}>
              <input className="input" value={f.mapsUrl} onChange={(e) => set('mapsUrl', e.target.value)} placeholder="https://maps…" />
            </Field>
          </div>
        </FormSection>

        <FormSection title={t('locations.sectionPlus')}>
          <div className="flex flex-wrap gap-2">
            {[...AMENITIES, ...amenities.filter((a) => !AMENITIES.includes(a))].map((a) => (
              <label key={a} className={`chip min-h-[36px] cursor-pointer px-3 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-brand ${amenities.includes(a) ? 'bg-brand text-brand-fg' : ''}`}>
                <input type="checkbox" className="sr-only" checked={amenities.includes(a)} onChange={() => toggleAmenity(a)} />
                {a}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              className="input min-w-0 sm:w-56" placeholder={t('locations.addCustomAmenity')} value={customAmenity}
              onChange={(e) => setCustomAmenity(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && customAmenity.trim()) { e.preventDefault(); toggleAmenity(customAmenity.trim()); setCustomAmenity('') } }}
            />
            <button type="button" className="btn-ghost" aria-label={t('locations.addItem')} onClick={() => { if (customAmenity.trim()) { toggleAmenity(customAmenity.trim()); setCustomAmenity('') } }}>
              <Plus size={15} />
            </button>
          </div>
        </FormSection>

        <FormSection title={t('locations.sectionProsCons')}>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="label flex items-center gap-1.5"><ThumbsUp size={14} className="text-success" /> {t('locations.pros')}</p>
              {pros.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {pros.map((p, i) => (
                    <span key={i} className="chip">
                      {p}
                      <button type="button" className="-mr-1 ml-0.5 grid h-6 w-6 place-items-center rounded-full text-muted hover:text-danger" aria-label={t('locations.removeItem')} onClick={() => setPros((s) => s.filter((_, idx) => idx !== i))}><X size={12} /></button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  className="input min-w-0" placeholder={t('locations.addPro')} value={newPro} aria-label={t('locations.addPro')}
                  onChange={(e) => setNewPro(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPro() } }}
                />
                <button type="button" className="btn-ghost" aria-label={t('locations.addPro')} onClick={addPro}><Plus size={15} /></button>
              </div>
            </div>
            <div>
              <p className="label flex items-center gap-1.5"><ThumbsDown size={14} className="text-danger" /> {t('locations.cons')}</p>
              {cons.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {cons.map((c, i) => (
                    <span key={i} className="chip">
                      {c}
                      <button type="button" className="-mr-1 ml-0.5 grid h-6 w-6 place-items-center rounded-full text-muted hover:text-danger" aria-label={t('locations.removeItem')} onClick={() => setCons((s) => s.filter((_, idx) => idx !== i))}><X size={12} /></button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  className="input min-w-0" placeholder={t('locations.addCon')} value={newCon} aria-label={t('locations.addCon')}
                  onChange={(e) => setNewCon(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCon() } }}
                />
                <button type="button" className="btn-ghost" aria-label={t('locations.addCon')} onClick={addCon}><Plus size={15} /></button>
              </div>
            </div>
          </div>
        </FormSection>

        <FormSection title={t('locations.sectionPhotos')}>
          <div>
            <p className="label">{t('locations.images')}</p>
            <div className="space-y-2">
              {images.map((img, i) => (
                <div key={i} className="flex items-start gap-1">
                  <div className="min-w-0 flex-1"><ImageUpload value={img} onChange={(u) => setImage(i, u)} /></div>
                  {img.trim() && (
                    <button
                      type="button"
                      className={`btn-icon ${i === 0 ? 'text-accent' : ''}`}
                      disabled={i === 0}
                      title={i === 0 ? t('locations.isCover') : t('locations.setCover')}
                      aria-label={i === 0 ? t('locations.isCover') : t('locations.setCover')}
                      onClick={() => setCover(i)}
                    >
                      <Star size={16} fill={i === 0 ? 'currentColor' : 'none'} />
                    </button>
                  )}
                  <button type="button" className="btn-icon" aria-label={t('locations.removeImage')} title={t('locations.removeImage')} onClick={() => setImages((s) => (s.length > 1 ? s.filter((_, idx) => idx !== i) : ['']))}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
            {images.filter((u) => u.trim()).length > 1 && <p className="hint">{t('locations.coverHint')}</p>}
            <button type="button" className="btn-ghost mt-2" onClick={() => setImages((s) => [...s, ''])}><Plus size={15} /> {t('locations.addImage')}</button>
          </div>
        </FormSection>

        <FormSection title={t('locations.sectionNotes')}>
          <Field label={t('locations.description')}>
            <textarea className="input min-h-24" value={f.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <Field label={t('locations.observation')}>
            <textarea className="input min-h-16" value={f.observation} onChange={(e) => set('observation', e.target.value)} placeholder={t('locations.observationPlaceholder')} />
          </Field>
        </FormSection>

        {showVenueInfo && (
          <FormSection title={t('locations.venueInfo')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('locations.phone')}>
                <input className="input" type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
              </Field>
              <Field label={t('locations.usefulInfo')}>
                <input className="input" value={f.usefulInfo} onChange={(e) => set('usefulInfo', e.target.value)} />
              </Field>
            </div>
          </FormSection>
        )}
      </div>
    </Modal>
  )
}
