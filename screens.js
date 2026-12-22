/* CAM — الجوالين في صفحة الهبوط: نسخة حية من شاشة المباريات وشاشة المباراة، ببيانات اليوم.
   الضغط على مباراة في الجوال الأمامي يفتحها في الجوال الخلفي، وبدون ضغط تتبدل المباريات مع الوقت. */
(() => {
'use strict';
const W = 390; // الشاشة مصممة بعرض آيفون حقيقي وتتصغّر على قد الإطار
const C = () => window.CAMLAND;
let list = [], pick = null, idx = 0, userUntil = 0, stand = new Map();

// ───── أرقام لوحة النقاط (نقاط LED، نفس هوية CAM) ─────
const G = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'], '-': ['000', '000', '000', '111', '000', '000', '000'], ' ': ['0', '0', '0', '0', '0', '0', '0'],
};
function led(text, color = '#F2F1EC') {
  const p = 5, r = 1.7; let x = 0, out = '';
  for (const ch of text) {
    const g = G[ch]; if (!g) continue;
    g.forEach((row, y) => [...row].forEach((c, i) => {
      out += `<circle cx="${(x + i) * p + p / 2}" cy="${y * p + p / 2}" r="${r}" fill="${c === '1' ? (ch === ':' ? '#2FA36B' : color) : 'rgba(255,255,255,.07)'}"/>`;
    }));
    x += g[0].length + 1;
  }
  return `<svg class="led" viewBox="0 0 ${(x - 1) * p} ${7 * p}" width="${(x - 1) * p}" height="${7 * p}">${out}</svg>`;
}

// ───── أدوات ─────
const isLive = (m) => C().LIVE.includes(m.status), isDone = (m) => C().DONE.includes(m.status);
const has = (m) => m.home_goals != null;
// في العربي صاحب الأرض يمين، فالنتيجة تنقلب عشان كل رقم جنب فريقه.
const pair = (h, a) => (C().lang() === 'ar' ? `${a}-${h}` : `${h}-${a}`);
const time12 = (iso) => { const d = new Date(iso); return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ampm = (iso) => { const h = new Date(iso).getHours(), ar = C().lang() === 'ar'; return h < 12 ? (ar ? 'ص' : 'AM') : (ar ? 'م' : 'PM'); };
const clock = () => { const d = new Date(); return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; };
const round = (r) => { const n = /(\d+)\s*$/.exec(r || ''); return n && /Regular|Season|Round|Week/i.test(r) ? C().t().sRound(n[1]) : (r || ''); };
const dateLong = (d) => new Intl.DateTimeFormat(C().t().loc, { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
const statusBar = () => `<div class="sb"><span class="sb-clock">${clock()}</span><span class="sb-ic"><i class="ph-fill ph-cell-signal-full"></i><i class="ph-fill ph-wifi-high"></i><i class="ph-fill ph-battery-full"></i></span></div>`;
const crest = (m, side, cls = '') => `<img class="${cls}" src="${C().LOGO(m[`${side}_logo`])}" alt="" onerror="this.style.visibility='hidden'">`;

function centre(m, big) {
  const L = C().t();
  if (isLive(m)) return `<div class="c-score live">${led(pair(m.home_goals ?? 0, m.away_goals ?? 0))}</div><div class="c-min">${C().esc(C().minute(m))}</div>`;
  if (isDone(m) && has(m)) return `<div class="c-score">${led(pair(m.home_goals, m.away_goals), '#C9CED6')}</div><div class="c-sub">${C().esc(C().state(m))}</div>`;
  if (['PST', 'CANC', 'ABD'].includes(m.status)) return `<div class="c-sub">${C().esc(C().state(m))}</div>`;
  return `<div class="c-score">${led(time12(m.kickoff))}</div><div class="c-sub">${ampm(m.kickoff)}${big ? '' : ''}</div>`;
}

// ───── ألوان الفريقين (لو موجودة) ─────
const grad = (m) => {
  const a = m.home_color || '#7A1F2B', b = m.away_color || '#1E2A4A';
  return `background: radial-gradient(120% 90% at 100% 0%, ${a}66, transparent 60%), radial-gradient(120% 90% at 0% 0%, ${b}66, transparent 60%), #151A21;`;
};

// ───── الأحداث والإحصائيات من بيانات المباراة نفسها ─────
const EV = { goal: '⚽', penaltyGoal: '⚽', ownGoal: '⚽', yellow: '<i class="cd y"></i>', red: '<i class="cd r"></i>' };
function evCard(m) {
  const L = C().t(), esc = C().esc, ar = C().lang() === 'ar';
  const ev = (m.events || []).filter((e) => EV[e.type]).slice(-5).reverse();
  if (!ev.length) return '';
  return `<div class="mcard"><h4>${ar ? 'الأحداث' : 'Events'}</h4>${ev.map((e) => `<div class="ev ${e.side}">
    <span class="ev-m">${e.minute}${e.extra ? `+${e.extra}` : ''}'</span><span class="ev-i">${EV[e.type]}</span>
    <b>${esc((ar ? e.player_ar : e.player) || e.player || '')}</b>${e.type === 'ownGoal' ? `<small>${ar ? '(عكسي)' : '(OG)'}</small>` : e.type === 'penaltyGoal' ? `<small>${ar ? '(جزاء)' : '(pen)'}</small>` : ''}</div>`).join('')}</div>`;
}
const SK = { possession: 'Possession', shots: 'Shots', shots_on: 'On target' };
function statCard(m) {
  const ar = C().lang() === 'ar', esc = C().esc;
  const st = (m.stats || []).filter((x) => SK[x.key]);
  if (!st.length) return '';
  return `<div class="mcard"><h4>${ar ? 'الإحصائيات' : 'Stats'}</h4>${st.map((x) => {
    const h = +x.home || 0, a = +x.away || 0, pc = h + a ? Math.round((h / (h + a)) * 100) : 50;
    return `<div class="sr"><b>${h}${x.isPercent ? '%' : ''}</b><span>${esc(ar ? x.labelAr : SK[x.key])}</span><b>${a}${x.isPercent ? '%' : ''}</b><i style="--a:${pc}%"></i></div>`;
  }).join('')}</div>`;
}

// ───── شاشة المباريات (الأمامي) ─────
function drawList() {
  const el = document.querySelector('#scr-list .sc'); if (!el) return;
  const L = C().t(), esc = C().esc;
  const liveN = list.filter(isLive).length;
  const f = pick;
  const groups = []; const by = new Map();
  for (const m of list) { if (!by.has(m.league_id)) { const g = { id: m.league_id, name: m.league_name, logo: m.league_logo, list: [] }; by.set(m.league_id, g); groups.push(g); } by.get(m.league_id).list.push(m); }
  const row = (m) => `<button class="r ${pick && m.id === pick.id ? 'sel' : ''}" data-id="${m.id}">
      <span class="r-t h">${esc(m.home_name)}</span>${crest(m, 'home')}
      <span class="r-c ${isLive(m) ? 'live' : ''}">${has(m) && (isLive(m) || isDone(m)) ? `<b class="sc2"><span>${m.home_goals}</span><i>-</i><span>${m.away_goals}</span></b>` : `<b>${time12(m.kickoff)}</b><i>${ampm(m.kickoff)}</i>`}
        <small>${isLive(m) ? esc(C().minute(m)) : isDone(m) ? esc(C().state(m)) : ''}</small></span>
      ${crest(m, 'away')}<span class="r-t a">${esc(m.away_name)}</span></button>`;
  el.innerHTML = `${statusBar()}
    <div class="lh"><h2>${esc(L.sMatches)}</h2><span class="lh-sp"></span><span class="srch"><i class="ph-fill ph-magnifying-glass"></i></span>
      ${liveN ? `<span class="lpill"><i></i>${esc(L.sLiveN)} ${liveN}</span>` : ''}</div>
    <div class="seg"><span>${esc(L.sMine)}</span><span class="on">${esc(L.sAll)}</span></div>
    <div class="dbar"><i class="ph-fill ph-calendar-blank"></i><b>${esc(L.sToday)}، ${esc(dateLong(new Date()))}</b><span>${esc(L.sCount(list.length))}</span></div>
    ${f ? `<div class="dm-h">${esc(L.sDontMiss)}</div>
    <button class="feat-card" data-id="${f.id}" style="${grad(f)}">
      <div class="fc-l"><img src="${C().LEAGUE_LOGO(f.league_logo)}" alt="" onerror="this.remove()"><span>${esc(f.league_name)}</span></div>
      <div class="fc-row"><div class="fc-t">${crest(f, 'home')}<span>${esc(f.home_name)}</span></div><div class="fc-c">${centre(f)}</div><div class="fc-t">${crest(f, 'away')}<span>${esc(f.away_name)}</span></div></div>
    </button>` : ''}
    ${groups.slice(0, 4).map((g) => `<div class="grp"><div class="grp-h"><img src="${C().LEAGUE_LOGO(g.logo)}" alt="" onerror="this.remove()"><b>${esc(g.name)}</b><i class="ph-fill ph-caret-left"></i></div>${g.list.slice(0, 3).map(row).join('')}</div>`).join('')}
    <nav class="tabs"><span><i class="ph-fill ph-house"></i>${esc(L.sHome)}</span><span class="on"><i class="ph-fill ph-soccer-ball"></i>${esc(L.sMatches)}</span><span><i class="ph-fill ph-user-circle"></i>${esc(L.sAccount)}</span></nav>`;
}

// ───── شاشة المباراة (الخلفي) ─────
function drawMatch() {
  const el = document.querySelector('#scr-match .sc'); if (!el) return;
  const m = pick; const L = C().t(), esc = C().esc;
  if (!m) { el.innerHTML = statusBar(); return; }
  const tbl = stand.get(m.league_id);
  const rows = tbl ? tbl.filter((r) => r.team_id === m.home_id || r.team_id === m.away_id) : [];
  const kick = new Date(m.kickoff);
  el.innerHTML = `${statusBar()}
    <div class="mt-top"><span class="bk"><i class="ph-fill ph-caret-right"></i></span><span class="mt-sp"></span><i class="ph-fill ph-bell"></i><i class="ph-fill ph-star" style="color:#E3B341"></i></div>
    <div class="mh" style="${grad(m)}">
      <div class="mh-l"><img src="${C().LEAGUE_LOGO(m.league_logo)}" alt="" onerror="this.remove()"><b>${esc(m.league_name)}</b></div>
      <div class="mh-r">${esc([round(m.round), new Intl.DateTimeFormat(L.loc, { day: 'numeric', month: 'long' }).format(kick)].filter(Boolean).join(' · '))}</div>
      <div class="mh-row"><div class="mh-t">${crest(m, 'home')}<b>${esc(m.home_name)}</b></div><div class="mh-c">${centre(m, true)}</div><div class="mh-t">${crest(m, 'away')}<b>${esc(m.away_name)}</b></div></div>
    </div>
    <div class="mtabs"><span class="on">${esc(L.sDetails)}</span><span>${esc(L.sLineup)}</span><span>${esc(L.sStats)}</span><span>${esc(L.sTable)}</span></div>
    ${evCard(m)}${statCard(m)}
    ${rows.length ? `<div class="mcard"><h4>${esc(L.sTable)}</h4>${rows.map((r) => `<div class="tr"><span class="rk">${r.rank}</span><img src="${C().LOGO(r.team_logo)}" alt=""><b>${esc(r.team_name)}</b><span class="pl">${r.played ?? ''}</span><span class="pt">${r.points}</span></div>`).join('')}</div>` : ''}
    <div class="mcard"><h4>${esc(L.sInfo)}</h4>
      <div class="kv"><span>${esc(L.sComp)}</span><b>${esc(m.league_name)}</b></div>
      ${m.round ? `<div class="kv"><span>${esc(L.sStage)}</span><b>${esc(round(m.round))}</b></div>` : ''}
      <div class="kv"><span>${esc(L.sKick)}</span><b>${esc(new Intl.DateTimeFormat(L.loc, { weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(kick))}</b></div>
    </div>`;
  if (!stand.has(m.league_id)) {
    stand.set(m.league_id, null);
    C().rpc('alshilla_standings', { p_league: m.league_id }).then((r) => { stand.set(m.league_id, r || []); if (pick && pick.league_id === m.league_id) drawMatch(); }).catch(() => {});
  }
}

// ───── التبديل: بالضغط أو مع الوقت ─────
function choose(m, byUser) {
  pick = m; if (byUser) userUntil = Date.now() + 30000;
  drawList(); drawMatch();
}
function rotate() {
  if (Date.now() < userUntil || !list.length) return;
  const pool = list.slice(0, 5);
  idx = (idx + 1) % pool.length;
  const el = document.querySelector('#scr-match .sc');
  el?.classList.add('fade');
  setTimeout(() => { choose(pool[idx]); el?.classList.remove('fade'); }, 250);
}
setInterval(rotate, 7000);
setInterval(() => document.querySelectorAll('.sb-clock').forEach((e) => { e.textContent = clock(); }), 10000);
document.getElementById('scr-list')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]'); if (!b) return;
  const m = list.find((x) => String(x.id) === b.dataset.id); if (m) choose(m, true);
});

// ───── المقاس: الشاشة 390 وتتصغّر على قد الإطار ─────
document.querySelectorAll('.screen').forEach((scr) => {
  const sc = document.createElement('div'); sc.className = 'sc'; scr.appendChild(sc);
  const fit = () => { const s = scr.clientWidth / W; sc.style.transform = `scale(${s})`; sc.style.height = `${scr.clientHeight / s}px`; };
  fit(); new ResizeObserver(fit).observe(scr);
});

window.CAMSCREENS = {
  draw(ordered) {
    list = ordered.filter((m) => !['CANC', 'ABD'].includes(m.status));
    pick = (pick && list.find((m) => m.id === pick.id)) || list[0] || null;
    drawList(); drawMatch();
  },
  relang() { stand = new Map(); drawList(); drawMatch(); },
};
})();
