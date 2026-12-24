import { Menu, ShoppingBag, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import CartPanel from './cart/CartPanel'
import GenieChat from './chat/GenieChat'
import OrderPreviewModal from './components/OrderPreviewModal'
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
  extractErrorMessage,
  fetchCart,
  fetchConversationDetail,
  fetchConversations,
  placeOrderApi,
  previewOrderApi,
  removeCartItemApi,
  updateCartItemApi,
} from './services/api'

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
  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [messages, setMessages] = useState([])

  const [preview, setPreview] = useState(null)
  const [previewError, setPreviewError] = useState('')
  const [placingOrder, setPlacingOrder] = useState(false)

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)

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
      await placeOrderApi(payload)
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
            <Route path="/orders" element={<OrdersPage />} />
            <Route
              path="/profile"
              element={<ProfilePage user={user} onUserUpdated={(u) => setUser(u)} />}
            />
          </Routes>
        </main>
      </div>

      <CartPanel
        cart={cart}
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
