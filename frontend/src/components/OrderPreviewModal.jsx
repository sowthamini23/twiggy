import { AlertTriangle, CheckCircle2, Clock, MapPin, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'

export default function OrderPreviewModal({ preview, onClose, onConfirm, submitting, error }) {
  const [explicitChecked, setExplicitChecked] = useState(false)
  const [highValueChecked, setHighValueChecked] = useState(false)

  if (!preview) return null

  const needsHighValue = Boolean(preview.requires_high_value_confirmation)
  const canConfirm = explicitChecked && (!needsHighValue || highValueChecked) && !submitting

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden border border-gray-100">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 bg-violet-50/50">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-twiggy-500" />
            <h2 className="text-base font-bold text-gray-900">Confirm Your Order</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4 space-y-4">
          {/* Restaurant & delivery */}
          <div className="rounded-xl bg-gray-50 p-3.5 space-y-2 border border-gray-100">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-sm text-gray-900">{preview.restaurant_name}</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-gray-700 ring-1 ring-gray-200">
                <Clock className="h-3 w-3 text-twiggy-500" />
                {preview.eta_minutes} min ETA
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-gray-500">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400" />
              {preview.delivery_address} ({preview.distance_km} km)
            </p>
          </div>

          {/* Items */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Items</p>
            <div className="divide-y divide-gray-100 rounded-xl border border-gray-100">
              {preview.items.map((item) => (
                <div key={item.dish_id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-gray-900">
                      {item.quantity} × {item.dish_name}
                    </p>
                    <p className="text-xs text-gray-400">₹{item.unit_price.toFixed(2)} each</p>
                  </div>
                  <span className="font-semibold text-gray-900">₹{item.line_total.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Price breakdown */}
          <div className="space-y-1.5 rounded-xl bg-gray-50 p-3.5 text-sm border border-gray-100">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>₹{preview.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>GST (5%)</span>
              <span>₹{preview.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Delivery fee</span>
              <span>₹{preview.delivery_fee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Packaging fee</span>
              <span>₹{preview.packaging_fee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Platform fee</span>
              <span>₹{preview.platform_fee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-gray-900">
              <span>Total</span>
              <span>₹{preview.total.toFixed(2)}</span>
            </div>
          </div>

          {/* Warnings */}
          {preview.warnings?.length > 0 && (
            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 border border-amber-200 space-y-1">
              {preview.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Backend confirmation ID metadata */}
          <div className="text-[11px] text-gray-400 flex items-center justify-between bg-gray-50 px-3 py-1.5 rounded-lg">
            <span>Confirmation ID: <code className="text-gray-600">{preview.confirmation_id.slice(0, 18)}…</code></span>
            <span>Single-use · Expiring</span>
          </div>

          {/* Explicit checkboxes */}
          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-gray-700">
              <input
                type="checkbox"
                checked={explicitChecked}
                onChange={(e) => setExplicitChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-twiggy-500 focus:ring-twiggy-500"
              />
              <span>I explicitly confirm placing this order for <strong>₹{preview.total.toFixed(2)}</strong>.</span>
            </label>

            {needsHighValue && (
              <label className="flex items-start gap-2.5 cursor-pointer rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800 border border-rose-200">
                <input
                  type="checkbox"
                  checked={highValueChecked}
                  onChange={(e) => setHighValueChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                />
                <span>
                  <strong>Additional high-value confirmation:</strong> This order exceeds ₹
                  {preview.high_value_threshold || 2000}. I approve the full amount.
                </span>
              </label>
            )}
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3.5 bg-gray-50">
          <button
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200/70 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            disabled={!canConfirm}
            onClick={() =>
              onConfirm({
                confirmation_id: preview.confirmation_id,
                explicit_user_confirmation: true,
                high_value_confirmed: needsHighValue ? highValueChecked : false,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition ${
              canConfirm
                ? 'bg-twiggy-500 hover:bg-twiggy-600 shadow-sm cursor-pointer'
                : 'bg-gray-300 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'Placing order…' : 'Confirm & Place Order'}
          </button>
        </div>
      </div>
    </div>
  )
}
