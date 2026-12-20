const dns = require('dns').promises;
const { Api, Log } = require('../models');

const isPrivate = (ip) =>
  /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|fc|fd|fe80)/i.test(ip);

// Block localhost / private network targets (SSRF protection for a public deployment)
async function safeUrl(u) {
  const url = new URL(u);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http/https URLs allowed');
  const { address } = await dns.lookup(url.hostname);
  if (isPrivate(address)) throw new Error('Private or local addresses are not allowed');
  return url;
}

async function check(api) {
  const start = Date.now();
  let status = 0, ok = false, error;
  try {
    const url = await safeUrl(api.url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const r = await fetch(url, { method: api.method, signal: ctrl.signal, redirect: 'manual' });
    clearTimeout(timer);
    status = r.status;
    ok = status < 400;
  } catch (e) {
    error = e.name === 'AbortError' ? 'Timeout after 10s' : e.message;
  }
  const ms = Date.now() - start;

  // Anomaly: failure, or response time more than 3x the recent average
  const recent = await Log.find({ api: api._id, ok: true }).sort({ at: -1 }).limit(20);
  const avg = recent.length >= 5 ? recent.reduce((s, l) => s + l.ms, 0) / recent.length : null;
  const anomaly = !ok || Boolean(avg && ms > avg * 3 && ms > 500);

  const log = await Log.create({ api: api._id, status, ok, ms, error, anomaly });
  await Api.updateOne({ _id: api._id }, { lastChecked: new Date() });
  return log;
}

function start() {
  const tick = async () => {
    try {
      const now = Date.now();
      const apis = await Api.find();
      const due = apis.filter((a) => !a.lastChecked || now - a.lastChecked.getTime() >= a.intervalMin * 60000);
      await Promise.allSettled(due.map(check));
    } catch (e) { console.error('Checker error:', e.message); }
  };
  setInterval(tick, 30000);
  tick();
}

module.exports = { start, check, safeUrl };
