import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Leaf,
  Minus,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react'
import { DietBadge } from '../components/DietBadge'

function formatEstimatedNutrient(value, unit, precision = 1) {
  if (value == null) return '—'
  return `~${Number(value).toFixed(precision)} ${unit}`
}

export default function CartPanel({
  cart,
  nutritionEstimate,
  nutritionLoading,
  nutritionError,
  onRetryNutrition,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onPreviewOrder,
  busy,
  mobileOpen,
  onCloseMobile,
}) {
  const hasItems = cart && cart.items && cart.items.length > 0
  const nutritionScore = nutritionEstimate?.overall_score
  const hasNutritionScore = typeof nutritionScore === 'number'
  const scoreColors = !hasNutritionScore
    ? { badge: 'bg-gray-200 text-gray-900', bar: 'bg-gray-500', label: 'Estimate pending', shortLabel: 'Pending' }
    : nutritionScore >= 70
      ? { badge: 'bg-emerald-200 text-emerald-950', bar: 'bg-emerald-800', label: 'Higher estimated balance', shortLabel: 'Higher balance' }
      : nutritionScore >= 40
        ? { badge: 'bg-amber-200 text-amber-950', bar: 'bg-amber-800', label: 'Moderate estimated balance', shortLabel: 'Moderate' }
        : { badge: 'bg-rose-200 text-rose-950', bar: 'bg-rose-800', label: 'Lower estimated balance', shortLabel: 'Lower balance' }

  const content = (
    <div className="flex h-full flex-col bg-white border-l border-gray-200">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-twiggy-500" />
          <h2 className="text-sm font-bold text-gray-900">Your Cart</h2>
          {hasItems && (
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-twiggy-700">
              {cart.item_count}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {hasItems && (
            <button
              onClick={onClearCart}
              disabled={busy}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-gray-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
            >
              Clear
            </button>
          )}
          {mobileOpen && (
            <button onClick={onCloseMobile} className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 xl:hidden">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {!hasItems ? (
        <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <div className="rise-in group relative mb-4 h-36 w-full max-w-xs overflow-hidden rounded-2xl shadow-lg shadow-violet-950/15">
            <img
              src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=700&q=80"
              alt=""
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-violet-950/85 via-fuchsia-950/10 to-transparent" />
            <span className="absolute bottom-3 left-3 rounded-full border border-white/20 bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
              Good things are cooking
            </span>
          </div>
          <div className="playful-hover mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-100 text-twiggy-600">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <p className="text-sm font-extrabold text-gray-900">Your cart is taking a little nap</p>
          <p className="mt-1 text-xs text-gray-500">
            Wake it up with a tasty pick from Restaurants or ask Genie for ideas.
          </p>
        </div>
      ) : (
        <>
          {/* Restaurant info */}
          <div className="border-b border-violet-100 bg-violet-50 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-bold text-gray-900">{cart.restaurant_name}</p>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  cart.restaurant_is_open
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {cart.restaurant_is_open ? 'Open' : 'Closed'}
              </span>
            </div>
            {cart.eta_minutes != null && (
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-600">
                <Clock className="h-3 w-3 text-twiggy-500" />
                <span>Est. delivery {cart.eta_minutes} mins</span>
                {cart.distance_km != null && <span className="text-gray-400">· {cart.distance_km} km</span>}
              </div>
            )}
          </div>

          {/* Items list */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {cart.items.map((item) => {
              const estimate = nutritionEstimate?.items?.find((entry) => entry.dish_id === item.dish_id)
              return (
                <div key={item.dish_id} className="rounded-xl border border-gray-100 bg-gray-50/60 p-3 space-y-2">
                  {estimate && (
                    <details className="group rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[11px] leading-relaxed text-gray-900">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold [&::-webkit-details-marker]:hidden">
                        <span>
                          Nutrition details <span className="font-normal text-gray-500">· per 100 g</span>
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-gray-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="mt-2 border-t border-gray-100 pt-2">
                        <p className="font-bold text-gray-900">Gemini estimate per 100 g</p>
                        <p>
                          {formatEstimatedNutrient(estimate.calories_kcal_per_100g, 'kcal', 0)} · protein {formatEstimatedNutrient(estimate.protein_g_per_100g, 'g')} · fiber {formatEstimatedNutrient(estimate.fiber_g_per_100g, 'g')}
                        </p>
                        <p>
                          sugar {formatEstimatedNutrient(estimate.sugar_g_per_100g, 'g')} · saturated fat {formatEstimatedNutrient(estimate.saturated_fat_g_per_100g, 'g')} · sodium {formatEstimatedNutrient(estimate.sodium_mg_per_100g, 'mg', 0)}
                        </p>
                        <p className="mt-1 font-medium text-gray-800">
                          {estimate.confidence} confidence{estimate.rationale ? ` · ${estimate.rationale}` : ''}
                        </p>
                      </div>
                    </details>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <DietBadge vegType={item.veg_type} jainFriendly={item.jain_friendly} compact />
                      </div>
                      <p className="text-xs font-semibold text-gray-900 leading-snug">{item.dish_name}</p>
                      <p className="text-[11px] text-gray-500">₹{item.unit_price.toFixed(2)} each</p>
                      {(item.diet_compatible !== true || item.allergen_safe !== true) && (
                        <p className="mt-1 flex items-start gap-1 text-[10px] leading-relaxed text-rose-700">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          {item.diet_compatible !== true && item.allergen_safe !== true
                            ? 'Does not match your diet and allergen profile'
                            : item.diet_compatible !== true
                              ? 'Does not match your dietary preference'
                              : 'May conflict with your allergen profile'}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => onRemoveItem(item.dish_id)}
                      disabled={busy}
                      title="Remove item"
                      className="rounded p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-500 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg bg-white ring-1 ring-gray-200">
                      <button
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        disabled={busy}
                        className="p-1 text-gray-600 hover:text-twiggy-600 disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-bold text-gray-900">{item.quantity}</span>
                      <button
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        disabled={busy}
                        className="p-1 text-gray-600 hover:text-twiggy-600 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-xs font-bold text-gray-900">₹{item.line_total.toFixed(2)}</span>
                  </div>
                </div>
              )
            })}
          </div>

          <section className="border-y border-emerald-200 bg-emerald-50 px-4 py-2.5" aria-label="Gemini nutrition estimate">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                <Leaf className="h-3.5 w-3.5 text-emerald-600" />
                Nutrition
              </h3>
              <span className={`rounded-md px-2 py-1 text-xs font-extrabold ${scoreColors.badge}`}>
                {hasNutritionScore ? `${nutritionScore}/100` : '—/100'}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-gray-900">
                {hasNutritionScore
                  ? scoreColors.shortLabel
                  : nutritionLoading
                    ? 'Estimating…'
                    : nutritionError
                      ? 'Estimate unavailable'
                      : nutritionEstimate
                        ? 'Score unavailable'
                        : 'Waiting for estimate'}
              </span>
              {nutritionEstimate && (
                <span className="text-[11px] text-gray-600">
                  {nutritionEstimate.covered_quantity}/{nutritionEstimate.total_quantity} units analyzed
                </span>
              )}
            </div>
            {hasNutritionScore && (
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-300"
                role="progressbar"
                aria-label="Estimated nutrition balance"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={nutritionScore}
                aria-valuetext={`${nutritionScore} out of 100, ${scoreColors.label}`}
              >
                <div
                  className={`h-full rounded-full transition-all ${scoreColors.bar}`}
                  style={{ width: `${nutritionScore}%` }}
                />
              </div>
            )}
            {nutritionError && (
              <div className="mt-1.5 flex items-start justify-between gap-2">
                <p role="alert" className="text-[11px] font-medium leading-relaxed text-rose-800">{nutritionError}</p>
                <button
                  type="button"
                  onClick={onRetryNutrition}
                  className="shrink-0 rounded-md border border-rose-800 bg-white px-2 py-1 text-[10px] font-bold text-rose-800 hover:bg-rose-100"
                >
                  Retry
                </button>
              </div>
            )}
            <details className="group mt-1.5">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[10px] font-medium text-gray-600 [&::-webkit-details-marker]:hidden">
                How estimates work
                <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="mt-1 space-y-1 text-[10px] leading-relaxed text-gray-700">
                {nutritionEstimate?.summary && <p>{nutritionEstimate.summary}</p>}
                {nutritionEstimate && !hasNutritionScore && (
                  <p className="font-semibold text-amber-800">
                    Genie could not estimate enough nutrition data for a score.
                  </p>
                )}
                <p>
                  AI estimate per 100 g from dish name, cuisine, and type—not a verified food label. Recipes vary; not medical advice.
                </p>
              </div>
            </details>
          </section>

          {/* Warnings & totals */}
          <div className="border-t border-gray-200 bg-gray-50/70 px-4 py-3.5 space-y-3">
            {cart.budget != null && !cart.within_budget && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 border border-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                <span>Exceeds your budget of ₹{cart.budget.toFixed(0)}.</span>
              </div>
            )}
            {cart.requires_high_value_confirmation && (
              <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-2 text-[11px] text-rose-800 border border-rose-200">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-600" />
                <span>Above ₹2,000: extra confirmation required before placing order.</span>
              </div>
            )}

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{cart.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>GST (5%)</span>
                <span>₹{cart.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Delivery fee</span>
                <span>₹{cart.delivery_fee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Packaging + Platform</span>
                <span>₹{(cart.packaging_fee + cart.platform_fee).toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-extrabold text-gray-900">
                <span>Total</span>
                <span>₹{cart.total.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={onPreviewOrder}
              disabled={busy || !cart.restaurant_is_open}
              className="w-full rounded-xl bg-twiggy-500 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-twiggy-600 disabled:bg-gray-300 disabled:cursor-not-allowed cursor-pointer"
            >
              Preview Order
            </button>
          </div>
        </>
      )}
    </div>
  )

  return (
    <>
      <aside className="hidden xl:block w-80 shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div className="fixed inset-0 bg-black/30 backdrop-blur-[1px]" onClick={onCloseMobile} />
          <aside className="relative z-10 w-80 max-w-[90vw] h-full shadow-xl">{content}</aside>
        </div>
      )}
    </>
  )
}
