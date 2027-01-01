import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DndContext, DragEndEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, arrayMove, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Plus, GripVertical, ArrowLeft, ArrowRight, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import type { EventTab, ProductList } from '../../lib/types'
import Modal from '../Modal'
import Field from '../ui/Field'
import Menu from '../ui/Menu'
import { useDialog, useToast } from '../ui/Feedback'

function SortableTab({
  tab, active, isAdmin, onSelect,
}: {
  tab: EventTab; active: boolean; isAdmin: boolean; onSelect: () => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement | null>(null)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tab.id, disabled: !isAdmin })
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }

  useEffect(() => {
    if (active) ref.current?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [active])

  return (
    <div
      ref={(el) => { ref.current = el; setNodeRef(el) }}
      style={style}
      className="group relative shrink-0"
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={onSelect}
        className={`relative flex min-h-[44px] items-center whitespace-nowrap px-4 text-sm font-semibold transition-colors ${
          active
            ? 'text-fg after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-brand'
            : 'text-muted hover:text-fg'
        }`}
      >
        {tab.name}
      </button>
      {isAdmin && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="absolute left-0 top-1/2 hidden h-6 w-4 -translate-y-1/2 cursor-grab touch-none items-center justify-center text-muted opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-70 md:flex"
          aria-label={t('evs.reorder')}
        >
          <GripVertical size={14} />
        </button>
      )}
    </div>
  )
}

