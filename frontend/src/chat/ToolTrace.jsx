import { CheckCircle2, ChevronDown, ChevronRight, Loader2, Wrench, XCircle } from 'lucide-react'
import { useState } from 'react'

export default function ToolTrace({ events = [], activeTool = null }) {
  const [expanded, setExpanded] = useState(false)
  const [openIdx, setOpenIdx] = useState(null)

  if (!events.length && !activeTool) return null

  return (
    <div className="mb-2.5 rounded-xl border border-gray-200 bg-gray-50/90 overflow-hidden text-xs">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-gray-100/70 transition cursor-pointer"
      >
        <div className="flex items-center gap-2">
          {activeTool ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-twiggy-500" />
          ) : (
            <Wrench className="h-3.5 w-3.5 text-twiggy-500" />
          )}
          <span className="font-semibold text-gray-700">
            {activeTool
              ? `${activeTool.label}…`
              : `${events.length} MCP tool call${events.length === 1 ? '' : 's'} executed`}
          </span>
        </div>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
        )}
      </button>

      {(expanded || activeTool) && (
        <div className="divide-y divide-gray-200/70 border-t border-gray-200/70 bg-white">
          {events.map((ev, idx) => (
            <div key={idx} className="px-3 py-2">
              <button
                onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
                className="flex w-full items-start justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-start gap-2 min-w-0">
                  {ev.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500 mt-0.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <span className="font-semibold text-gray-800">{ev.label || ev.tool}</span>
                    <span className="ml-1.5 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">
                      {ev.tool}
                    </span>
                    {ev.summary && <p className="mt-0.5 text-[11px] text-gray-500">{ev.summary}</p>}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] text-gray-400">
                  {openIdx === idx ? 'Hide' : 'Details'}
                </span>
              </button>

              {openIdx === idx && (
                <div className="mt-2 rounded-lg bg-gray-900 p-2.5 text-[10px] font-mono text-gray-100 overflow-x-auto max-h-48">
                  <div className="text-violet-300 mb-1">args:</div>
                  <pre className="whitespace-pre-wrap">{JSON.stringify(ev.args || {}, null, 2)}</pre>
                </div>
              )}
            </div>
          ))}

          {activeTool && (
            <div className="flex items-center gap-2 px-3 py-2 text-twiggy-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span className="font-medium">{activeTool.label}…</span>
              <span className="rounded bg-violet-50 px-1.5 py-0.5 font-mono text-[10px]">{activeTool.tool}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
