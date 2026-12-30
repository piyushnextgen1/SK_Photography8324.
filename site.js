import { supabase as db } from './supabase.js';
import { attribution } from './attribution.js';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
attribution();
const service = new URLSearchParams(location.search).get('service'), field = document.querySelector('#inquiry [name=event_type]');
if (service && field) field.value = service.slice(0, 60);
export async function settings() {
  const { data } = await db.from('site_settings').select('data').maybeSingle();
  return data?.data || {};
}

function analytics(id) {
  if (!/^G-[A-Z0-9]+$/.test(id || '')) return;
  const load = () => { document.head.append(el('script', { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${id}` })); window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag('js', new Date()); gtag('config', id); };
  const choice = localStorage.getItem('sk-consent');
  if (choice === 'yes') return load();
  if (choice) return;
  const bar = el('div', { style: 'position:fixed;left:8px;right:8px;bottom:8px;background:#1d1c1a;color:#fff;padding:14px;z-index:99' }, 'May we use analytics to improve this site? ');
  for (const [text, value] of [['Allow', 'yes'], ['Decline', 'no']]) bar.append(el('button', { textContent: text, onclick: () => { localStorage.setItem('sk-consent', value); bar.remove(); if (value === 'yes') load(); } }));
  document.body.append(bar);
}
(async () => {

  db.from('albums').select('category,photos(file_path,thumb_path,is_cover)').eq('is_published', true).then(({ data }) => {
    for (const card of document.querySelectorAll('.svc')) {
      const all = (data || []).filter(x => x.category === card.dataset.category).flatMap(x => x.photos);
      const p = all.find(x => x.is_cover) || all[0];
      if (!p) continue;
      card.prepend(el('img', { alt: '', loading: 'lazy', src: db.storage.from('photography').getPublicUrl(p.thumb_path || p.file_path).data.publicUrl }));
      card.classList.add('has-photo');
    }
  });
  const cfg = await settings();
  analytics(cfg.ga);
  const hero = document.querySelector('.hero-cta a:last-child'); if (hero && cfg.cta) hero.textContent = cfg.cta;
  const book = document.getElementById('book');
  if (!book) return;
  const { data } = await db.from('reviews').select('display_name,quote,reviewed_on').eq('published', true).eq('consent', true).order('reviewed_on', { ascending: false }).limit(6);
  if (data?.length) book.before(el('section', { className: 'section' }, el('h2', { textContent: 'From our clients' }), ...data.map(r => el('blockquote', {}, el('p', { textContent: r.quote }), el('cite', { textContent: r.display_name || 'Client' })))));
})();
