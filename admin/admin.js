// لوحة تحكم CAM: دخول بإيميل + رمز (Supabase Auth)، وكل الأرقام من alshilla_admin_stats (السيرفر يرفض أي حساب مو مدير).
// ما فيه أرقام وهمية: كل اللي يطلع هنا من قاعدة البيانات.
const SUPA = 'https://skcuwkyrxirfijpremxi.supabase.co';
const KEY = 'sb_publishable_lBh6AxCyrFfqRXmDSTTonQ_w30te2CK';
const LOGOS = `${SUPA}/storage/v1/object/public/alshilla-logos/`;
const SESSION = 'cam-admin-session';
const SEEN = 'cam-admin-seen-feedback';
const $ = (id) => document.getElementById(id);
const SECTIONS = ['overview', 'users', 'predict', 'notify', 'issues', 'server', 'update'];

const KIND = { idea: 'فكرة', bug: 'مشكلة', wrong: 'معلومة غلط', other: 'ثاني' };
const PROVIDER = { apple: 'Apple', google: 'Google', email: 'إيميل' };
const PLATFORM = { ios: 'آيفون', android: 'أندرويد' };
const PUSH_KIND = {
  goal: 'هدف', sub: 'تبديل', yellow: 'إنذار', red: 'طرد', lineups: 'التشكيلة', kickoff: 'بداية المباراة', soon: 'قربت تبدأ',
  half_time: 'نهاية الشوط الأول', second_half: 'الشوط الثاني', full_time: 'نهاية المباراة', var: 'مراجعة VAR', var_decision: 'قرار VAR',
  goal_cancelled: 'هدف ملغي', missed_penalty: 'ضربة جزاء ضايعة',
};
const SYNC = {
  live: 'النتائج المباشرة', details: 'تفاصيل المباريات', daily: 'الجدول اليومي', standings: 'الترتيب',
  fantasy_stats: 'أرقام اللاعبين', horizon: 'المباريات الجاية', season_catalog: 'بيانات الموسم',
};

// اشتراك API-Football (مجدَّد لين هالتاريخ). غيّره هنا بعد كل تجديد.
const API_RENEWS = '2027-01-09';
const PAUSED = ['HT', 'BT', 'INT', 'P']; // المباراة واقفة (استراحة أو ركلات): ما تتحدّث كل دقيقة، فما نعدّها عالقة.
const STALE_MIN = 5; // مباراة مباشرة بدون تحديث أكثر من كذا دقيقة = عالقة.

let session = null;
let stats = null;
let userFilter = 'all';
try { session = JSON.parse(localStorage.getItem(SESSION)); } catch { session = null; }

/* ---------- الدخول ---------- */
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

async function load() {
  const t = await token();
  if (!t) return show('login');
  const res = await fetch(`${SUPA}/rest/v1/rpc/alshilla_admin_stats`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: '{}' });
  if (res.status === 401) return signOut();
  if (!res.ok) {
    signOut();
    $('login-err').textContent = 'هالحساب ما عنده صلاحية على اللوحة.';
    return;
  }
  render(await res.json());
}

/* ---------- التنقل بين الأقسام ---------- */
function route() {
  const h = location.hash.slice(1);
  const uid = h.startsWith('user/') ? h.slice(5) : null;
  const s = uid ? 'users' : SECTIONS.includes(h) ? h : 'overview';
  SECTIONS.forEach((x) => { $(`s-${x}`).hidden = uid ? true : x !== s; });
  $('s-user').hidden = !uid;
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.s === s));
  if (uid) return openUser(uid);
  if (s === 'update') loadUpdate();
  if (s === 'notify') ntLoad();
  if (stats) requestAnimationFrame(() => charts(stats)); // الرسم يحتاج عرض القسم الظاهر.
}
window.addEventListener('hashchange', route);

