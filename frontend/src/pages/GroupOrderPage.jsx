import { useCallback, useEffect, useState } from 'react'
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
    <div className="h-full overflow-y-auto bg-gray-50 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-violet-600">Twiggy group order</p>
          <h1 className="mt-1 text-2xl font-extrabold text-gray-900">Add your dishes</h1>
          <p className="mt-1 text-sm text-gray-600">Items go into the organizer’s cart. The organizer reviews and confirms the order.</p>
        </header>
        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
        {cart && <section className="rounded-2xl border border-gray-200 bg-white p-4">
          <h2 className="font-bold text-gray-900">{cart.restaurant_name || 'Shared cart'} · {cart.item_count} item(s)</h2>
          <div className="mt-2 divide-y divide-gray-100">
            {cart.items.map((item) => <div key={item.dish_id} className="flex justify-between py-2 text-sm text-gray-700"><span>{item.quantity} × {item.dish_name}</span><span>₹{item.line_total.toFixed(2)}</span></div>)}
          </div>
          <div className="mt-3 flex justify-between border-t border-gray-100 pt-3 text-sm font-bold text-gray-900"><span>Subtotal</span><span>₹{cart.subtotal.toFixed(2)}</span></div>
        </section>}
        {menu.length > 0 && <section className="rounded-2xl border border-gray-200 bg-white p-4">
          <h2 className="font-bold text-gray-900">Safe menu · {cart?.restaurant_name}</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {menu.map((dish) => <div key={dish.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-gray-900">{dish.name}</p><p className="text-xs text-gray-500">₹{dish.price} · {dish.veg_type} · spice {dish.spice_level}/5</p></div>
              <button disabled={busyDish === dish.id} onClick={() => addDish(dish.id)} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busyDish === dish.id ? 'Adding…' : 'Add'}</button>
            </div>)}
          </div>
        </section>}
      </div>
    </div>
  )
}
