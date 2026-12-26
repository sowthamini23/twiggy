import axios from 'axios'

const API_BASE = (import.meta.env.DEV
  ? ''
  : import.meta.env.API_URL || import.meta.env.VITE_API_BASE_URL || ''
).replace(/\/+$/, '')

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('twiggy_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export function getStoredToken() {
  return localStorage.getItem('twiggy_token')
}

// Order SSE uses EventSource, which cannot set Authorization headers; the route accepts a short-lived session token query parameter.
export function subscribeOrderStatus(orderId, onUpdate) {
  const token = getStoredToken()
  const params = new URLSearchParams()
  if (token) params.set('token', token)
  const suffix = params.toString() ? `?${params.toString()}` : ''
  const source = new EventSource(`${API_BASE}/api/orders/${encodeURIComponent(orderId)}/stream${suffix}`)
  source.addEventListener('order_update', (event) => {
    try { onUpdate(JSON.parse(event.data)) } catch { /* Ignore malformed SSE payloads. */ }
  })
  source.onerror = () => source.close()
  return () => source.close()
}

export function extractErrorMessage(err, fallback = 'Something went wrong.') {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => {
        if (typeof item === 'string') return item
        if (item && typeof item.msg === 'string') {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null
          return field ? `${field}: ${item.msg}` : item.msg
        }
        return null
      })
      .filter(Boolean)
    if (msgs.length > 0) return msgs.join(' · ')
  }
  return err?.message || fallback
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('twiggy_token', token)
  else localStorage.removeItem('twiggy_token')
}

// Auth
export const registerUser = (payload) => api.post('/api/auth/register', payload).then((r) => r.data)
export const loginUser = (payload) => api.post('/api/auth/login', payload).then((r) => r.data)
export const fetchMe = () => api.get('/api/auth/me').then((r) => r.data)

// Profile & Addresses
export const updateProfile = (payload) => api.put('/api/profile', payload).then((r) => r.data)
export const createAddress = (payload) => api.post('/api/addresses', payload).then((r) => r.data)
export const deleteAddress = (id) => api.delete(`/api/addresses/${id}`)
export const updatePreferences = (payload) => api.put('/api/preferences', payload).then((r) => r.data)

// Restaurants & Dishes
export const fetchRestaurants = (params) => api.get('/api/restaurants', { params }).then((r) => r.data)
export const fetchRestaurantMenu = (id, params) => api.get(`/api/restaurants/${id}/menu`, { params }).then((r) => r.data)

// Cart
export const fetchCart = () => api.get('/api/cart').then((r) => r.data)
export const estimateCartNutritionApi = () => api.post('/api/cart/nutrition-estimate').then((r) => r.data)
export const addToCartApi = (dish_id, quantity = 1, replace_existing_restaurant = false) =>
  api.post('/api/cart/items', { dish_id, quantity, replace_existing_restaurant }).then((r) => r.data)
export const updateCartItemApi = (dish_id, quantity) =>
  api.patch(`/api/cart/items/${dish_id}`, { quantity }).then((r) => r.data)
export const removeCartItemApi = (dish_id) => api.delete(`/api/cart/items/${dish_id}`).then((r) => r.data)
export const clearCartApi = () => api.delete('/api/cart').then((r) => r.data)
export const createGroupShareApi = () => api.post('/api/cart/group-share').then((r) => r.data)
export const fetchGroupCartApi = (token) => api.get(`/api/cart/group/${encodeURIComponent(token)}`).then((r) => r.data)
export const addGroupCartItemApi = (token, dish_id, quantity = 1) =>
  api.post(`/api/cart/group/${encodeURIComponent(token)}/items`, { dish_id, quantity }).then((r) => r.data)

// Orders
export const previewOrderApi = (max_budget) =>
  api.post('/api/orders/preview', null, { params: max_budget ? { max_budget } : undefined }).then((r) => r.data)
export const placeOrderApi = (payload) => api.post('/api/orders', payload).then((r) => r.data)
export const fetchOrders = () => api.get('/api/orders').then((r) => r.data)
export const cancelOrderApi = (orderId, reason) =>
  api.post(`/api/orders/${orderId}/cancel`, { reason }).then((r) => r.data)

// Conversations
export const fetchConversations = () => api.get('/api/conversations').then((r) => r.data)
export const fetchConversationDetail = (id) => api.get(`/api/conversations/${id}`).then((r) => r.data)
export const deleteConversationApi = (id) => api.delete(`/api/conversations/${id}`)

// SSE: Chat Streaming via fetch ReadableStream (supports POST + Authorization header)
export async function streamGenieChat({ message, conversationId, onEvent, signal }) {
  const token = getStoredToken()
  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token ? `Bearer ${token}` : '',
    },
    body: JSON.stringify({ message, conversation_id: conversationId || null }),
    signal,
  })

  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const errData = await res.json()
      detail = errData.detail || detail
    } catch {
      // ignore
    }
    throw new Error(detail)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const chunks = buffer.split(/\r?\n\r?\n/)
    buffer = chunks.pop() || ''

    for (const chunk of chunks) {
      if (!chunk.trim()) continue
      let eventName = 'message'
      let dataLines = []
      for (const line of chunk.split(/\r?\n/)) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim())
        }
      }
      if (dataLines.length > 0) {
        const raw = dataLines.join('\n')
        try {
          onEvent(eventName, JSON.parse(raw))
        } catch {
          onEvent(eventName, { text: raw })
        }
      }
    }
  }
}

// SSE: Live Order Status Stream
export function subscribeOrderStream(orderId, onUpdate, onError) {
  const token = getStoredToken()
  if (!token || !orderId) return () => {}
  const url = `${API_BASE}/api/orders/${encodeURIComponent(orderId)}/stream?token=${encodeURIComponent(token)}`
  const es = new EventSource(url)
  es.addEventListener('order_update', (e) => {
    try {
      onUpdate(JSON.parse(e.data))
    } catch {
      // ignore malformed event
    }
  })
  es.onerror = () => {
    if (onError) onError()
  }
  return () => es.close()
}
