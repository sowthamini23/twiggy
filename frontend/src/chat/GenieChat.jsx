import { AlertCircle, CloudSun, Mic, MicOff, Send, Share2, ShieldCheck, Sparkles, Utensils, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createGroupShareApi, streamGenieChat, subscribeOrderStatus } from '../services/api'
import ChatMessage from './ChatMessage'

const SUGGESTED_PROMPTS = [
  'Order something spicy under ₹300 arriving in 30 mins',
  'Find Jain-friendly lunch without peanuts',
  'Suggest a top-rated dinner near me',
  'Show my cart',
]

const CRAVING_CARDS = [
  {
    title: 'Crispy & cozy',
    mood: 'DOSA MOOD',
    photo: 'photo-1630384060421-cb20d0e0649d',
    prompt: 'Find safe, available dosa options in my city.',
  },
  {
    title: 'Biryani bliss',
    mood: 'BIG COMFORT',
    photo: 'photo-1589301760014-d929f3979dbc',
    prompt: 'Show me safe, available biryani options that fit my saved budget.',
  },
  {
    title: 'Sweet little treat',
    mood: 'DESSERT TIME',
    photo: 'photo-1563805042-7684c019e1cb',
    prompt: 'Find a highly rated dessert that fits my saved dietary and allergen preferences.',
  },
]

function formatGenieError(message) {
  const text = String(message || '')
  if (/RESOURCE_EXHAUSTED|quota exceeded|rate.?limit|\b429\b/i.test(text)) {
    return 'Genie AI is temporarily unavailable because the Gemini API daily quota has been reached. Voice transcription worked, but ordering needs Genie. Try again after the quota resets, or raise the Gemini API limit in Google AI Studio.'
  }
  return text || 'Genie ran into an error. Please try again.'
}

