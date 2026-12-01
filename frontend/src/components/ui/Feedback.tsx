import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import Modal from '../Modal'

// In-app replacements for window.confirm / window.prompt, plus toasts.
//   const { confirm, prompt } = useDialog()
//   if (!(await confirm({ title, message, confirmLabel, danger: true }))) return
//   const name = await prompt({ title, label, initial })   // null when cancelled
//   const { toast } = useToast(); toast('Produit ajouté', { undo: () => ... })

type ConfirmOpts = { title: string; message?: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean }
type PromptOpts = { title: string; label?: string; initial?: string; placeholder?: string; confirmLabel?: string; hint?: string }
type ToastOpts = { undo?: () => void | Promise<void>; duration?: number }

type DialogState =
  | { kind: 'confirm'; opts: ConfirmOpts; resolve: (v: boolean) => void }
  | { kind: 'prompt'; opts: PromptOpts; resolve: (v: string | null) => void }
  | null

type Toast = { id: number; message: string; undo?: () => void | Promise<void>; duration: number }

const DialogCtx = createContext<{
  confirm: (o: ConfirmOpts) => Promise<boolean>
  prompt: (o: PromptOpts) => Promise<string | null>
} | null>(null)
const ToastCtx = createContext<{ toast: (message: string, opts?: ToastOpts) => void } | null>(null)

export function useDialog() {
  const c = useContext(DialogCtx)
  if (!c) throw new Error('useDialog outside FeedbackProvider')
  return c
}
export function useToast() {
  const c = useContext(ToastCtx)
  if (!c) throw new Error('useToast outside FeedbackProvider')
  return c
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)

  const confirm = useCallback((opts: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ kind: 'confirm', opts, resolve })), [])
  const prompt = useCallback((opts: PromptOpts) => new Promise<string | null>((resolve) => setDialog({ kind: 'prompt', opts, resolve })), [])
  const toast = useCallback((message: string, opts?: ToastOpts) => {
    const id = ++seq.current
    setToasts((ts) => [...ts.slice(-2), { id, message, undo: opts?.undo, duration: opts?.duration ?? (opts?.undo ? 5000 : 2600) }])
  }, [])
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), [])

  return (
    <DialogCtx.Provider value={{ confirm, prompt }}>
      <ToastCtx.Provider value={{ toast }}>
        {children}
        {dialog?.kind === 'confirm' && (
          <ConfirmDialog opts={dialog.opts} onDone={(v) => { dialog.resolve(v); setDialog(null) }} />
        )}
        {dialog?.kind === 'prompt' && (
          <PromptDialog opts={dialog.opts} onDone={(v) => { dialog.resolve(v); setDialog(null) }} />
        )}
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
          aria-live="polite"
        >
          {toasts.map((t) => <ToastView key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />)}
        </div>
      </ToastCtx.Provider>
    </DialogCtx.Provider>
  )
}

function ToastView({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const { t } = useTranslation()
  useEffect(() => {
    const h = setTimeout(onDismiss, toast.duration)
    return () => clearTimeout(h)
  }, [toast.duration, onDismiss])
  return (
    <div className="anim-toast pointer-events-auto flex min-h-[44px] max-w-md items-center gap-3 rounded-full bg-fg py-1.5 pl-4 pr-1.5 text-sm font-semibold text-surface shadow-float">
      <Check size={16} className="shrink-0 opacity-80" />
      <span className="py-1">{toast.message}</span>
      {toast.undo ? (
        <button
          type="button"
          className="rounded-full px-3 py-1.5 text-sm font-bold underline-offset-2 hover:underline"
          onClick={async () => { onDismiss(); await toast.undo?.() }}
        >
          {t('ui.undo')}
        </button>
      ) : <span className="w-2" />}
    </div>
  )
}

function ConfirmDialog({ opts, onDone }: { opts: ConfirmOpts; onDone: (v: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <Modal
      title={opts.title}
      onClose={() => onDone(false)}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={() => onDone(false)}>{opts.cancelLabel ?? t('common.cancel')}</button>
          <button type="button" autoFocus className={opts.danger ? 'btn-danger' : 'btn-primary'} onClick={() => onDone(true)}>
            {opts.confirmLabel ?? t('ui.confirm')}
          </button>
        </>
      }
    >
      {opts.message && <div className="text-sm text-muted">{opts.message}</div>}
    </Modal>
  )
}

function PromptDialog({ opts, onDone }: { opts: PromptOpts; onDone: (v: string | null) => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(opts.initial ?? '')
  const submit = () => { if (value.trim()) onDone(value.trim()) }
  return (
    <Modal
      title={opts.title}
      onClose={() => onDone(null)}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={() => onDone(null)}>{t('common.cancel')}</button>
          <button type="button" className="btn-primary" disabled={!value.trim()} onClick={submit}>
            {opts.confirmLabel ?? t('common.save')}
          </button>
        </>
      }
    >
      {opts.label && <label className="label" htmlFor="prompt-input">{opts.label}</label>}
      <input
        id="prompt-input"
        className="input"
        autoFocus
        value={value}
        placeholder={opts.placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
      />
      {opts.hint && <p className="hint">{opts.hint}</p>}
    </Modal>
  )
}
