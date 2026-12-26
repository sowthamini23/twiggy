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
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-950 via-fuchsia-950 to-rose-950 px-5 py-6 text-white shadow-xl shadow-violet-950/15 sm:px-7">
          <img
            src="https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-violet-950/90 via-fuchsia-950/75 to-rose-950/60" />
          <div className="market-drift absolute -right-6 -top-12 h-44 w-44 rounded-full border border-white/15 bg-pink-200/10" />
          <div className="relative z-10 flex items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-pink-100">
                <Clock className="h-3 w-3" />
                The delivery diary
              </span>
              <h1 className="mt-3 max-w-xl text-2xl font-extrabold leading-tight sm:text-3xl">Good food is on its way.</h1>
              <p className="mt-1 text-xs text-pink-50 sm:text-sm">Follow every order, from kitchen magic to your door.</p>
            </div>
            <div className="float-gently hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 backdrop-blur-sm sm:flex">
              <Package className="h-8 w-8 text-pink-100" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-100 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-violet-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">{error}</div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-gray-400">Loading your orders…</p>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-violet-200 bg-violet-50/50 py-14 text-center">
            <span className="float-gently mb-3 text-4xl" aria-hidden="true">🛵</span>
            <p className="text-sm font-extrabold text-gray-800">Your delivery diary is waiting</p>
            <p className="mt-1 text-xs text-gray-500">Place your first order through Genie or Restaurants.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order, index) => (
              <div
                key={order.id}
                style={{ animationDelay: `${Math.min(index * 70, 420)}ms` }}
                className="restaurant-card rounded-3xl border border-violet-100 bg-violet-50/50 p-4 shadow-sm transition hover:shadow-lg hover:shadow-violet-950/5 sm:p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-twiggy-600">Kitchen-to-door receipt</p>
                  <StatusBadge status={order.status} />
                </div>

                <article className="receipt-paper mx-auto max-w-xl">
                  <div className="receipt-content p-5 sm:p-7">
                    <header className="text-center">
                      <div className="receipt-stamp mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl">
                        <Package className="h-5 w-5" />
                      </div>
                      <p className="receipt-kicker">T W I G G Y&nbsp; · &nbsp;G E N I E</p>
                      <h3 className="receipt-title mt-1 text-xl font-black">{order.restaurant_name}</h3>
                      <p className="receipt-muted mt-1 text-[11px]">Order {order.order_number}</p>
                      <p className="receipt-muted mt-1 text-[9px] uppercase tracking-[0.14em]">Order slip · payment not shown</p>
                    </header>

                    <div className="receipt-rule my-4 border-t border-dashed" />

                    <div className="grid grid-cols-2 gap-x-3 gap-y-3 text-[11px]">
                      <div>
                        <p className="receipt-kicker">ORDERED</p>
                        <p className="receipt-ink mt-1">{new Date(order.created_at).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="receipt-kicker">DELIVERY ETA</p>
                        <p className="receipt-ink mt-1">{order.eta_minutes} minutes</p>
                      </div>
                      <div>
                        <p className="receipt-kicker">DELIVER TO</p>
                        <p className="receipt-ink mt-1 break-words">{order.delivery_address}</p>
                        <p className="receipt-muted">{order.delivery_city}</p>
                      </div>
                      <div>
                        <p className="receipt-kicker">DISTANCE</p>
                        <p className="receipt-ink mt-1">{order.distance_km} km</p>
                      </div>
                    </div>

                    <div className="receipt-rule my-4 border-t border-dashed" />

                    <div className="receipt-kicker mb-2 flex justify-between">
                      <span>YOUR ORDER</span>
                      <span>AMOUNT</span>
                    </div>
                    <div className="space-y-3">
                      {order.items.map((item) => (
                        <div key={item.dish_id} className="receipt-row flex items-start justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="receipt-ink break-words font-bold">{item.dish_name}</p>
                            <p className="receipt-muted mt-0.5">{item.quantity} × ₹{item.unit_price.toFixed(2)}</p>
                          </div>
                          <span className="receipt-ink shrink-0 font-bold">₹{item.line_total.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="receipt-rule my-4 border-t border-dashed" />

                    <div className="receipt-breakdown space-y-1.5 text-xs">
                      <div className="flex justify-between gap-3"><span>Subtotal</span><span>₹{order.subtotal.toFixed(2)}</span></div>
                      <div className="flex justify-between gap-3"><span>GST</span><span>₹{order.tax.toFixed(2)}</span></div>
                      <div className="flex justify-between gap-3"><span>Delivery fee</span><span>₹{order.delivery_fee.toFixed(2)}</span></div>
                      <div className="flex justify-between gap-3"><span>Packaging</span><span>₹{order.packaging_fee.toFixed(2)}</span></div>
                      <div className="flex justify-between gap-3"><span>Platform fee</span><span>₹{order.platform_fee.toFixed(2)}</span></div>
                    </div>
                    <div className="receipt-total mt-3 flex items-end justify-between gap-3 border-t border-dashed pt-3">
                      <span className="text-xs font-extrabold uppercase tracking-wider">Order total</span>
                      <span className="text-lg font-black">₹{order.total.toFixed(2)}</span>
                    </div>

                    <div className="receipt-rule my-4 border-t border-dashed" />
                    <p className="receipt-thanks text-center text-xs font-bold">Made with a little Genie magic ✨</p>
                    <div className="receipt-barcode mx-auto mt-4 h-8 w-40" aria-hidden="true" />
                    <p className="receipt-muted mt-1 text-center text-[8px] tracking-[0.2em]">KEEP THIS ORDER SLIP</p>
                  </div>
                </article>

                <OrderTimeline status={order.status} />

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-violet-200/70 pt-3">
                  <span className="text-[11px] text-gray-500">
                    {order.can_cancel
                      ? 'Cancellation is available for this order.'
                      : order.status === 'DELIVERED'
                        ? 'Delivered — thanks for ordering!'
                        : order.status === 'CANCELLED'
                          ? 'This order was cancelled.'
                          : 'Cancellation is closed for this order.'}
                  </span>
                  {order.can_cancel ? (
                    <button
                      onClick={() => handleCancel(order.id)}
                      className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                    >
                      Cancel order
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