export default function TabBar({
  tabs, active, isAdmin, onSelect, eventId, onChange,
}: {
  tabs: EventTab[]; active: string; isAdmin: boolean; onSelect: (id: string) => void; eventId: string; onChange: () => void
}) {
  const { t } = useTranslation()
  const { confirm } = useDialog()
  const { toast } = useToast()
  const [adding, setAdding] = useState(false)
  const [lists, setLists] = useState<ProductList[]>([])
  const [choice, setChoice] = useState('')
  const [newListName, setNewListName] = useState('')
  const [newListVoted, setNewListVoted] = useState(true)
  const [newListEventOnly, setNewListEventOnly] = useState(true)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  useEffect(() => {
    // Include this event's private lists so they can be reused without leaking
    // into the global catalog.
    if (adding) api.get<ProductList[]>(`/product-lists?eventId=${eventId}`).then(setLists)
  }, [adding, eventId])
  const sorted = [...tabs].sort((a, b) => a.position - b.position)

  async function reorder(next: string[]) {
    await api.put(`/events/${eventId}/tabs/order`, { order: next })
    onChange()
  }

  async function onDragEnd(e: DragEndEvent) {
    const { active: a, over } = e
    if (!over || a.id === over.id) return
    const ids = sorted.map((x) => x.id)
    await reorder(arrayMove(ids, ids.indexOf(String(a.id)), ids.indexOf(String(over.id))))
  }

  async function move(tab: EventTab, delta: -1 | 1) {
    const ids = sorted.map((x) => x.id)
    const from = ids.indexOf(tab.id)
    const to = from + delta
    if (to < 0 || to >= ids.length) return
    await reorder(arrayMove(ids, from, to))
  }

  function closeAdd() {
    setAdding(false)
    setChoice('')
    setNewListName('')
    setNewListEventOnly(true)
  }

  async function addTab() {
    if (choice.startsWith('kind:')) {
      await api.post(`/events/${eventId}/tabs`, { kind: choice.slice(5) })
    } else {
      let listId = choice
      if (choice === '__new__') {
        if (!newListName.trim()) return
        const created = await api.post<ProductList>('/product-lists', {
          name: newListName, voted: newListVoted, eventId: newListEventOnly ? eventId : null,
        })
        listId = created.id
      }
      if (!listId) return
      await api.post(`/events/${eventId}/tabs`, { listId, icon: 'list', withRecipes: false })
    }
    closeAdd()
    toast(t('evs.tabAdded'))
    onChange()
  }

  async function deleteTab(tab: EventTab) {
    const ok = await confirm({
      title: t('common.confirmDelete', { name: tab.name }),
      confirmLabel: t('common.delete'),
      danger: true,
    })
    if (!ok) return
    await api.del(`/tabs/${tab.id}`)
    toast(t('evs.tabDeleted'))
    onChange()
  }

  const activeTab = sorted.find((x) => x.id === active)
  const activeIdx = activeTab ? sorted.indexOf(activeTab) : -1
  const menuItems = activeTab
    ? [
        { label: t('evs.moveLeft'), icon: ArrowLeft, disabled: activeIdx <= 0, onSelect: () => move(activeTab, -1) },
        { label: t('evs.moveRight'), icon: ArrowRight, disabled: activeIdx >= sorted.length - 1, onSelect: () => move(activeTab, 1) },
        ...(activeTab.removable ? [{ label: t('evs.deleteTab'), icon: Trash2, danger: true, onSelect: () => deleteTab(activeTab) }] : []),
      ]
    : []

  return (
    <div className="flex items-center border-b border-border">
      <div className="scrollbar-none -mb-px min-w-0 flex-1 overflow-x-auto" role="tablist" aria-label={t('evs.tabsAria')}>
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <SortableContext items={sorted.map((x) => x.id)} strategy={horizontalListSortingStrategy}>
            <div className="flex w-max">
              {sorted.map((tab) => (
                <SortableTab
                  key={tab.id}
                  tab={tab}
                  active={tab.id === active}
                  isAdmin={isAdmin}
                  onSelect={() => onSelect(tab.id)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      {isAdmin && (
        <div className="flex shrink-0 items-center">
          {menuItems.length > 0 && <Menu items={menuItems} label={t('evs.tabActions')} />}
          <button type="button" className="btn-icon" onClick={() => setAdding(true)} aria-label={t('evs.addTab')} title={t('evs.addTab')}>
            <Plus size={18} />
          </button>
        </div>
      )}

      {adding && (
        <Modal
          title={t('evs.addTab')}
          onClose={closeAdd}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={closeAdd}>{t('common.cancel')}</button>
              <button type="button" className="btn-primary" disabled={!choice || (choice === '__new__' && !newListName.trim())} onClick={addTab}>
                {t('evs.addTabConfirm')}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <Field label={t('evs.list')}>
              <select className="input" value={choice} onChange={(e) => setChoice(e.target.value)} autoFocus>
                <option value="">{t('lists.chooseList')}</option>
                {!tabs.some((x) => x.kind === 'MENUS') && <option value="kind:MENUS">{t('events.includeMenus')}</option>}
                {!tabs.some((x) => x.kind === 'LOCATIONS') && <option value="kind:LOCATIONS">{t('events.includeLocations')}</option>}
                {!tabs.some((x) => x.kind === 'GAMES') && <option value="kind:GAMES">{t('nav.games')}</option>}
                {lists.map((l) => <option key={l.id} value={l.id}>{l.name}{l.voted ? '' : t('lists.notVotedSuffix')}</option>)}
                <option value="__new__">{t('lists.newList')}</option>
              </select>
            </Field>
            {choice === '__new__' && (
              <>
                <Field label={t('evs.newListName')}>
                  <input className="input" value={newListName} placeholder={t('lists.name')} onChange={(e) => setNewListName(e.target.value)} />
                </Field>
                <label className="flex min-h-[40px] items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={newListVoted} onChange={(e) => setNewListVoted(e.target.checked)} /> {t('lists.voted')}
                </label>
                <div>
                  <label className="flex min-h-[40px] items-center gap-2 text-sm">
                    <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand))]" checked={newListEventOnly} onChange={(e) => setNewListEventOnly(e.target.checked)} /> {t('lists.eventOnly')}
                  </label>
                  <p className="hint">{t('lists.eventOnlyHint')}</p>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
