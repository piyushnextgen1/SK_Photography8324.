import { supabase as db } from './supabase.js';
import { attribution } from './attribution.js';
import { CATEGORIES, bySort } from './categories.js';
const WHATSAPP = ''; // your number with country code, digits only
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

if (WHATSAPP) document.body.append(el('a', { className: 'wa', target: '_blank', rel: 'noopener', textContent: 'WhatsApp us',
  href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hello SK Photography, I would like to ask about a shoot.')}` }));

$('inquiry').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, data = Object.fromEntries(new FormData(form)), out = $('inquiryStatus'), btn = form.querySelector('button');
  if (data.website) return; // honeypot
  delete data.website;
  data.event_date ||= null;
  btn.disabled = true; out.textContent = 'Sending…';
  let { error } = await db.from('inquiries').insert({ ...data, ...attribution(), service: new URLSearchParams(location.search).get('service')?.slice(0, 80) || null });
  if (error?.code === 'PGRST204') ({ error } = await db.from('inquiries').insert(data));
  btn.disabled = false;
  out.textContent = error ? `Not sent: ${error.message}` : 'Inquiry sent. Thank you.';
  if (!error) form.reset();
});

async function run(query) {
  const { error } = await query;
  if (error) alert(error.message);
  refresh(); window.dispatchEvent(new Event('sk:changed'));
}
const button = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
async function removePhotos(photos) {
  if (!photos.length) return true;
  const { error } = await db.storage.from('photography').remove(photos.flatMap(p => [p.file_path, p.thumb_path].filter(Boolean)));
  if (error) alert(error.message);
  return !error;
}

async function refresh() {
  const box = $('dash');
  const { data: { session } } = await db.auth.getSession();
  if (!session) return box.replaceChildren();
  const [a, q] = await Promise.all([
    db.from('albums').select('*,photos(*)').eq('owner_id', session.user.id),
    db.from('inquiries').select('*').order('created_at', { ascending: false }).limit(50)
  ]);
  if (a.error || q.error) return box.replaceChildren(el('p', { textContent: (a.error || q.error).message }));
  const live = a.data.filter(x => x.is_published).length;
  box.replaceChildren(el('p', { textContent: `${a.data.length} albums (${live} published, ${a.data.length - live} hidden), ${a.data.reduce((n, x) => n + x.photos.length, 0)} photographs` }), el('h3', { textContent: 'Albums' }));
  a.data.sort((x, y) => x.sort_order - y.sort_order || y.created_at.localeCompare(x.created_at));
  const save = (table, id, values) => run(db.from(table).update(values).eq('id', id));
  async function move(table, rows, i, by) {
    const next = [...rows];
    if (!next[i + by]) return;
    [next[i], next[i + by]] = [next[i + by], next[i]];
    const results = await Promise.all(next.map((r, n) => db.from(table).update({ sort_order: n }).eq('id', r.id)));
    run(Promise.resolve({ error: results.find(r => r.error)?.error }));
  }
  const field = (label, node, value, onchange) => { node.value = value || ''; node.onchange = () => onchange(node.value.trim()); return el('label', {}, label, node); };
  const check = (label, checked, onchange) => el('label', {}, el('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }), ` ${label}`);
  a.data.forEach((album, n) => {
    album.photos.sort(bySort);
    const set = values => save('albums', album.id, values);
    box.append(el('details', {}, el('summary', { textContent: `${album.name} (${album.is_published ? 'published' : 'hidden'})` }),
      button(album.is_published ? 'Unpublish' : 'Publish', () => set({ is_published: !album.is_published })),
      button('Move up', () => move('albums', a.data, n, -1)), button('Move down', () => move('albums', a.data, n, 1)),
      button('Delete album', async () => { if (confirm(`Delete “${album.name}” and its photographs?`) && await removePhotos(album.photos)) run(db.from('albums').delete().eq('id', album.id)); }),
      field('Title', el('input'), album.name, v => v && set({ name: v })),
      field('Description', el('textarea', { maxLength: 600 }), album.description, v => set({ description: v })),
      field('Category', el('select', {}, ...CATEGORIES.map(c => el('option', { textContent: c }))), album.category, v => set({ category: v })),
      check('Featured album', album.featured, v => set({ featured: v })),
      el('div', { className: 'thumbs' }, ...album.photos.map((p, i) => el('figure', {},
        el('img', { loading: 'lazy', alt: p.caption || '', src: db.storage.from('photography').getPublicUrl(p.thumb_path || p.file_path).data.publicUrl }),
        field('Caption', el('input', { maxLength: 200 }), p.caption, v => save('photos', p.id, { caption: v })),
        check('Featured', p.featured, v => save('photos', p.id, { featured: v })),
        button(p.is_cover ? 'Cover ✓' : 'Set cover', async () => {
          const { error } = await db.from('photos').update({ is_cover: false }).eq('album_id', album.id);
          if (error) return alert(error.message);
          save('photos', p.id, { is_cover: true });
        }),
        button('←', () => move('photos', album.photos, i, -1)), button('→', () => move('photos', album.photos, i, 1)),
        button('Delete', async () => { if (confirm('Delete this photograph?') && await removePhotos([p])) run(db.from('photos').delete().eq('id', p.id)); }))))));
  });
  box.append(el('h3', { textContent: `Recent inquiries (${q.data.length})` }));
  for (const i of q.data) {
    const select = el('select', { ariaLabel: 'Status' }, ...['New', 'Contacted', 'Meeting Scheduled', 'Quotation Sent', 'Negotiation', 'Converted', 'Lost'].map(s => el('option', { textContent: s })));
    select.value = i.status;
    select.onchange = () => run(db.from('inquiries').update({ status: select.value }).eq('id', i.id));
    box.append(el('details', {}, el('summary', { textContent: `${i.name}, ${i.event_type} (${i.status})` }),
      el('p', { textContent: [i.email, i.phone, i.event_date, i.location, i.requirements, i.message].filter(Boolean).join('\n') }), select,
      button('Delete', () => { if (confirm('Delete this inquiry?')) run(db.from('inquiries').delete().eq('id', i.id)); })));
  }
}
db.auth.onAuthStateChange(() => setTimeout(refresh));
window.addEventListener('sk:saved', refresh);
