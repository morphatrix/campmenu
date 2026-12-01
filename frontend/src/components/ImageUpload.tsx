import { ChangeEvent, ClipboardEvent, DragEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Crop, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { resolveAsset, uploadImage } from '../lib/api'
import ImageCropper from './ImageCropper'
import { useToast } from './ui/Feedback'

// ImageUpload lets the user paste an external URL, upload a file, or paste an
// image straight from the clipboard (Ctrl+V after clicking the drop zone).
// Any picked/pasted image goes through a crop/zoom step first — circular for
// avatars (`circle`), rectangular otherwise, matching the aspect ratio the
// photo is actually displayed at elsewhere in the app — which also re-encodes
// a small JPEG so even huge phone photos upload comfortably. Clicking an
// already-set image reopens the cropper on it.
export default function ImageUpload({
  value,
  onChange,
  circle,
}: {
  value: string
  onChange: (url: string) => void
  circle?: boolean
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cropFile, setCropFile] = useState<File | null>(null)

  async function doUpload(blob: Blob) {
    setBusy(true)
    setError('')
    try {
      const file = blob instanceof File ? blob : new File([blob], 'image.jpg', { type: blob.type || 'image/jpeg' })
      onChange(await uploadImage(file))
      toast(t('imageUpload.uploaded'))
    } catch (err: any) {
      setError(err?.message ?? t('imageUpload.failed'))
    } finally {
      setBusy(false)
    }
  }

  function pickFile(file?: File | null) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError(t('imageUpload.notImage'))
      return
    }
    setError('')
    setCropFile(file)
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    pickFile(file)
  }

  function onPaste(e: ClipboardEvent<HTMLDivElement>) {
    const item = Array.from(e.clipboardData?.items ?? []).find((it) => it.type.startsWith('image/'))
    if (!item) return
    e.preventDefault()
    pickFile(item.getAsFile())
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    pickFile(e.dataTransfer.files?.[0])
  }

  async function recrop() {
    if (!value) return
    setError('')
    try {
      const res = await fetch(resolveAsset(value))
      const blob = await res.blob()
      setCropFile(new File([blob], 'image.jpg', { type: blob.type || 'image/jpeg' }))
    } catch {
      setError(t('profile.recropFailed'))
    }
  }

  return (
    <div onPaste={onPaste}>
      {value && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={recrop} className="group relative block shrink-0" title={t('profile.recrop')}>
            <img
              src={resolveAsset(value)}
              alt=""
              className={circle ? 'h-24 w-24 rounded-full object-cover' : 'aspect-[4/3] w-40 rounded-field object-cover sm:w-48'}
            />
            <span className={`absolute inset-0 hidden items-center justify-center gap-1 bg-fg/60 text-xs font-semibold text-surface group-hover:flex ${circle ? 'rounded-full' : 'rounded-field'}`}>
              <Crop size={14} /> {t('profile.recrop')}
            </span>
          </button>
          <div className="flex flex-col items-start gap-1">
            <button type="button" className="btn-ghost btn-sm" onClick={recrop}><Crop size={14} /> {t('profile.recrop')}</button>
            <button type="button" className="btn-quiet btn-sm" onClick={() => onChange('')}><Trash2 size={14} /> {t('imageUpload.remove')}</button>
          </div>
        </div>
      )}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !busy && fileRef.current?.click()}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !busy) { e.preventDefault(); fileRef.current?.click() } }}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-card border-2 border-dashed px-4 py-5 text-center transition-colors focus:outline-none focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/15 ${dragOver ? 'border-brand bg-brand/5' : 'border-border hover:border-fg/25 hover:bg-sunken'}`}
      >
        {busy ? <Loader2 size={22} className="animate-spin text-brand" /> : <ImagePlus size={22} className="text-muted" />}
        <p className="text-sm font-semibold">
          {busy ? t('imageUpload.upload') : dragOver ? t('imageUpload.dropActive') : (
            <>{t('imageUpload.drop')} <span className="text-brand">{t('imageUpload.choose')}</span></>
          )}
        </p>
        <p className="hint !mt-0">{t('profile.pasteHint')}</p>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} disabled={busy} />
      </div>
      <input
        className="input mt-2"
        type="text"
        inputMode="url"
        placeholder={`https://…  (${t('imageUpload.orUrl')})`}
        aria-label={t('imageUpload.orUrl')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p className="field-error">{error}</p>}
      {cropFile && (
        <ImageCropper
          file={cropFile}
          shape={circle ? 'circle' : 'rect'}
          onCancel={() => setCropFile(null)}
          onCropped={(blob) => {
            setCropFile(null)
            doUpload(blob)
          }}
        />
      )}
    </div>
  )
}