export default function GenieChat({
  user,
  conversationId,
  messages,
  setMessages,
  onConversationCreated,
  onCartUpdated,
  onQuickAddDish,
  onOrderStatusUpdate,
  onOpenPreview,
}) {
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState(null)
  const [listening, setListening] = useState(false)
  const [voiceReplies, setVoiceReplies] = useState(false)
  const [sharedLink, setSharedLink] = useState('')
  const recognitionRef = useRef(null)
  const spokenMessageRef = useRef(null)
  const bottomRef = useRef(null)
  const orderStreamsRef = useRef(new Map())

  useEffect(() => {
    const knownOrders = new Set()
    for (const msg of messages) {
      for (const event of msg.tool_events || []) {
        const order = event.tool === 'place_order' ? (event.result || event.data)?.order : null
        const currentStatus = msg.live_order_update?.status || order?.status
        if (!order?.id || knownOrders.has(order.id) || ['DELIVERED', 'CANCELLED'].includes(currentStatus)) continue
        knownOrders.add(order.id)
        if (orderStreamsRef.current.has(order.id)) continue
        let lastStatus = currentStatus
        const close = subscribeOrderStatus(order.id, (update) => {
          if (lastStatus !== update.status) {
            onOrderStatusUpdate?.(update)
            lastStatus = update.status
          }
          setMessages((prev) => prev.map((item) => item.id === msg.id
            ? { ...item, live_order_update: update }
            : item))
          if (['DELIVERED', 'CANCELLED'].includes(update.status)) {
            close()
            orderStreamsRef.current.delete(order.id)
          }
        })
        orderStreamsRef.current.set(order.id, close)
      }
    }
  }, [messages, setMessages, onOrderStatusUpdate])

  useEffect(() => () => {
    orderStreamsRef.current.forEach((close) => close())
    orderStreamsRef.current.clear()
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (!voiceReplies || !('speechSynthesis' in window)) return
    const latest = [...messages].reverse().find((message) => message.role === 'assistant' && !message.streaming && message.content)
    if (!latest || spokenMessageRef.current === latest.id) return
    spokenMessageRef.current = latest.id
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(latest.content)
    const languagePreference = user?.preferences?.preferred_language || 'auto'
    utterance.lang = languagePreference === 'hi'
      ? 'hi-IN'
      : languagePreference === 'en'
        ? 'en-IN'
        : /[\u0900-\u097F]/.test(latest.content) ? 'hi-IN' : 'en-IN'
    window.speechSynthesis.speak(utterance)
  }, [messages, voiceReplies])

  const startVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser. Try Chrome or Edge.')
      return
    }
    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }
    const recognition = new SpeechRecognition()
    const finalSegments = new Map()
    let recognitionFailed = false
    const languagePreference = user?.preferences?.preferred_language || 'auto'
    recognition.lang = languagePreference === 'hi' ? 'hi-IN' : 'en-IN'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      for (let index = event.resultIndex || 0; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result?.[0]?.transcript?.trim()
        if (result?.isFinal && transcript) finalSegments.set(index, transcript)
      }
    }
    recognition.onerror = () => {
      recognitionFailed = true
      setError('Could not hear that. Please try again or type your request.')
    }
    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
      const transcript = [...finalSegments.entries()]
        .sort(([left], [right]) => left - right)
        .map(([, segment]) => segment)
        .join(' ')
        .trim()
      if (!recognitionFailed && transcript) sendMessage(transcript)
    }
    recognitionRef.current = recognition
    setListening(true)
    recognition.start()
  }

  const suggestNow = async () => {
    const hour = new Date().getHours()
    const meal = hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 19 ? 'snack' : 'dinner'
    let weatherHint = ''
    try {
      const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 }))
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${position.coords.latitude}&longitude=${position.coords.longitude}&current=temperature_2m,precipitation,rain,weather_code`
      const response = await fetch(url)
      if (response.ok) {
        const current = (await response.json()).current
        weatherHint = ` Current local weather is ${Math.round(current.temperature_2m)}°C with ${current.rain || current.precipitation ? 'rain' : 'no rain'}; use that as a soft suggestion cue.`
      }
    } catch { /* Time-of-day suggestion remains available when location/weather is unavailable. */ }
    sendMessage(`Suggest a few safe, available ${meal} options for right now.${weatherHint} Explain the time/weather fit in my saved language preference. Do not add anything to my cart yet.`)
  }

  const shareGroupOrder = async () => {
    try {
      const invite = await createGroupShareApi()
      const url = `${window.location.origin}/group-order/${encodeURIComponent(invite.share_token)}`
      setSharedLink(url)
      try { await navigator.clipboard?.writeText(url) } catch { /* Link remains visible so it can be copied manually. */ }
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not create a group order link. Add an item to your cart first.')
    }
  }

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || streaming) return
    setInput('')
    setError(null)
    setStreaming(true)

    const userMsg = { id: `u_${Date.now()}`, role: 'user', content: text }
    const assistantId = `a_${Date.now()}`
    const assistantPlaceholder = {
      id: assistantId,
      role: 'assistant',
      content: '',
      tool_events: [],
      activeTool: null,
      streaming: true,
    }

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder])

    let convIdToUse = conversationId

    try {
      await streamGenieChat({
        message: text,
        conversationId: convIdToUse,
        onEvent: (eventName, data) => {
          if (eventName === 'conversation') {
            convIdToUse = data.conversation_id
            onConversationCreated?.(data.conversation_id, data.title)
          } else if (eventName === 'tool_start') {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, activeTool: data } : m))
            )
          } else if (eventName === 'tool_result') {
            if (['place_order', 'cancel_order'].includes(data.tool) && data.ok && data.data?.order) {
              onOrderStatusUpdate?.(data.data.order)
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      activeTool: null,
                      tool_events: [
                        ...(m.tool_events || []),
                        {
                          tool: data.tool,
                          label: data.label,
                          ok: data.ok,
                          summary: data.summary,
                          args: data.args || {},
                          result: data.data,
                        },
                      ],
                    }
                  : m
              )
            )
            if (data.cart_updated) {
              onCartUpdated?.()
            }
          } else if (eventName === 'delta') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: (m.content || '') + (data.text || '') } : m
              )
            )
          } else if (eventName === 'done') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: data.message || m.content,
                      tool_events: data.tool_events || m.tool_events,
                      activeTool: null,
                      streaming: false,
                    }
                  : m
              )
            )
            if (data.cart_updated || data.cart) {
              onCartUpdated?.(data.cart)
            }
          } else if (eventName === 'error') {
            const message = formatGenieError(data.message)
            setError(message)
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      activeTool: null,
                      streaming: false,
                      content: m.content || message,
                    }
                  : m
              )
            )
          }
        },
      })
    } catch (err) {
      const message = formatGenieError(err.message || 'Network error while streaming response.')
      setError(message)
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                activeTool: null,
                streaming: false,
                content: m.content || message,
              }
            : m
        )
      )
    } finally {
      setStreaming(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {messages.length === 0 ? (
            <div className="rise-in flex flex-col items-center justify-center py-8 text-center">
              <div className="group relative mb-6 h-48 w-full max-w-2xl overflow-hidden rounded-3xl text-left shadow-xl shadow-violet-950/20 sm:h-56">
                <img
                  src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=85"
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-violet-950/90 via-fuchsia-950/65 to-transparent" />
                <div className="relative flex h-full items-end justify-between gap-3 p-5 text-white sm:p-7">
                  <div>
                    <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-pink-50 backdrop-blur-sm">
                      <Sparkles className="h-3 w-3 text-pink-200" />
                      Your personal food genie
                    </span>
                    <h2 className="max-w-sm text-2xl font-extrabold leading-tight sm:text-3xl">
                      What sounds delicious?
                    </h2>
                    <p className="mt-1 text-xs text-pink-50 sm:text-sm">Tell Genie the craving. We&apos;ll mind the details.</p>
                  </div>
                  <span className="float-gently mb-1 hidden text-5xl drop-shadow-lg sm:block" aria-hidden="true">🍜</span>
                </div>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">
                Hi {user?.name?.split(' ')[0] || 'there'}, I&apos;m Genie
              </h1>
              <p className="mt-2 max-w-md text-sm text-gray-500">
                Order food naturally using your Twiggy profile. Every dietary preference, allergen rule,
                budget check, and order confirmation is enforced by backend guardrails.
              </p>

              {/* Profile guardrail pills */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Diet: {user?.profile?.diet?.toUpperCase()}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 font-semibold text-twiggy-700 ring-1 ring-violet-200">
                  <Utensils className="h-3.5 w-3.5" />
                  City: {user?.profile?.city}
                </span>
                {user?.profile?.allergens?.length > 0 && (
                  <span className="rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-700 ring-1 ring-rose-200">
                    Avoid: {user.profile.allergens.join(', ')}
                  </span>
                )}
              </div>

              <section className="mt-8 w-full max-w-2xl text-left" aria-label="Craving starters">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-twiggy-600">Tonight&apos;s moodboard</p>
                    <h2 className="text-sm font-extrabold text-gray-900">Pick a craving, Genie&apos;s got you</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendMessage('Surprise me with three safe, available dishes that respect my saved diet, allergens, city, and budget. Show options only; do not add anything to my cart or place an order.')}
                    className="playful-hover inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50 px-3 py-1.5 text-[11px] font-bold text-twiggy-700 transition hover:bg-pink-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Surprise me
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {CRAVING_CARDS.map((craving, index) => (
                    <button
                      key={craving.mood}
                      type="button"
                      onClick={() => sendMessage(`${craving.prompt} Show me options only; do not add anything to my cart or place an order.`)}
                      style={{ animationDelay: `${index * 90}ms` }}
                      className="restaurant-card group relative h-32 overflow-hidden rounded-2xl text-left shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                    >
                      <img
                        src={`https://images.unsplash.com/${craving.photo}?auto=format&fit=crop&w=700&q=80`}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-violet-950/90 via-fuchsia-950/15 to-transparent" />
                      <div className="absolute inset-x-3 bottom-3 text-white">
                        <p className="text-[9px] font-extrabold tracking-[0.16em] text-pink-200">{craving.mood}</p>
                        <p className="mt-0.5 text-sm font-extrabold">{craving.title}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Suggested prompts */}
              <div className="mt-6 grid w-full max-w-2xl grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => sendMessage(prompt)}
                    style={{ animationDelay: `${idx * 70}ms` }}
                    className="restaurant-card rounded-2xl border border-violet-100 bg-white p-3.5 text-xs font-medium text-gray-700 shadow-sm transition hover:-translate-y-1 hover:border-twiggy-300 hover:bg-violet-50 hover:text-gray-900 hover:shadow-md cursor-pointer"
                  >
                    &ldquo;{prompt}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                onQuickAddDish={onQuickAddDish}
                onOpenPreview={onOpenPreview}
              />
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-auto mb-2 flex w-full max-w-3xl items-center gap-2 rounded-xl bg-rose-50 px-4 py-2 text-xs text-rose-700 border border-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Input box */}
      <div className="border-t border-gray-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2">
          <button type="button" onClick={startVoiceInput} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-violet-50">
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}{listening ? 'Stop voice' : `Speak · ${user?.preferences?.preferred_language === 'hi' ? 'Hindi' : user?.preferences?.preferred_language === 'en' ? 'English' : 'Auto'}`}
          </button>
          <button type="button" onClick={() => setVoiceReplies((value) => !value)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-violet-50">
            {voiceReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}{voiceReplies ? 'Voice replies on' : 'Voice replies'}
          </button>
          <button type="button" onClick={suggestNow} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-violet-50">
            <CloudSun className="h-3.5 w-3.5" />Suggestions now
          </button>
          <button type="button" onClick={shareGroupOrder} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-violet-50">
            <Share2 className="h-3.5 w-3.5" />Share group cart
          </button>
          {sharedLink && <button type="button" onClick={() => navigator.clipboard?.writeText(sharedLink)} className="max-w-full truncate text-xs text-twiggy-700 underline">Group link copied · copy again</button>}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendMessage()
          }}
          className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 focus-within:border-twiggy-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-100 transition"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie to find dishes, manage your cart, or track orders…"
            disabled={streaming}
            className="flex-1 bg-transparent px-2 py-1 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || streaming}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-twiggy-500 text-white shadow-xs transition hover:bg-twiggy-600 disabled:bg-gray-300 disabled:cursor-not-allowed cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-[10px] text-gray-400">
          Powered by Gemini function calling over Twiggy&apos;s 9 authenticated MCP tools. Explicit confirmation required before ordering.
        </p>
      </div>
    </div>
  )
}
