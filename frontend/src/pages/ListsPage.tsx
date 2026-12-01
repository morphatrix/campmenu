import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ListChecks, ListPlus, Pencil, Plus, Trash2, X, PackagePlus } from 'lucide-react'
import { api } from '../lib/api'
import { useLive } from '../context/LiveContext'
import type { ProductList } from '../lib/types'
import Menu from '../components/ui/Menu'
import EmptyState from '../components/ui/EmptyState'
import { useDialog, useToast } from '../components/ui/Feedback'

export default function ListsPage() {
  const { t } = useTranslation()
  const { confirm, prompt } = useDialog()
  const { toast } = useToast()
  const [lists, setLists] = useState<ProductList[]>([])
  const [loaded, setLoaded] = useState(false)
  const [selectedId, setSelectedId] = useState<string>('')

  async function load(preferred?: string) {
    const data = await api.get<ProductList[]>('/product-lists')
    setLists(data)
    setLoaded(true)
    setSelectedId((cur) => {
      const ids = new Set(data.map((l) => l.id))
      if (preferred && ids.has(preferred)) return preferred
      if (cur && ids.has(cur)) return cur
      return data[0]?.id ?? ''
    })
  }
  useEffect(() => { load() }, [])
  useLive(load)

  const selected = lists.find((l) => l.id === selectedId)

  async function createList() {
    const name = await prompt({
      title: t('lists.newListTitle'),
      label: t('lists.newListLabel'),
      placeholder: t('lists.newListPlaceholder'),
      confirmLabel: t('lists.createList'),
    })
    if (!name) return
    const list = await api.post<ProductList>('/product-lists', { name })
    toast(t('lists.created'))
    await load(list.id)
  }
  async function renameList(l: ProductList) {
    const name = await prompt({ title: t('lists.rename'), label: t('lists.newListLabel'), initial: l.name })
    if (!name || name === l.name) return
    await api.patch(`/product-lists/${l.id}`, { name })
    toast(t('lists.renamed'))
    load(l.id)
  }
  async function deleteList(l: ProductList) {
    const ok = await confirm({
      title: t('lists.deleteListTitle', { name: l.name }),
      message: t('lists.deleteListMessage', { count: l.items?.length ?? 0 }),
      confirmLabel: t('lists.deleteList'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/product-lists/${l.id}`)
    toast(t('lists.listDeleted'))
    load()
  }

  const listMenu = (l: ProductList) => [
    { label: t('lists.rename'), icon: Pencil, onSelect: () => renameList(l) },
    { label: t('lists.deleteList'), icon: Trash2, onSelect: () => deleteList(l), danger: true },
  ]

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t('lists.title')}</h1>
          <p className="mt-1 text-muted">{t('lists.subtitle')}</p>
        </div>
        <button className="btn-primary" onClick={createList}>
          <ListPlus size={18} /> {t('lists.create')}
        </button>
      </div>

      {loaded && lists.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ListChecks}
            title={t('lists.emptyTitle')}
            action={<button className="btn-primary" onClick={createList}><ListPlus size={18} /> {t('lists.create')}</button>}
          >
            {t('lists.emptyText')}
          </EmptyState>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* List picker: horizontal pills on phones, vertical list on desktop */}
          <nav aria-label={t('lists.title')} className="-mx-4 min-w-0 lg:mx-0">
            <ul className="scrollbar-none flex gap-2 overflow-x-auto px-4 pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
              {lists.map((l) => {
                const on = l.id === selectedId
                return (
                  <li key={l.id} className="shrink-0">
                    <button
                      onClick={() => setSelectedId(l.id)}
                      aria-current={on ? 'true' : undefined}
                      className={`flex min-h-[40px] w-full items-center gap-3 rounded-full border px-4 text-left text-sm font-semibold transition-colors lg:rounded-field lg:border-transparent lg:px-3 ${
                        on
                          ? 'border-brand bg-brand text-brand-fg lg:bg-brand/[0.1] lg:text-fg lg:shadow-[inset_3px_0_0_rgb(var(--brand))]'
                          : 'border-border bg-card text-fg hover:bg-sunken lg:bg-transparent'
                      }`}
                    >
                      <span className="truncate lg:flex-1">{l.name}</span>
                      <span className={`tnum text-xs ${on ? 'opacity-80 lg:text-muted lg:opacity-100' : 'text-muted'}`}>{l.items?.length ?? 0}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          <section className="card min-w-0">
            {!selected ? (
              <EmptyState icon={ListChecks} title={t('lists.pickList')}>{t('lists.pickListText')}</EmptyState>
            ) : (
              <ListItemsEditor key={selected.id} list={selected} menu={<Menu items={listMenu(selected)} />} onChange={() => load(selected.id)} />
            )}
          </section>
        </div>
      )}
    </div>
  )
}

type Item = NonNullable<ProductList['items']>[number]

function ListItemsEditor({ list, menu, onChange }: { list: ProductList; menu: ReactNode; onChange: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const voted = list.voted
  const sections = list.sections ?? []
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('pièce')
  const [section, setSection] = useState('')
  const [qty, setQty] = useState(1)
  const [choices, setChoices] = useState<number[]>([1, 2, 3])
  const [allowCustom, setAllowCustom] = useState(false)
  const [newSection, setNewSection] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  async function add() {
    if (!name.trim()) { nameRef.current?.focus(); return }
    let body: Record<string, unknown>
    if (voted) {
      const qtyPerLevel: Record<string, number> = {}
      choices.forEach((v, i) => { qtyPerLevel[String(i + 1)] = v })
      body = { name, unit, section, qtyPerLevel, allowCustomQty: allowCustom }
    } else {
      body = { name, unit, section, quantity: qty }
    }
    await api.post(`/product-lists/${list.id}/items`, body)
    setName('')
    setChoices([1, 2, 3])
    setAllowCustom(false)
    toast(t('lists.productAdded'))
    onChange()
    nameRef.current?.focus()
  }
  async function remove(it: Item) {
    await api.del(`/product-list-items/${it.id}`)
    onChange()
    toast(t('lists.productDeleted', { name: it.name }), {
      undo: async () => {
        await api.post(`/product-lists/${list.id}/items`, voted
          ? { name: it.name, unit: it.unit, section: it.section, qtyPerLevel: it.qtyPerLevel, allowCustomQty: it.allowCustomQty }
          : { name: it.name, unit: it.unit, section: it.section, quantity: it.quantity })
        onChange()
      },
    })
  }
  async function updateItem(it: Item, patch: Partial<Pick<Item, 'section' | 'quantity' | 'qtyPerLevel' | 'allowCustomQty'>>) {
    await api.patch(`/product-list-items/${it.id}`, {
      name: it.name, unit: it.unit, section: it.section, quantity: it.quantity,
      qtyPerLevel: it.qtyPerLevel, allowCustomQty: it.allowCustomQty,
      ...patch,
    })
    onChange()
  }
  function addChoice(it: Item) {
    const keys = Object.keys(it.qtyPerLevel ?? {}).map(Number)
    const next = String((keys.length ? Math.max(...keys) : 0) + 1)
    updateItem(it, { qtyPerLevel: { ...it.qtyPerLevel, [next]: 0 } })
  }
  function removeChoice(it: Item, key: string) {
    const rest = { ...it.qtyPerLevel }
    delete rest[key]
    updateItem(it, { qtyPerLevel: rest })
  }
  async function setVoted(v: boolean) {
    if (v === voted) return
    await api.patch(`/product-lists/${list.id}`, { voted: v })
    onChange()
  }
  async function addSection() {
    if (!newSection.trim()) return
    await api.patch(`/product-lists/${list.id}`, { sections: [...sections, newSection.trim()] })
    setNewSection('')
    onChange()
  }
  async function removeSection(s: string) {
    await api.patch(`/product-lists/${list.id}`, { sections: sections.filter((x) => x !== s) })
    onChange()
  }

  const items = list.items ?? []
  const groups = [...sections, ...new Set(items.map((i) => i.section).filter((s) => s && !sections.includes(s))), '']
  const onEnter = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); fn() } }

  return (
    <div>
      {/* Header */}
      <div className="flex items-start gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-2xl font-bold">{list.name}</h2>
          <p className="tnum text-sm text-muted">{t('lists.productCount', { count: items.length })}</p>
        </div>
        {menu}
      </div>

      {/* Settings: quantity mode + aisles */}
      <div className="grid gap-5 border-b border-border px-5 py-4 md:grid-cols-2">
        <div>
          <p className="label">{t('lists.modeLabel')}</p>
          <div role="radiogroup" className="flex w-full rounded-field bg-sunken p-1 sm:inline-flex sm:w-auto">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                role="radio"
                aria-checked={voted === v}
                onClick={() => setVoted(v)}
                className={`min-h-[34px] flex-1 rounded-[7px] px-3 text-sm font-semibold sm:flex-none transition-colors ${
                  voted === v ? 'bg-card text-fg shadow-sm' : 'text-muted hover:text-fg'
                }`}
              >
                {v ? t('lists.modeVoted') : t('lists.modeFixed')}
              </button>
            ))}
          </div>
          <p className="hint">{voted ? t('lists.modeVotedHint') : t('lists.modeFixedHint')}</p>
        </div>
        <div>
          <p className="label">{t('lists.sectionsLabel')}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {sections.map((s) => (
              <span key={s} className="chip py-1 pr-1">
                {s}
                <button
                  className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-danger/15 hover:text-danger"
                  onClick={() => removeSection(s)}
                  aria-label={t('lists.removeSection', { name: s })}
                  title={t('lists.removeSection', { name: s })}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            <span className="flex items-center gap-1">
              <input
                className="input input-sm w-36"
                placeholder={t('lists.sectionPlaceholder')}
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                onKeyDown={onEnter(addSection)}
                aria-label={t('lists.sectionPlaceholder')}
              />
              <button className="btn-icon h-[34px] w-[34px]" onClick={addSection} aria-label={t('lists.addSectionBtn')} title={t('lists.addSectionBtn')}>
                <Plus size={16} />
              </button>
            </span>
          </div>
          {sections.length === 0 && <p className="hint">{t('lists.sectionsHint')}</p>}
        </div>
      </div>

      {/* Quick add, always at the top */}
      <div className="border-b border-border bg-sunken/60 px-5 py-4">
        <p className="mb-2 text-sm font-semibold">{t('lists.addProductTitle')}</p>
        <div className="flex flex-wrap items-start gap-2">
          <input
            ref={nameRef}
            className="input min-w-0 flex-[2_1_220px]"
            placeholder={t('lists.productPlaceholder')}
            aria-label={t('lists.product')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onEnter(add)}
          />
          {!voted && (
            <input
              className="input tnum w-20 flex-none text-right"
              type="number" inputMode="decimal" step="0.1" min="0"
              aria-label={t('lists.quantity')} title={t('lists.quantity')}
              value={qty}
              onChange={(e) => setQty(+e.target.value)}
              onKeyDown={onEnter(add)}
            />
          )}
          <input
            className="input w-28 flex-none"
            aria-label={t('lists.unit')} title={t('lists.unit')} placeholder={t('lists.unit')}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            onKeyDown={onEnter(add)}
          />
          {sections.length > 0 && (
            <select className="input w-auto min-w-[8rem] flex-1 sm:flex-none" value={section} onChange={(e) => setSection(e.target.value)} aria-label={t('lists.section')}>
              <option value="">{t('lists.noSection')}</option>
              {sections.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          <button className="btn-primary flex-1 sm:flex-none" onClick={add}>
            <Plus size={17} /> {t('lists.addProduct')}
          </button>
        </div>
        {voted && (
          <div className="mt-3">
            <p className="text-sm font-semibold">{t('lists.choices')}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {choices.map((v, i) => (
                <span key={i} className="flex items-center rounded-field border border-border bg-card pl-2">
                  <input
                    className="tnum w-12 bg-transparent py-1.5 text-right text-sm focus:outline-none"
                    type="number" inputMode="decimal" step="0.1" value={v}
                    aria-label={`${t('lists.choices')} ${i + 1}`}
                    onChange={(e) => setChoices((c) => c.map((x, idx) => (idx === i ? +e.target.value : x)))}
                  />
                  {choices.length > 1 ? (
                    <button type="button" className="flex h-8 w-7 items-center justify-center text-muted hover:text-danger" aria-label={t('lists.removeChoice')} onClick={() => setChoices((c) => c.filter((_, idx) => idx !== i))}>
                      <X size={13} />
                    </button>
                  ) : <span className="w-2" />}
                </span>
              ))}
              <button type="button" className="btn-quiet btn-sm" onClick={() => setChoices((c) => [...c, (c[c.length - 1] ?? 0) + 1])}>
                <Plus size={14} /> {t('lists.addChoice')}
              </button>
              <label className="ml-1 flex min-h-[32px] items-center gap-2 text-sm text-muted">
                <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={allowCustom} onChange={(e) => setAllowCustom(e.target.checked)} />
                {t('matrix.allowCustom')}
              </label>
            </div>
            <p className="hint">{t('lists.choicesHint')}</p>
          </div>
        )}
      </div>

      {/* Items */}
      {items.length === 0 ? (
        <EmptyState icon={PackagePlus} title={t('lists.emptyProductsTitle')}>{t('lists.emptyProductsText')}</EmptyState>
      ) : (
        <div className="px-5 pb-3 pt-1">
          {groups.map((sec) => {
            const its = items.filter((i) => (i.section || '') === sec)
            if (its.length === 0) return null
            const showHeading = sec || sections.length > 0
            return (
              <div key={sec || '__none__'} className="mt-4">
                {showHeading && (
                  <h3 className="mb-1 flex items-baseline gap-2 font-display text-base font-semibold">
                    {sec || t('lists.noSection')}
                    <span className="tnum text-xs font-normal text-muted">{its.length}</span>
                  </h3>
                )}
                <ul className="divide-y divide-border">
                  {its.map((it) => (
                    <li key={it.id} className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                      <span className="min-w-0 break-words font-semibold">{it.name}</span>

                      <button
                        className="btn-icon h-9 w-9 text-muted hover:text-danger sm:order-last"
                        onClick={() => remove(it)}
                        aria-label={t('lists.deleteProduct', { name: it.name })}
                        title={t('lists.deleteProduct', { name: it.name })}
                      >
                        <Trash2 size={16} />
                      </button>

                      <div className="col-span-2 flex items-center gap-2 sm:contents">
                      <div className="flex flex-wrap items-center gap-2">
                        {voted ? (
                          <span className="flex flex-wrap items-center gap-1">
                            {Object.keys(it.qtyPerLevel ?? {}).sort((a, b) => Number(a) - Number(b)).map((lvl) => (
                              <span key={lvl} className="flex items-center rounded-field border border-border bg-card pl-1.5">
                                <NumberCell
                                  className="tnum w-10 bg-transparent py-1 text-right text-sm focus:outline-none"
                                  value={it.qtyPerLevel?.[lvl] ?? 0}
                                  label={`${it.name} ${lvl}`}
                                  onCommit={(v) => updateItem(it, { qtyPerLevel: { ...it.qtyPerLevel, [lvl]: v } })}
                                />
                                <button type="button" className="flex h-7 w-6 items-center justify-center text-muted hover:text-danger" aria-label={t('lists.removeChoice')} onClick={() => removeChoice(it, lvl)}>
                                  <X size={12} />
                                </button>
                              </span>
                            ))}
                            <button type="button" className="btn-icon h-8 w-8" aria-label={t('lists.addChoice')} title={t('lists.addChoice')} onClick={() => addChoice(it)}>
                              <Plus size={15} />
                            </button>
                            <label className="flex items-center gap-1.5 text-xs text-muted" title={t('matrix.allowCustom')}>
                              <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={it.allowCustomQty} onChange={(e) => updateItem(it, { allowCustomQty: e.target.checked })} />
                              {t('matrix.custom')}
                            </label>
                            <span className="text-xs text-muted">{it.unit}</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5">
                            <NumberCell
                              className="input input-sm tnum w-20 text-right"
                              value={it.quantity}
                              label={`${t('lists.quantity')} ${it.name}`}
                              onCommit={(v) => updateItem(it, { quantity: v })}
                            />
                            <span className="text-sm text-muted">{it.unit}</span>
                          </span>
                        )}
                      </div>

                      {sections.length > 0 && (
                        <select
                          className="input input-sm ml-auto w-auto min-w-0 max-w-[50%] sm:ml-0 sm:w-40 sm:max-w-none"
                          value={it.section || ''}
                          aria-label={`${t('lists.section')} ${it.name}`}
                          onChange={(e) => updateItem(it, { section: e.target.value })}
                        >
                          <option value="">{t('lists.noSection')}</option>
                          {sections.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// NumberCell keeps typing local and sends one update on blur / Enter instead
// of one API call per keystroke.
function NumberCell({ value, onCommit, className, label }: { value: number; onCommit: (v: number) => void; className: string; label: string }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => { setDraft(String(value)) }, [value])
  function commit() {
    const v = Number(draft.replace(',', '.'))
    if (!Number.isFinite(v)) { setDraft(String(value)); return }
    if (v !== value) onCommit(v)
  }
  return (
    <input
      className={className}
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(String(value)); (e.target as HTMLInputElement).blur() } }}
    />
  )
}
