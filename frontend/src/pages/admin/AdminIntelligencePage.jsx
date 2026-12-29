import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Send, Trash2, Bot, User, Loader2 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiFetch, formatCurrency, formatCompactCurrency } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

const SUGGESTED_QUESTIONS = [
  "What are today's total sales?",
  'Which product generates the highest revenue?',
  'Which products are running out of stock?',
  'Why did sales decrease this month?',
  'Show pending orders',
  'Which customers purchase frequently?',
  "Predict next month's revenue",
  'Generate a sales summary',
];

function renderMarkdownLite(text) {
  return String(text || '')
    .split('\n')
    .map((line, idx) => {
      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i} className="font-semibold text-zinc-950">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return <code key={i} className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-800 font-mono text-xs">{part.slice(1, -1)}</code>;
        }
        return part;
      });
      return <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>{parts}</p>;
    });
}

export function AdminIntelligencePage() {
  const { user } = useAuth();
  const storageKey = `cc_admin_copilot_${user?._id || 'default'}`;

  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return [
      {
        id: 'welcome',
        role: 'assistant',
        mode: 'live-analytics',
        content:
          'Welcome to **CommerceCore Intelligence**. Ask me anything about today’s sales, top-revenue products, low-stock alerts, pending orders, frequent buyers, or next-month revenue projections. Every statistic comes directly from your live database.',
        stats: [],
        chart: null,
        table: null,
      },
    ];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // ignore quota errors
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, storageKey]);

  const ask = async (question) => {
    const q = String(question || input).trim();
    if (!q || loading) return;
    setInput('');
    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);
    try {
      const data = await apiFetch('/ai/admin/copilot', {
        method: 'POST',
        body: JSON.stringify({
          query: q,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          mode: data.mode,
          content: data.answer,
          stats: data.stats || [],
          chart: data.chart || null,
          table: data.table || null,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          mode: 'error',
          content: `Unable to complete query: ${err.message}`,
          stats: [],
          chart: null,
          table: null,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    const fresh = [
      {
        id: 'welcome',
        role: 'assistant',
        mode: 'live-analytics',
        content: 'Chat history cleared. Ask a fresh question about your store operations.',
        stats: [],
        chart: null,
        table: null,
      },
    ];
    setMessages(fresh);
    localStorage.removeItem(storageKey);
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5" />
            AI Business Copilot
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Natural-language analytics grounded strictly in your live store database.
          </p>
        </div>
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear History
        </button>
      </div>

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => ask(q)}
            className="px-3 py-1.5 rounded-full bg-white border border-zinc-200 hover:border-zinc-900 hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Workspace */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-[0_1px_3px_rgba(9,9,11,0.03)] flex flex-col min-h-[480px] max-h-[68vh]">
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-zinc-950 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div className={`max-w-[85%] space-y-3 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-zinc-950 text-white'
                      : 'bg-zinc-50 border border-zinc-200/80 text-zinc-800'
                  }`}
                >
                  {msg.role === 'user' ? msg.content : renderMarkdownLite(msg.content)}
                  {msg.role === 'assistant' && msg.mode && msg.mode !== 'error' && (
                    <div className="mt-2.5 pt-2 border-t border-zinc-200/70 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      <span>{msg.mode === 'gemini' ? 'Gemini API + Live DB' : 'Live DB Analytics Engine'}</span>
                      <span>Verified Data</span>
                    </div>
                  )}
                </div>

                {/* Inline KPI Stat Chips */}
                {msg.stats?.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {msg.stats.map((s) => (
                      <div key={s.label} className="rounded-xl bg-white border border-zinc-200 px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">{s.label}</p>
                        <p className="text-sm font-bold text-zinc-950 mt-0.5 tabular-nums">{s.value}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline Recharts Visual */}
                {msg.chart?.data?.length > 0 && (
                  <div className="rounded-xl bg-white border border-zinc-200 p-4 w-full min-w-[280px] sm:min-w-[420px]">
                    <p className="text-xs font-semibold text-zinc-900 mb-3">{msg.chart.title}</p>
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        {msg.chart.type === 'bar' ? (
                          <BarChart data={msg.chart.data}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                            <XAxis dataKey="name" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatCompactCurrency} />
                            <Tooltip formatter={(v) => [formatCurrency(v), 'Revenue']} />
                            <Bar dataKey="value" fill="#18181b" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        ) : (
                          <LineChart data={msg.chart.data}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                            <XAxis dataKey="name" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatCompactCurrency} />
                            <Tooltip formatter={(v) => [formatCurrency(v), 'Revenue']} />
                            <Line type="monotone" dataKey="value" stroke="#18181b" strokeWidth={2} dot={{ r: 3, fill: '#18181b' }} />
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Inline Data Table */}
                {msg.table?.rows?.length > 0 && (
                  <div className="rounded-xl bg-white border border-zinc-200 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-zinc-50 border-b border-zinc-200">
                        <tr>
                          {msg.table.columns.map((c) => (
                            <th key={c} className="px-3 py-2 text-left font-semibold uppercase tracking-wider text-zinc-500">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {msg.table.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci} className="px-3 py-2 text-zinc-700 whitespace-nowrap">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-zinc-200 text-zinc-700 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3 text-xs text-zinc-500">
              <div className="w-8 h-8 rounded-xl bg-zinc-100 flex items-center justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-zinc-700" />
              </div>
              Analyzing live database metrics...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="p-4 border-t border-zinc-200/80 flex items-center gap-2.5 bg-zinc-50/50 rounded-b-2xl"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about sales, low stock, pending orders, or revenue forecasts..."
            className="cc-input flex-1"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
