import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Upload } from 'lucide-react'
import { api } from '../../lib/api'
import { isCocktail } from '../../lib/types'
import type {
  Event, Game, ImportCommitResult, ImportPreview, PreviewItem, ProductList, Recipe, SiteConfig, TransferBundle, User,
} from '../../lib/types'

type Mode = 'export' | 'import'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  const units = ['Ko', 'Mo', 'Go']
  let n = bytes / 1024
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i += 1
  }
  return `${n.toFixed(1)} ${units[i]}`
}

// Shared by export/import panels: the admin-adjustable limit (Admin → Paramètres,
// MAX_IMPORT_SIZE_MB), fetched fresh so a live setting change is reflected without reload.
function useMaxImportSizeMB(): number | null {
  const [max, setMax] = useState<number | null>(null)
  useEffect(() => {
    api.get<SiteConfig>('/config').then((c) => setMax(c.maxImportSizeMB ?? null)).catch(() => setMax(null))
  }, [])
  return max
}

function toggle(set: Set<string>, id: string): Set<string> {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

function CheckList({ items, selected, onToggle, onSelectAll, label }: {
  items: { id: string; label: string }[]
  selected: Set<string>
  onToggle: (id: string) => void
  onSelectAll: (all: boolean) => void
  label: string
}) {
  const { t } = useTranslation()
  const allSelected = items.length > 0 && items.every((it) => selected.has(it.id))
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold">{label}</h3>
        <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
          <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={allSelected} onChange={(e) => onSelectAll(e.target.checked)} /> {t('admin.transferSelectAll')}
        </label>
      </div>
      <ul className="max-h-48 divide-y divide-border overflow-y-auto text-sm">
        {items.map((it) => (
          <li key={it.id}>
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-[rgb(var(--brand))]" checked={selected.has(it.id)} onChange={() => onToggle(it.id)} />
              <span className="truncate">{it.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ExportPanel() {
  const { t } = useTranslation()
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [productLists, setProductLists] = useState<ProductList[]>([])
  const [games, setGames] = useState<Game[]>([])
  const [selGameIds, setSelGameIds] = useState<Set<string>>(new Set())
  const [selRecipeIds, setSelRecipeIds] = useState<Set<string>>(new Set())
  const [selCocktailIds, setSelCocktailIds] = useState<Set<string>>(new Set())
  const [selEventIds, setSelEventIds] = useState<Set<string>>(new Set())
  const [selUserIds, setSelUserIds] = useState<Set<string>>(new Set())
  const [selProductListIds, setSelProductListIds] = useState<Set<string>>(new Set())
  const [exporting, setExporting] = useState(false)
  const [exportSize, setExportSize] = useState<number | null>(null)
  const [error, setError] = useState('')
  const maxMB = useMaxImportSizeMB()

  useEffect(() => {
    api.get<Recipe[]>('/recipes').then(setRecipes)
    api.get<Event[]>('/events').then(setEvents)
    api.get<User[]>('/users').then(setUsers)
    api.get<ProductList[]>('/product-lists').then(setProductLists)
    api.get<Game[]>('/games').then(setGames)
  }, [])

  const plainRecipes = recipes.filter((r) => !isCocktail(r))
  const cocktails = recipes.filter(isCocktail)

  async function doExport() {
    setExporting(true)
    setError('')
    setExportSize(null)
    try {
      const recipeIds = [...selRecipeIds, ...selCocktailIds]
      const bundle = await api.post<TransferBundle>('/export', {
        recipeIds, eventIds: [...selEventIds], userIds: [...selUserIds], productListIds: [...selProductListIds], gameIds: [...selGameIds],
      })
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
      setExportSize(blob.size)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `campmenu-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setError(err?.message ?? t('admin.transferFailed'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CheckList
          label={t('admin.transferRecipes')} items={plainRecipes.map((r) => ({ id: r.id, label: r.name }))}
          selected={selRecipeIds} onToggle={(id) => setSelRecipeIds((s) => toggle(s, id))}
          onSelectAll={(all) => setSelRecipeIds(all ? new Set(plainRecipes.map((r) => r.id)) : new Set())}
        />
        <CheckList
          label={t('admin.transferCocktails')} items={cocktails.map((r) => ({ id: r.id, label: r.name }))}
          selected={selCocktailIds} onToggle={(id) => setSelCocktailIds((s) => toggle(s, id))}
          onSelectAll={(all) => setSelCocktailIds(all ? new Set(cocktails.map((r) => r.id)) : new Set())}
        />
        <CheckList
          label={t('admin.transferEvents')} items={events.map((e) => ({ id: e.id, label: e.name }))}
          selected={selEventIds} onToggle={(id) => setSelEventIds((s) => toggle(s, id))}
          onSelectAll={(all) => setSelEventIds(all ? new Set(events.map((e) => e.id)) : new Set())}
        />
        <CheckList
          label={t('admin.transferUsers')} items={users.map((u) => ({ id: u.id, label: `${u.firstName} ${u.lastName} <${u.email}>` }))}
          selected={selUserIds} onToggle={(id) => setSelUserIds((s) => toggle(s, id))}
          onSelectAll={(all) => setSelUserIds(all ? new Set(users.map((u) => u.id)) : new Set())}
        />
        <CheckList
          label={t('admin.transferLists')} items={productLists.map((l) => ({ id: l.id, label: l.name }))}
          selected={selProductListIds} onToggle={(id) => setSelProductListIds((s) => toggle(s, id))}
          onSelectAll={(all) => setSelProductListIds(all ? new Set(productLists.map((l) => l.id)) : new Set())}
        />
        <CheckList
          label={t('nav.games')} items={games.map((g) => ({ id: g.id, label: g.name }))}
          selected={selGameIds} onToggle={(id) => setSelGameIds((s) => toggle(s, id))}
          onSelectAll={(all) => setSelGameIds(all ? new Set(games.map((g) => g.id)) : new Set())}
        />
      </div>
      <button className="btn-primary" onClick={doExport} disabled={exporting}>
        <Download size={15} /> {t('admin.transferDoExport')}
      </button>
      {error && <p className="field-error">{error}</p>}
      {exportSize !== null && (
        <p className="text-sm text-muted">
          {t('admin.transferExportSize', { size: formatBytes(exportSize) })}
          {maxMB != null && exportSize > maxMB * 1024 * 1024 && (
            <span className="ml-2 font-semibold text-danger">
              {t('admin.transferFileTooLarge', { size: formatBytes(exportSize), max: `${maxMB} Mo` })}
            </span>
          )}
        </p>
      )}
    </div>
  )
}

function PreviewList({ label, items, selected, onToggle, onSelectAllConflicts }: {
  label: string
  items: PreviewItem[]
  selected: Set<string>
  onToggle: (key: string) => void
  onSelectAllConflicts: () => void
}) {
  const { t } = useTranslation()
  if (items.length === 0) return null
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-display text-base font-semibold">{label}</h3>
        <button className="btn-quiet btn-sm" onClick={onSelectAllConflicts}>{t('admin.transferSelectAllConflicts')}</button>
      </div>
      <ul className="max-h-48 divide-y divide-border overflow-y-auto text-sm">
        {items.map((it) => (
          <li key={it.key}>
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-[rgb(var(--brand))]" checked={selected.has(it.key)} onChange={() => onToggle(it.key)} />
              <span className="min-w-0 truncate">{it.label}</span>
              {it.exists && <span className="chip shrink-0 text-accent">{t('admin.transferExisting')}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ImportPanel() {
  const { t } = useTranslation()
  const [bundle, setBundle] = useState<TransferBundle | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [selRecipeKeys, setSelRecipeKeys] = useState<Set<string>>(new Set())
  const [selEventKeys, setSelEventKeys] = useState<Set<string>>(new Set())
  const [selUserKeys, setSelUserKeys] = useState<Set<string>>(new Set())
  const [selProductListKeys, setSelProductListKeys] = useState<Set<string>>(new Set())
  const [selGameKeys, setSelGameKeys] = useState<Set<string>>(new Set())
  const [committing, setCommitting] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ImportCommitResult | null>(null)
  const [fileSize, setFileSize] = useState<number | null>(null)
  const maxMB = useMaxImportSizeMB()

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setResult(null)
    setPreview(null)
    setFileSize(file.size)
    if (maxMB != null && file.size > maxMB * 1024 * 1024) {
      setError(t('admin.transferFileTooLarge', { size: formatBytes(file.size), max: `${maxMB} Mo` }))
      return
    }
    setPreviewing(true)
    try {
      const parsed = JSON.parse(await file.text()) as TransferBundle
      setBundle(parsed)
      const p = await api.post<ImportPreview>('/import/preview', parsed)
      setPreview({ recipes: p.recipes ?? [], events: p.events ?? [], users: p.users ?? [], productLists: p.productLists ?? [], games: p.games ?? [] })
      setSelRecipeKeys(new Set((p.recipes ?? []).filter((i) => !i.exists).map((i) => i.key)))
      setSelEventKeys(new Set((p.events ?? []).filter((i) => !i.exists).map((i) => i.key)))
      setSelUserKeys(new Set((p.users ?? []).filter((i) => !i.exists).map((i) => i.key)))
      setSelProductListKeys(new Set((p.productLists ?? []).filter((i) => !i.exists).map((i) => i.key)))
      setSelGameKeys(new Set((p.games ?? []).filter((i) => !i.exists).map((i) => i.key)))
    } catch (err: any) {
      setBundle(null)
      setError(err?.message ?? t('admin.transferFailed'))
    } finally {
      setPreviewing(false)
    }
  }

  async function doCommit() {
    if (!bundle) return
    setCommitting(true)
    setError('')
    try {
      const res = await api.post<ImportCommitResult>('/import/commit', {
        bundle,
        selections: {
          recipes: [...selRecipeKeys], events: [...selEventKeys], users: [...selUserKeys],
          productLists: [...selProductListKeys], games: [...selGameKeys],
        },
      })
      setResult(res)
    } catch (err: any) {
      setError(err?.message ?? t('admin.transferFailed'))
    } finally {
      setCommitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <label className="btn-ghost inline-flex w-fit cursor-pointer items-center gap-2">
        <Upload size={15} /> {previewing ? t('admin.transferAnalyzing') : t('admin.transferChooseFile')}
        <input type="file" accept="application/json" className="hidden" onChange={handleFile} disabled={previewing} />
      </label>

      {fileSize !== null && maxMB != null && !error && (
        <p className="text-sm text-muted">{t('admin.transferFileSize', { size: formatBytes(fileSize), max: `${maxMB} Mo` })}</p>
      )}
      {error && <p className="field-error">{error}</p>}

      {preview && (
        <div className="grid gap-4 sm:grid-cols-2">
          <PreviewList
            label={t('admin.transferRecipes')} items={preview.recipes.filter((i) => !isCocktail(bundle?.recipes?.find((r) => r.name === i.key) ?? {}))}
            selected={selRecipeKeys} onToggle={(k) => setSelRecipeKeys((s) => toggle(s, k))}
            onSelectAllConflicts={() => setSelRecipeKeys((s) => new Set([...s, ...preview.recipes.filter((i) => i.exists).map((i) => i.key)]))}
          />
          <PreviewList
            label={t('admin.transferCocktails')} items={preview.recipes.filter((i) => isCocktail(bundle?.recipes?.find((r) => r.name === i.key) ?? {}))}
            selected={selRecipeKeys} onToggle={(k) => setSelRecipeKeys((s) => toggle(s, k))}
            onSelectAllConflicts={() => setSelRecipeKeys((s) => new Set([...s, ...preview.recipes.filter((i) => i.exists).map((i) => i.key)]))}
          />
          <PreviewList
            label={t('admin.transferEvents')} items={preview.events}
            selected={selEventKeys} onToggle={(k) => setSelEventKeys((s) => toggle(s, k))}
            onSelectAllConflicts={() => setSelEventKeys((s) => new Set([...s, ...preview.events.filter((i) => i.exists).map((i) => i.key)]))}
          />
          <PreviewList
            label={t('admin.transferUsers')} items={preview.users}
            selected={selUserKeys} onToggle={(k) => setSelUserKeys((s) => toggle(s, k))}
            onSelectAllConflicts={() => setSelUserKeys((s) => new Set([...s, ...preview.users.filter((i) => i.exists).map((i) => i.key)]))}
          />
          <PreviewList
            label={t('admin.transferLists')} items={preview.productLists}
            selected={selProductListKeys} onToggle={(k) => setSelProductListKeys((s) => toggle(s, k))}
            onSelectAllConflicts={() => setSelProductListKeys((s) => new Set([...s, ...preview.productLists.filter((i) => i.exists).map((i) => i.key)]))}
          />
          <PreviewList
            label={t('nav.games')} items={preview.games}
            selected={selGameKeys} onToggle={(k) => setSelGameKeys((s) => toggle(s, k))}
            onSelectAllConflicts={() => setSelGameKeys((s) => new Set([...s, ...preview.games.filter((i) => i.exists).map((i) => i.key)]))}
          />
        </div>
      )}

      {preview && (
        <button className="btn-primary" onClick={doCommit} disabled={committing}>
          <Upload size={15} /> {committing ? t('admin.transferImporting') : t('admin.transferDoImport')}
        </button>
      )}

      {result && (
        <div className="card p-4 text-sm">
          <p className="font-semibold text-success">
            {t('admin.transferResult', {
              users: result.importedUsers, recipes: result.importedRecipes, events: result.importedEvents,
              lists: result.importedProductLists, games: result.importedGames,
            })}
          </p>
          {result.skipped.length > 0 && (
            <div className="mt-2">
              <p className="text-accent">{t('admin.transferSkipped')}</p>
              <ul className="list-inside list-disc text-muted">
                {result.skipped.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function TransferSection() {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>('export')
  const modes: { id: Mode; label: string }[] = [
    { id: 'export', label: t('admin.transferExport') },
    { id: 'import', label: t('admin.transferImport') },
  ]

  return (
    <section className="space-y-4">
      <div role="radiogroup" aria-label={t('adminx.modeSwitch')} className="inline-flex rounded-field bg-sunken p-1">
        {modes.map((m) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`min-h-[38px] rounded-[8px] px-5 text-sm font-semibold transition-colors ${mode === m.id ? 'bg-card text-fg shadow-sm' : 'text-muted hover:text-fg'}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">{mode === 'export' ? t('adminx.exportHint') : t('adminx.importHint')}</p>
      {mode === 'export' ? <ExportPanel /> : <ImportPanel />}
    </section>
  )
}
