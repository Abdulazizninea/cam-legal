/* الصفحات القانونية: العربي لحاله والإنجليزي لحاله، بزر اللغة. نفس اختيار صفحة الهبوط (cam-lang). */
(() => {
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* خاص */ } } };
  const arTitle = document.title;
  const enH1 = document.querySelector('.lang.en h1')?.textContent || '';
  document.querySelectorAll('[data-en]').forEach((el) => { el.dataset.ar = el.textContent; });
  let lang = location.hash === '#en' ? 'en' : store.get('cam-lang') === 'en' ? 'en' : 'ar';
  function apply() {
    const en = lang === 'en';
    document.documentElement.lang = lang;
    document.documentElement.dir = en ? 'ltr' : 'rtl';
    document.title = en ? `${enH1} — CAM` : arTitle;
    document.querySelectorAll('[data-en]').forEach((el) => { el.textContent = en ? el.dataset.en : el.dataset.ar; });
    document.querySelectorAll('img[data-badge]').forEach((img) => { img.src = `../badges/appstore-${en ? 'en' : 'ar'}-black.svg`; img.alt = en ? 'Download on the App Store' : 'حمّله من App Store'; });
    document.querySelector('#lang span').textContent = en ? 'العربية' : 'English';
    // روابط الصفحات الثانية تفتح بنفس اللغة
    document.querySelectorAll('a[href^="../privacy/"], a[href^="../terms/"], a[href^="../support/"]').forEach((a) => { a.href = a.getAttribute('href').split('#')[0] + (en ? '#en' : ''); });
  }
  document.getElementById('lang').addEventListener('click', () => {
    lang = lang === 'en' ? 'ar' : 'en'; store.set('cam-lang', lang);
    history.replaceState(null, '', location.pathname + (lang === 'en' ? '#en' : ''));
    apply(); scrollTo({ top: 0 });
  });
  apply();
  if (location.hash === '#en') scrollTo({ top: 0 });
})();
