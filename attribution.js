export function attribution() {
  const q = new URLSearchParams(location.search), cut = (v, n = 80) => v ? v.slice(0, n) : null;
  let first;
  try { first = JSON.parse(sessionStorage.getItem('sk-visit')); } catch {}
 
  if (!first || (q.get('utm_source') && q.get('utm_source') !== first.utm_source)) {
    let referrer = null;
    try { const host = new URL(document.referrer).hostname; if (host !== location.hostname) referrer = cut(host, 120); } catch {}
    first = { landing_page: first?.landing_page || cut(location.pathname, 200), utm_source: cut(q.get('utm_source')), utm_medium: cut(q.get('utm_medium')), utm_campaign: cut(q.get('utm_campaign')), referrer };
    try { sessionStorage.setItem('sk-visit', JSON.stringify(first)); } catch {}
  }
  return first;
}
