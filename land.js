/* CAM — صفحة الهبوط: اللغة، المباريات المباشرة، وشاشة القفل. البيانات من سيرفر CAM بالمفتاح العام (ما فيه أسرار). */
(() => {
'use strict';
const SUPA = 'https://skcuwkyrxirfijpremxi.supabase.co';
const KEY = 'sb_publishable_lBh6AxCyrFfqRXmDSTTonQ_w30te2CK';
const LOGO = (p) => (p ? (p.startsWith('http') ? p : `${SUPA}/storage/v1/object/public/alshilla-logos/${p}`) : '');
const LEAGUE_LOGO = (p) => LOGO(p).replace(/(\/league-\d+)\.png/, '$1-d.png');
const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP'];
const DONE = ['FT', 'AET', 'PEN'];
const FIELDS = 'id,league_id,league_name,league_priority,league_logo,home_id,home_name,home_logo,home_color,away_id,away_name,away_logo,away_color,kickoff,status,elapsed,extra,home_goals,away_goals,round,events,stats';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* خاص */ } } };

// ───── النصوص ─────
const T = {
  ar: {
    title: 'CAM — نتائج كرة القدم لحظة بلحظة', langBtn: 'English',
    pillToday: 'مباريات اليوم', h1a: 'كل مباراة،', h1b: 'لحظة بلحظة.',
    lead: 'نتائج مباشرة، ترتيب، وإشعار مع كل هدف. هادي، سريع، وبلغتك.', free: 'مجاني على iPhone',
    eyeToday: 'اليوم', eyeLive: 'مباشر', liveToday: 'مباريات اليوم', liveNow: 'مباشر الحين', liveSub: 'تتحدث لحظة بلحظة، نفس اللي في التطبيق.',
    eyeWhy: 'ليش CAM', whyTitle: 'كل اللي تحتاجه، وبس.', whySub: 'بدون زحمة ولا إعلانات. المباراة أول.',
    f1t: 'النتيجة على القفل', f1d: 'تابع المباراة في الجزيرة وشاشة القفل بدون ما تفتح الجوال.',
    f2t: 'إشعار مع كل هدف', f2d: 'الهدف، الكرت الأحمر، والنتيجة النهائية لفرقك اللي تتابعها.',
    f3t: 'الترتيب والأدوار', f3d: 'جداول البطولات، المجموعات، وشجرة الأدوار الإقصائية.',
    f4t: 'تفاصيل كل مباراة', f4d: 'الأحداث، التشكيلة، والإحصائيات كاملة.',
    eyeHow: 'ثلاث خطوات', howTitle: 'من التحميل للمباراة في دقيقة.',
    s1t: 'حمّل CAM', s1d: 'مجاني من App Store.', s2t: 'اختر فرقك', s2d: 'أنديتك ومنتخبك والبطولات اللي تهمك.', s3t: 'خلك على اطلاع', s3d: 'مبارياتهم أول، وإشعار مع كل هدف.',
    finalT: 'جاهز للمباراة الجاية؟', finalD: 'حمّل CAM وخل النتيجة معك وين ما كنت.',
    footAbout: 'نتائج كرة القدم لحظة بلحظة. مباريات اليوم، الترتيب، والأدوار، وإشعار مع كل هدف.',
    follow: 'تابعنا', privacy: 'سياسة الخصوصية', terms: 'الشروط والأحكام', support: 'الدعم',
    pillLive: (n) => `مباشر الحين · ${n} ${n === 1 ? 'مباراة' : n === 2 ? 'مباراتين' : n <= 10 ? 'مباريات' : 'مباراة'}`,
    pillCount: (n) => `${n} ${n <= 10 && n > 2 ? 'مباريات' : 'مباراة'} اليوم`,
    ht: 'بين الشوطين', bt: 'قبل التمديد', pens: 'ركلات', stop: 'متوقفة', live: 'مباشر', ft: 'انتهت', aet: 'بعد التمديد', pst: 'تأجلت',
    empty: 'ما فيه مباريات اليوم. شيك بكرة!', fail: 'ما قدرنا نجيب المباريات الحين.',
    islandCap: 'الجزيرة الديناميكية', now: 'الحين', n1t: '⚽ هدف للنصر!', n1b: "\u200F67' كريستيانو رونالدو", n1c: '\u200Fالنصر [2]\u200F - \u200F1 الهلال',
    statsHead: 'إحصائيات المباراة', st1: 'الاستحواذ', st2: 'التسديدات', st3: 'على المرمى', tblHead: 'دوري روشن', pts: 'ن', pl: 'لعب',
    nassr: 'النصر', ksa: 'السعودية', roshn: 'دوري روشن', n2t: 'قربت تبدأ', n2b: 'النصر - الهلال · \u200F9:00 م',
    sMatches: 'المباريات', sMine: 'مباراتي', sAll: 'الكل', sToday: 'اليوم', sDontMiss: 'لا تفوّت', sCount: (n) => `(${n} مباراة)`,
    sHome: 'الرئيسية', sAccount: 'حسابي', sDetails: 'التفاصيل', sLineup: 'التشكيلة', sStats: 'الإحصائيات', sTable: 'الترتيب',
    sRound: (n) => `الجولة ${n}`, sInfo: 'معلومات المباراة', sKick: 'البداية', sComp: 'البطولة', sStage: 'المرحلة', sLiveN: 'مباشر', sTap: 'اضغط أي مباراة',
    loc: 'ar-u-nu-latn', badge: 'badges/appstore-ar-black.svg', badgeAlt: 'حمّله من App Store',
  },
  en: {
    title: 'CAM — Football scores, live', langBtn: 'العربية',
    pillToday: "Today's matches", h1a: 'Every match,', h1b: 'every moment.',
    lead: 'Live scores, standings and a ping for every goal. Calm, fast, and in your language.', free: 'Free on iPhone',
    eyeToday: 'TODAY', eyeLive: 'LIVE', liveToday: "Today's matches", liveNow: 'Live now', liveSub: 'Updated in real time, same as the app.',
    eyeWhy: 'WHY CAM', whyTitle: 'Everything you need. Nothing more.', whySub: 'No clutter, no ads. The match comes first.',
    f1t: 'Score on your Lock Screen', f1d: 'Follow the match in the Dynamic Island and on your Lock Screen without opening your phone.',
    f2t: 'A ping for every goal', f2d: 'Goals, red cards and full-time results for the teams you follow.',
    f3t: 'Standings & knockouts', f3d: 'League tables, groups and the full knockout bracket.',
    f4t: 'Every match in detail', f4d: 'Events, line-ups and full statistics.',
    eyeHow: 'THREE STEPS', howTitle: 'From download to kick-off in a minute.',
    s1t: 'Get CAM', s1d: 'Free on the App Store.', s2t: 'Pick your teams', s2d: 'Your clubs, national team and competitions.', s3t: 'Stay in the loop', s3d: 'Their matches first, and a ping for every goal.',
    finalT: 'Ready for the next match?', finalD: 'Get CAM and keep the score with you, wherever you are.',
    footAbout: "Football scores, live. Today's matches, standings and knockouts, with a ping for every goal.",
    follow: 'Follow us', privacy: 'Privacy Policy', terms: 'Terms & Conditions', support: 'Support',
    pillLive: (n) => `Live now · ${n} ${n === 1 ? 'match' : 'matches'}`,
    pillCount: (n) => `${n} ${n === 1 ? 'match' : 'matches'} today`,
    ht: 'Half-time', bt: 'Break', pens: 'Pens', stop: 'Suspended', live: 'Live', ft: 'Full-time', aet: 'AET', pst: 'Postponed',
    empty: 'No matches today. Check back tomorrow!', fail: "Couldn't load matches right now.",
    islandCap: 'Dynamic Island', now: 'now', n1t: '⚽ Goal for Al-Nassr!', n1b: "67' Cristiano Ronaldo", n1c: 'Al-Nassr [2] - 1 Al-Hilal',
    statsHead: 'Match stats', st1: 'Possession', st2: 'Shots', st3: 'On target', tblHead: 'Saudi Pro League', pts: 'Pts', pl: 'P',
    nassr: 'Al-Nassr', ksa: 'Saudi Arabia', roshn: 'Saudi Pro League', n2t: 'Starting soon', n2b: 'Al-Nassr - Al-Hilal · 9:00 PM',
    sMatches: 'Matches', sMine: 'Mine', sAll: 'All', sToday: 'Today', sDontMiss: "Don't miss", sCount: (n) => `(${n} matches)`,
    sHome: 'Home', sAccount: 'Account', sDetails: 'Details', sLineup: 'Line-ups', sStats: 'Stats', sTable: 'Table',
    sRound: (n) => `Round ${n}`, sInfo: 'Match info', sKick: 'Kick-off', sComp: 'Competition', sStage: 'Stage', sLiveN: 'Live', sTap: 'Tap any match',
    loc: 'en-GB', badge: 'badges/appstore-en-black.svg', badgeAlt: 'Download on the App Store',
  },
};
let lang = store.get('cam-lang') || ((navigator.language || 'ar').toLowerCase().startsWith('ar') ? 'ar' : 'en');
const t = () => T[lang];

