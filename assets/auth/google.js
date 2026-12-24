// VERAQIS — "Continue with Google" on our own address (OpenID Connect, ID-token flow). Google shows veraqis.tech instead of the
// account service's technical address, no third-party script is loaded, and the learner comes back to the page they left.
// Used by the Academy (cloud.js) and by Neon Rift (net.js). The return page is /auth/google/ (google-return.js).
const KEY = 'vq-google';
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const rnd = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
// only a page of this site can be a return address
export function safeBack(v) {
  try { const u = new URL(String(v || ''), location.origin); return u.origin === location.origin && /^\/(academy|play)\//.test(u.pathname) && !u.pathname.startsWith('/auth/') ? u.pathname + u.search + u.hash : ''; } catch { return ''; }
}
export async function goGoogle(clientId, { back = '', link = false } = {}) {
  const nonce = rnd(), state = rnd(16), hashed = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  localStorage.setItem(KEY, JSON.stringify({ nonce, state, link, back: safeBack(back), at: Date.now() }));
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: location.origin + '/auth/google/', response_type: 'id_token', scope: 'openid email profile', nonce: hashed, state, prompt: 'select_account' });
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
// one use only, valid for ten minutes
export function takePending() {
  try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); localStorage.removeItem(KEY); return p && Date.now() - p.at < 6e5 ? p : null; } catch { return null; }
}
