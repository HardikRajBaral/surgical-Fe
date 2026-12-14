import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  size?: 'md' | 'lg' | 'xl'
  printable?: boolean
  children: ReactNode
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-md',
  lg: 'max-w-xl',
  xl: 'max-w-3xl',
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  size = 'lg',
  printable = false,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open || !printable) return
    document.body.classList.add('printable-modal-open')
    return () => document.body.classList.remove('printable-modal-open')
  }, [open, printable])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/35 p-4 overflow-y-auto print:static print:bg-transparent print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`w-full ${sizeClasses[size]} rounded-xl border border-neutral-200 bg-white shadow-xl my-auto ${
          printable ? 'print-only-sheet' : 'no-print'
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-6 py-4 no-print">
          <div>
            <h2
              id="modal-title"
              className="text-base font-semibold tracking-tight text-neutral-900"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-neutral-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md px-2 py-1 text-sm text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="px-6 py-5 print:p-0">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

