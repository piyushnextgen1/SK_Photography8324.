import { supabase as db } from './supabase.js';
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const button = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
const files = () => db.storage.from('client-galleries');
const box = el('div', { id: 'clientDash' });
document.getElementById('dash').after(box);
const must = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };
const link = g => new URL(`client.html?g=${g.id}`, location.href).href;
const field = (label, node, value) => { node.value = value ?? ''; return el('label', {}, label, node); };

async function resize(file, max) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = el('canvas', { width: img.width * k, height: img.height * k });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
}
async function upload(g, list, start, status) {
  for (const [i, file] of list.entries()) {
    status.textContent = `Uploading ${i + 1} of ${list.length}…`;
    const base = `${g.id}/${crypto.randomUUID()}`, ext = { 'image/png': 'png', 'image/webp': 'webp' }[file.type] || 'jpg';
    const row = { gallery_id: g.id, name: file.name, position: start + i, orig_path: `${base}/original.${ext}`, web_path: `${base}/web.jpg`, thumb_path: `${base}/thumb.jpg` };
    try {
      must(await files().upload(row.orig_path, file, { contentType: file.type }));
      must(await files().upload(row.web_path, await resize(file, 2000), { contentType: 'image/jpeg' }));
      must(await files().upload(row.thumb_path, await resize(file, 700), { contentType: 'image/jpeg' }));
      must(await db.from('gallery_photos').insert(row));
    } catch (e) {
      await files().remove([row.orig_path, row.web_path, row.thumb_path]);
      status.textContent = `Stopped at ${file.name}: ${e.message}`; return;
    }
  }
  refresh();
}
const removeFiles = async photos => { if (photos.length) must(await files().remove(photos.flatMap(p => [p.orig_path, p.web_path, p.thumb_path]))); };

function editor(g) {
  const isNew = !g.id;
  const f = { title: el('input', { required: true, minLength: 2 }), client_name: el('input', { required: true }), event_type: el('input'), event_date: el('input', { type: 'date' }),
    description: el('textarea', { maxLength: 600 }), expires_at: el('input', { type: 'date' }), selection_limit: el('input', { type: 'number', min: 1 }) };
  const download = el('input', { type: 'checkbox', checked: !!g.allow_download }), all = el('input', { type: 'checkbox', checked: !!g.allow_all });
  const labels = ['Gallery title', 'Client name', 'Event type', 'Event date', 'Description', 'Expires after (optional)', 'Selection limit (optional)'];
  const form = el('form', {}, ...Object.entries(f).map(([k, n], i) => field(labels[i], n, k === 'expires_at' && g[k] ? new Date(g[k]).toLocaleDateString('en-CA') : g[k])),
    el('label', {}, download, ' Allow downloads'), el('label', {}, all, ' Allow “download all”'), el('button', { textContent: isNew ? 'Create gallery' : 'Save details' }));
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(Object.entries(f).map(([k, n]) => [k, n.value.trim() || null]));
    v.expires_at &&= new Date(v.expires_at + 'T23:59:59').toISOString();
    Object.assign(v, { allow_download: download.checked, allow_all: all.checked });
    must(await (isNew ? db.from('galleries').insert(v) : db.from('galleries').update(v).eq('id', g.id)));
    refresh();
  };
  return form;
}
function card(g) {
  const photos = g.gallery_photos.sort((a, b) => a.position - b.position), favs = photos.filter(p => p.favourite);
  const update = async v => { must(await db.from('galleries').update(v).eq('id', g.id)); refresh(); };
  const status = el('p', { role: 'status' });
  const message = `Hello ${g.client_name}!\n\nYour special memories are ready! Open your private SK Photography gallery here:\n${link(g)}\n\nThank you for trusting SK Photography.`;
  const day = d => d ? new Date(d).toLocaleDateString() : 'never';
  const picker = el('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp', onchange: e => upload(g, [...e.target.files], photos.length, status) });
  return el('details', {}, el('summary', { textContent: `${g.title} (${g.status})` }),
    el('p', { textContent: `Created ${day(g.created_at)}. Published ${day(g.published_at)}. Last opened ${day(g.last_accessed_at)}.\n${photos.length} photographs, ${favs.length} selected, ${g.download_count} download links issued.\nSelected: ${favs.map(p => p.name).join(', ') || 'none yet'}` }),
    button(g.password_hash ? 'Change password' : 'Set password', async () => { const pw = prompt('New password (at least 8 characters)'); if (pw) { must(await db.rpc('set_gallery_password', { g: g.id, pw })); refresh(); } }),
    g.status === 'published' ? button('Unpublish', () => update({ status: 'draft' })) : button('Publish', () => update({ status: 'published', published_at: new Date().toISOString() })),
    button('Revoke access', async () => { must(await db.from('galleries').update({ status: 'revoked', password_hash: null }).eq('id', g.id)); refresh(); }),
    button('Copy link', () => navigator.clipboard.writeText(link(g)).then(() => status.textContent = 'Link copied')),
    button('Share on WhatsApp', () => window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener')),
    button('Delete gallery', async () => { if (confirm(`Delete “${g.title}” and its photographs?`)) { await removeFiles(photos); must(await db.from('galleries').delete().eq('id', g.id)); refresh(); } }),
    status, editor(g), field('Add photographs', picker),
    el('div', { className: 'thumbs' }, ...photos.map(p => {
      const img = el('img', { alt: p.name, loading: 'lazy' });
      files().createSignedUrl(p.thumb_path, 600).then(r => r.data && (img.src = r.data.signedUrl));
      return el('figure', {}, img, el('figcaption', { textContent: `${p.favourite ? '♥ ' : ''}${p.name}` }),
        button(p.is_cover ? 'Cover ✓' : 'Set cover', async () => { must(await db.from('gallery_photos').update({ is_cover: false }).eq('gallery_id', g.id)); must(await db.from('gallery_photos').update({ is_cover: true }).eq('id', p.id)); refresh(); }),
        button('Delete', async () => { if (confirm('Delete this photograph?')) { await removeFiles([p]); must(await db.from('gallery_photos').delete().eq('id', p.id)); refresh(); } }));
    })));
}
async function refresh() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return box.replaceChildren();
  const { data, error } = await db.from('galleries').select('*, gallery_photos(*)').order('created_at', { ascending: false });
  if (error) return box.replaceChildren(el('p', { textContent: error.message }));
  box.replaceChildren(el('h3', { textContent: 'Client galleries' }), el('details', {}, el('summary', { textContent: 'New client gallery' }), editor({})), ...data.map(card));
}
db.auth.onAuthStateChange(() => setTimeout(refresh));
