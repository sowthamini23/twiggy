import { Bell, X } from 'lucide-react'
import { useEffect } from 'react'

export default function OrderStatusToast({ order, message, onDismiss, onOpenOrders }) {
  const notificationId = `${order.id}:${order.status}`

  useEffect(() => {
    const timeoutId = window.setTimeout(() => onDismiss(notificationId), 7000)
    return () => window.clearTimeout(timeoutId)
  }, [notificationId, onDismiss])

  const dismiss = () => onDismiss(notificationId)

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto flex items-start gap-3 rounded-xl border border-violet-100 bg-white p-3.5 shadow-lg"
    >
      <Bell className="mt-0.5 h-4 w-4 shrink-0 text-twiggy-500" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-gray-900">Order update · {order.order_number || 'Twiggy order'}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-gray-600">{message}</p>
        <button
          type="button"
          onClick={() => {
            onOpenOrders()
            dismiss()
          }}
          className="mt-1 text-xs font-semibold text-twiggy-600 hover:text-twiggy-700"
        >
          View orders
        </button>
      </div>
      <button
        type="button"
        aria-label="Dismiss order notification"
        onClick={dismiss}
        className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