/* ---------- أدوات ---------- */
const fmt = new Intl.NumberFormat('en-US');
const n = (v) => fmt.format(v ?? 0);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const day = (iso, year = true) => new Date(iso).toLocaleDateString('ar-SA-u-nu-latn-ca-gregory', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'الحين';
  const m = Math.round(s / 60);
  if (m < 60) return `قبل ${m} ${m <= 10 && m > 2 ? 'دقايق' : 'دقيقة'}`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} ${h <= 10 && h > 2 ? 'ساعات' : 'ساعة'}`;
  const d = Math.round(h / 24);
  return `قبل ${d} ${d <= 10 && d > 2 ? 'أيام' : 'يوم'}`;
}
// «كل كم» من جدول cron، بالعربي.
function every(cron) {
  if (/^\d+ seconds$/.test(cron)) return `${parseInt(cron, 10)} ثانية`;
  const [mi, ho, dm, mo, dw] = cron.split(' ');
  if (cron === '* * * * *') return 'دقيقة';
  if (/^\*\/\d+$/.test(mi) && ho === '*') return `${mi.slice(2)} دقايق`;
  if (/^\d+$/.test(mi) && ho === '*') return 'ساعة';
  if (/^\d+$/.test(mi) && /^\*\/\d+$/.test(ho)) return `${ho.slice(2)} ساعات`;
  if (dw !== '*' && dm === '*' && mo === '*') return 'أسبوع';
  if (/^\d+$/.test(ho) || ho.includes('-')) return 'يوم';
  return cron;
}

/* ---------- العرض ---------- */
function render(s) {
  stats = s;
  show('dash');
  $('stamp').textContent = `آخر تحديث ${time(new Date().toISOString())}`;
  $('ov-date').textContent = day(new Date().toISOString());
  overview(s);
  users(s);
  predict(s.predict);
  notify(s.notify);
  issues(s);
  server(s.server);
  route();
}

function overview(s) {
  $('k-accounts').textContent = n(s.accounts);
  $('k-accounts-sub').innerHTML = s.accounts_week ? `<span class="up">+${s.accounts_week}</span> آخر 7 أيام` : 'ما فيه جديد آخر 7 أيام';
  $('k-today').textContent = n(s.active_today);
  $('k-week').textContent = n(s.active_week);
  $('k-month').textContent = n(s.active_month);
  const prov = Object.entries(s.providers || {}).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...prov.map((p) => p[1]));
  $('ov-providers').innerHTML = prov.map(([k, v]) => `
    <div class="bar-row"><span>${PROVIDER[k] || esc(k)}</span><span class="track"><span class="fill" style="width:${(v / max) * 100}%"></span></span><span class="num">${v}</span></div>`).join('')
    || '<p class="faint">ما فيه حسابات.</p>';
  $('ov-quota').innerHTML = meter(s.server.quota);
  $('ov-health').innerHTML = health(s);
}

const mins = (iso) => (Date.now() - new Date(iso)) / 60000;
const stale = (m) => !PAUSED.includes(m.status) && mins(m.updated) > STALE_MIN;

// حالة التطبيق: سطر واحد أخضر لو كل شي تمام، وإلا كل مشكلة بلونها (أحمر = الحين، أصفر = انتبه).
function health(s) {
  const sv = s.server;
  const issues = [];
  const live = sv.live_list || [];
  const okAgo = sv.live_ok ? mins(sv.live_ok) : Infinity;
  if (live.length && okAgo > 2) issues.push(['fail', 'ph-broadcast', `النتائج المباشرة واقفة: آخر جلب ناجح ${sv.live_ok ? ago(sv.live_ok) : 'ما صار'}`, '#server']);
  const stuck = live.filter(stale);
  if (stuck.length) issues.push(['run', 'ph-clock-countdown', `${stuck.length === 1 ? 'مباراة عالقة' : `${stuck.length} مباريات عالقة`} بدون تحديث من أكثر من ${STALE_MIN} دقايق`, '#server',
    stuck.map((m) => `- ${m.id ? `#${m.id} ` : ''}${m.home} × ${m.away} (${m.league}) · ${m.status} ${m.minute ?? 0}' · ${m.hg ?? 0}-${m.ag ?? 0} · آخر تحديث ${new Date(m.updated).toISOString()}`).join('\n')]);
  const failed = (sv.jobs || []).filter((j) => j.status === 'failed');
  if (failed.length) issues.push(['fail', 'ph-warning-octagon', `${failed.length === 1 ? 'مهمة فشلت' : `${failed.length} مهام فشلت`} آخر مرة: ${failed.map((j) => esc(j.name.replace(/^alshilla-/, ''))).join('، ')}`, '#server']);
  const q = sv.quota;
  const pct = q && q.limit ? (q.used / q.limit) * 100 : 0;
  if (pct > 60) issues.push([pct > 85 ? 'fail' : 'run', 'ph-gauge', `استهلاك API-Football اليوم ${pct.toFixed(0)}%`, '#server']);
  const days = Math.ceil((new Date(`${API_RENEWS}T00:00:00+03:00`) - Date.now()) / 86400000);
  if (days <= 30) issues.push([days <= 7 ? 'fail' : 'run', 'ph-calendar-x', days > 0 ? `اشتراك API-Football ينتهي بعد ${days} ${days <= 10 && days > 2 ? 'أيام' : 'يوم'} (${day(API_RENEWS)})` : 'اشتراك API-Football انتهى', 'https://dashboard.api-football.com']);
  const fatal = (s.errors || []).filter((e) => e.fatal && mins(e.last) < 1440);
  if (fatal.length) issues.push(['run', 'ph-bug', `${fatal.length === 1 ? 'خطأ قفّل التطبيق' : `${fatal.length} أخطاء قفّلت التطبيق`} آخر 24 ساعة`, '#issues']);

  const facts = [
    live.length ? `<span class="num">${live.length}</span> مباراة مباشرة` : 'ما فيه مباراة مباشرة الحين',
    sv.live_ok ? `آخر جلب مباشر ${ago(sv.live_ok)}` : '',
    `اشتراك المزود باقي <span class="num">${Math.max(0, days)}</span> يوم`,
  ].filter(Boolean).join(' · ');
  const worst = issues.some((i) => i[0] === 'fail') ? 'fail' : issues.length ? 'run' : 'ok';
  const title = worst === 'ok' ? 'كل شي شغال' : worst === 'fail' ? 'فيه مشكلة تحتاجك' : 'فيه شي انتبه له';
  // زر «نبّه Claude» جنب كل مشكلة: ينسخ وصفها وتفاصيلها، وتلصقها في محادثة Claude Code.
  briefs = issues.map(([, , text, , extra]) => [
    `تنبيه من لوحة إدارة CAM (getcam.app/admin) الساعة ${new Date().toISOString()}:`,
    text.replace(/<[^>]+>/g, ''),
    extra || '',
    `آخر جلب مباشر ناجح: ${sv.live_ok || 'ما صار'} · مباريات مباشرة: ${live.length}`,
    'شيّك وش السبب وأصلحه.',
  ].filter(Boolean).join('\n'));
  return `<div class="health-head ${worst}"><span class="status ${worst}">${title}</span><span class="dim">${facts}</span></div>
    ${issues.length ? `<ul class="health-list">${issues.map(([cls, icon, text, href], i) => `
      <li class="${cls}"><i class="ph-fill ${icon}"></i><span>${text}</span><button class="chip ask" type="button" data-brief="${i}"><i class="ph-fill ph-sparkle"></i>نبّه Claude</button>${href ? `<a class="link" href="${href}"${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${href.startsWith('http') ? 'افتح ↗' : 'التفاصيل'}</a>` : ''}</li>`).join('')}</ul>` : ''}`;
}

let briefs = [];
// ينسخ وصف المشكلة، والزر يقول «انتسخ، الصقه لـ Claude» ثانيتين.
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-brief]');
  if (!b) return;
  const text = briefs[Number(b.dataset.brief)];
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    window.prompt('انسخ النص والصقه لـ Claude:', text);
    return;
  }
  const html = b.innerHTML;
  b.innerHTML = '<i class="ph-fill ph-check"></i>انتسخ، الصقه لـ Claude';
  b.classList.add('on');
  setTimeout(() => { b.innerHTML = html; b.classList.remove('on'); }, 2500);
});

function meter(q) {
  if (!q) return '<p class="faint">ما فيه قراءة لليوم.</p>';
  const pct = q.limit ? (q.used / q.limit) * 100 : 0;
  return `<div class="meter">
    <div class="big"><span class="k-num num">${n(q.used)}</span><span class="dim">من <span class="num">${n(q.limit)}</span> طلب</span></div>
    <div class="track"><div class="fill ${pct > 85 ? 'hot' : pct > 60 ? 'warn' : ''}" style="width:${Math.max(0.5, Math.min(100, pct))}%"></div></div>
    <span class="k-sub"><span class="num">${pct.toFixed(1)}%</span> من حد اليوم · الباقي <span class="num">${n(q.limit - q.used)}</span></span>
  </div>`;
}

function users(s) {
  const list = s.users || [];
  $('n-users').textContent = list.length;
  const filters = [['all', 'الكل', list.length]];
  for (const [k, label] of Object.entries(PROVIDER)) {
    const c = list.filter((u) => u.provider === k).length;
    if (c) filters.push([k, label, c]);
  }
  const ios = list.filter((u) => u.platform === 'ios').length;
  const android = list.filter((u) => u.platform === 'android').length;
  if (ios) filters.push(['ios', PLATFORM.ios, ios]);
  if (android) filters.push(['android', PLATFORM.android, android]);
  if (!filters.some((f) => f[0] === userFilter)) userFilter = 'all';
  $('u-filter').innerHTML = filters.map(([k, label, c]) => `<button class="chip ${k === userFilter ? 'on' : ''}" data-f="${k}" type="button">${label}<span class="num">${c}</span></button>`).join('');
  $('u-filter').querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { userFilter = b.dataset.f; users(stats); }));

  const rows = list.filter((u) => userFilter === 'all' || u.provider === userFilter || u.platform === userFilter);
  $('u-rows').innerHTML = rows.length ? rows.map((u) => {
    const name = u.name || (u.member_no ? `مشجع #${u.member_no}` : 'بدون اسم');
    return `<tr class="go" data-id="${esc(u.id)}" tabindex="0">
      <td><div class="user"><span class="avatar">${esc((u.name || '؟').trim().charAt(0))}</span>
        <div><span class="cell-main">${esc(name)}</span><span class="cell-sub">${esc(u.email || '')}</span></div></div></td>
      <td><span class="cell-main">${day(u.joined)}</span><span class="cell-sub">${ago(u.joined)}</span></td>
      <td>${u.seen ? `<span class="cell-main">${ago(u.seen)}</span><span class="cell-sub">${day(u.seen)}${u.seen_app ? '' : ' · آخر دخول'}</span>` : '<span class="faint">–</span>'}</td>
      <td><span class="cell-main">${u.platform ? PLATFORM[u.platform] || esc(u.platform) : '<span class="faint">ما نعرف</span>'}</span>
        <span class="cell-sub">${PROVIDER[u.provider] || esc(u.provider)} · ${u.push ? 'الإشعارات شغالة' : 'بدون إشعارات'}</span></td>
      <td class="c">${u.teams}</td>
      <td class="c">${u.picks}</td>
    </tr>`;
  }).join('') : '<tr class="empty"><td colspan="6">ما فيه أحد بهالفلتر.</td></tr>';
  $('u-rows').querySelectorAll('tr.go').forEach((tr) => {
    const go = () => { location.hash = `user/${tr.dataset.id}`; };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });

  const total = Math.max(1, s.accounts || 0);
  $('u-teams').innerHTML = follows(s.top_teams, total, 'ما أحد اختار فرق للحين.');
  $('u-leagues').innerHTML = follows(s.top_leagues, total, 'ما أحد اختار بطولات للحين.');
  $('u-nofollow').innerHTML = s.no_follows
    ? `<span class="num">${s.no_follows}</span> من <span class="num">${s.accounts}</span> حسابات ما اختارت ولا فريق ولا بطولة. النسبة من كل الحسابات (بدون حساب المراجع).`
    : 'كل الحسابات اختارت فريق أو بطولة وحدة على الأقل. النسبة من كل الحسابات (بدون حساب المراجع).';
}

