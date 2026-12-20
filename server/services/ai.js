function summarize(logs) {
  const n = logs.length;
  const oks = logs.filter((l) => l.ok);
  const times = oks.map((l) => l.ms).sort((a, b) => a - b);
  const avg = times.length ? Math.round(times.reduce((s, x) => s + x, 0) / times.length) : 0;
  const p95 = times.length ? times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] : 0;
  const codes = {};
  logs.forEach((l) => { const k = l.status || 'no-response'; codes[k] = (codes[k] || 0) + 1; });
  const errors = [...new Set(logs.filter((l) => l.error).map((l) => l.error))].slice(0, 5);
  return {
    checks: n,
    uptimePct: n ? +((oks.length / n) * 100).toFixed(1) : 0,
    avgMs: avg, p95Ms: p95, minMs: times[0] || 0, maxMs: times[times.length - 1] || 0,
    statusCodes: codes, errors, anomalies: logs.filter((l) => l.anomaly).length,
  };
}

// Used when no Gemini key is set or the AI call fails
function ruleBased(api, s) {
  const out = [`Summary: ${api.name} answered ${s.uptimePct}% of ${s.checks} checks, average ${s.avgMs} ms (p95 ${s.p95Ms} ms).`];
  if (s.uptimePct < 99) out.push(`Risk: uptime is below 99%. Failures: ${JSON.stringify(s.statusCodes)}.`);
  if (s.p95Ms > 3 * (s.avgMs || 1)) out.push('Risk: p95 is much higher than average, so some requests are very slow (latency spikes).');
  if (s.errors.length) out.push(`Errors seen: ${s.errors.join('; ')}.`);
  if (s.anomalies) out.push(`${s.anomalies} anomalies were flagged in this window.`);
  out.push('Fix ideas: add caching, set client timeouts and retries with backoff, and check the provider status page.');
  return out.join('\n');
}

async function getInsights(api, logs) {
  const s = summarize(logs);
  if (!logs.length) return { source: 'none', stats: s, text: 'No data yet. Run a check first.' };
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { source: 'rules', stats: s, text: ruleBased(api, s) };

  const prompt = `You are an API reliability engineer. Analyze this monitoring data for the API "${api.name}" (${api.method} ${api.url}).
Stats: ${JSON.stringify(s)}
Reply in plain text with exactly these 4 headings: Summary, Risks, Likely causes, Recommended fixes. Use short bullet lines starting with "-". Be specific to the numbers. Max 180 words.`;

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) }
    );
    const data = await r.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ;
    if (!text) throw new Error(data?.error?.message || 'Empty AI response');
    return { source: 'gemini', stats: s, text };
  } catch (e) {
    return { source: 'rules', stats: s, text: ruleBased(api, s), note: `AI unavailable: ${e.message}` };
  }
}

module.exports = { getInsights, summarize };
