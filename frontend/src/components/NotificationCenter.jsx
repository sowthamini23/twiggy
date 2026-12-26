import { Bell, Check, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { getOrderStatusMessage } from '../services/orderNotifications'

function notificationKey(notification) {
  return `${notification.id}:${notification.status}`
}

function formatNotificationTime(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

export default function NotificationCenter({
  notifications,
  onMarkRead,
  onDismiss,
  onClearAll,
  onOpenOrders,
}) {
  const [open, setOpen] = useState(false)
  const unreadCount = notifications.filter((notification) => !notification.read).length

  const toggleOpen = () => {
    if (!open) onMarkRead()
    setOpen(!open)
  }

  return (
    <div className="fixed right-16 top-3 z-[90] lg:right-4">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-controls="twiggy-notification-panel"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-white text-twiggy-700 shadow-lg shadow-violet-950/10 transition hover:-translate-y-0.5 hover:bg-violet-50"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-rose-600 px-1 text-[10px] font-extrabold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          id="twiggy-notification-panel"
          role="dialog"
          aria-label="Order notifications"
          className="absolute right-0 top-12 flex max-h-[min(70vh,32rem)] w-[min(22rem,calc(100vw-5rem))] flex-col overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-2xl shadow-violet-950/25"
        >
          <header className="flex items-center justify-between gap-3 border-b border-violet-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-extrabold text-gray-900">Notifications</h2>
              <p className="text-[11px] text-gray-500">Order updates from your Genie</p>
            </div>
            <div className="flex items-center gap-1">
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold text-gray-500 transition hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-violet-50 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="overflow-y-auto p-2">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center px-5 py-10 text-center">
                <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-twiggy-600">
                  <Bell className="h-5 w-5" />
                </span>
                <p className="text-xs font-bold text-gray-800">All quiet in the kitchen</p>
                <p className="mt-1 text-[11px] text-gray-500">Order updates will show up here.</p>
              </div>
            ) : (
              notifications.slice().reverse().map((notification) => {
                const key = notificationKey(notification)
                return (
                  <article
                    key={key}
                    className={`mb-1 rounded-xl border p-3 transition ${
                      notification.read
                        ? 'border-transparent bg-white'
                        : 'border-violet-100 bg-violet-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-twiggy-600">
                        <Bell className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-gray-900">
                          {notification.order_number || 'Order update'}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-gray-600">
                          {getOrderStatusMessage(notification.status)}
                        </p>
                        <p className="mt-1 text-[10px] text-gray-400">
                          {formatNotificationTime(notification.created_at)}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenOrders()
                            setOpen(false)
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-twiggy-700 hover:underline"
                        >
                          <Check className="h-3 w-3" />
                          View order history
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDismiss(key)}
                        aria-label={`Remove notification ${notification.order_number || ''}`}
                        className="rounded-md p-1 text-gray-400 transition hover:bg-rose-50 hover:text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </section>
      )}
    </div>
  )
}