// صف لكل فريق/بطولة: الشعار، الاسم، شريط بنسبة الحسابات، والعدد.
function follows(list, total, empty) {
  if (!list || !list.length) return `<p class="faint">${empty}</p>`;
  return list.map((t) => `
    <div class="bar-row"><span class="who">${t.logo ? `<img src="${LOGOS}${esc(t.logo)}" alt="" loading="lazy">` : ''}<span>${esc(t.name)}</span></span>
      <span class="track"><span class="fill" style="width:${(t.n / total) * 100}%"></span></span>
      <span class="num">${t.n}<span class="faint"> · ${Math.round((t.n / total) * 100)}%</span></span></div>`).join('');
}

function predict(p) {
  $('p-picks').textContent = n(p.picks);
  $('p-players').textContent = n(p.players);
  $('p-leagues').textContent = n(p.leagues);
  $('p-cards').textContent = n(p.fan_cards);
  const weeks = [...(p.weeks || [])].reverse();
  $('p-weeks').innerHTML = weeks.length ? weeks.map((w) => `<tr>
      <td><span class="cell-main">الأسبوع ${w.week}</span></td>
      <td class="num">${n(w.picks)}</td><td class="num">${n(w.players)}</td>
      <td class="num">${w.players ? (w.picks / w.players).toFixed(1) : '–'} <span class="faint">لكل لاعب</span></td>
    </tr>`).join('') : '<tr class="empty"><td colspan="4">ما فيه توقعات للحين.</td></tr>';
}

function notify(x) {
  $('n-today').textContent = n(x.delivered_today);
  $('n-failed').innerHTML = x.failed_week ? `<span class="bad">${n(x.failed_week)}</span> ما وصلت آخر 7 أيام` : 'كلها وصلت آخر 7 أيام';
  $('n-devices').textContent = n(x.devices);
  $('n-la').textContent = n(x.live_activities);
  $('n-widgets').textContent = n(x.widgets);
  $('n-kinds').innerHTML = (x.kinds || []).length ? x.kinds.map((k) => `<tr>
      <td><span class="cell-main">${PUSH_KIND[k.kind] || esc(k.kind)}</span></td>
      <td class="num">${n(k.events)}</td><td class="num"><b>${n(k.ok)}</b></td>
    </tr>`).join('') : '<tr class="empty"><td colspan="3">ما انرسل شي آخر 7 أيام.</td></tr>';
}

function issues(s) {
  const seen = Number(localStorage.getItem(SEEN) || 0);
  const items = s.feedback || [];
  const fresh = items.filter((f) => f.id > seen).length;
  $('fb-new').hidden = !fresh;
  $('fb-new').textContent = `${fresh} جديدة`;
  $('n-issues').hidden = !fresh;
  $('n-issues').textContent = fresh;
  document.title = fresh ? `(${fresh}) لوحة التحكم — CAM` : 'لوحة التحكم — CAM';
  $('feedback').innerHTML = items.length ? items.map((f) => `
    <li>
      <div class="meta">${f.id > seen ? '<span class="new-dot"></span>' : ''}<span class="tag ${f.kind}">${KIND[f.kind] || esc(f.kind)}</span><span>${esc(f.name || 'بدون اسم')}</span><span>·</span><span>${ago(f.at)}</span>${f.version ? `<span>·</span><span class="num">${esc(f.version)}</span>` : ''}</div>
      <p class="body">${esc(f.body)}</p>
    </li>`).join('') : '<li class="empty">ما وصلت ملاحظات للحين.</li>';
  // تنحسب مقروءة بعد ما تفتح قسمها.
  if (items.length && location.hash === '#issues') setTimeout(() => localStorage.setItem(SEEN, String(Math.max(...items.map((f) => f.id)))), 4000);

  const errs = s.errors || [];
  $('errors').innerHTML = errs.length ? errs.map((e) => `
    <li>
      <div class="meta"><span class="count">×${e.n}</span><span>·</span><span>${e.users} ${e.users === 1 ? 'شخص' : 'أشخاص'}</span><span>·</span><span>آخرها ${ago(e.last)}</span>${e.version ? `<span>·</span><span class="num">${esc(e.version)}</span>` : ''}${e.fatal ? '<span class="tag bug">قفّل التطبيق</span>' : ''}</div>
      <p class="body err-msg">${esc(e.message)}</p>
      ${e.stack ? `<details><summary>التفاصيل</summary><pre>${esc(e.stack)}</pre></details>` : ''}
    </li>`).join('') : '<li class="empty">ما فيه أخطاء آخر 7 أيام.</li>';
}

