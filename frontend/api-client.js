// Include this file before the app script when connecting the UI to the API.
// Usage: BriefReadyAPI.signup(...), login(...), listProjects(), createProject(payload), updateProject(id,payload), etc.
(() => {
  const API_BASE = window.BR_API_BASE || 'https://briefready-backend-878n.onrender.com';
  const tokenKey = 'briefready_access_token';
  const getToken = () => localStorage.getItem(tokenKey);
  const setToken = token => localStorage.setItem(tokenKey, token);
  const clearToken = () => localStorage.removeItem(tokenKey);
  async function request(path, options={}) {
    const headers = { 'Content-Type':'application/json', ...(options.headers||{}) };
    if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await response.json().catch(()=>({}));
    if (!response.ok) { if(response.status===401) clearToken(); throw new Error(data.error || `Request failed (${response.status})`); }
    return data;
  }
  window.BriefReadyAPI = {
    hasToken: () => !!getToken(),
    signup: async payload => { const d=await request('/auth/signup',{method:'POST',body:JSON.stringify(payload)}); setToken(d.token); return d.user; },
    login: async payload => { const d=await request('/auth/login',{method:'POST',body:JSON.stringify(payload)}); setToken(d.token); return d.user; },
    me: () => request('/auth/me'), logout: clearToken,
    listProjects: () => request('/projects'), getProject: id => request(`/projects/${encodeURIComponent(id)}`),
    createProject: payload => request('/projects',{method:'POST',body:JSON.stringify(payload)}),
    updateProject: (id,payload) => request(`/projects/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(payload)}),
    deleteProject: id => request(`/projects/${encodeURIComponent(id)}`,{method:'DELETE'}),
    validateEvidence: (id,findings) => request(`/projects/${encodeURIComponent(id)}/validate-evidence`,{method:'POST',body:JSON.stringify({findings})})
  };
})();
