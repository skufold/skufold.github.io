import { useEffect, useRef, type ReactNode } from 'react'
import { Check, AlertTriangle, Ban, Clock3, Minus, Package, X } from 'lucide-react'
import { currencies, statusLabels, type Currency, type Product, type Status } from './pricing.ts'

const numberStyle = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const money = (amount: number | undefined, currency: Currency) =>
  amount == null ? '—' : currencies[currency] + numberStyle.format(amount)
export const percent = (amount: number | undefined) => amount == null ? '—' : amount.toFixed(1) + '%'
export const message = (error: unknown) => error instanceof Error ? error.message : '处理失败，请检查文件格式。'

export function Thumb({ product }: { product?: Product }) {
  return product?.image
    ? <img alt="" className="thumb" src={'./products/' + product.image + '.webp'} />
    : <span className="thumb placeholder"><Package size={21}/></span>
}

const icons = { approved: Check, check: AlertTriangle, pending: Clock3, skipped: Ban, steady: Minus }
export function Badge({ status }: { status: Status }) {
  const Icon = icons[status]
  return <span className={'badge ' + status}><Icon size={13}/>{statusLabels[status]}</span>
}

export function Modal({ title, onClose, children, wide = false }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} aria-label={title} className={wide ? 'wide' : ''}
    onCancel={event => {event.preventDefault(); onClose()}}
    onClick={event => { if (event.target === dialog.current) onClose() }}>
    <div className="modal-body">
      <div className="modal-head"><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="关闭"><X size={19}/></button></div>
      {children}
    </div>
  </dialog>
}

export function ErrorNote({ error }: {error: string}) {
  return error ? <div role="alert" className="notice error"><AlertTriangle size={16}/><span>{error}</span></div> : null
}
