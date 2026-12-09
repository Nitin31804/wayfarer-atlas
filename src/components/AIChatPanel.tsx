import { useState } from 'react';
import { Bot, Loader2, Route, Send, Sparkles, User } from 'lucide-react';
import { CURRENCY_RATES } from '../data/countries';
import type { CountryData, CurrencyCode } from '../types/travel';
import { generateFullTripFromPrompt, type GeneratedTripPlan } from '../utils/tripPlannerAI';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  plan?: GeneratedTripPlan;
}

interface AIChatPanelProps {
  activeCountry: CountryData | null;
  currency: CurrencyCode;
  totalBudget: number;
  days: number;
  onApplyPlan: (plan: GeneratedTripPlan) => void;
  onGoToRoute: () => void;
  onQuickAdjust?: (action: '3hours' | 'cut30' | 'peaceful') => string;
}

export function AIChatPanel({
  activeCountry,
  currency,
  totalBudget,
  days,
  onApplyPlan,
  onGoToRoute,
  onQuickAdjust,
}: AIChatPanelProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi! Tell me a country, your budget, and what you love—I'll pick the best 2–3 cities, top-rated hotels, 10 places per city, nearby restaurants, and build your shortest-time transit route automatically.`,
    },
  ]);

  const sym = CURRENCY_RATES[currency]?.symbol || '$';
  const dayArticle = days === 8 || days === 11 || days === 18 ? 'an' : 'a';
  const suggestions = [
    'I have ₹1,500 in Delhi, peaceful tomorrow for 5 hours',
    `Plan ${dayArticle} ${days}-day ${activeCountry?.name || 'Japan'} trip for ${sym}${totalBudget.toLocaleString()}`,
    '5-day Italy food & art tour for €1500',
    'Cheap 6-day Thailand beach & street food trip',
  ];

  function handleDynamicAdjust(action: '3hours' | 'cut30' | 'peaceful', label: string) {
    if (!onQuickAdjust) return;
    const reply = onQuickAdjust(action);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: label },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: reply },
    ]);
  }

  async function submitPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const result = await generateFullTripFromPrompt(
        trimmed,
        activeCountry,
        currency,
        totalBudget,
        days
      );
      if (result.kind === 'plan' && result.plan) {
        onApplyPlan(result.plan);
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: result.answerText,
        plan: result.plan,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } finally {
      setLoading(false);
    }
  }

  // IME-safe Enter-to-submit (with Safari keyCode 229 fallback)
  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      void submitPrompt(input);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      <div style={{ marginBottom: 10 }}>
        <h2 className="serif" style={{ margin: '0 0 6px', fontSize: '1.1rem' }}>
          AI Trip Concierge
        </h2>
        <div
          className="quick-chips"
          style={{ marginTop: 0, flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4 }}
        >
          {onQuickAdjust && (
            <>
              <button type="button" className="chip" onClick={() => handleDynamicAdjust('3hours', 'I only have 3 hours left')}>
                ⏱️ 3 Hours Left
              </button>
              <button type="button" className="chip" onClick={() => handleDynamicAdjust('cut30', 'Cut budget by 30%')}>
                💸 Cut Budget 30%
              </button>
              <button type="button" className="chip" onClick={() => handleDynamicAdjust('peaceful', 'Show more peaceful solo spots')}>
                🧘 More Peaceful Spots
              </button>
            </>
          )}
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              onClick={() => void submitPrompt(s)}
              disabled={loading}
              style={{ fontSize: '0.71rem' }}
            >
              <Sparkles size={11} color="#d97706" /> {s}
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          marginBottom: 12,
          paddingRight: 4,
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
            }}
          >
            <div
              style={{
                maxWidth: '94%',
                padding: '10px 12px',
                borderRadius: 14,
                fontSize: '0.82rem',
                lineHeight: 1.45,
                background: msg.role === 'user' ? 'linear-gradient(135deg, #d95d39 0%, #c2410c 100%)' : '#ffffff',
                color: msg.role === 'user' ? '#ffffff' : '#1f2421',
                border: msg.role === 'user' ? 'none' : '1px solid var(--border-glass)',
                boxShadow: '0 4px 12px rgba(31, 36, 33, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontSize: '0.7rem', opacity: 0.85, fontWeight: 700 }}>
                {msg.role === 'user' ? <User size={12} /> : <Bot size={12} />}
                <span>{msg.role === 'user' ? 'You' : 'Wayfarer AI'}</span>
              </div>
              <div>{msg.text}</div>

              {msg.plan && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '9px 10px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    fontSize: '0.76rem',
                    color: 'var(--text)',
                  }}
                >
                  <div style={{ fontWeight: 700, color: '#b84422', marginBottom: 6 }}>
                    Cities: {msg.plan.selectedCities.map((c) => c.name).join(' → ')}
                  </div>
                  {msg.plan.summaryLines.map((line, i) => (
                    <div key={i} style={{ marginBottom: 5 }}>
                      • {line}
                    </div>
                  ))}
                  <div
                    className="mono"
                    style={{ marginTop: 6, fontWeight: 700, color: '#92400e', fontSize: '0.74rem' }}
                  >
                    Est. total (stays + entries + food + transit): ~
                    {CURRENCY_RATES[msg.plan.currency].symbol}
                    {Math.round(
                      msg.plan.totalEstimatedCostUsd * CURRENCY_RATES[msg.plan.currency].perUsd
                    ).toLocaleString()}{' '}
                    {msg.plan.currency}
                  </div>
                  <button
                    type="button"
                    onClick={onGoToRoute}
                    className="primary-btn"
                    style={{ marginTop: 8, padding: '8px 12px', fontSize: '0.78rem' }}
                  >
                    <Route size={14} /> Open Connected Route on Map
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', color: '#065f46', fontWeight: 600 }}>
            <Loader2 size={14} className="spin" /> Planning your cities, hotels, places & transit...
          </div>
        )}
      </div>

      <form
        className="search-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submitPrompt(input);
        }}
      >
        <label htmlFor="ai-chat-input" className="visually-hidden">
          Ask AI to plan a trip
        </label>
        <input
          id="ai-chat-input"
          className="search-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Wayfarer AI (e.g. 5-day Italy €1500)..."
          aria-label="Ask AI to plan a trip or answer travel questions"
        />
        <button
          type="submit"
          className="search-submit"
          aria-label="Send trip prompt"
          disabled={loading || !input.trim()}
        >
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}
