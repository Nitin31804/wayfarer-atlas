import { Router } from 'express';

const router = Router();

function extractJsonObject(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  return JSON.parse(cleaned || '{}');
}

router.post('/plan', async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim().slice(0, 500);
  if (!prompt) return res.status(400).json({ error: 'prompt is required' });

  const systemPrompt =
    'Extract travel intent as strict JSON with optional keys: country (string), days (number), budget (number), currency (USD|EUR|GBP|INR|JPY), interests (array of culture|nature|food|adventure|beaches|art|nightlife|hidden), routeMode (balanced|budget|time), visitorType (native|foreigner). Return only valid JSON.';

  // 1. Optional Google Gemini API (Free tier via https://aistudio.google.com)
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nRequest: ${prompt}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (r.ok) {
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        return res.json({ llm: true, provider: 'gemini', intent: extractJsonObject(text) });
      }
    } catch {
      // fall through
    }
  }

  // 2. Optional Groq API (Free tier via https://console.groq.com)
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${groqKey}` },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (r.ok) {
        const data = await r.json();
        const text = data?.choices?.[0]?.message?.content || '{}';
        return res.json({ llm: true, provider: 'groq', intent: extractJsonObject(text) });
      }
    } catch {
      // fall through
    }
  }

  // 3. Optional Local Ollama LLM
  try {
    const r = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL || 'llama3.2',
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (!r.ok) return res.json({ llm: false });
    const data = await r.json();
    const parsed = extractJsonObject(data?.message?.content || '{}');
    return res.json({ llm: true, provider: 'ollama', intent: parsed });
  } catch {
    return res.json({ llm: false });
  }
});


export { extractJsonObject };
export default router;
