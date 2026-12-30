import { supabase as db } from './supabase.js';
import './site.js';
const root = document.body.dataset.root, box = document.querySelector('.shots');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const url = path => db.storage.from('photography').getPublicUrl(path).data.publicUrl;
if (box) {

  let q = db.from('albums').select('id,name,category,photos(file_path,thumb_path,caption,is_cover,sort_order)').eq('is_published', true);
  if (box.dataset.category) q = q.eq('category', box.dataset.category.replace(/^Birthday Photography$/, 'Birthday and Celebration Photography'));
  const { data, error } = await q.order('created_at', { ascending: false }).limit(12);
  if (error) box.replaceChildren(el('p', { textContent: 'Photographs could not load. Please refresh.' }));
  const albums = (data || []).filter(a => a.photos.length);
  if (albums.length) {
    box.replaceChildren(...albums.map(a => el('div', { className: 'album' },
      el('h3', {}, a.name, el('a', { href: `${root}index.html#album-${a.id}`, textContent: `View all ${a.photos.length} →` })),
      el('div', { className: 'wall' }, ...a.photos.sort((x, y) => x.sort_order - y.sort_order).slice(0, 9).map(p => el('img', { loading: 'lazy', alt: p.caption || a.name, src: url(p.thumb_path || p.file_path) }))))));
    const all = albums.flatMap(a => a.photos), cover = all.find(p => p.is_cover) || all[0];
    const hero = document.querySelector('.hero');
    if (hero) hero.style.backgroundImage = `linear-gradient(rgba(23,22,42,.25),rgba(23,22,42,.9)), url("${url(cover.file_path)}")`;
  }
}
const sticky = document.querySelector('.cta a').cloneNode(true);
sticky.style.cssText = 'position:fixed;right:12px;bottom:12px';
document.querySelector('.cta').append(sticky);
