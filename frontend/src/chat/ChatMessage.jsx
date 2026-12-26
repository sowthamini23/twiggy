import { Clock, Plus, ShieldCheck, Star, Store, User } from 'lucide-react'
import { DietBadge, SpiceIndicator, StatusBadge } from '../components/DietBadge'
import ToolTrace from './ToolTrace'

function renderInlineMarkdown(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-gray-900">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[11px] text-twiggy-700">
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

function FormattedText({ text }) {
  if (!text) return null
  const lines = text.split('\n')
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-gray-800">
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} className="h-1" />
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="pt-1 text-sm font-bold text-gray-900">
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-1 text-base font-bold text-gray-900">
              {renderInlineMarkdown(trimmed.slice(3))}
            </h3>
          )
        }
        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-twiggy-500" />
              <span>{renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ''))}</span>
            </div>
          )
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/)
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="font-semibold text-twiggy-600 shrink-0">{match[1]}</span>
              <span>{renderInlineMarkdown(match[2])}</span>
            </div>
          )
        }
        return <p key={i}>{renderInlineMarkdown(line)}</p>
      })}
    </div>
  )
}

export default function ChatMessage({ message, onQuickAddDish, onOpenPreview }) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[82%] rounded-2xl rounded-tr-md bg-twiggy-500 px-4 py-2.5 text-sm text-white shadow-xs">
          {message.content}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
          <User className="h-4 w-4" />
        </div>
      </div>
    )
  }

  // Extract structured artifacts from tool_events for rich interactive cards
  const events = message.tool_events || []
  const menuDishes = []
  const restaurants = []
  let previewData = null
  let orderData = null

  for (const ev of events) {
    const res = ev.result || ev.data || {}
    if (!res.ok) continue
    if (ev.tool === 'search_restaurants' && Array.isArray(res.restaurants)) {
      restaurants.push(...res.restaurants.slice(0, 4))
    } else if (ev.tool === 'get_menu' && Array.isArray(res.dishes)) {
      menuDishes.push(...res.dishes.slice(0, 6))
    } else if (ev.tool === 'preview_order' && res.preview) {
      previewData = res.preview
    } else if ((ev.tool === 'place_order' || ev.tool === 'track_order') && res.order) {
      orderData = res.order
    }
  }

  const failedAction = events.some((event) => event.ok === false) || message.error
  const placedSuccessfully = events.some((event) => event.tool === 'place_order' && event.ok)
  const genieMood = message.streaming ? 'thinking' : failedAction ? 'oops' : placedSuccessfully ? 'celebrating' : 'happy'
  const genieReaction = {
    thinking: '💭',
    oops: '🥺',
    celebrating: '🎉',
    happy: '✨',
  }[genieMood]

  return (
    <div className="flex items-start gap-2.5">
      <div
        className={`genie-avatar genie-avatar--${genieMood}`}
        role="img"
        aria-label={`Genie ${genieMood}`}
      >
        <span className="genie-character" aria-hidden="true">🧞</span>
        <span className="genie-reaction" aria-hidden="true">{genieReaction}</span>
      </div>
      <div className="min-w-0 flex-1 max-w-[88%]">
        <ToolTrace events={events} activeTool={message.activeTool} />

        <div className="rounded-2xl rounded-tl-md border border-gray-200/80 bg-white px-4 py-3 shadow-xs">
          <FormattedText text={message.content} />
          {message.streaming && !message.content && (
            <div className="flex items-center gap-1 py-1">
              <span className="h-2 w-2 animate-bounce rounded-full bg-twiggy-500 [animation-delay:-0.2s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-twiggy-500 [animation-delay:-0.1s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-twiggy-500" />
            </div>
          )}
        </div>

        {/* Rich restaurant cards */}
        {restaurants.length > 0 && menuDishes.length === 0 && (
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {restaurants.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-gray-200 bg-white p-3 hover:border-twiggy-200 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Store className="h-3.5 w-3.5 shrink-0 text-twiggy-500" />
                    <span className="truncate text-xs font-bold text-gray-900">{r.name}</span>
                  </div>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                    {r.rating}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-gray-500">
                  {r.cuisine} · {r.city} · {r.id}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-gray-400" />
                    {r.eta_minutes} min
                  </span>
                  <span className={r.is_open ? 'text-emerald-600 font-semibold' : 'text-rose-500 font-semibold'}>
                    {r.is_open ? 'Open' : 'Closed'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Rich dish cards with quick Add button */}
        {menuDishes.length > 0 && (
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {menuDishes.map((d) => (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-3 hover:border-twiggy-200 transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <DietBadge vegType={d.veg_type} jainFriendly={d.jain_friendly} compact />
                    <SpiceIndicator level={d.spice_level} />
                  </div>
                  <p className="text-xs font-bold text-gray-900 leading-snug">{d.name}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {d.id} · {d.prep_minutes} min prep{d.eta_minutes ? ` · ~${d.eta_minutes} min ETA` : ''}
                  </p>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-gray-900">₹{d.price}</span>
                  <button
                    onClick={() => onQuickAddDish?.(d.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-twiggy-600 hover:bg-twiggy-500 hover:text-white transition cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Order preview CTA card */}
        {previewData && (
          <div className="mt-2.5 rounded-xl border border-violet-200 bg-violet-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-twiggy-700">
                <ShieldCheck className="h-4 w-4" />
                Order Preview Ready
              </div>
              <span className="text-sm font-extrabold text-gray-900">₹{previewData.total.toFixed(2)}</span>
            </div>
            <p className="mt-1 text-[11px] text-gray-600">
              {previewData.restaurant_name} · {previewData.items?.length} item(s) · ETA {previewData.eta_minutes} mins
            </p>
            <button
              onClick={() => onOpenPreview?.(previewData)}
              className="mt-2.5 rounded-lg bg-twiggy-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-twiggy-600 transition cursor-pointer"
            >
              Review & Confirm Order
            </button>
          </div>
        )}

        {/* Order status card */}
        {orderData && (
          <div className="mt-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-900">{orderData.order_number}</span>
              <StatusBadge status={orderData.status} />
            </div>
            <p className="mt-1 text-[11px] text-gray-600">
              {orderData.restaurant_name} · ₹{orderData.total.toFixed(2)} · ETA {orderData.eta_minutes} min
            </p>
          </div>
        )}
        {message.live_order_update && (
          <div className="mt-2.5 rounded-xl border border-violet-200 bg-violet-50 p-3.5" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-violet-950">Live order update · {message.live_order_update.order_number}</span>
              <StatusBadge status={message.live_order_update.status} />
            </div>
            <p className="mt-1 text-[11px] text-violet-900">
              {message.live_order_update.status_history?.at(-1)?.note || `Your order is ${String(message.live_order_update.status).toLowerCase().replaceAll('_', ' ')}.`}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
