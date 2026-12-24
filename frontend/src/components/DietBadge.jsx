import { Flame } from 'lucide-react'

export function DietBadge({ vegType, jainFriendly, compact = false }) {
  if (jainFriendly && vegType === 'veg') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
        {compact ? 'Jain' : 'Jain Friendly'}
      </span>
    )
  }
  if (vegType === 'veg') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
        Veg
      </span>
    )
  }
  if (vegType === 'egg') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Egg
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
      Non-Veg
    </span>
  )
}

export function SpiceIndicator({ level = 0 }) {
  const safe = Math.max(0, Math.min(5, Number(level) || 0))
  if (safe === 0) {
    return <span className="text-[11px] text-gray-400">No spice</span>
  }
  return (
    <span className="inline-flex items-center gap-0.5" title={`Spice level ${safe}/5`}>
      {Array.from({ length: safe }).map((_, idx) => (
        <Flame key={idx} className="h-3 w-3 text-orange-500 fill-orange-500" />
      ))}
      <span className="ml-0.5 text-[10px] font-medium text-gray-500">{safe}/5</span>
    </span>
  )
}

export function StatusBadge({ status }) {
  const map = {
    PLACED: 'bg-blue-50 text-blue-700 ring-blue-200',
    ACCEPTED: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    PREPARING: 'bg-amber-50 text-amber-700 ring-amber-200',
    OUT_FOR_DELIVERY: 'bg-orange-50 text-orange-700 ring-orange-200',
    DELIVERED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    CANCELLED: 'bg-rose-50 text-rose-700 ring-rose-200',
  }
  const labels = {
    OUT_FOR_DELIVERY: 'Out for delivery',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
        map[status] || 'bg-gray-100 text-gray-700 ring-gray-200'
      }`}
    >
      {labels[status] || status?.charAt(0) + status?.slice(1).toLowerCase()}
    </span>
  )
}
