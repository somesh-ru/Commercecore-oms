import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, X, Send, Loader2, ArrowUpRight, Star } from 'lucide-react';
import { apiFetch, formatCurrency } from '../api/client';
import { ProductImage } from './ProductImage';

const QUICK_PROMPTS = [
  'Suggest a dress under ₹4,000',
  'Suggest a phone under ₹30,000',
  'Suggest headphones under ₹20,000',
  'Compare phone and headphones',
  'Shipping & return policy',
  'Track my orders',
];

function renderText(text) {
  return String(text || '')
    .split('\n')
    .map((line, idx) => {
      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-semibold text-zinc-950">{part.slice(2, -2)}</strong>;
        if (part.startsWith('`') && part.endsWith('`')) return <code key={i} className="px-1 py-0.5 rounded bg-zinc-100 font-mono text-[11px]">{part.slice(1, -1)}</code>;
        if (part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
        return part;
      });
      return <p key={idx} className={idx > 0 ? 'mt-1' : ''}>{parts}</p>;
    });
}

export function CustomerAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'init',
      role: 'assistant',
      mode: 'live-catalog',
      content: 'Hi! I am **CommerceCore AI**. Ask me to recommend products within your budget, compare items, explain GST/shipping/returns, or track your orders.',
      products: [],
      compareMode: false,
    },
  ]);
  const endRef = useRef(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const send = async (text) => {
    const q = String(text || input).trim();
    if (!q || loading) return;
    setInput('');
    const next = [...messages, { id: `u-${Date.now()}`, role: 'user', content: q }];
    setMessages(next);
    setLoading(true);
    try {
      const data = await apiFetch('/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          query: q,
          history: next.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          mode: data.mode,
          content: data.answer,
          products: data.products || [],
          compareMode: Boolean(data.compareMode),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          mode: 'error',
          content: err.message || 'Could not reach shopping assistant.',
          products: [],
          compareMode: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Minimal Pill Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close AI Shopping Assistant' : 'Open AI Shopping Assistant'}
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-semibold shadow-lg transition-all cursor-pointer"
      >
        {open ? <X className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
        <span>{open ? 'Close' : 'Ask AI'}</span>
      </button>

      {/* Slide-up Chat Drawer */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-label="CommerceCore AI Shopping Assistant"
            className="fixed bottom-20 right-5 z-50 w-[min(92vw,410px)] h-[min(74vh,580px)] bg-white rounded-2xl border border-zinc-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-zinc-200/80 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-zinc-950 text-white flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="leading-tight">
                  <p className="text-sm font-bold text-zinc-950">Shopping Assistant</p>
                  <p className="text-[11px] text-zinc-500">Live catalog &bull; INR (₹)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#fafafa]">
              {messages.map((m) => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-zinc-950 text-white'
                        : 'bg-white border border-zinc-200/80 text-zinc-700'
                    }`}
                  >
                    {m.role === 'user' ? m.content : renderText(m.content)}
                  </div>

                  {/* Real Product Recommendations / Comparison */}
                  {m.products?.length > 0 && (
                    <div className="mt-2 w-full space-y-2">
                      {m.products.map((p) => (
                        <Link
                          key={p._id}
                          to={`/products/${p._id}`}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-zinc-200/80 hover:border-zinc-400 transition-colors"
                        >
                          <ProductImage src={p.imageUrl} alt={p.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-zinc-950 truncate">{p.name}</p>
                            <div className="flex items-center gap-2 text-[11px] text-zinc-500 mt-0.5">
                              <span className="font-bold text-zinc-900">{formatCurrency(p.price)}</span>
                              <span className="flex items-center gap-0.5 text-amber-600">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {p.rating?.toFixed(1) || '4.5'}
                              </span>
                              <span className={p.stock > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                                {p.stock > 0 ? `${p.stock} left` : 'OOS'}
                              </span>
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-zinc-400 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Checking live catalog...
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Quick Prompt Chips */}
            <div className="px-3 pt-2 pb-1 flex gap-1.5 overflow-x-auto bg-white border-t border-zinc-100">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => send(qp)}
                  disabled={loading}
                  className="px-2.5 py-1 rounded-full border border-zinc-200 hover:border-zinc-900 text-[11px] text-zinc-600 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="p-3 bg-white flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about products, budgets, or orders..."
                className="cc-input py-2 text-xs flex-1"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