function server(sv) {
  $('sv-quota').innerHTML = meter(sv.quota);
  const live = sv.live_list || [];
  $('sv-live-ok').textContent = sv.live_ok ? `آخر جلب ناجح ${ago(sv.live_ok)}` : '';
  $('sv-matches').innerHTML = live.length ? `<div class="table-wrap flat"><table class="table">
      <thead><tr><th>المباراة</th><th>البطولة</th><th class="c">النتيجة</th><th class="c">الدقيقة</th><th>آخر تحديث</th></tr></thead>
      <tbody>${live.map((m) => `<tr>
        <td><span class="cell-main">${esc(m.home)} × ${esc(m.away)}</span></td>
        <td><span class="cell-sub">${esc(m.league)}</span></td>
        <td class="c">${m.hg ?? 0} - ${m.ag ?? 0}</td>
        <td class="c">${PAUSED.includes(m.status) ? `<span class="tag">${m.status === 'HT' ? 'استراحة' : esc(m.status)}</span>` : `${m.minute ?? 0}'`}</td>
        <td>${stale(m) ? `<span class="status fail">${ago(m.updated)}</span>` : `<span class="status ok">${ago(m.updated)}</span>`}</td>
      </tr>`).join('')}</tbody></table></div>`
    : '<p class="faint">ما فيه مباراة مباشرة الحين. أول ما تبدأ مباراة تطلع هنا مع آخر تحديث وصل لها.</p>';
  $('sv-live').textContent = `${sv.matches_live} مباراة مباشرة الحين · ${sv.matches_today} مباراة اليوم`;
  $('sv-syncs').innerHTML = (sv.syncs || []).map((x) => {
    const late = x.kind === 'live' && Date.now() - new Date(x.run) > 5 * 60000;
    const cls = x.error ? 'fail' : late ? 'run' : 'ok';
    return `<div class="sync"><span class="status ${cls}">${SYNC[x.kind] || esc(x.kind)}</span>
      <span class="cell-sub">${x.error ? esc(x.error) : `آخر تشغيل ${ago(x.run)}`}</span></div>`;
  }).join('');
  const jobs = sv.jobs || [];
  const failing = jobs.filter((j) => j.status === 'failed' || j.failed > 0);
  $('n-server').hidden = !failing.length;
  $('sv-jobs').innerHTML = jobs.map((j) => {
    const st = j.status === 'succeeded' ? ['ok', 'شغالة'] : j.status === 'failed' ? ['fail', 'فشلت'] : j.status === 'running' ? ['run', 'تشتغل الحين'] : ['', 'ما اشتغلت قريب'];
    return `<tr>
      <td><span class="cell-main mono">${esc(j.name.replace(/^alshilla-/, ''))}</span>${j.message ? `<span class="cell-sub">${esc(j.message)}</span>` : ''}</td>
      <td>${every(j.schedule)}</td>
      <td>${j.at ? `<span class="cell-main">${ago(j.at)}</span><span class="cell-sub num">${time(j.at)}</span>` : '<span class="faint">–</span>'}</td>
      <td class="num">${j.ms != null ? `${n(j.ms)} ms` : '–'}</td>
      <td><span class="status ${st[0]}">${st[1]}</span>${j.failed ? ` <span class="tag fail">${j.failed} فشل</span>` : ''}</td>
    </tr>`;
  }).join('');
  $('sv-note').textContent = sv.runs_since
    ? `الحالة من آخر التشغيلات (من ${ago(sv.runs_since).replace('قبل ', '')} لين الحين). المهام اليومية والأسبوعية تطلع «ما اشتغلت قريب» لين يجي وقتها.`
    : '';
}

/* ---------- الرسوم ---------- */
function charts(s) {
  if (!$('s-overview').hidden) bars('c-signups', s.signups, ['حساب', 'حسابات']);
  if (!$('s-notify').hidden && !$('nt-auto').hidden) bars('c-notify', s.notify.days, ['إشعار', 'إشعار']);
}
function bars(id, days, unit) {
  const box = $(id);
  if (!box || !days) return;
  const W = box.clientWidth || 800, H = 170, pad = 22;
  const max = Math.max(1, ...days.map((d) => d.n));
  const step = W / days.length, bw = Math.max(2, Math.min(28, step - 4));
  // الأحدث يمين (عربي).
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">`;
  days.forEach((d, i) => {
    const x = W - (i + 1) * step + (step - bw) / 2;
    const h = d.n ? Math.max(4, (d.n / max) * (H - pad - 8)) : 0;
    const y = H - pad - h;
    if (h) svg += `<path class="bar" data-i="${i}" d="M${x},${H - pad} V${y + 4} Q${x},${y} ${x + 4},${y} H${x + bw - 4} Q${x + bw},${y} ${x + bw},${y + 4} V${H - pad} Z"/>`;
    svg += `<rect class="hit" x="${W - (i + 1) * step}" y="0" width="${step}" height="${H - pad}" data-i="${i}"/>`;
  });
  svg += `<line class="base" x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}"/>`;
  [0, Math.floor(days.length / 2), days.length - 1].forEach((i) => {
    svg += `<text class="ax" x="${W - (i + 0.5) * step}" y="${H - 6}" text-anchor="middle">${day(days[i].d, false)}</text>`;
  });
  box.innerHTML = svg + '</svg>';
  box.setAttribute('aria-label', `المجموع ${days.reduce((a, d) => a + d.n, 0)}`);
  const tip = $('tip');
  box.querySelectorAll('.hit').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      const i = +el.dataset.i, d = days[i];
      box.querySelectorAll('.bar').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
      tip.innerHTML = `${day(d.d, false)} · <b>${n(d.n)}</b> ${d.n === 1 ? unit[0] : unit[1]}`;
      const r = el.getBoundingClientRect();
      tip.style.left = `${r.left + r.width / 2}px`;
      tip.style.top = `${r.top + 30}px`;
      tip.style.transform = 'translate(-50%, -100%)';
      tip.hidden = false;
    });
    el.addEventListener('mouseleave', () => { tip.hidden = true; box.querySelectorAll('.bar.on').forEach((b) => b.classList.remove('on')); });
  });
}
window.addEventListener('resize', () => { if (stats) charts(stats); });

if (session) load(); else show('login');
// الصفحة مخفية: ما نسأل السيرفر. ولما ترجع نحدّث على طول.
setInterval(() => { if (session && !document.hidden) load(); }, 60000);
document.addEventListener('visibilitychange', () => { if (session && !document.hidden) load(); });

/* ---------- صفحة مستخدم ---------- */
const BADGE = { playmaker: 'صانع اللعب' };
const NOTIFY_LABEL = { kickoff: 'بداية المباراة', goals: 'الأهداف', red_cards: 'الطرد', full_time: 'النهاية', lineups: 'التشكيلة', subs: 'التبديلات' };
const FB_KIND = KIND;
// أسماء خيارات البطاقة نفسها اللي في التطبيق (strings.ts وEDITION_TEXT).
const CARD_TEXT = {
  kit: { home: 'الأساسي', away: 'الاحتياطي', third: 'الثالث', cam: 'أسود مطفي' },
  pattern: { dots: 'لوحة الملعب', stripes: 'خطوط القميص', net: 'الشبكة', plain: 'سادة' },
  finish: { matte: 'مطفية', gloss: 'لامعة', holo: 'معدنية' },
  edition: { founder: 'مؤسس', night: 'سهران', streak: 'ما فوّت ولا مباراة', derby: 'الديربي', champion: 'نسخة البطولة' },
};
const cardText = (k, v) => (v ? esc(CARD_TEXT[k][v] || v) : '–');
let userSeq = 0;

async function openUser(id) {
  const seq = ++userSeq;
  const box = $('u-detail');
  box.innerHTML = '<p class="faint">لحظة…</p>';
  const t = await token();
  if (!t) return show('login');
  const res = await fetch(`${SUPA}/rest/v1/rpc/alshilla_admin_user`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_user: id }),
  });
  if (seq !== userSeq) return;
  const u = res.ok ? await res.json() : null;
  if (!u) { box.innerHTML = '<p class="faint">ما لقينا هالمستخدم.</p>'; return; }
  box.innerHTML = userPage(u);
  window.scrollTo(0, 0);
}

const logo = (path) => (path ? `<img src="${LOGOS}${esc(path)}" alt="" loading="lazy">` : '');
const chipsOf = (list, empty) => (list.length
  ? `<div class="teams">${list.map((t) => `<span class="team">${logo(t.logo)}<span>${esc(t.name)}</span></span>`).join('')}</div>`
  : `<p class="faint">${empty}</p>`);

