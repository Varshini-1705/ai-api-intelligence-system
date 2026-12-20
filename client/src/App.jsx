import { useEffect, useState, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from './api.js';

function Auth({ onDone }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try {
      const d = await api('/auth/' + mode, { method: 'POST', body: f });
      localStorage.setItem('token', d.token);
      localStorage.setItem('name', d.user.name);
      onDone();
    } catch (x) { setErr(x.message); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="auth">
      <div className="authbox">
        <h1>AI-API Intelligence System</h1>
        <p className="muted">Watch your APIs. Get AI-written reasons when they slow down or fail.</p>
        <form onSubmit={submit}>
          {mode === 'register' && <input placeholder="Name" value={f.name} onChange={set('name')} required />}
          <input type="email" placeholder="Email" value={f.email} onChange={set('email')} required />
          <input type="password" placeholder="Password (6+ characters)" value={f.password} onChange={set('password')} required />
          {err && <div className="err">{err}</div>}
          <button className="primary">{mode === 'login' ? 'Log in' : 'Create account'}</button>
        </form>
        <button className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>
      </div>
    </div>
  );
}

const Dot = ({ ok }) => <span className={'dot ' + (ok === null ? 'idle' : ok ? 'up' : 'down')} />;

function Detail({ item, refresh, remove }) {
  const [logs, setLogs] = useState([]);
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => api(`/apis/${item._id}/logs`).then(setLogs), [item._id]);
  useEffect(() => { setAi(null); load(); }, [item._id, item.stats.checks, load]);

  const runCheck = async () => { setBusy('check'); try { await api(`/apis/${item._id}/check`, { method: 'POST' }); await refresh(); await load(); } finally { setBusy(''); } };
  const runAi = async () => { setBusy('ai'); try { setAi(await api(`/apis/${item._id}/insights`, { method: 'POST' })); } finally { setBusy(''); } };
  const data = logs.map((l) => ({ t: new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), ms: l.ok ? l.ms : null, fail: !l.ok }));
  const s = item.stats;

  return (
    <section className="detail">
      <div className="dhead">
        <div>
          <h2>{item.name}</h2>
          <div className="mono muted">{item.method} {item.url}</div>
        </div>
        <div className="actions">
          <button onClick={runCheck} disabled={!!busy}>{busy === 'check' ? 'Checking…' : 'Check now'}</button>
          <button className="danger" onClick={() => remove(item._id)}>Delete</button>
        </div>
      </div>

      <div className="tiles">
        <div><b>{s.uptimePct}%</b><span>Uptime</span></div>
        <div><b>{s.avgMs} ms</b><span>Average</span></div>
        <div><b>{s.p95Ms} ms</b><span>Slowest 5%</span></div>
        <div><b className={s.anomalies ? 'bad' : ''}>{s.anomalies}</b><span>Anomalies</span></div>
      </div>

      <div className="panel">
        <h3>Response time</h3>
        <div style={{ height: 240 }}>
          <ResponsiveContainer>
            <LineChart data={data}>
              <CartesianGrid stroke="#dbe4ea" vertical={false} />
              <XAxis dataKey="t" tick={{ fontSize: 11 }} minTickGap={30} />
              <YAxis tick={{ fontSize: 11 }} unit=" ms" width={64} />
              <Tooltip />
              <Line type="monotone" dataKey="ms" stroke="#0b6e99" strokeWidth={2} dot={false} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel">
        <div className="row">
          <h3>AI insights</h3>
          <button className="primary" onClick={runAi} disabled={!!busy}>{busy === 'ai' ? 'Analyzing…' : 'Analyze this API'}</button>
        </div>
        {!ai && <p className="muted">Run an analysis to see risks, likely causes and fixes based on the last 100 checks.</p>}
        {ai && (<>
          <pre className="aitext">{ai.text}</pre>
          <div className="muted small">{ai.source === 'gemini' ? 'Written by Gemini' : 'Rule-based summary'}{ai.note ? ' · ' + ai.note : ''}</div>
        </>)}
      </div>

      <div className="panel">
        <h3>Recent checks</h3>
        <div className="scroll">
          <table>
            <thead><tr><th>Time</th><th>Status</th><th>Time taken</th><th>Note</th></tr></thead>
            <tbody>
              {[...logs].reverse().slice(0, 15).map((l) => (
                <tr key={l._id} className={l.anomaly ? 'flag' : ''}>
                  <td>{new Date(l.at).toLocaleString()}</td>
                  <td><Dot ok={l.ok} /> {l.status || '—'}</td>
                  <td className="mono">{l.ms} ms</td>
                  <td>{l.error || (l.anomaly ? 'Slow spike' : '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function Dashboard({ logout }) {
  const [items, setItems] = useState([]);
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState({ name: '', url: '', method: 'GET', intervalMin: 5 });
  const [err, setErr] = useState('');
  const refresh = useCallback(async () => { const d = await api('/apis'); setItems(d); setSel((s) => s || d[0]?._id || null); }, []);
  useEffect(() => { refresh(); const t = setInterval(refresh, 30000); return () => clearInterval(t); }, [refresh]);

  const add = async (e) => {
    e.preventDefault(); setErr('');
    try { const a = await api('/apis', { method: 'POST', body: { ...form, intervalMin: +form.intervalMin } }); setForm({ ...form, name: '', url: '' }); await refresh(); setSel(a._id); }
    catch (x) { setErr(x.message); }
  };
  const remove = async (id) => { if (!confirm('Delete this API and its history?')) return; await api('/apis/' + id, { method: 'DELETE' }); setSel(null); const d = await api('/apis'); setItems(d); setSel(d[0]?._id || null); };

  const current = items.find((i) => i._id === sel);
  const down = items.filter((i) => i.stats.lastStatus === false).length;
  const avgUp = items.length ? (items.reduce((s, i) => s + i.stats.uptimePct, 0) / items.length).toFixed(1) : '—';

  return (
    <>
      <header>
        <strong>AI-API Intelligence System</strong>
        <span className="muted">{items.length} APIs · {avgUp}% average uptime · {down ? <b className="bad">{down} down now</b> : 'all responding'}</span>
        <button onClick={logout}>Log out ({localStorage.getItem('name')})</button>
      </header>
      <main>
        <aside>
          <form onSubmit={add} className="add">
            <h3>Add an API</h3>
            <input placeholder="Name (e.g. Payments API)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <input placeholder="https://api.example.com/health" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} required />
            <div className="two">
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}><option>GET</option><option>HEAD</option><option>POST</option></select>
              <select value={form.intervalMin} onChange={(e) => setForm({ ...form, intervalMin: e.target.value })}>
                {[1, 5, 10, 30, 60].map((m) => <option key={m} value={m}>Every {m} min</option>)}
              </select>
            </div>
            {err && <div className="err">{err}</div>}
            <button className="primary">Add and check</button>
          </form>
          <ul className="list">
            {items.map((i) => (
              <li key={i._id} className={i._id === sel ? 'on' : ''} onClick={() => setSel(i._id)}>
                <Dot ok={i.stats.lastStatus} />
                <div><b>{i.name}</b><div className="mono small muted">{i.stats.uptimePct}% · {i.stats.avgMs} ms</div></div>
              </li>
            ))}
            {!items.length && <li className="muted empty">No APIs yet. Add your first one above. Try https://api.github.com</li>}
          </ul>
        </aside>
        {current ? <Detail item={current} refresh={refresh} remove={remove} /> : <section className="detail muted">Select or add an API to see its dashboard.</section>}
      </main>
    </>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem('token'));
  const logout = () => { localStorage.clear(); setAuthed(false); };
  return authed ? <Dashboard logout={logout} /> : <Auth onDone={() => setAuthed(true)} />;
}
