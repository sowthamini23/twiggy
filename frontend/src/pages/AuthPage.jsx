import { Moon, ShieldCheck, Sparkles, Sun, UtensilsCrossed } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { extractErrorMessage } from '../services/api'

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai']
const ALLERGEN_OPTIONS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish']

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
    <div className="auth-shell flex min-h-screen bg-gradient-to-br from-violet-50 via-white to-violet-50/60">
      {/* Left hero panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-violet-700 via-twiggy-600 to-violet-400 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <div>
            <p className="text-2xl font-extrabold tracking-tight">Twiggy</p>
            <p className="text-xs text-violet-100">with Genie AI Assistant</p>
          </div>
        </div>

        <div className="space-y-5 max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight">
            Natural-language food ordering you can trust.
          </h1>
          <p className="text-sm text-violet-50 leading-relaxed">
            Browse 120 restaurants and 3,000 dishes across 6 Indian cities through Genie or any external
            MCP-compatible AI assistant. Every diet, allergen, budget, and confirmation check is enforced
            in backend code.
          </p>
          <div className="space-y-2.5 pt-2 text-xs text-violet-50">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-200" />
              <span>Real Gemini function calling over 9 official MCP tools</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-amber-200" />
              <span>Prompt-injection defense & single-use confirmation IDs</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-violet-100/80">Twiggy + Genie · Streamable HTTP MCP Endpoint at /mcp</p>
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
        <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-xl shadow-gray-200/60 border border-gray-100">
          <div className="flex items-center gap-2 mb-6 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-twiggy-500 text-white">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold text-gray-900">Twiggy + Genie</span>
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
              className="w-full rounded-xl bg-twiggy-500 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-twiggy-600 disabled:bg-gray-300 cursor-pointer"
            >
              {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in to Twiggy' : 'Create account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
