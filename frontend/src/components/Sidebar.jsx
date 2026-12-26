import {
  Clock,
  LogOut,
  MessageSquarePlus,
  Moon,
  Package,
  Settings,
  Sparkles,
  Sun,
  Store,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'

export default function Sidebar({
  user,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onLogout,
  darkMode,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}) {
  const navigate = useNavigate()

  const navItemClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-violet-50 text-twiggy-700 shadow-sm ring-1 ring-violet-100'
        : 'text-gray-600 hover:bg-violet-50 hover:text-gray-900'
    }`

  const handleNewChat = () => {
    onNewConversation()
    navigate('/')
    onCloseMobile?.()
  }

  const content = (
    <div className="flex h-full flex-col bg-gray-50/80 border-r border-gray-200">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200/70">
        <div className="flex items-center gap-2.5">
          <div className="glow-breathe flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-700 via-fuchsia-600 to-rose-500 text-white shadow-sm">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-gray-900">Twiggy</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-twiggy-700">
                <Sparkles className="h-2.5 w-2.5" /> Genie
              </span>
            </div>
            <p className="text-[11px] text-gray-500 leading-tight">Your flavor sidekick</p>
          </div>
        </div>
        {mobileOpen && (
          <button onClick={onCloseMobile} className="rounded-lg p-1 text-gray-500 hover:bg-gray-200 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* New conversation button */}
      <div className="p-3">
        <button
          onClick={handleNewChat}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-twiggy-500 to-rose-700 px-3 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-950/15 transition hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] cursor-pointer"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New conversation
        </button>
      </div>

      {/* Navigation */}
      <nav className="space-y-1 px-3">
        <NavLink to="/" end className={navItemClass} onClick={onCloseMobile}>
          <Sparkles className="h-4 w-4" />
          Genie Chat
        </NavLink>
        <NavLink to="/restaurants" className={navItemClass} onClick={onCloseMobile}>
          <Store className="h-4 w-4" />
          Restaurants
        </NavLink>
        <NavLink to="/orders" className={navItemClass} onClick={onCloseMobile}>
          <Package className="h-4 w-4" />
          Order History
        </NavLink>
        <NavLink to="/profile" className={navItemClass} onClick={onCloseMobile}>
          <Settings className="h-4 w-4" />
          Profile & Settings
        </NavLink>
      </nav>

      {/* Recent conversations */}
      <div className="mt-5 flex-1 overflow-y-auto px-3">
        <div className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          <Clock className="h-3 w-3" />
          Recent chats
        </div>
        {conversations.length === 0 ? (
          <div className="mx-1 rounded-2xl border border-dashed border-pink-200 bg-violet-50/70 p-3">
            <span className="mb-1 block text-lg" aria-hidden="true">🍜</span>
            <p className="text-[11px] font-semibold text-gray-700">Your food story starts here</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-gray-500">Ask Genie for a safe, tasty idea.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {conversations.map((conv) => {
              const active = conv.id === activeConversationId
              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    onSelectConversation(conv.id)
                    navigate('/')
                    onCloseMobile?.()
                  }}
                  className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition cursor-pointer ${
                    active
                      ? 'bg-white text-gray-900 shadow-xs ring-1 ring-gray-200 font-medium'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span className="truncate pr-2">{conv.title}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteConversation(conv.id)
                    }}
                    title="Delete conversation"
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-500 transition cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* User profile footer */}
      <div className="border-t border-gray-200 p-3">
        <button
          onClick={onToggleTheme}
          aria-label={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
          title={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
          className="mb-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {darkMode ? 'Light mode' : 'Dark mode'}
        </button>
        <div className="flex items-center justify-between rounded-xl bg-white p-2.5 ring-1 ring-gray-200/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-twiggy-600 font-bold text-xs">
              {user?.name?.charAt(0)?.toUpperCase() || <User className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-gray-900">{user?.name}</p>
              <p className="truncate text-[11px] text-gray-500">
                {user?.profile?.diet?.toUpperCase()} · {user?.profile?.city}
              </p>
            </div>
          </div>
          <button
            onClick={onLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{content}</aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/30 backdrop-blur-[1px]" onClick={onCloseMobile} />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">{content}</aside>
        </div>
      )}
    </>
  )
}
