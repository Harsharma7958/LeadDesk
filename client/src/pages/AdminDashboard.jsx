import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { BUDGETS, STATUSES } from '../constants.js';
import LeadTable from '../components/LeadTable.jsx';

export default function AdminDashboard() {
  const nav = useNavigate();
  const [filters, setFilters] = useState({ search: '', budget: '', status: '' });
  const [applied, setApplied] = useState(filters); // filters after a short typing pause
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ leads: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0); // ignore answers from older requests that arrive late

  // Wait 300ms after the last keystroke before searching, so we do not query on every letter.
  useEffect(() => {
    const t = setTimeout(() => { setApplied(filters); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [filters]);

  const filterQuery = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(applied)) if (v) p.set(k, v);
    return p.toString();
  }, [applied]);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    setError('');
    try {
      const result = await api.listLeads(`${filterQuery}${filterQuery ? '&' : ''}page=${page}`);
      if (id === latest.current) setData(result);
    } catch (err) {
      if (err.status === 401) nav('/admin/login');
      else if (id === latest.current) setError(err.message);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [filterQuery, page, nav]);

  useEffect(() => { load(); }, [load]);

  const replaceLead = (lead) => setData((d) => ({ ...d, leads: d.leads.map((l) => (l._id === lead._id ? lead : l)) }));

  async function onStatus(id, status) {
    try {
      const res = await api.updateStatus(id, status);
      replaceLead(res.lead);
    } catch (err) {
      if (err.status === 401) nav('/admin/login');
      else setError(err.message);
    }
  }

  async function onRetry(id) {
    try {
      const res = await api.retryWebhook(id);
      replaceLead(res.lead);
    } catch (err) {
      setError(err.message);
    }
  }

  async function onLogout() {
    await api.logout();
    nav('/admin/login');
  }

  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <main className="page">
      <header className="bar">
        <h1>Leads</h1>
        <button type="button" className="btn-secondary" onClick={onLogout}>Log out</button>
      </header>

      <div className="filters">
        <div className="field">
          <label htmlFor="search">Search</label>
          <input id="search" type="search" placeholder="Name, email or phone" value={filters.search} onChange={setFilter('search')} />
        </div>
        <div className="field">
          <label htmlFor="budget">Budget</label>
          <select id="budget" value={filters.budget} onChange={setFilter('budget')}>
            <option value="">All budgets</option>
            {BUDGETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" value={filters.status} onChange={setFilter('status')}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        {/* A normal link: the browser sends the session cookie and downloads the file. Uses the same filters. */}
        <a className="btn-secondary as-button" href={`/api/admin/export${filterQuery ? `?${filterQuery}` : ''}`}>Export CSV</a>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <p className="count" aria-live="polite">{loading ? 'Loading…' : `${data.total} lead${data.total === 1 ? '' : 's'}`}</p>

      <LeadTable leads={data.leads} onStatus={onStatus} onRetry={onRetry} />
      {!loading && data.leads.length === 0 && <p className="empty">No leads match these filters.</p>}

      <nav className="pager" aria-label="Pages">
        <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
        <span>Page {page} of {data.pages}</span>
        <button type="button" className="btn-secondary" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
      </nav>
    </main>
  );
}
