import { supabase as db } from './supabase.js';
import { CATEGORIES, bySort } from './categories.js';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const url = path => db.storage.from('photography').getPublicUrl(path).data.publicUrl;
let albums = [], category = '', term = '';

function picture(p, alt) {
  const img = el('img', { alt: p.caption || alt, loading: 'lazy', decoding: 'async' });
  if (p.width) { img.width = p.width; img.height = p.height; }
  img.onload = () => img.classList.add('in');
  img.onerror = () => img.replaceWith(el('span', { className: 'broken', textContent: 'Photograph unavailable' }));
  img.src = url(p.thumb_path || p.file_path);
  if (p.thumb_path && p.width) { img.srcset = `${url(p.thumb_path)} ${Math.round(p.width * 800 / Math.max(p.width, p.height))}w, ${url(p.file_path)} ${p.width}w`; img.sizes = '(max-width:700px) 100vw, 50vw'; }
  return img;
}
const cover = a => a.photos.find(p => p.is_cover) || a.photos[0];
const card = a => el('a', { className: 'card', href: `#album-${a.id}` }, picture(cover(a), a.name),
  el('strong', { textContent: a.name }), el('span', { textContent: `${a.category}, ${a.photos.length} photograph${a.photos.length > 1 ? 's' : ''}` }));
const shots = (photos, name) => photos.map((p, i) => el('button', { type: 'button', className: 'shot', ariaLabel: `View photograph ${i + 1}`,
  onclick: () => open(photos.map(x => ({ src: url(x.file_path), alt: x.caption || name, caption: x.caption || '' })), i) }, picture(p, name)));

function list() {
  const found = albums.filter(a => (!category || a.category === category) && a.name.toLowerCase().includes(term));
  $('albums').replaceChildren(...found.map(card));
  $('empty').hidden = found.length > 0;
  $('emptyText').textContent = albums.length ? 'No albums match.' : 'Albums will appear here once published.';
  $('clear').hidden = !(category || term);
  $('cats').replaceChildren(...['', ...CATEGORIES].map(c => el('button', { type: 'button', className: 'filter-btn' + (c === category ? ' active' : ''),
    textContent: `${c.replace(' Photography', '') || 'All'} (${c ? albums.filter(a => a.category === c).length : albums.length})`,
    onclick: () => { category = c; list(); } })));
}

const baseTitle = document.title, meta = document.querySelector('meta[name=description]'), baseDesc = meta.content;
function route(scroll = true) {
  const id = location.hash.match(/^#album-(.+)/)?.[1], a = albums.find(x => x.id === id);
  $('light').close();
  $('albumView').hidden = !id; $('browse').hidden = !!id;
  document.title = a ? `${a.name} | SK Photography` : baseTitle;
  meta.content = a?.description || baseDesc;
  document.querySelector('meta[property="og:title"]').content = document.title;
  document.querySelector('meta[property="og:description"]').content = meta.content;
  if (!id) return;
  const back = el('a', { className: 'text-link', href: '#portfolio', textContent: 'All albums' });
  if (!a) $('albumView').replaceChildren(back, el('p', { textContent: 'This album is not available.' }));
  else {
    const related = albums.filter(x => x !== a && x.category === a.category).slice(0, 3);
    $('albumView').replaceChildren(back,
      el('div', { className: 'album-cover' }, picture(cover(a), a.name)),
      el('h2', { textContent: a.name }), el('p', { textContent: `${a.category}, ${a.photos.length} photographs` }), el('p', { textContent: a.description || '' }),
      el('div', { className: 'wall' }, ...shots(a.photos, a.name)),
      el('a', { className: 'contact-button', href: '#book', textContent: 'Book your photography' }),
      ...(related.length ? [el('h3', { textContent: 'Related albums' }), el('div', { className: 'albums' }, ...related.map(card))] : []));
  }
  if (scroll) $('portfolio').scrollIntoView();
}

async function load() {
  $('albums').replaceChildren(...[1, 2, 3].map(() => el('div', { className: 'skeleton' })));
  // is_published filter keeps a signed-in owner's hidden albums off the public view
  const { data, error } = await db.from('albums').select('*, photos(*)').eq('is_published', true);
  if (error) { $('albums').replaceChildren(el('p', { textContent: 'The portfolio could not load. Please refresh.' })); return console.error(error); }
  albums = data.filter(a => a.photos.length).sort((a, b) => a.sort_order - b.sort_order || b.created_at.localeCompare(a.created_at));
  albums.forEach(a => a.photos.sort(bySort));
  const picks = albums.flatMap(a => a.photos.filter(p => p.featured)), stars = albums.filter(a => a.featured);
  $('featured').hidden = !(picks.length || stars.length);
  $('featuredBody').replaceChildren(el('div', { className: 'albums' }, ...stars.map(card)), el('div', { className: 'wall' }, ...shots(picks, 'Featured photograph')));
  list(); route(!!location.hash.startsWith('#album-'));
}

let set = [], at = 0, startX = null;
function show(i) {
  at = (i + set.length) % set.length;
  const img = $('lightImg'), p = set[at];
  $('lightNote').textContent = 'Loading…'; img.classList.remove('in');
  img.onload = () => { img.classList.add('in'); $('lightNote').textContent = p.caption; };
  img.onerror = () => { $('lightNote').textContent = 'This photograph could not load.'; };
  img.alt = p.alt; img.src = p.src;
  $('count').textContent = `${at + 1} / ${set.length}`;
}
function open(items, i) { set = items; $('light').showModal(); document.body.classList.add('no-scroll'); show(i); }
$('light').addEventListener('close', () => document.body.classList.remove('no-scroll'));
$('light').addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.dataset.step ? show(at + +b.dataset.step) : $('light').close(); });
$('light').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
$('light').addEventListener('touchstart', e => startX = e.touches.length === 1 ? e.touches[0].clientX : null, { passive: true });
$('light').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - startX; if (startX !== null && Math.abs(d) > 50) show(at + (d < 0 ? 1 : -1)); });

document.addEventListener('click', e => {
  const item = e.target.closest('.gallery-item'); if (!item) return;
  e.stopPropagation();
  const all = [...document.querySelectorAll('.gallery-item:not(.is-hidden)')];
  open(all.map(x => ({ src: x.dataset.full, alt: x.querySelector('img').alt, caption: x.querySelector('strong')?.textContent || '' })), all.indexOf(item));
}, true);

$('search').oninput = e => { term = e.target.value.trim().toLowerCase(); list(); };
$('clear').onclick = () => { category = term = ''; $('search').value = ''; list(); };
window.addEventListener('hashchange', () => route());
window.addEventListener('sk:saved', load);
window.addEventListener('sk:changed', load);
load();