function userPage(u) {
  const name = u.name || (u.member_no ? `مشجع #${u.member_no}` : 'بدون اسم');
  const p = u.predict || {};
  const picks = p.picks || [];
  const clubs = u.teams.filter((t) => !t.national);
  const nations = u.teams.filter((t) => t.national);
  const dev = u.devices[0];
  const badges = [
    u.member_no && u.member_no <= 100 ? '<span class="tag gold">مؤسس</span>' : '',
    ...(u.badges || []).map((b) => `<span class="tag gold">${esc(BADGE[b] || b)}</span>`),
  ].join('');

  return `
  <div class="profile">
    <span class="avatar big">${esc((u.name || '؟').trim().charAt(0))}</span>
    <div class="who-main">
      <h1>${esc(name)} ${badges}</h1>
      <span class="dim">${esc(u.email || '')}</span>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi hero"><span class="k-label"><i class="ph-fill ph-target"></i>نقاط التوقعات</span><span class="k-num">${n(p.total)}</span>
      <span class="k-sub"><span class="num">${picks.length}</span> توقع · <span class="num">${n(p.exact)}</span> نتيجة بالضبط</span></div>
    <div class="kpi"><span class="k-label"><i class="ph-fill ph-identification-badge"></i>رقم العضوية</span><span class="k-num">${u.member_no ? `#${u.member_no}` : '–'}</span></div>
    <div class="kpi"><span class="k-label"><i class="ph-fill ph-calendar-check"></i>انضم</span><span class="k-num small">${day(u.joined)}</span><span class="k-sub">${ago(u.joined)}${u.onboarded ? '' : ' · ما كمّل التسجيل'}</span></div>
    <div class="kpi"><span class="k-label"><i class="ph-fill ph-clock"></i>آخر نشاط</span><span class="k-num small">${u.seen ? ago(u.seen) : '–'}</span><span class="k-sub">${u.seen ? day(u.seen) : ''}${u.seen && !u.seen_app ? ' · آخر دخول' : ''}</span></div>
  </div>

  <div class="cols">
    <div class="card">
      <div class="card-head"><h2><i class="ph-fill ph-user"></i>الحساب</h2></div>
      <dl class="facts">
        <dt>التسجيل</dt><dd>${PROVIDER[u.provider] || esc(u.provider)}</dd>
        <dt>الجهاز</dt><dd>${dev ? `${PLATFORM[dev.platform] || esc(dev.platform)} · ${dev.lang === 'en' ? 'إنجليزي' : 'عربي'}` : '<span class="faint">ما نعرف</span>'}</dd>
        <dt>الإشعارات</dt><dd>${u.devices.length ? `شغالة على <span class="num">${u.devices.length}</span> ${u.devices.length > 1 ? 'أجهزة' : 'جهاز'}` : 'مقفلة'}</dd>
        <dt>مباريات بالجرس</dt><dd><span class="num">${u.bells}</span></dd>
        <dt>كتم إشعارات</dt><dd>${u.muted ? `<span class="num">${u.muted}</span> فريق أو بطولة` : '<span class="faint">ولا شي</span>'}</dd>
        <dt>تصويت «مين يفوز»</dt><dd><span class="num">${u.votes}</span></dd>
        <dt>المنتخب</dt><dd>${u.nation ? `<span class="inline-team">${logo(u.nation.logo)}${esc(u.nation.name)}</span>` : '<span class="faint">ما اختار</span>'}</dd>
        <dt>المعرّف</dt><dd><span class="mono faint small">${esc(u.id)}</span></dd>
      </dl>
    </div>
    <div class="card">
      <div class="card-head"><h2><i class="ph-fill ph-identification-card"></i>بطاقة المشجع</h2></div>
      ${u.card ? `
      <div class="fan-card">
        ${logo(u.card.logo)}
        <div><span class="cell-main">${esc(u.card.club || 'بدون نادي')}</span>
          <span class="cell-sub">${u.card.nick ? `«${esc(u.card.nick)}» · ` : ''}${u.card.number != null ? `رقم <span class="num">${u.card.number}</span>` : ''}</span></div>
      </div>
      <dl class="facts">
        <dt>الطقم</dt><dd>${cardText('kit', u.card.kit)}</dd>
        <dt>النقشة</dt><dd>${cardText('pattern', u.card.pattern)}</dd>
        <dt>اللمعة</dt><dd>${cardText('finish', u.card.finish)}</dd>
        <dt>الإصدار</dt><dd>${cardText('edition', u.card.edition)}</dd>
        <dt>آخر تعديل</dt><dd>${ago(u.card.at)}</dd>
      </dl>` : '<p class="faint">ما صمّم بطاقته.</p>'}
    </div>
  </div>

  <div class="cols">
    <div class="card">
      <div class="card-head"><h2><i class="ph-fill ph-heart"></i>فرقه</h2><span class="dim num">${clubs.length + nations.length}</span></div>
      ${chipsOf([...clubs, ...nations], 'ما اختار فرق.')}
    </div>
    <div class="card">
      <div class="card-head"><h2><i class="ph-fill ph-trophy"></i>بطولاته</h2><span class="dim num">${u.leagues.length}</span></div>
      ${chipsOf(u.leagues, 'ما اختار بطولات.')}
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h2><i class="ph-fill ph-users-three"></i>دورياته الخاصة</h2></div>
    ${p.leagues && p.leagues.length ? `<div class="teams">${p.leagues.map((l) => `<span class="team"><span>${esc(l.name)}</span><span class="faint num">${esc(l.code)}</span><span class="faint">· <span class="num">${l.members}</span> عضو${l.owner ? ' · صاحبه' : ''}</span></span>`).join('')}</div>` : '<p class="faint">مو في أي دوري خاص.</p>'}
  </div>

  <div class="table-wrap">
    <table class="table">
      <thead><tr><th>المباراة</th><th class="c">توقعه</th><th class="c">النتيجة</th><th>اختياراته</th><th class="c">النقاط</th></tr></thead>
      <tbody>${picks.length ? picks.map(pickRow).join('') : '<tr class="empty"><td colspan="5">ما توقّع ولا مباراة.</td></tr>'}</tbody>
    </table>
  </div>

  <div class="cols">
    <div class="card">
      <div class="card-head"><h2><i class="ph-fill ph-chat-circle-text"></i>ملاحظاته</h2></div>
      <ul class="list">${u.feedback.length ? u.feedback.map((f) => `<li><div class="body">${esc(f.body)}</div><div class="meta"><span class="tag">${FB_KIND[f.kind] || esc(f.kind)}</span><span>${ago(f.at)}</span></div></li>`).join('') : '<li class="empty">ما أرسل ملاحظات.</li>'}</ul>
    </div>
    <div class="card">
      <div class="card-head"><h2><i class="ph-fill ph-bug"></i>أخطاء صارت له</h2><span class="dim">آخر 10</span></div>
      <ul class="list">${u.errors.length ? u.errors.map((e) => `<li><div class="err-msg">${esc(e.message)}</div><div class="meta"><span>${ago(e.at)}</span>${e.version ? `<span>·</span><span class="num">${esc(e.version)}</span>` : ''}${e.fatal ? '<span class="tag bug">قفّل التطبيق</span>' : ''}</div></li>`).join('') : '<li class="empty">ما صار له ولا خطأ.</li>'}</ul>
    </div>
  </div>`;
}

function pickRow(k) {
  const pts = k.points;
  const played = !!k.score;
  const players = (k.players || []).map((x) => {
    const c = x.count ?? (x.hit ? 1 : 0);
    const role = x.role === 'assist' ? 'صناعة' : 'هدف';
    return `<span class="${played ? (c ? 'up' : 'faint') : ''}">${esc(x.name || '؟')} <span class="faint">(${role}${c > 1 ? ` ×${c}` : ''})</span></span>`;
  }).join('، ');
  return `<tr>
    <td><span class="cell-main">${esc(k.home)} – ${esc(k.away)}</span><span class="cell-sub">${day(k.kickoff, false)} · ${time(k.kickoff)}</span></td>
    <td class="c"><span class="num">${k.pick[0]} - ${k.pick[1]}</span>${k.confident ? ' <span class="tag gold">×2</span>' : ''}</td>
    <td class="c">${played ? `<span class="num">${k.score[0]} - ${k.score[1]}</span>` : '<span class="faint">ما بدأ</span>'}</td>
    <td>${players || '<span class="faint">–</span>'}</td>
    <td class="c">${pts ? `<b class="num ${pts.total ? 'up' : 'faint'}">${pts.total}</b>` : '<span class="faint">–</span>'}</td>
  </tr>`;
}

/* ---------- التحديث (إجباري وتذكير) ---------- */
const UP_ERR = {
  bad_version: 'اكتب رقم النسخة كذا: 1.0.3',
  above_store: 'هالرقم أعلى من النسخة اللي على المتجر، فالناس بتعلق. ما انحفظ شي.',
  latest_below_min: 'نسخة التذكير لازم تكون نفس الإجباري أو أعلى.',
  no_store: 'ما وصلنا رقم نسخة المتجر من أبل للحين. جرّب بعد 10 دقايق.',
};
let up = null;
let upDirty = false; // يكتب الحين: التحديث التلقائي كل دقيقة ما يمسح اللي كتبه.

async function upCall(fn, body) {
  const t = await token();
  if (!t) { show('login'); return null; }
  const res = await fetch(`${SUPA}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || res.status);
  return data;
}
async function loadUpdate() {
  try {
    const v = await upCall('alshilla_admin_app_version');
    if (v) showUpdate(v);
  } catch { if (!up) $('up-now').innerHTML = '<p class="bad">ما قدرنا نجيب الوضع. جرّب مرة ثانية.</p>'; }
}
function showUpdate(v) {
  up = v;
  const ver = (x, cls = '') => (x ? `<span class="tag ver ${cls}">${esc(x)}</span>` : '<span class="tag">مطفي</span>');
  const num = (x) => `<span class="num">${esc(x)}</span>`;
  $('up-now').innerHTML = [
    ['على App Store', v.checked ? `آخر نسخة نازلة للناس · شيّكنا ${ago(v.checked)}` : 'ننتظر رد أبل', v.store ? `<b class="num ver-big">${esc(v.store)}</b>` : '<span class="faint">–</span>'],
    ['التحديث الإجباري', v.min ? `أي أحد عنده أقدم من ${num(v.min)} ما يقدر يستخدم التطبيق لين يحدّث` : 'الكل يقدر يستخدم التطبيق', ver(v.min, 'gold')],
    ['التذكير', v.latest ? `اللي عنده أقدم من ${num(v.latest)} تطلع له رسالة «فيه تحديث» (يقدر يتخطاها)` : 'ما تطلع رسالة لأحد', ver(v.latest)],
  ].map(([title, sub, right]) => `<div class="row-line"><div><span class="cell-main">${title}</span><span class="cell-sub">${sub}</span></div>${right}</div>`).join('');
  $('up-all').hidden = !v.store;
  $('up-all').innerHTML = `الكل على ${num(v.store || '')}`;
  $('up-off').disabled = !v.min && !v.latest;
  if (!upDirty) { $('up-min').value = v.min || ''; $('up-latest').value = v.latest || ''; }
}
async function saveUpdate(min, latest) {
  // نفس فحص السيرفر، قبل سؤال التأكيد. (السيرفر يعيده دايم.)
  const parts = (x) => (/^\d{1,4}(\.\d{1,4}){1,2}$/.test(x) ? x.split('.').reduce((sum, k, i) => sum + Number(k) * 10000 ** (2 - i), 0) : NaN);
  const wrong = [min, latest].some((x) => x && Number.isNaN(parts(x))) ? 'bad_version'
    : up && up.store && [min, latest].some((x) => x && parts(x) > parts(up.store)) ? 'above_store'
      : min && latest && parts(latest) < parts(min) ? 'latest_below_min' : null;
  if (wrong) { $('up-msg').className = 'up-msg bad'; $('up-msg').textContent = UP_ERR[wrong]; return; }
  // الإجباري يقفل التطبيق على ناس، فنتأكد قبل (إلا لو ما تغيّر).
  if (min && min !== (up && up.min) && !window.confirm(`أي أحد عنده نسخة أقدم من ${min} بيوقف عنده التطبيق لين يحدّث. تكمّل؟`)) return;
  const msg = $('up-msg');
  const buttons = $('up-form').querySelectorAll('button');
  msg.textContent = '';
  buttons.forEach((b) => { b.disabled = true; });
  let saved = null;
  try {
    saved = await upCall('alshilla_admin_set_app_version', { p_min: min || null, p_latest: latest || null });
    msg.className = 'up-msg up';
    if (saved) msg.textContent = saved.min || saved.latest ? 'انحفظ.' : 'انطفى. ما أحد تطلع له رسالة.';
  } catch (e) {
    msg.className = 'up-msg bad';
    msg.textContent = UP_ERR[e.message] || 'ما انحفظ. جرّب مرة ثانية.';
  }
  buttons.forEach((b) => { b.disabled = false; });
  if (saved) upDirty = false;
  if (saved || up) showUpdate(saved || up);
}
['up-min', 'up-latest'].forEach((id) => $(id).addEventListener('input', () => { upDirty = true; $('up-msg').textContent = ''; }));
$('up-form').addEventListener('submit', (e) => { e.preventDefault(); saveUpdate($('up-min').value.trim(), $('up-latest').value.trim()); });
$('up-all').addEventListener('click', () => { if (up && up.store) saveUpdate(up.store, up.store); });
$('up-off').addEventListener('click', () => saveUpdate('', ''));

