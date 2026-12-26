import { ArrowLeft, Clock, Plus, Search, ShieldCheck, Star, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DietBadge, SpiceIndicator } from '../components/DietBadge'
import { extractErrorMessage, fetchRestaurantMenu, fetchRestaurants } from '../services/api'
import {
  getDishImage,
  getDishIllustration,
  getDishPhoto,
  getRestaurantExteriorPhoto,
} from '../services/foodPhotography'

const CITIES = ['All', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai']
const CUISINES = ['All', 'South Indian', 'North Indian', 'Chinese', 'Biryani', 'Street Food', 'Healthy', 'Seafood', 'Desserts']

export default function RestaurantsPage({ user, onAddToCart }) {
  const [city, setCity] = useState(user?.profile?.city || 'All')
  const [cuisine, setCuisine] = useState('All')
  const [query, setQuery] = useState('')
  const [openOnly, setOpenOnly] = useState(false)
  const [restaurants, setRestaurants] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [menuLoading, setMenuLoading] = useState(false)
  const [addError, setAddError] = useState('')

  const loadRestaurants = async () => {
    setLoading(true)
    try {
      const data = await fetchRestaurants({
        city: city === 'All' ? 'all' : city,
        cuisine: cuisine === 'All' ? undefined : cuisine,
        query: query || undefined,
        open_only: openOnly,
        limit: 60,
      })
      setRestaurants(data.restaurants || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRestaurants()
  }, [city, cuisine, openOnly])

  const openMenu = async (rest) => {
    setMenuLoading(true)
    setAddError('')
    try {
      const data = await fetchRestaurantMenu(rest.id, { safe_only: true })
      setSelected(data)
    } finally {
      setMenuLoading(false)
    }
  }

  const handleAdd = async (dishId) => {
    setAddError('')
    try {
      await onAddToCart(dishId, 1)
    } catch (err) {
      setAddError(extractErrorMessage(err, 'Could not add dish.'))
    }
  }

  if (selected) {
    return (
      <div className="h-full overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-5">
          <button
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-twiggy-600 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Back to restaurants
          </button>

          <div className="overflow-hidden rounded-2xl border border-violet-100 bg-white p-5 shadow-lg shadow-violet-950/5">
            <div className="-mx-5 -mt-5 mb-5 relative h-44 overflow-hidden sm:h-52">
              <img
                src={getRestaurantExteriorPhoto(selected.id)}
                alt={`Restaurant exterior for ${selected.name}`}
                onError={(event) => {
                  event.currentTarget.onerror = null
                  event.currentTarget.src = getRestaurantExteriorPhoto(`${selected.id}-fallback`)
                }}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-violet-950/85 via-fuchsia-950/15 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5">
                <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                  <Store className="h-3 w-3" />
                  {selected.cuisine}
                </span>
                <h1 className="text-2xl font-extrabold text-white drop-shadow-sm">{selected.name}</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-mono text-gray-600">
                    {selected.id}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  {selected.city} · Hours {selected.open_hours}
                </p>
                <p className="mt-1.5 text-xs text-gray-400">{selected.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {selected.rating}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    selected.is_open ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {selected.is_open ? 'Open' : 'Closed'}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Filtered for {selected.applied_diet?.toUpperCase()}
              </span>
              {selected.excluded_by_safety_count > 0 && (
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600">
                  {selected.excluded_by_safety_count} dish(es) hidden for your safety
                </span>
              )}
            </div>
          </div>

          {addError && (
            <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
              {addError}
            </div>
          )}

          {menuLoading ? (
            <p className="text-sm text-gray-500">Loading safe menu…</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {(selected.dishes || []).map((dish, index) => (
                <div
                  key={dish.id}
                  style={{ animationDelay: `${Math.min(index * 55, 330)}ms` }}
                  className="restaurant-card group flex flex-col overflow-hidden rounded-2xl border border-violet-100 bg-white p-0 shadow-sm transition hover:-translate-y-0.5 hover:border-twiggy-200 hover:shadow-lg"
                >
                  <div className="relative h-36 overflow-hidden bg-violet-100">
                    <img
                      src={getDishImage(dish.name)}
                      alt={dish.name}
                      loading="eager"
                      onError={(event) => {
                        event.currentTarget.onerror = null
                        event.currentTarget.src = getDishIllustration(dish.name)
                      }}
                      className="h-full w-full object-cover transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-violet-950/45 to-transparent" />
                    <span className="absolute bottom-3 left-3 rounded-full border border-white/30 bg-black/25 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                      {dish.name}
                    </span>
                    {!getDishPhoto(dish.name) && (
                      <span className="absolute right-3 top-3 rounded-full border border-white/30 bg-black/25 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                        Illustration
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <DietBadge vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                        <SpiceIndicator level={dish.spice_level} />
                      </div>
                      <h3 className="text-sm font-bold text-gray-900">{dish.name}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                        <span className="font-mono text-gray-400">{dish.id}</span>
                        <span>· {dish.prep_minutes} min prep</span>
                        {dish.eta_minutes && <span>· ~{dish.eta_minutes} min ETA</span>}
                        <span>· ★ {dish.rating}</span>
                      </div>
                      {dish.allergens?.length > 0 && (
                        <p className="mt-1.5 text-[10px] text-gray-400">
                          Allergens: {dish.allergens.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-violet-50 pt-3">
                      <span className="text-sm font-extrabold text-gray-900">₹{dish.price}</span>
                      <button
                        disabled={!selected.is_open}
                        onClick={() => handleAdd(dish.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-twiggy-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-twiggy-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add to cart
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Restaurants</h1>
          <p className="text-sm text-gray-500">
            Explore all 120 Twiggy partner kitchens with automatic diet & allergen menu filtering.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2">
            <Search className="h-4 w-4 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()}
              placeholder="Search restaurant name or ID…"
              className="flex-1 text-sm focus:outline-none"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All cities' : c}
              </option>
            ))}
          </select>
          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium"
          >
            {CUISINES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All cuisines' : c}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="rounded text-twiggy-500"
            />
            Open only
          </label>
        </div>

        {/* Grid */}
        {loading ? (
          <p className="py-10 text-center text-sm text-gray-400">Loading restaurants…</p>
        ) : restaurants.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-400">No restaurants matched your filters.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((r, index) => (
              <button
                key={r.id}
                onClick={() => openMenu(r)}
                style={{ animationDelay: `${Math.min(index * 45, 360)}ms` }}
                className="restaurant-card group overflow-hidden rounded-2xl border border-violet-100 bg-white p-0 text-left shadow-sm transition hover:-translate-y-1 hover:border-twiggy-300 hover:shadow-xl hover:shadow-violet-950/15 cursor-pointer"
              >
                <div className="relative h-40 overflow-hidden bg-violet-100">
                  <img
                    src={getRestaurantExteriorPhoto(r.id)}
                    alt={`Restaurant exterior for ${r.name}`}
                    loading="eager"
                    onError={(event) => {
                      event.currentTarget.onerror = null
                      event.currentTarget.src = getRestaurantExteriorPhoto(`${r.id}-fallback`)
                    }}
                    className="h-full w-full object-cover transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-gray-950/75 via-transparent to-gray-950/15" />
                  <span className="absolute bottom-3 left-3 rounded-full border border-white/20 bg-black/25 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                    {r.cuisine} · Restaurant exterior
                  </span>
                  <span className="absolute right-3 top-3 inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/95 px-2 py-1 text-[11px] font-extrabold text-amber-700 shadow-sm">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {r.rating}
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-extrabold text-gray-900">{r.name}</h3>
                      <p className="mt-0.5 text-[11px] text-gray-500">{r.city} · {r.id}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${r.is_open ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                      {r.is_open ? 'Open' : 'Closed'}
                    </span>
                  </div>
                  {r.description && <p className="mt-2 line-clamp-2 min-h-8 text-[11px] leading-relaxed text-gray-500">{r.description}</p>}
                  <div className="mt-3 flex items-center justify-between border-t border-violet-50 pt-2.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-gray-600">
                      <Clock className="h-3 w-3 text-twiggy-500" />
                      {r.eta_minutes} min · From ₹{r.min_dish_price}
                    </span>
                    <span className="font-semibold text-twiggy-700">View menu <span aria-hidden="true">→</span></span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
