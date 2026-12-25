async function call(method, url, body) {
  let res;
  try {
    res = await fetch(`/api${url}`, {
      method,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something failed. Try again.'), { status: res.status });
  return data;
}

export const serverApi = {
  state: () => call('GET', '/state'),
  signup: (x) => call('POST', '/signup', x),
  login: (x) => call('POST', '/login', x),
  logout: () => call('POST', '/logout'),
  saveSettings: (x) => call('PUT', '/settings', x),
  addLeave: (x) => call('POST', '/leaves', x),
  removeLeave: (id) => call('DELETE', `/leaves/${id}`),
  decide: (id, approve) => call('POST', `/leaves/${id}/decision`, { approve }),
  addOfficeHoliday: (x) => call('POST', '/office-holidays', x),
  removeOfficeHoliday: (id) => call('DELETE', `/office-holidays/${id}`),
};
