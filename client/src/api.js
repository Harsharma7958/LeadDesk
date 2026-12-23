// Small fetch wrapper. Cookies are same-origin, so the browser attaches the session automatically.
async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    const err = new Error(data?.error || 'Something went wrong. Please try again.');
    err.status = res.status;
    err.errors = data?.errors;
    throw err;
  }
  return data;
}

export const api = {
  submitLead: (body) => request('/api/leads', { method: 'POST', body: JSON.stringify(body) }),
  login: (password) => request('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request('/api/admin/logout', { method: 'POST' }),
  listLeads: (query) => request(`/api/admin/leads?${query}`),
  updateStatus: (id, status) => request(`/api/admin/leads/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  retryWebhook: (id) => request(`/api/admin/leads/${id}/webhook/retry`, { method: 'POST' }),
};
