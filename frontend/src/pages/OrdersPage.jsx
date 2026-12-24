import { Bell, CheckCircle2, Clock, Package, RefreshCw, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { StatusBadge } from '../components/DietBadge'
import { cancelOrderApi, extractErrorMessage, fetchOrders, subscribeOrderStream } from '../services/api'
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../services/orderNotifications'

const LIFECYCLE = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']

function OrderTimeline({ status }) {
  if (status === 'CANCELLED') {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
        <XCircle className="h-4 w-4" />
        This order was cancelled.
      </div>
    )
  }
  const currentIdx = LIFECYCLE.indexOf(status)
  return (
    <div className="mt-4 flex items-center justify-between gap-1 overflow-x-auto pb-1">
      {LIFECYCLE.map((step, idx) => {
        const done = idx <= currentIdx
        return (
          <div key={step} className="flex flex-1 flex-col items-center min-w-[68px]">
            <div className="flex w-full items-center">
              <div className={`h-0.5 flex-1 ${idx === 0 ? 'bg-transparent' : done ? 'bg-twiggy-500' : 'bg-gray-200'}`} />
              <div
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                  done ? 'bg-twiggy-500 text-white' : 'bg-gray-200 text-gray-400'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
              </div>
              <div
                className={`h-0.5 flex-1 ${
                  idx === LIFECYCLE.length - 1 ? 'bg-transparent' : idx < currentIdx ? 'bg-twiggy-500' : 'bg-gray-200'
                }`}
              />
            </div>
            <span className={`mt-1 text-[9px] font-semibold text-center ${done ? 'text-twiggy-600' : 'text-gray-400'}`}>
              {step.replace(/_/g, ' ')}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export default function OrdersPage({ onOrderStatusUpdate }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notificationPermission, setNotificationPermission] = useState(getBrowserNotificationPermission)
  const lastStatusesRef = useRef(new Map())

  const loadOrders = async () => {
    setLoading(true)
    try {
      const data = await fetchOrders()
      const nextOrders = data || []
      nextOrders.forEach((order) => {
        const previousStatus = lastStatusesRef.current.get(order.id)
        if (previousStatus && previousStatus !== order.status) {
          onOrderStatusUpdate?.(order)
        }
        lastStatusesRef.current.set(order.id, order.status)
      })
      setOrders(nextOrders)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadOrders()
  }, [])

  // Subscribe to SSE live status updates for every active order
  useEffect(() => {
    const activeOrders = orders.filter(
      (o) => !['DELIVERED', 'CANCELLED'].includes(o.status)
    )
    const unsubscribers = activeOrders.map((o) =>
      subscribeOrderStream(o.id, (updatedOrder) => {
        const previousStatus = lastStatusesRef.current.get(updatedOrder.id)
        if (previousStatus && previousStatus !== updatedOrder.status) {
          onOrderStatusUpdate?.(updatedOrder)
        }
        lastStatusesRef.current.set(updatedOrder.id, updatedOrder.status)
        setOrders((prev) => prev.map((existing) => (existing.id === updatedOrder.id ? updatedOrder : existing)))
      })
    )
    return () => unsubscribers.forEach((fn) => fn())
  }, [orders.map((o) => `${o.id}:${o.status}`).join(','), onOrderStatusUpdate])

  const handleCancel = async (orderId) => {
    setError('')
    try {
      const updated = await cancelOrderApi(orderId, 'Cancelled by user from Order History')
      if (lastStatusesRef.current.get(updated.id) !== updated.status) {
        onOrderStatusUpdate?.(updated)
      }
      lastStatusesRef.current.set(updated.id, updated.status)
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not cancel order.'))
    }
  }

  const enableBrowserNotifications = async () => {
    setError('')
    try {
      setNotificationPermission(await requestBrowserNotificationPermission())
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not enable browser notifications.'))
    }
  }

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">Order History</h1>
            <p className="text-sm text-gray-500">Live order updates appear here and in your notifications.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {notificationPermission === 'granted' ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <Bell className="h-3.5 w-3.5" /> Browser alerts on
              </span>
            ) : notificationPermission === 'unsupported' ? (
              <span className="text-xs text-gray-500">Browser alerts unavailable</span>
            ) : notificationPermission === 'denied' ? (
              <span className="text-xs text-gray-500">Allow alerts in your browser site settings</span>
            ) : (
              <button
                type="button"
                onClick={enableBrowserNotifications}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-twiggy-700 hover:bg-violet-50"
              >
                <Bell className="h-3.5 w-3.5" /> Enable browser alerts
              </button>
            )}
            <button
              onClick={loadOrders}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">{error}</div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-gray-400">Loading your orders…</p>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 py-14 text-center">
            <Package className="mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm font-semibold text-gray-700">No orders yet</p>
            <p className="mt-1 text-xs text-gray-400">Place your first order through Genie or Restaurants.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div key={order.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-gray-900">{order.restaurant_name}</h3>
                      <span className="font-mono text-[11px] text-gray-400">{order.order_number}</span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                      <Clock className="h-3 w-3" />
                      ETA {order.eta_minutes} min · {order.distance_km} km · {order.delivery_city}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={order.status} />
                    <span className="text-sm font-extrabold text-gray-900">₹{order.total.toFixed(2)}</span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-gray-600">
                  {order.items.map((item, idx) => (
                    <span key={idx} className="rounded-lg bg-gray-100 px-2.5 py-1">
                      {item.quantity} × {item.dish_name}
                    </span>
                  ))}
                </div>

                <OrderTimeline status={order.status} />

                <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                  <span className="text-[11px] text-gray-400">
                    Placed {new Date(order.created_at).toLocaleString()}
                  </span>
                  {order.can_cancel ? (
                    <button
                      onClick={() => handleCancel(order.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                    >
                      Cancel order
                    </button>
                  ) : (
                    !['CANCELLED', 'DELIVERED'].includes(order.status) && (
                      <span className="text-[11px] text-gray-400">Cancellation closed</span>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
