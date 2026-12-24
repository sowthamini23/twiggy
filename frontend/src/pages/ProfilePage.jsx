import { CheckCircle2, MapPin, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { createAddress, deleteAddress, extractErrorMessage, updatePreferences, updateProfile } from '../services/api'

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai']
const ALLERGEN_OPTIONS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish']

export default function ProfilePage({ user, onUserUpdated }) {
  const [name, setName] = useState(user?.name || '')
  const [city, setCity] = useState(user?.profile?.city || 'Bengaluru')
  const [diet, setDiet] = useState(user?.profile?.diet || 'veg')
  const [allergens, setAllergens] = useState(user?.profile?.allergens || [])
  const [budget, setBudget] = useState(user?.profile?.default_budget ?? '')
  const [phone, setPhone] = useState(user?.profile?.phone || '')
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferences?.preferred_language || 'auto')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [error, setError] = useState('')

  const [newLabel, setNewLabel] = useState('Work')
  const [newLine1, setNewLine1] = useState('')
  const [newCity, setNewCity] = useState(user?.profile?.city || 'Bengaluru')

  const toggleAllergen = (a) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setSavedMsg('')
    setError('')
    try {
      await updateProfile({
        name,
        city,
        diet,
        allergens,
        default_budget: budget ? Number(budget) : null,
        phone: phone || null,
      })
      await updatePreferences({ preferred_language: preferredLanguage })
      const updated = await updateProfile({})
      onUserUpdated(updated)
      setSavedMsg('Profile, safety settings, and language preference saved!')
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save profile.'))
    } finally {
      setSaving(false)
    }
  }

  const handleAddAddress = async (e) => {
    e.preventDefault()
    if (!newLine1.trim()) return
    try {
      await createAddress({ label: newLabel, line1: newLine1, city: newCity, is_default: true })
      setNewLine1('')
      const updated = await updateProfile({})
      onUserUpdated(updated)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not add address.'))
    }
  }

  const handleDeleteAddress = async (id) => {
    await deleteAddress(id)
    const updated = await updateProfile({})
    onUserUpdated(updated)
  }

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900">Profile & Safety Settings</h1>
          <p className="text-sm text-gray-500">
            Genie and the MCP server strictly enforce your diet, allergen exclusions, and budget in backend code.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none"
              />
            </div>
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
              <label className="mb-1 block text-xs font-semibold text-gray-700">Dietary Preference</label>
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
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Default Budget (₹)</label>
              <input
                type="number"
                min="50"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="500"
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">Genie reply language</label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-twiggy-400 focus:outline-none"
              >
                <option value="auto">Automatic · match my message</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
              </select>
              <p className="mt-1 text-[11px] text-gray-500">Used for chat and voice replies. Automatic mode follows the language you use.</p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-700">Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm focus:border-twiggy-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
              <ShieldCheck className="h-4 w-4 text-twiggy-500" />
              Allergens to strictly exclude
            </label>
            <div className="flex flex-wrap gap-2">
              {ALLERGEN_OPTIONS.map((a) => {
                const active = allergens.includes(a)
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active ? 'bg-rose-500 text-white shadow-xs' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                )
              })}
            </div>
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}
          {savedMsg && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-twiggy-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-twiggy-600 disabled:bg-gray-300 cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </form>

        {/* Saved addresses */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-gray-900">Saved Delivery Addresses</h2>
          <div className="space-y-2">
            {(user?.addresses || []).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl bg-gray-50 px-3.5 py-2.5 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-twiggy-500 mt-0.5" />
                  <div>
                    <p className="font-bold text-gray-900">
                      {a.label} {a.is_default && <span className="ml-1 text-[10px] text-emerald-600">(Default)</span>}
                    </p>
                    <p className="text-gray-500">
                      {a.line1}, {a.city}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteAddress(a.id)}
                  className="rounded p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label"
              className="w-24 rounded-xl border border-gray-200 px-3 py-2 text-xs"
            />
            <input
              value={newLine1}
              onChange={(e) => setNewLine1(e.target.value)}
              placeholder="Street / Flat / Landmark"
              className="flex-1 min-w-[160px] rounded-xl border border-gray-200 px-3 py-2 text-xs"
            />
            <select
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              className="rounded-xl border border-gray-200 px-2.5 py-2 text-xs"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-gray-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-gray-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>

        {/* Remembered preferences */}
        {user?.preferences && (
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs space-y-2">
            <h2 className="text-sm font-bold text-gray-900">Remembered Preferences</h2>
            <p className="text-xs text-gray-500">
              Learned from past orders. These hints never override your diet or allergen restrictions.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(user.preferences.favorite_cuisines || []).length > 0 ? (
                user.preferences.favorite_cuisines.map((c) => (
                  <span key={c} className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-twiggy-700">
                    {c}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-400">None learned yet.</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