/* ---------- الإشعارات: الإرسال والسجل ---------- */
const NT = {
  who: [
    ['all', 'ph-users-three', 'كل المستخدمين'], ['active', 'ph-lightning', 'فتحوه آخر 3 أيام'],
    ['away', 'ph-moon', 'غايبين 3 أيام أو أكثر'], ['nopick', 'ph-target', 'ما توقعوا أبد'],
    ['team', 'ph-shield', 'مشجعين فريق'], ['one', 'ph-user', 'شخص واحد'],
  ],
  how: [['push', 'ph-bell-ringing', 'إشعار', 'يطلع على شاشة الجوال'], ['inapp', 'ph-chat-centered-text', 'رسالة داخل التطبيق', 'أول ما يفتحه، مرة وحدة']],
  when: [['now', 'ph-paper-plane-tilt', 'الحين'], ['later', 'ph-clock', 'أجدوله لوقت']],
  open: [['', 'التطبيق بس'], ['/', 'الرئيسية'], ['/matches', 'المباريات'], ['/predictions', 'التوقعات'], ['store', 'صفحة CAM في App Store']],
};
const nt = { lang: 'ar', text: { ar: { t: '', b: '' }, en: { t: '', b: '' } }, who: 'all', how: ['push'], when: 'now', open: '', team: null, user: null };
let ntData = null;
let ntKey = crypto.randomUUID(); // لكل رسالة مفتاح: لو انضغط الزر مرتين ما تنرسل مرتين.
const NT_ERR = {
  bad_text: 'العنوان والنص لازم يكونون مكتوبين، والإنجليزي كامل أو فاضي.', bad_time: 'الوقت لازم يكون جاي، وخلال 60 يوم.',
  nobody: 'ما فيه أحد يوصله بهالاختيار.', already_sent: 'انرسلت خلاص، ما ينفع تنلغي.',
};
const ntTeam = () => ntData.teams.find((t) => String(t.id) === nt.team);
const ntUsers = () => ((stats && stats.users) || []).map((u) => ({ id: u.id, push: u.push, name: u.name || (u.member_no ? `مشجع #${u.member_no}` : u.email) }));
const ntUser = (id) => ntUsers().find((u) => u.id === id);
const ntUserSelect = (id, on, label) => `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${ntUsers().map((u) => `<option value="${esc(u.id)}" ${u.id === on ? 'selected' : ''}>${esc(u.name)}${u.push ? '' : ' (بدون إشعارات)'}</option>`).join('')}</select>`;

