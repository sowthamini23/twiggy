import { ArrowLeft, Clock, Plus, Search, ShieldCheck, Star, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DietBadge, SpiceIndicator } from '../components/DietBadge'
import { extractErrorMessage, fetchRestaurantMenu, fetchRestaurants } from '../services/api'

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

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-extrabold text-gray-900">{selected.name}</h1>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-mono text-gray-600">
                    {selected.id}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  {selected.cuisine} · {selected.city} · Hours {selected.open_hours}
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(selected.dishes || []).map((dish) => (
                <div
                  key={dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 hover:border-twiggy-200 transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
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
                  <div className="mt-3 flex items-center justify-between">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {restaurants.map((r) => (
              <button
                key={r.id}
                onClick={() => openMenu(r)}
                className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 text-left shadow-2xs transition hover:border-twiggy-300 hover:shadow-md cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-twiggy-500">
                        <Store className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-gray-900">{r.name}</h3>
                        <p className="text-[11px] text-gray-400 font-mono">{r.id}</p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {r.rating}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-gray-600">
                    {r.cuisine} · {r.city}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-gray-600">
                    <Clock className="h-3 w-3 text-gray-400" />
                    {r.eta_minutes} min · From ₹{r.min_dish_price}
                  </span>
                  <span className={r.is_open ? 'font-bold text-emerald-600' : 'font-bold text-rose-500'}>
                    {r.is_open ? 'Open' : 'Closed'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
