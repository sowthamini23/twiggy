import { Moon, ShieldCheck, Sparkles, Sun, UtensilsCrossed } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { extractErrorMessage } from '../services/api'
import { getDishPhoto } from '../services/foodPhotography'

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai']
const ALLERGEN_OPTIONS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish']
const HERO_DISHES = [
  { name: 'Masala Dosa', note: 'crisp, golden, gone in seconds' },
  { name: 'Hyderabadi Chicken Biryani', note: 'the main-character energy' },
  { name: 'Pav Bhaji', note: 'butter. spice. happy.' },
]

export default function AuthPage({ darkMode, onToggleTheme }) {
  const { login, register } = useAuth()
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [city, setCity] = useState('Bengaluru')
  const [diet, setDiet] = useState('veg')
  const [allergens, setAllergens] = useState([])
  const [budget, setBudget] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const toggleAllergen = (a) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register({
          name,
          email,
          password,
          city,
          diet,
          allergens,
          default_budget: budget ? Number(budget) : null,
        })
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Authentication failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell rise-in flex min-h-screen bg-gradient-to-br from-violet-50 via-white to-pink-50">
      <div className="auth-showcase relative hidden overflow-hidden bg-[#21102f] p-8 text-white lg:flex lg:w-[56%] lg:flex-col lg:justify-between xl:p-12">
        <div className="auth-showcase-orbit absolute -right-40 top-20 h-[34rem] w-[34rem] rounded-full border border-fuchsia-200/15" />
        <div className="auth-showcase-orbit auth-showcase-orbit--inner absolute -right-20 top-40 h-[26rem] w-[26rem] rounded-full border border-pink-200/15" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_18%_82%,rgba(225,29,119,0.35),transparent_42%),radial-gradient(ellipse_at_90%_10%,rgba(139,92,246,0.38),transparent_40%)]" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur-sm">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <div>
            <p className="text-2xl font-extrabold tracking-tight">Twiggy</p>
            <p className="text-xs text-pink-100">with Genie AI Assistant</p>
          </div>
        </div>

        <div className="relative z-10 grid flex-1 grid-cols-[1fr_.9fr] items-center gap-3 py-8">
          <div className="relative z-20 space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-pink-100 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-pink-200" />
              Your cravings, upgraded
            </span>
            <h1 className="max-w-lg text-5xl font-black leading-[0.98] tracking-[-0.06em] xl:text-7xl">
              Crave it.
              <span className="block text-[#ff9fce]">Genie it.</span>
            </h1>
            <p className="max-w-sm text-sm leading-relaxed text-violet-100">
              Tell Genie what sounds good. Get real menu picks that respect your diet, allergies and budget.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-[10px] font-bold uppercase tracking-wider">
              <span className="rounded-full bg-white/10 px-3 py-2 text-pink-100 ring-1 ring-white/15">Your rules, first</span>
              <span className="rounded-full bg-white/10 px-3 py-2 text-pink-100 ring-1 ring-white/15">You confirm every order</span>
            </div>
          </div>

          <div className="relative h-[390px] min-w-0 xl:h-[470px]" aria-label="Featured Twiggy dishes">
            {HERO_DISHES.map((dish, index) => (
              <figure
                key={dish.name}
                className={`hero-food-card hero-food-card--${index + 1} absolute overflow-hidden rounded-[1.4rem] border-4 border-white shadow-2xl shadow-black/30`}
              >
                <img src={getDishPhoto(dish.name)} alt={dish.name} className="h-full w-full object-cover" />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1a0d24]/95 via-[#1a0d24]/65 to-transparent px-3 pb-3 pt-10">
                  <p className="text-sm font-extrabold leading-tight text-white">{dish.name}</p>
                  <p className="mt-0.5 text-[9px] font-medium text-pink-100">{dish.note}</p>
                </figcaption>
              </figure>
            ))}
            <div className="market-drift absolute right-1 top-2 z-10 grid h-[4.5rem] w-[4.5rem] place-items-center rounded-full bg-[#ffb84d] text-center text-[9px] font-black uppercase leading-tight tracking-wider text-violet-950 shadow-lg shadow-black/20">
              good<br />mood<br />food
            </div>
            <div className="float-gently absolute bottom-1 left-0 z-10 grid h-12 w-12 place-items-center rounded-2xl border border-white/20 bg-white/15 text-2xl shadow-lg backdrop-blur-sm" aria-hidden="true">
              ✦
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3 text-[10px] text-violet-200">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-pink-200" /> Smart picks. Safer orders.</span>
          <span>Twiggy + Genie · MCP ready</span>
        </div>
      </div>

      {/* Right form panel */}
      <div className="relative flex flex-1 items-center justify-center p-6">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
          title={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
          className="absolute right-5 top-5 rounded-xl border border-gray-200 bg-white p-2.5 text-gray-600 shadow-sm hover:bg-gray-50"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <div className="w-full max-w-md overflow-hidden rounded-3xl border border-violet-100 bg-white p-7 shadow-2xl shadow-violet-950/15">
          <div className="-mx-7 -mt-7 mb-6 h-40 overflow-hidden relative lg:hidden">
            <img
              src={getDishPhoto('Masala Dosa')}
              alt="Masala dosa"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-violet-950/90 via-fuchsia-950/60 to-rose-950/30" />
            <div className="relative flex h-full flex-col justify-end p-5 text-white">
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                  <UtensilsCrossed className="h-4 w-4" />
                </div>
                <span className="font-extrabold">Twiggy + Genie</span>
              </div>
              <p className="text-lg font-black tracking-tight text-pink-50">Crave it. Genie it.</p>
            </div>
          </div>

          <div className="mb-6 flex rounded-xl bg-gray-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError('')
              }}
              className={`flex-1 rounded-lg py-2 transition cursor-pointer ${
                mode === 'login' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError('')
              }}
              className={`flex-1 rounded-lg py-2 transition cursor-pointer ${
                mode === 'register' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">Full name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Password</label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
              />
            </div>

            {mode === 'register' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">City</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-twiggy-400 focus:outline-none"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-twiggy-400 focus:outline-none"
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Vegetarian</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Allergens to exclude
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = allergens.includes(a)
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-rose-500 text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {a.replace('_', ' ')}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Default budget (₹, optional)
                  </label>
                  <input
                    type="number"
                    min="50"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="500"
                    className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
                  />
                </div>
              </>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="glow-breathe w-full rounded-xl bg-twiggy-500 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-twiggy-600 disabled:animate-none disabled:bg-gray-300 cursor-pointer"
            >
              {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in to Twiggy' : 'Create account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
