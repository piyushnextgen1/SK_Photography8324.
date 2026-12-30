import { supabase as db } from './supabase.js';
const $ = id => document.getElementById(id), gallery = new URLSearchParams(location.search).get('g'), store = 'sk-' + gallery;
let token = localStorage.getItem(store), photos = [], favOnly = false, at = 0, info;
const say = t => $('msg').textContent = t;
async function api(body) {
  const { data, error } = await db.functions.invoke('gallery', { body: { gallery, token, ...body } });
  if (!error) return data;
  const detail = await error.context?.json?.().catch(() => null);
  if (error.context?.status === 401 && body.action !== 'login') signOut();
  throw new Error(detail?.error || 'Connection problem. Please try again.');
}
const safely = fn => async (...a) => { try { await fn(...a); } catch (e) { say(e.message); $('count').textContent = e.message; } };
function signOut() { localStorage.removeItem(store); token = null; photos = []; $('grid').replaceChildren(); $('view').close(); $('gallery').hidden = true; $('login').hidden = false; }

const load = safely(async reset => {
  say('Loading…');
  const r = await api({ action: 'view', from: reset ? 0 : photos.length, favourites: favOnly });
  info = r; const g = r.gallery;
  photos = reset ? r.photos : photos.concat(r.photos);
  $('login').hidden = true; $('gallery').hidden = false;
  $('welcome').textContent = `Welcome, ${g.client}`; $('title').textContent = g.title;
  $('meta').textContent = [g.type, g.date, `${r.total} photographs`].filter(Boolean).join(' · ');
  $('intro').textContent = g.description || '';
  $('cover').hidden = !r.cover; if (reset && r.cover) $('cover').src = r.cover;
  $('size').hidden = !g.download; $('dlFavs').hidden = !g.download; $('dlAll').hidden = !g.all; $('one').hidden = !g.download;
  render(); say(photos.length ? '' : favOnly ? 'No favourites yet.' : 'Your photographs are not here yet.');
});
function render() {
  $('favs').textContent = favOnly ? 'Show all' : `♥ Favourites (${info.favourites}${info.gallery.limit ? ' of ' + info.gallery.limit : ''})`;
  $('favs').setAttribute('aria-pressed', favOnly);
  $('more').hidden = photos.length >= info.matching;
  $('grid').replaceChildren(...photos.map((p, i) => {
    const fig = document.createElement('figure'), img = new Image(), heart = document.createElement('button');
    img.loading = 'lazy'; img.alt = p.name; img.src = p.thumb; img.tabIndex = 0;
    img.onclick = () => show(i); img.onkeydown = e => e.key === 'Enter' && show(i);
    heart.className = 'heart'; heart.textContent = p.favourite ? '♥' : '♡'; heart.ariaLabel = 'Favourite'; heart.setAttribute('aria-pressed', p.favourite);
    heart.onclick = safely(async () => {
      heart.disabled = true;
      try {
        p.favourite = (await api({ action: 'favourite', photo: p.id })).favourite;
        info.favourites += p.favourite ? 1 : -1; say(''); render();
      } finally { heart.disabled = false; }
    });
    fig.append(img, heart); return fig;
  }));
}
function show(i) {
  at = (i + photos.length) % photos.length;
  $('big').src = photos[at].web; $('big').alt = photos[at].name; $('count').textContent = `${at + 1} / ${photos.length}`;
  if (!$('view').open) $('view').showModal();
}
const save = (href, name) => { const a = Object.assign(document.createElement('a'), { href, download: name }); document.body.append(a); a.click(); a.remove(); };
const bulk = safely(async scope => {
  const { zip } = await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/+esm');
  let from = 0, total = 1, part = 1;
  $('dlAll').disabled = $('dlFavs').disabled = true;
  try {
    while (from < total) {
      const r = await api({ action: 'download', scope, size: $('size').value, from }); total = r.total;
      if (!r.files.length) return say('Nothing to download yet.');
      const files = {};
      for (const [i, f] of r.files.entries()) {
        say(`Preparing ${from + i + 1} of ${total}…`);
        const res = await fetch(f.url); if (!res.ok) throw new Error('A download failed. Please try again.');
        files[f.name] = [new Uint8Array(await res.arrayBuffer()), { level: 0 }];
      }
      const data = await new Promise((ok, no) => zip(files, (e, d) => e ? no(e) : ok(d)));
      const href = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
      save(href, `sk-photography-${part++}.zip`); setTimeout(() => URL.revokeObjectURL(href), 60000);
      from += r.files.length;
    }
    say('Download ready.');
  } finally { $('dlAll').disabled = $('dlFavs').disabled = false; }
});
$('login').onsubmit = safely(async e => { e.preventDefault(); say('Checking…'); token = (await api({ action: 'login', password: $('pw').value })).token; localStorage.setItem(store, token); $('pw').value = ''; await load(true); });
$('favs').onclick = () => { favOnly = !favOnly; load(true); };
$('more').onclick = () => load(false);
$('out').onclick = () => { signOut(); say(''); };
$('dlAll').onclick = () => bulk('all'); $('dlFavs').onclick = () => bulk('favourites');
$('one').onclick = safely(async () => { const r = await api({ action: 'download', scope: 'one', photo: photos[at].id, size: $('size').value }); save(r.files[0].url, r.files[0].name); });
$('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1); $('close').onclick = () => $('view').close();
$('view').onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); };
let x = 0; $('view').ontouchstart = e => x = e.touches[0].clientX;
$('view').ontouchend = e => { const d = e.changedTouches[0].clientX - x; if (Math.abs(d) > 50) show(at + (d < 0 ? 1 : -1)); };
if (!gallery) { $('login').hidden = true; say('Please open the private link you received.'); } else if (token) load(true);
