// لوحة تحكم CAM: دخول بإيميل + رمز (Supabase Auth)، والأرقام من alshilla_admin_stats (السيرفر يرفض أي حساب مو مدير).
const SUPA = 'https://skcuwkyrxirfijpremxi.supabase.co';
const KEY = 'sb_publishable_lBh6AxCyrFfqRXmDSTTonQ_w30te2CK';
const SESSION = 'cam-admin-session';
const SEEN = 'cam-admin-seen-feedback';
const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (id) => document.getElementById(id);
const KIND = { idea: 'فكرة', bug: 'مشكلة', wrong: 'معلومة غلط', other: 'ثاني' };

let session = null;
try { session = JSON.parse(localStorage.getItem(SESSION)); } catch { session = null; }

async function auth(path, body) {
  const res = await fetch(`${SUPA}/auth/v1/${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || res.status);
  return data;
}

function keep(data) {
  session = { access: data.access_token, refresh: data.refresh_token, exp: Date.now() + (data.expires_in - 60) * 1000 };
  localStorage.setItem(SESSION, JSON.stringify(session));
}

async function token() {
  if (!session) return null;
  if (Date.now() > session.exp) {
    try { keep(await auth('token?grant_type=refresh_token', { refresh_token: session.refresh })); }
    catch { signOut(); return null; }
  }
  return session.access;
}

function signOut() {
  session = null;
  localStorage.removeItem(SESSION);
  show('login');
}

function show(which) {
  $('login').hidden = which !== 'login';
  $('dash').hidden = which !== 'dash';
  $('out').hidden = $('refresh').hidden = which !== 'dash' || DEMO;
}

$('f-email').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-err').textContent = '';
  const btn = e.submitter; btn.disabled = true;
  try {
    await auth('otp', { email: $('email').value.trim() });
    $('f-email').hidden = true; $('f-code').hidden = false; $('code').focus();
  } catch (err) { $('login-err').textContent = `ما انرسل الرمز: ${err.message}`; }
  btn.disabled = false;
});

$('f-code').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-err').textContent = '';
  try {
    keep(await auth('verify', { type: 'email', email: $('email').value.trim(), token: $('code').value.trim() }));
    load();
  } catch { $('login-err').textContent = 'الرمز غلط أو انتهى.'; }
});

$('out').addEventListener('click', signOut);
$('refresh').addEventListener('click', () => load());

async function fetchStats() {
  if (DEMO) return demo();
  const t = await token();
  if (!t) return null;
  const res = await fetch(`${SUPA}/rest/v1/rpc/alshilla_admin_stats`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: '{}' });
  if (res.status === 401) { signOut(); return null; }
  if (!res.ok) {
    signOut();
    $('login-err').textContent = 'هالحساب ما عنده صلاحية على اللوحة.';
    return null;
  }
  return res.json();
}

async function load() {
  const s = await fetchStats();
  if (!s) return;
  show('dash');
  render(s);
}

const fmt = new Intl.NumberFormat('en-US');
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'الحين';
  if (m < 60) return `قبل ${m} د`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} س`;
  return new Date(iso).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short' });
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function render(s) {
  $('k-accounts').textContent = fmt.format(s.accounts);
  $('k-accounts-sub').innerHTML = s.accounts_week ? `<span class="up">+${s.accounts_week}</span> هالأسبوع` : 'ما فيه جديد هالأسبوع';
  $('k-today').textContent = fmt.format(s.active_today);
  $('k-week').textContent = fmt.format(s.active_week);
  $('k-downloads').textContent = s.downloads == null ? '–' : fmt.format(s.downloads);
  $('stamp').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  chart(s.signups);
  feedback(s.feedback);
  errors(s.errors);
}

function chart(days) {
  const box = $('chart');
  const W = box.clientWidth || 800, H = 160, pad = 22;
  const max = Math.max(1, ...days.map((d) => d.n));
  const step = W / days.length, bw = Math.max(2, step - 2);
  // الأحدث يمين (عربي): اليوم الأول يسار.
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">`;
  days.forEach((d, i) => {
    const x = W - (i + 1) * step + 1;
    const h = d.n ? Math.max(4, (d.n / max) * (H - pad - 8)) : 0;
    const y = H - pad - h;
    svg += `<rect class="hit" x="${x - 1}" y="0" width="${step}" height="${H - pad}" data-i="${i}"/>`;
    if (h) svg += `<path class="bar" data-i="${i}" d="M${x},${H - pad} V${y + 4} Q${x},${y} ${x + 4},${y} H${x + bw - 4} Q${x + bw},${y} ${x + bw},${y + 4} V${H - pad} Z"/>`;
  });
  svg += `<line class="base" x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}"/>`;
  [0, Math.floor(days.length / 2), days.length - 1].forEach((i) => {
    const x = W - (i + 0.5) * step;
    svg += `<text class="ax" x="${x}" y="${H - 6}" text-anchor="middle">${label(days[i].d)}</text>`;
  });
  box.innerHTML = svg + '</svg>';
  box.setAttribute('aria-label', `حسابات جديدة آخر 30 يوم: المجموع ${days.reduce((a, d) => a + d.n, 0)}`);
  const tip = $('tip');
  box.querySelectorAll('.hit').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      const i = +el.dataset.i, d = days[i];
      box.querySelectorAll('.bar').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
      tip.innerHTML = `${label(d.d)} · <b>${d.n}</b> ${d.n === 1 ? 'حساب' : 'حسابات'}`;
      const r = el.getBoundingClientRect(), c = box.parentElement.getBoundingClientRect();
      tip.style.right = `${c.right - r.right + r.width / 2}px`;
      tip.style.top = `${r.top - c.top + 40}px`;
      tip.hidden = false;
    });
    el.addEventListener('mouseleave', () => { tip.hidden = true; box.querySelectorAll('.bar.on').forEach((b) => b.classList.remove('on')); });
  });
}
const label = (d) => new Date(d).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short' });

