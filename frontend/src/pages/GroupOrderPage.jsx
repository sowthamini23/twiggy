import { useCallback, useEffect, useState } from 'react'
import { UsersRound, UtensilsCrossed } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { addGroupCartItemApi, fetchGroupCartApi, fetchRestaurantMenu } from '../services/api'

export default function GroupOrderPage() {
  const { shareToken } = useParams()
  const [cart, setCart] = useState(null)
  const [menu, setMenu] = useState([])
  const [error, setError] = useState('')
  const [busyDish, setBusyDish] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const result = await fetchGroupCartApi(shareToken)
      setCart(result)
      if (result.restaurant_id) {
        const restaurant = await fetchRestaurantMenu(result.restaurant_id, { safe_only: true })
        setMenu(restaurant.dishes || [])
      }
      setError('')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not open this group order. Sign in and check that the link is still valid.')
    }
  }, [shareToken])

  useEffect(() => { refresh() }, [refresh])

  const addDish = async (dishId) => {
    setBusyDish(dishId)
    try {
      setCart(await addGroupCartItemApi(shareToken, dishId))
      setError('')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not add this dish.')
    } finally {
      setBusyDish(null)
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-white px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-950 via-fuchsia-950 to-rose-950 p-6 text-white shadow-xl shadow-violet-950/15 sm:p-8">
          <img
            src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-violet-950/90 via-fuchsia-950/75 to-rose-950/60" />
          <div className="relative z-10 flex items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-pink-100">
                <UsersRound className="h-3.5 w-3.5" /> Twiggy group order
              </p>
              <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Good food is better together.</h1>
              <p className="mt-1 max-w-xl text-xs text-pink-50 sm:text-sm">
                Add your favorites to the shared feast. The organizer reviews everything and confirms the order.
              </p>
            </div>
            <UtensilsCrossed className="float-gently mb-1 hidden h-12 w-12 shrink-0 text-pink-100 sm:block" />
          </div>
        </header>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
        {cart && <section className="rounded-3xl border border-violet-100 bg-white p-5 shadow-lg shadow-violet-950/5">
          <h2 className="font-bold text-gray-900">{cart.restaurant_name || 'Shared cart'} · {cart.item_count} item(s)</h2>
          <div className="mt-2 divide-y divide-gray-100">
            {cart.items.map((item) => <div key={item.dish_id} className="flex justify-between py-2 text-sm text-gray-700"><span>{item.quantity} × {item.dish_name}</span><span>₹{item.line_total.toFixed(2)}</span></div>)}
          </div>
          <div className="mt-3 flex justify-between border-t border-gray-100 pt-3 text-sm font-bold text-gray-900"><span>Subtotal</span><span>₹{cart.subtotal.toFixed(2)}</span></div>
        </section>}
        {menu.length > 0 && <section className="rounded-3xl border border-violet-100 bg-white p-5 shadow-lg shadow-violet-950/5">
          <h2 className="font-bold text-gray-900">Safe menu · {cart?.restaurant_name}</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {menu.map((dish, index) => <div key={dish.id} style={{ animationDelay: `${Math.min(index * 55, 330)}ms` }} className="restaurant-card flex items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-violet-50/40 p-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-gray-900">{dish.name}</p><p className="text-xs text-gray-500">₹{dish.price} · {dish.veg_type} · spice {dish.spice_level}/5</p></div>
              <button disabled={busyDish === dish.id} onClick={() => addDish(dish.id)} className="rounded-xl bg-twiggy-500 px-3 py-1.5 text-xs font-bold text-white transition hover:-translate-y-0.5 hover:bg-twiggy-600 disabled:opacity-50">{busyDish === dish.id ? 'Adding…' : 'Add'}</button>
            </div>)}
          </div>
        </section>}
      </div>
    </div>
  )
}