const people = (c) => (c === 1 ? 'شخص واحد' : c === 2 ? 'شخصين' : `<span class="num">${n(c)}</span> ${c >= 3 && c <= 10 ? 'أشخاص' : 'شخص'}`);
/** كم واحد يوصله: الإشعار للي مفعّلينه، والرسالة داخل التطبيق لكل الحسابات. */
function ntCount(k = nt.who) {
  const src = nt.how.includes('inapp') ? ntData.accounts : ntData.push;
  if (k === 'one') { const u = ntUser(nt.user); return u && (u.push || nt.how.includes('inapp')) ? 1 : 0; }
  if (k === 'team') return (ntTeam() || {})[nt.how.includes('inapp') ? 'accounts' : 'push'] || 0;
  return src[k] || 0;
}
const ntPick = ([k, icon, label, sub], on, extra = '', off = false) => `<button class="pick ${on ? 'on' : ''}" type="button" data-k="${k}" aria-pressed="${on}" ${off ? 'disabled' : ''}><i class="ph-fill ${icon}"></i><span>${label}${sub ? `<small>${sub}</small>` : ''}</span>${extra}</button>`;

function ntRender() {
  if (!ntData) return;
  const cur = nt.text[nt.lang];
  $('nt-lang').querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.l === nt.lang));
  $('nt-title').value = cur.t; $('nt-body').value = cur.b;
  $('nt-title').dir = $('nt-body').dir = nt.lang === 'en' ? 'ltr' : 'rtl';
  $('nt-who').innerHTML = NT.who.map((w) => ntPick(w, w[0] === nt.who, ['team', 'one'].includes(w[0]) ? '' : `<span class="num faint" style="flex:none">${n(ntCount(w[0]))}</span>`, !['team', 'one'].includes(w[0]) && !ntCount(w[0]))).join('');
  $('nt-more').hidden = !['team', 'one'].includes(nt.who);
  $('nt-more').innerHTML = nt.who === 'team'
    ? `<select id="nt-team" aria-label="الفريق"><option value="">اختر الفريق</option>${ntData.teams.map((t) => `<option value="${t.id}" ${String(t.id) === nt.team ? 'selected' : ''}>${esc(t.name)} (${t[nt.how.includes('inapp') ? 'accounts' : 'push']})</option>`).join('')}</select>`
    : ntUserSelect('nt-user', nt.user, 'اختر الشخص');
  $('nt-how').innerHTML = NT.how.map((h) => ntPick(h, nt.how.includes(h[0]))).join('');
  $('nt-when').innerHTML = NT.when.map((w) => ntPick(w, w[0] === nt.when)).join('');
  $('nt-at').hidden = nt.when !== 'later';
  ntSummary();
}
function ntSummary() {
  if (!ntData) return;
  const { ar, en } = nt.text;
  const cur = nt.text[nt.lang];
  $('nt-title-n').textContent = `${cur.t.length}/50`; $('nt-body-n').textContent = `${cur.b.length}/150`;
  const t = cur.t ? esc(cur.t) : '<span class="empty">العنوان</span>';
  const b = cur.b ? esc(cur.b) : '<span class="empty">النص يطلع هنا</span>';
  const dir = nt.lang === 'en' ? 'ltr' : 'rtl';
  $('nt-phone').innerHTML = `<span class="clock">${time(new Date())}</span>`
    + (nt.how.includes('push') ? `<div class="bubble" dir="${dir}"><img src="../app-icon.png" alt=""><div class="b-text"><b><span>${t}</span><small>${nt.lang === 'en' ? 'now' : 'الآن'}</small></b>${b}</div></div>` : '')
    + (nt.how.includes('inapp') ? `<div class="popup" dir="${dir}"><b>${t}</b>${b}<span class="ok">${nt.open ? (nt.lang === 'en' ? 'Open' : 'افتح') : (nt.lang === 'en' ? 'OK' : 'تمام')}</span></div>` : '');
  const c = ntCount();
  const who = nt.who === 'team' ? (ntTeam() ? `مشجعين ${esc(ntTeam().name)}` : 'اختر الفريق') : nt.who === 'one' ? (ntUser(nt.user) ? esc(ntUser(nt.user).name) : 'اختر الشخص') : NT.who.find((w) => w[0] === nt.who)[2];
  const at = $('nt-at').value;
  $('nt-sum').innerHTML = `<dt>لمين</dt><dd>${who}</dd><dt>متى</dt><dd>${nt.when === 'now' ? 'الحين' : at ? ntAt(ntIso()) : 'اختر الوقت'}</dd><dt>يفتح</dt><dd>${NT.open.find((o) => o[0] === nt.open)[1]}</dd><dt>اللغة</dt><dd>${en.t && en.b ? 'كل واحد بلغته' : 'عربي للكل'}</dd>`;
  const full = ar.t.trim() && ar.b.trim() && nt.how.length && !en.t.trim() === !en.b.trim();
  const ready = full && c && (nt.when === 'now' || at);
  $('nt-go').disabled = !ready;
  $('nt-go').innerHTML = !c ? 'أرسل' : nt.when === 'now' ? `أرسل لـ ${people(c)}` : `جدوله لـ ${people(c)}`;
  $('nt-test').disabled = !full;
  $('nt-me-change').hidden = !ntData.me || !full;
}
const ntWho = (r) => (r.audience === 'team' ? `مشجعين ${esc(r.team || '')}` : r.audience === 'one' ? esc(r.person || 'حساب محذوف') : (NT.who.find((w) => w[0] === r.audience) || [])[2]);
function ntLog() {
  const rows = ntData.log;
  $('nt-count').textContent = rows.length || '';
  $('nt-rows').innerHTML = rows.map((r) => `<tr>
    <td><span class="cell-main">${esc(r.title)}</span><span class="cell-sub">${esc(r.body)}</span></td>
    <td><span class="cell-main">${ntWho(r)}</span><span class="cell-sub">${[r.push && 'إشعار', r.inapp && 'رسالة داخل التطبيق'].filter(Boolean).join(' + ')}</span></td>
    <td>${r.sent ? `<span class="cell-main">${ago(r.at)}</span><span class="cell-sub">${day(r.at)}</span>` : `<span class="tag gold">مجدول</span><span class="cell-sub">${ntAt(r.at)}</span>`}</td>
    <td class="num">${r.sent && r.push ? `<b>${n(r.delivered)}</b>` : '–'}</td>
    <td class="num">${r.sent && r.push ? n(r.opened) : '–'}</td>
    <td class="num">${r.sent && r.inapp ? n(r.seen) : '–'}</td>
    <td><button class="ghost" type="button" data-id="${r.id}" data-do="${r.sent ? 'again' : 'cancel'}">${r.sent ? 'كرّره' : 'الغه'}</button></td></tr>`).join('') || '<tr class="empty"><td colspan="7">ما أرسلت شي للحين.</td></tr>';
}
/** الوقت دايم بتوقيت الرياض، مهما كان توقيت الكمبيوتر. */
const ntAt = (v) => new Date(v).toLocaleString('ar-SA-u-nu-latn-ca-gregory', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const ntIso = () => (nt.when === 'later' && $('nt-at').value ? `${$('nt-at').value}:00+03:00` : null);
const ntSay = (text, ok) => { $('nt-msg').className = `up-msg ${ok ? 'up' : 'bad'}`; $('nt-msg').textContent = text; };

async function ntLoad(form) {
  try {
    const d = await upCall('alshilla_admin_broadcasts');
    if (!d) return;
    const first = !ntData;
    ntData = d; ntLog();
    if (first || form) ntRender();
  } catch { if (!ntData) ntSay('ما قدرنا نجيب البيانات. حدّث الصفحة.'); }
}
async function ntSubmit(test, me) {
  const { ar, en } = nt.text;
  if (!test) {
    const who = $('nt-go').textContent.replace(/^(أرسل|جدوله) /, '');
    if (!window.confirm(`«${ar.t.trim()}»\n${ar.b.trim()}\n\n${nt.when === 'now' ? `بينرسل الحين ${who}` : `بينرسل ${ntAt(ntIso())} ${who}`}. تكمّل؟`)) return;
  }
  const buttons = [$('nt-go'), $('nt-test')];
  buttons.forEach((b) => { b.disabled = true; });
  ntSay('', true);
  try {
    const d = await upCall('alshilla_admin_send_broadcast', { p: {
      key: test ? crypto.randomUUID() : ntKey, title: ar.t, body: ar.b, title_en: en.t, body_en: en.b, url: nt.open,
      push: nt.how.includes('push'), inapp: nt.how.includes('inapp'),
      ...(test ? { audience: 'test', user: me || null } : { audience: nt.who, team: nt.who === 'team' ? nt.team : null, user: nt.who === 'one' ? nt.user : null, at: ntIso() }),
    } });
    if (d) {
      ntData = d; ntLog();
      if (test) { $('nt-me').hidden = true; ntSay(nt.how.includes('push') ? 'انرسل لجوالك. يوصل خلال لحظات.' : 'افتح التطبيق وتطلع لك الرسالة.', true); }
      else {
        const later = nt.when === 'later';
        ntKey = crypto.randomUUID();
        nt.text = { ar: { t: '', b: '' }, en: { t: '', b: '' } }; nt.lang = 'ar';
        ntRender(); ntTab('log');
        if (!later) setTimeout(ntLoad, 65000); // «وصل» ينحسب بعد دقيقة.
      }
    }
  } catch (e) { ntSay(NT_ERR[e.message] || 'ما انرسل. جرّب مرة ثانية.'); }
  ntSummary();
}
function ntTab(name) {
  $('nt-tabs').querySelectorAll('.chip').forEach((x) => { x.classList.toggle('on', x.dataset.t === name); x.setAttribute('aria-selected', x.dataset.t === name); });
  for (const t of ['send', 'log', 'auto']) $(`nt-${t}`).hidden = t !== name;
  if (name === 'auto' && stats) requestAnimationFrame(() => charts(stats));
}
$('nt-tabs').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) ntTab(b.dataset.t); });
$('nt-lang').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { nt.lang = b.dataset.l; ntRender(); } });
$('nt-send').addEventListener('input', () => { $('nt-msg').textContent = ''; });
$('nt-title').addEventListener('input', (e) => { nt.text[nt.lang].t = e.target.value; ntSummary(); });
$('nt-body').addEventListener('input', (e) => { nt.text[nt.lang].b = e.target.value; ntSummary(); });
$('nt-open').innerHTML = NT.open.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
$('nt-open').addEventListener('change', (e) => { nt.open = e.target.value; ntSummary(); });
$('nt-at').addEventListener('input', ntSummary);
$('nt-who').addEventListener('click', (e) => { const b = e.target.closest('.pick'); if (b) { nt.who = b.dataset.k; ntRender(); } });
$('nt-when').addEventListener('click', (e) => { const b = e.target.closest('.pick'); if (b) { nt.when = b.dataset.k; ntRender(); } });
$('nt-how').addEventListener('click', (e) => { const b = e.target.closest('.pick'); if (!b) return; const k = b.dataset.k; nt.how = nt.how.includes(k) ? nt.how.filter((x) => x !== k) : [...nt.how, k]; ntRender(); });
$('nt-more').addEventListener('change', (e) => { if (e.target.id === 'nt-team') nt.team = e.target.value; else nt.user = e.target.value; ntSummary(); });
$('nt-send').addEventListener('submit', (e) => { e.preventDefault(); ntSubmit(false); });
// أول مرة: تختار حساب جوالك، وبعدها يتذكره السيرفر.
const ntAskMe = () => { $('nt-me').innerHTML = ntUserSelect('nt-me-user', '', 'أي حساب على جوالك؟'); $('nt-me').hidden = false; };
$('nt-test').addEventListener('click', () => (ntData.me ? ntSubmit(true) : ntAskMe()));
$('nt-me-change').addEventListener('click', ntAskMe);
$('nt-me').addEventListener('change', (e) => { if (e.target.value) ntSubmit(true, e.target.value); });
$('nt-rows').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const r = ntData.log.find((x) => String(x.id) === b.dataset.id);
  if (b.dataset.do === 'cancel') {
    if (!window.confirm(`تلغي «${r.title}»؟`)) return;
    b.disabled = true;
    try { const d = await upCall('alshilla_admin_cancel_broadcast', { p_id: r.id }); if (d) { ntData = d; ntLog(); } } catch (err) { window.alert(NT_ERR[err.message] || 'ما انلغى. جرّب مرة ثانية.'); ntLoad(); }
    return;
  }
  // «كرّره» يعبّي النموذج بس، وأنت ترسله.
  Object.assign(nt, { lang: 'ar', text: { ar: { t: r.title, b: r.body }, en: { t: r.title_en || '', b: r.body_en || '' } }, who: r.audience, how: [r.push && 'push', r.inapp && 'inapp'].filter(Boolean), when: 'now', open: r.url, team: r.team_id ? String(r.team_id) : null, user: r.user_id });
  $('nt-open').value = r.url; ntRender(); ntTab('send');
});