function feedback(items) {
  const seen = Number(localStorage.getItem(SEEN) || 0);
  const fresh = items.filter((f) => f.id > seen).length;
  $('fb-new').hidden = !fresh;
  $('fb-new').textContent = `${fresh} جديدة`;
  document.title = fresh ? `(${fresh}) لوحة التحكم — CAM` : 'لوحة التحكم — CAM';
  $('feedback').innerHTML = items.length ? items.map((f) => `
    <li>
      <div class="meta">${f.id > seen ? '<span class="new-dot"></span>' : ''}<span class="tag ${f.kind}">${KIND[f.kind] || f.kind}</span><span>${esc(f.name || 'بدون اسم')}</span><span>·</span><span>${ago(f.at)}</span>${f.version ? `<span>·</span><span class="num">${esc(f.version)}</span>` : ''}</div>
      <p class="body">${esc(f.body)}</p>
    </li>`).join('') : '<li class="empty">ما وصلت ملاحظات للحين.</li>';
  if (items.length && !DEMO) setTimeout(() => localStorage.setItem(SEEN, String(Math.max(...items.map((f) => f.id)))), 4000);
}

function errors(items) {
  $('errors').innerHTML = items.length ? items.map((e) => `
    <li>
      <div class="meta"><span class="count">×${e.n}</span><span>·</span><span>${e.users} ${e.users === 1 ? 'شخص' : 'أشخاص'}</span><span>·</span><span>آخرها ${ago(e.last)}</span>${e.version ? `<span>·</span><span class="num">${esc(e.version)}</span>` : ''}${e.fatal ? '<span class="tag bug">قفّل التطبيق</span>' : ''}</div>
      <p class="body err-msg">${esc(e.message)}</p>
    </li>`).join('') : '<li class="empty">ما فيه أخطاء.</li>';
}

function demo() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const n = [0, 1, 0, 2, 0, 0, 1, 3, 0, 1, 0, 0, 2, 1, 0, 0, 4, 2, 1, 0, 0, 1, 0, 2, 5, 3, 1, 0, 2, 1];
  const ts = (min) => new Date(Date.now() - min * 60000).toISOString();
  return {
    accounts: 128, accounts_week: 9, active_today: 23, active_week: 61, downloads: null,
    signups: n.map((v, i) => ({ d: new Date(today - i * 864e5).toISOString(), n: v })),
    feedback: [
      { id: 3, kind: 'idea', body: 'ودي تضيفون دوري يلو', name: 'سالم', at: ts(12), version: '1.0.1 (125)' },
      { id: 2, kind: 'bug', body: 'إشعار الهدف وصلني متأخر دقيقتين', name: 'عزازي', at: ts(300), version: '1.0 (124)' },
      { id: 1, kind: 'wrong', body: 'اسم اللاعب مكتوب غلط في تشكيلة الهلال', name: null, at: ts(3000), version: '1.0 (124)' },
    ],
    errors: [
      { message: "TypeError: Cannot read property 'home' of undefined", n: 14, users: 3, last: ts(40), version: '1.0 (124)', fatal: false },
      { message: 'Network request failed', n: 6, users: 4, last: ts(200), version: '1.0 (124)', fatal: false },
    ],
  };
}

if (DEMO || session) load(); else show('login');
setInterval(() => { if (DEMO || session) load(); }, 60000);