function applyLang() {
  const L = t();
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = L.title;
  document.querySelectorAll('[data-i18n]').forEach((el) => { const v = L[el.dataset.i18n]; if (typeof v === 'string') el.textContent = v; });
  document.querySelectorAll('img[data-badge]').forEach((img) => { img.src = L.badge; img.alt = L.badgeAlt; });
  // الصفحات القانونية: النسخة الإنجليزية في نفس الصفحة تحت.
  document.querySelectorAll('a[data-legal]').forEach((a) => { a.href = `${a.dataset.legal}/${lang === 'en' ? '#en' : ''}`; });
}
$('lang').addEventListener('click', () => {
  lang = lang === 'ar' ? 'en' : 'ar'; store.set('cam-lang', lang); applyLang(); render(); load(); marquee(); loadTable(); window.CAMSCREENS?.relang();
});



// ───── ساعة الجوالين: نفس وقت الزائر ─────
function tick() {
  const v = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date()).replace(/\s?[ap]m$/i, '');
  document.querySelectorAll('.sb-time').forEach((el) => { el.textContent = v; });
}
tick(); setInterval(tick, 10000);

// ───── المباريات ─────
let list = null, failed = false, timer = 0;
const fmtTime = (iso) => new Intl.DateTimeFormat(t().loc, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
function minute(m) {
  const L = t();
  if (m.status === 'HT') return L.ht;
  if (m.status === 'BT') return L.bt;
  if (m.status === 'P') return L.pens;
  if (m.status === 'SUSP' || m.status === 'INT') return L.stop;
  return m.elapsed != null ? `${m.elapsed}${m.extra ? `+${m.extra}` : ''}'` : L.live;
}
function state(m) {
  const L = t();
  if (LIVE.includes(m.status)) return minute(m);
  return { FT: L.ft, AET: L.aet, PEN: L.pens, PST: L.pst }[m.status] ?? fmtTime(m.kickoff);
}
const prio = (m) => m.league_priority ?? 99;
function pick(all) {
  const ok = all.filter((m) => !['CANC', 'ABD'].includes(m.status));
  const live = ok.filter((m) => LIVE.includes(m.status)).sort((a, b) => prio(a) - prio(b));
  // الجاي: البطولات الكبيرة أول. اللي فات وقته بساعتين وما بدأ (بيانات متأخرة) ما نعرضه.
  const stale = Date.now() - 2 * 3600000;
  const pre = ok.filter((m) => !LIVE.includes(m.status) && !DONE.includes(m.status) && new Date(m.kickoff).getTime() > stale)
    .sort((a, b) => prio(a) - prio(b) || a.kickoff.localeCompare(b.kickoff));
  const done = ok.filter((m) => DONE.includes(m.status)).sort((a, b) => prio(a) - prio(b) || b.kickoff.localeCompare(a.kickoff));
  return { live, ordered: [...live, ...pre, ...done], total: ok.length };
}

async function load() {
  clearTimeout(timer);
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 86400000);
  try {
    // نطلب بس اللي نعرضه (بدون التشكيلات): الحجم ينزل من ~24 لـ ~5 كيلوبايت لكل تحديث.
    const res = await fetch(`${SUPA}/rest/v1/rpc/alshilla_matches?select=${FIELDS}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'x-lang': lang, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_from: from.toISOString(), p_to: to.toISOString() }),
    });
    if (!res.ok) throw new Error(String(res.status));
    list = await res.json(); failed = false;
  } catch { failed = !list; }
  render();
  const anyLive = list && list.some((m) => LIVE.includes(m.status));
  timer = setTimeout(load, document.hidden ? 120000 : anyLive ? 20000 : 60000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

function card(m) {
  const live = LIVE.includes(m.status), done = DONE.includes(m.status), has = m.home_goals != null;
  const hw = done && has && m.home_goals > m.away_goals, aw = done && has && m.away_goals > m.home_goals;
  const line = (side, win, lose) => `<div class="m-line ${win ? 'win' : ''} ${lose ? 'lose' : ''}">
      <img src="${LOGO(m[`${side}_logo`])}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <span class="n">${esc(m[`${side}_name`])}</span><span class="g">${has ? m[`${side}_goals`] : ''}</span></div>`;
  return `<article class="m-card ${live ? 'live' : done ? 'done' : 'pre'}">
    <div class="m-top"><img src="${LEAGUE_LOGO(m.league_logo)}" alt="" loading="lazy" onerror="this.remove()"><span>${esc(m.league_name)}</span>
      <span class="m-state ${live ? 'live' : ''}">${esc(state(m))}</span></div>
    ${line('home', hw, aw)}${line('away', aw, hw)}</article>`;
}

function render() {
  const L = t();
  const el = $('matches');
  if (!list) { if (failed) el.innerHTML = `<p class="m-empty">${esc(L.fail)}</p>`; return; }
  const { live, ordered, total } = pick(list);
  const n = live.length;
  // الشارة والعنوان
  $('pill').classList.toggle('on', n > 0);
  $('pill-text').textContent = n ? L.pillLive(n) : total ? L.pillCount(total) : L.pillToday;
  $('live-title').textContent = n ? L.liveNow : L.liveToday;
  $('live-eyebrow').textContent = n ? L.eyeLive : L.eyeToday;
  el.innerHTML = ordered.length ? ordered.slice(0, 6).map(card).join('') : `<p class="m-empty">${esc(L.empty)}</p>`;
  drawIsland(live[0]);
  window.CAMSCREENS?.draw(ordered);
}

// ───── البطولات تدور ─────
const LEAGUES = [[307,'b3bd1852','دوري روشن','Saudi Pro League'],[2,'f9f570d5','دوري أبطال أوروبا','Champions League'],[39,'0ebf088b','الدوري الإنجليزي','Premier League'],
  [140,'45f70681','الدوري الإسباني','LaLiga'],[135,'1d6f5947','الدوري الإيطالي','Serie A'],[17,'ffc234c2','أبطال آسيا للنخبة','AFC Champions League Elite'],
  [78,'98ac1c76','الدوري الألماني','Bundesliga'],[61,'b47ca9c2','الدوري الفرنسي','Ligue 1'],[308,'34879615','دوري يلو','Saudi First Division'],
  [233,'d84b2467','الدوري المصري','Egyptian Premier League'],[301,'a11a5f88','الدوري الإماراتي','UAE Pro League'],[305,'29440342','الدوري القطري','Qatar Stars League'],
  [88,'e9113528','الدوري الهولندي','Eredivisie'],[94,'e9654499','الدوري البرتغالي','Primeira Liga'],[203,'b9e040fe','الدوري التركي','Süper Lig'],
  [253,'2f215b2e','الدوري الأمريكي','MLS'],[18,'2a7a5f55','أبطال آسيا 2','AFC Champions League Two'],[330,'852a1cd2','الدوري الكويتي','Kuwait Premier League'],
  [417,'d419a0b6','الدوري البحريني','Bahrain Premier League'],[1162,'921eb601','أبطال الخليج','Gulf Champions League'],[3,'8103fae1','الدوري الأوروبي','Europa League'],
  [406,'6aa1049a','الدوري العماني','Oman Professional League'],[542,'2da4624b','الدوري العراقي','Iraq Stars League'],[848,'0836d6f1','دوري المؤتمر','Conference League'],
  [12,'52fb7c11','أبطال أفريقيا','CAF Champions League'],[387,'c8f25f70','الدوري الأردني','Jordan Pro League'],[15,'b180be11','كأس العالم للأندية','Club World Cup'],
  [390,'c55d7bed','الدوري اللبناني','Lebanese Premier League'],[425,'ece0ff2f','الدوري السوري','Syrian Premier League'],[200,'baf5eeb7','الدوري المغربي','Botola Pro'],
  [504,'5ca13b9a','كأس الملك','King\'s Cup'],[202,'b8cc4138','الدوري التونسي','Tunisian Ligue 1'],[826,'601f8be2','السوبر السعودي','Saudi Super Cup'],
  [45,'67518b52','كأس الاتحاد الإنجليزي','FA Cup'],[186,'f0873952','الدوري الجزائري','Algerian Ligue 1'],[143,'26339ec1','كأس ملك إسبانيا','Copa del Rey'],
  [1,'f3f23195','كأس العالم','World Cup'],[7,'ec57be82','كأس آسيا','Asian Cup'],[25,'5230b6a1','كأس الخليج','Gulf Cup'],[860,'727c41ac','كأس العرب','Arab Cup'],
  [4,'38dcbb9a','كأس أمم أوروبا','Euro'],[9,'1685edc5','كوبا أمريكا','Copa América'],[6,'7a9e9236','كأس أمم أفريقيا','Africa Cup of Nations']];
function marquee() {
  const one = LEAGUES.map(([id, v, ar, en]) => `<div class="marq-item"><img src="${LOGO(`league-${id}-d.png?v=${v}`)}" alt="" onerror="this.src='${LOGO(`league-${id}.png?v=${v}`)}'"><span>${esc(lang === 'ar' ? ar : en)}</span></div>`).join('');
  $('marq').innerHTML = one + one;
}

// ───── مثال الترتيب: دوري روشن الحقيقي ─────
let table = null;
async function loadTable() {
  try { table = await rpc('alshilla_standings', { p_league: 307 }); } catch { table = null; }
  drawTable();
}
function drawTable() {
  const el = $('mtab'); if (!table || !table.length) return;
  const L = t(), rows = table.filter((r) => !r.group_name || r.group_name === table[0].group_name).slice(0, 4);
  el.innerHTML = `<div class="mt-r hd"><span></span><span>#</span><span></span><span>${esc(L.tblHead)}</span><span class="pl">${esc(L.pl)}</span><span class="pt" style="font-size:11px;color:var(--faint);font-weight:500">${esc(L.pts)}</span></div>` +
    rows.map((r) => `<div class="mt-r"><span class="z" style="background:${r.rank <= 1 ? '#2FA36B' : r.rank <= 4 ? '#5AA9E6' : 'transparent'}"></span><span class="rk">${r.rank}</span>
      <img src="${LOGO(r.team_logo)}" alt=""><span class="nm">${esc(r.team_name)}</span><span class="pl">${r.played ?? ''}</span><span class="pt">${r.points}</span></div>`).join('');
}

// ───── مثال الجزيرة: مباراة مباشرة حقيقية لو فيه ─────
function drawIsland(m) {
  if (!m || m.home_goals == null) return;
  $('di-h').src = LOGO(m.home_logo); $('di-a').src = LOGO(m.away_logo);
  $('di-s').textContent = `${m.home_goals} - ${m.away_goals}`; $('di-m').textContent = minute(m);
}

async function rpc(name, body) {
  const res = await fetch(`${SUPA}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'x-lang': lang, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// ───── الهيدر والظهور ─────
const top = document.querySelector('.top');
const onScroll = () => top.classList.toggle('solid', scrollY > 12);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
document.querySelectorAll('.reveal').forEach((el, i) => { if (io) { el.style.transitionDelay = `${Math.min(i % 4, 3) * 70}ms`; io.observe(el); } else el.classList.add('in'); });

window.CAMLAND = { t, LOGO, LEAGUE_LOGO, esc, minute, state, LIVE, DONE, fmtTime, rpc, lang: () => lang };
applyLang(); marquee(); load(); loadTable();
})();
