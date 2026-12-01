import { ReactNode, useId, cloneElement, isValidElement, ReactElement } from 'react'

// Field: label above, optional one-line hint, error under the control.
// The child control receives the generated id (unless it has one) so the
// label is clickable and screen readers link hint/error to the input.
export default function Field({
  label,
  hint,
  error,
  children,
  className = '',
}: {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  children: ReactNode
  className?: string
}) {
  const id = useId()
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
  let control = children
  let controlId = id
  if (isValidElement(children)) {
    const el = children as ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>
    controlId = el.props.id ?? id
    control = cloneElement(el, {
      id: controlId,
      'aria-describedby': describedBy,
      'aria-invalid': error ? true : undefined,
    })
  }
  return (
    <div className={className}>
      {label && <label htmlFor={controlId} className="label">{label}</label>}
      {control}
      {error ? (
        <p id={`${id}-err`} className="field-error">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="hint">{hint}</p>
      ) : null}
    </div>
  )
}
