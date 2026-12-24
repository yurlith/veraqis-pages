// The page Google sends people back to: checks the answer, opens the account, returns to the page they came from.
import { takePending, safeBack } from './google.js';
const CONFIG = '/assets/play/neonrift/online.json', VENDOR = '/assets/play/vendor/supabase.min.js', AUTH_KEY = 'nr-online-auth';
const p = new URLSearchParams(location.hash.slice(1)), pend = takePending(), ru = (pend && /\/ru\//.test(pend.back)) || (!pend && /^ru\b/i.test(navigator.language || ''));
history.replaceState(null, '', location.pathname);                 // the token leaves the address bar before anything else happens
const back = (pend && safeBack(pend.back)) || (ru ? '/academy/ru/profile/' : '/academy/profile/'), msg = document.getElementById('auth-msg'), link = document.getElementById('auth-back');
document.documentElement.lang = ru ? 'ru' : 'en'; msg.textContent = ru ? 'Открываем твой аккаунт…' : 'Opening your account…'; link.href = back; link.textContent = ru ? 'Вернуться назад' : 'Go back';
const stop = (en, r) => { msg.textContent = ru ? r : en; link.hidden = false; };
(async () => {
  if (p.get('error')) return location.replace(back);               // the person pressed Cancel at Google
  const token = p.get('id_token');
  if (!pend || !token || p.get('state') !== pend.state) return stop('This sign-in has expired. Please start again.', 'Этот вход устарел. Начни ещё раз.');
  try {
    const cfg = await (await fetch(CONFIG, { cache: 'no-cache' })).json(), { createClient } = await import(VENDOR);
    const sb = createClient(cfg.supabaseUrl, cfg.anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: false, storageKey: AUTH_KEY } });
    const cred = { provider: 'google', token, nonce: pend.nonce }, { data } = await sb.auth.getSession();
    const anon = pend.link && data.session && data.session.user && data.session.user.is_anonymous;
    const { error } = anon ? await sb.auth.linkIdentity(cred) : await sb.auth.signInWithIdToken(cred);
    if (error) {
      if (/identity_already_exists|already.*(linked|exists)/i.test(`${error.code || ''} ${error.message || ''}`)) return location.replace((ru ? '/academy/ru/profile/' : '/academy/profile/') + '?error_code=identity_already_exists');
      throw error;
    }
    location.replace(back);
  } catch (e) { console.info('sign-in', e && (e.code || e.message)); stop('That did not work. Please try again.', 'Не получилось. Попробуй ещё раз.'); }
})();
