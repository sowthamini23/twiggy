import { Menu, ShoppingBag, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import CartPanel from './cart/CartPanel'
import GenieChat from './chat/GenieChat'
import OrderPreviewModal from './components/OrderPreviewModal'
import OrderStatusToast from './components/OrderStatusToast'
import Sidebar from './components/Sidebar'
import { AuthProvider, useAuth } from './hooks/useAuth'
import AuthPage from './pages/AuthPage'
import OrdersPage from './pages/OrdersPage'
import ProfilePage from './pages/ProfilePage'
import RestaurantsPage from './pages/RestaurantsPage'
import GroupOrderPage from './pages/GroupOrderPage'
import {
  addToCartApi,
  clearCartApi,
  deleteConversationApi,
  estimateCartNutritionApi,
  extractErrorMessage,
  fetchCart,
  fetchConversationDetail,
  fetchConversations,
  fetchOrders,
  placeOrderApi,
  previewOrderApi,
  removeCartItemApi,
  subscribeOrderStream,
  updateCartItemApi,
} from './services/api'
import { getOrderStatusMessage, showBrowserOrderNotification } from './services/orderNotifications'

function MainShell() {
  const { user, setUser, loading, logout } = useAuth()
  const navigate = useNavigate()
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('twiggy-theme') === 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    localStorage.setItem('twiggy-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  const [cart, setCart] = useState(null)
  const [cartBusy, setCartBusy] = useState(false)
  const [cartNutritionEstimate, setCartNutritionEstimate] = useState(null)
  const [nutritionSignature, setNutritionSignature] = useState('')
  const [nutritionLoading, setNutritionLoading] = useState(false)
  const [nutritionError, setNutritionError] = useState('')
  const [nutritionRetryKey, setNutritionRetryKey] = useState(0)
  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [orderNotices, setOrderNotices] = useState([])
  const notifiedStatusesRef = useRef(new Set())
  const orderStreamsRef = useRef(new Map())
  const lastOrderStatusesRef = useRef(new Map())

  const [preview, setPreview] = useState(null)
  const [previewError, setPreviewError] = useState('')
  const [placingOrder, setPlacingOrder] = useState(false)

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const cartSignature = (cart?.items || [])
    .map((item) => `${item.dish_id}:${item.quantity}`)
    .sort()
    .join('|')

  const notifyOrderStatus = useCallback((order) => {
    if (!order?.id || !order?.status) return
    const notificationId = `${order.id}:${order.status}`
    if (notifiedStatusesRef.current.has(notificationId)) return
    notifiedStatusesRef.current.add(notificationId)
    const noticeOrder = {
      id: order.id,
      order_number: order.order_number,
      status: order.status,
    }
    setOrderNotices((previous) => [...previous.slice(-2), noticeOrder])
    showBrowserOrderNotification(noticeOrder)
  }, [])

  const watchOrderStatus = useCallback((order) => {
    if (
      !order?.id ||
      !order?.status ||
      ['DELIVERED', 'CANCELLED'].includes(order.status) ||
      orderStreamsRef.current.has(order.id)
    ) {
      return
    }

    if (!lastOrderStatusesRef.current.has(order.id)) {
      lastOrderStatusesRef.current.set(order.id, order.status)
    }

    let closeStream
    closeStream = subscribeOrderStream(order.id, (updatedOrder) => {
      const previousStatus = lastOrderStatusesRef.current.get(updatedOrder.id)
      if (previousStatus && previousStatus !== updatedOrder.status) {
        notifyOrderStatus(updatedOrder)
      }
      lastOrderStatusesRef.current.set(updatedOrder.id, updatedOrder.status)
      if (['DELIVERED', 'CANCELLED'].includes(updatedOrder.status)) {
        closeStream()
        orderStreamsRef.current.delete(updatedOrder.id)
      }
    })
    orderStreamsRef.current.set(order.id, closeStream)
  }, [notifyOrderStatus])

  const handleOrderStatusUpdate = useCallback((order) => {
    notifyOrderStatus(order)
    if (['DELIVERED', 'CANCELLED'].includes(order?.status)) {
      orderStreamsRef.current.get(order.id)?.()
      orderStreamsRef.current.delete(order.id)
      lastOrderStatusesRef.current.set(order.id, order.status)
      return
    }
    watchOrderStatus(order)
  }, [notifyOrderStatus, watchOrderStatus])

  const dismissOrderNotice = useCallback((notificationId) => {
    setOrderNotices((previous) => previous.filter((order) => `${order.id}:${order.status}` !== notificationId))
  }, [])

  const openOrders = useCallback(() => navigate('/orders'), [navigate])

  useEffect(() => {
    if (!user) return undefined
    let active = true

    fetchOrders()
      .then((orders) => {
        if (!active) return
        for (const order of orders || []) {
          lastOrderStatusesRef.current.set(order.id, order.status)
          watchOrderStatus(order)
        }
      })
      .catch((error) => {
        console.error('Could not start live order notifications:', error)
      })

    return () => {
      active = false
      orderStreamsRef.current.forEach((closeStream) => closeStream())
      orderStreamsRef.current.clear()
      lastOrderStatusesRef.current.clear()
      notifiedStatusesRef.current.clear()
      setOrderNotices([])
    }
  }, [user?.id, watchOrderStatus])

  const refreshCart = async (nextCart) => {
    if (nextCart) {
      setCart(nextCart)
      return
    }
    try {
      const data = await fetchCart()
      setCart(data)
    } catch {
      // ignore
    }
  }

  const refreshConversations = async () => {
    try {
      const data = await fetchConversations()
      setConversations(data || [])
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (user) {
      refreshCart()
      refreshConversations()
    }
  }, [user?.id])

  useEffect(() => {
    setNutritionSignature(cartSignature)
    setCartNutritionEstimate(null)
    setNutritionError('')
    if (!user || !cartSignature) {
      setNutritionLoading(false)
      return undefined
    }

    let active = true
    setNutritionLoading(true)
    const timeoutId = window.setTimeout(async () => {
      try {
        const estimate = await estimateCartNutritionApi()
        if (active) setCartNutritionEstimate(estimate)
      } catch (error) {
        if (active) setNutritionError(extractErrorMessage(error, 'Could not estimate cart nutrition.'))
      } finally {
        if (active) setNutritionLoading(false)
      }
    }, 500)

    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [cartSignature, nutritionRetryKey, user?.id])

  const handleSelectConversation = async (id) => {
    setActiveConversationId(id)
    try {
      const detail = await fetchConversationDetail(id)
      setMessages(detail.messages || [])
    } catch {
      setMessages([])
    }
  }

  const handleNewConversation = () => {
    setActiveConversationId(null)
    setMessages([])
  }

  const handleDeleteConversation = async (id) => {
    await deleteConversationApi(id)
    if (activeConversationId === id) {
      handleNewConversation()
    }
    refreshConversations()
  }

  const handleAddToCart = async (dishId, qty = 1) => {
    setCartBusy(true)
    try {
      const updated = await addToCartApi(dishId, qty)
      setCart(updated)
    } finally {
      setCartBusy(false)
    }
  }

  const handleUpdateQty = async (dishId, qty) => {
    setCartBusy(true)
    try {
      const updated = await updateCartItemApi(dishId, qty)
      setCart(updated)
    } finally {
      setCartBusy(false)
    }
  }

  const handleRemoveItem = async (dishId) => {
    setCartBusy(true)
    try {
      const updated = await removeCartItemApi(dishId)
      setCart(updated)
    } finally {
      setCartBusy(false)
    }
  }

  const handleClearCart = async () => {
    setCartBusy(true)
    try {
      const updated = await clearCartApi()
      setCart(updated)
    } finally {
      setCartBusy(false)
    }
  }

  const handlePreviewOrder = async () => {
    setPreviewError('')
    setCartBusy(true)
    try {
      const data = await previewOrderApi()
      setPreview(data)
    } catch (err) {
      alert(extractErrorMessage(err, 'Could not preview order.'))
    } finally {
      setCartBusy(false)
    }
  }

  const handleConfirmPlaceOrder = async (payload) => {
    setPlacingOrder(true)
    setPreviewError('')
    try {
      const order = await placeOrderApi(payload)
      handleOrderStatusUpdate(order)
      setPreview(null)
      await refreshCart()
      navigate('/orders')
    } catch (err) {
      setPreviewError(extractErrorMessage(err, 'Could not place order.'))
    } finally {
      setPlacingOrder(false)
    }
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-white">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-500">
          <Sparkles className="h-5 w-5 animate-pulse text-twiggy-500" />
          Loading Twiggy…
        </div>
      </div>
    )
  }

  if (!user) return <AuthPage darkMode={darkMode} onToggleTheme={() => setDarkMode((value) => !value)} />

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white">
      <Sidebar
        user={user}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onLogout={logout}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((value) => !value)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3 lg:hidden">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-extrabold text-gray-900">Twiggy · Genie</span>
          <button
            onClick={() => setMobileCartOpen(true)}
            className="relative rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 xl:hidden"
          >
            <ShoppingBag className="h-5 w-5" />
            {cart?.item_count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-twiggy-500 text-[9px] font-bold text-white">
                {cart.item_count}
              </span>
            )}
          </button>
        </header>

        {/* Main route content */}
        <main className="min-h-0 flex-1 bg-white">
          <Routes>
            <Route path="/group-order/:shareToken" element={<GroupOrderPage />} />
            <Route
              path="/"
              element={
                <GenieChat
                  user={user}
                  conversationId={activeConversationId}
                  messages={messages}
                  setMessages={setMessages}
                  onConversationCreated={(id, title) => {
                    if (!activeConversationId) {
                      setActiveConversationId(id)
                      setConversations((prev) => [
                        { id, title, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
                        ...prev.filter((c) => c.id !== id),
                      ])
                    }
                  }}
                  onCartUpdated={refreshCart}
                  onQuickAddDish={(dishId) => handleAddToCart(dishId, 1)}
                  onOrderStatusUpdate={handleOrderStatusUpdate}
                  onOpenPreview={(data) => {
                    setPreviewError('')
                    setPreview(data)
                  }}
                />
              }
            />
            <Route
              path="/restaurants"
              element={<RestaurantsPage user={user} onAddToCart={handleAddToCart} />}
            />
            <Route path="/orders" element={<OrdersPage onOrderStatusUpdate={handleOrderStatusUpdate} />} />
            <Route
              path="/profile"
              element={<ProfilePage user={user} onUserUpdated={(u) => setUser(u)} />}
            />
          </Routes>
        </main>
      </div>

      <CartPanel
        cart={cart}
        nutritionEstimate={nutritionSignature === cartSignature ? cartNutritionEstimate : null}
        nutritionLoading={nutritionSignature === cartSignature && nutritionLoading}
        nutritionError={nutritionSignature === cartSignature ? nutritionError : ''}
        onRetryNutrition={() => setNutritionRetryKey((value) => value + 1)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onPreviewOrder={handlePreviewOrder}
        busy={cartBusy}
        mobileOpen={mobileCartOpen}
        onCloseMobile={() => setMobileCartOpen(false)}
      />

      <OrderPreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
        onConfirm={handleConfirmPlaceOrder}
        submitting={placingOrder}
        error={previewError}
      />

      <div className="pointer-events-none fixed right-4 top-4 z-[80] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
        {orderNotices.map((order) => {
          const notificationId = `${order.id}:${order.status}`
          return (
            <OrderStatusToast
              key={notificationId}
              order={order}
              message={getOrderStatusMessage(order.status)}
              onDismiss={dismissOrderNotice}
              onOpenOrders={openOrders}
            />
          )
        })}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <MainShell />
    </AuthProvider>
  )
}
