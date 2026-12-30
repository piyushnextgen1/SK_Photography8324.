import { supabase as db } from './supabase.js';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const button = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
const say = t => $('msg').textContent = t;
const must = ({ data, error }) => { if (error) { say(error.message); throw error; } return data; };
const url = p => db.storage.from('photography').getPublicUrl(p.thumb_path || p.file_path).data.publicUrl;
let photos = [], albums = [], ai = new Map(), usage = [], settings, config = {}, page = 'Overview', picked = new Set(), stop = false, busy = false;

async function invoke(body) {
  const { data, error } = await db.functions.invoke('ai', { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || 'The AI service is not reachable.');
  return data;
}
async function load() {
  const [p, a, r, u, s] = await Promise.all([db.from('photos').select('*').limit(1000), db.from('albums').select('*'), db.from('ai_photo').select('photo_id,status,error,category,tags,description,captions,sha256,dhash,approved,updated_at').limit(1000), db.from('ai_usage').select('*').order('at', { ascending: false }).limit(1000), db.from('ai_settings').select('*').single()]);
  photos = must(p); albums = must(a); ai = new Map(must(r).map(x => [x.photo_id, x])); usage = must(u); settings = must(s);
}
const save = async (id, values) => { must(await (ai.has(id) ? db.from('ai_photo').update(values).eq('photo_id', id) : db.from('ai_photo').insert({ photo_id: id, ...values }))); ai.set(id, { tags: [], captions: [], status: 'pending', ...ai.get(id), ...values }); };


async function fingerprint(p) {
  const res = await fetch(db.storage.from('photography').getPublicUrl(p.file_path).data.publicUrl);
  if (!res.ok) throw new Error('Could not read a photograph');
  const blob = await res.blob();
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
  const c = el('canvas', { width: 9, height: 8 }), x = c.getContext('2d');
  x.drawImage(await createImageBitmap(blob), 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data, grey = i => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  let dhash = '';
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) dhash += grey(row * 9 + col) > grey(row * 9 + col + 1) ? 1 : 0;
  await save(p.id, { sha256, dhash });
}
const distance = (a, b) => [...a].reduce((n, c, i) => n + (c !== b[i]), 0);
async function batch(list, job, label) {
  if (busy) return;
  busy = true; stop = false; let failed = 0, done = 0, last = '';
  for (const p of list) {
    if (stop) break;
    say(`${label} ${done + 1} of ${list.length}…`);
    try { await job(p); } catch (e) { failed++; last = e.message; if (/limit|switched off|sign-in/i.test(last)) break; }
    done++;
  }
  await load(); busy = false; render(); say(`${label}: ${done - failed} succeeded${failed ? `, ${failed} failed. ${last}` : ''}`);
}
const analyse = list => {
  if (list.length && confirm(`Send ${list.length} public portfolio photograph(s) to your AI provider? This may cost money.`)) batch(list, p => invoke({ action: 'analyze', photo: p.id }), 'Analysing');
};
function card(p, extra) {
  const r = ai.get(p.id), albumName = albums.find(a => a.id === p.album_id)?.name;
  const n = el('article', {}, el('a', { href: url(p), target: '_blank', rel: 'noopener' }, el('img', { src: url(p), alt: p.caption || r?.description || p.file_name, loading: 'lazy' })),
    el('label', {}, el('input', { type: 'checkbox', checked: picked.has(p.id), onchange: e => e.target.checked ? picked.add(p.id) : picked.delete(p.id) }), ` ${p.file_name} · ${albumName || ''} · ${(p.created_at || '').slice(0, 10)}`), extra ? el('p', { textContent: extra }) : null);
  if (r?.status === 'failed') n.append(el('p', { textContent: `Failed: ${r.error}` }), button('Retry', () => analyse([p])));
  if (r?.description) {
    const category = el('input', { value: r.category || '', ariaLabel: 'Category' }), tags = el('input', { value: r.tags.join(', '), ariaLabel: 'Tags' }), text = el('textarea', { value: r.description, rows: 4, ariaLabel: 'Description' });
    n.append(category, tags, text, button(r.approved ? 'Approved ✓ (save edits)' : 'Approve', async () => { await save(p.id, { category: category.value, tags: tags.value.split(',').map(t => t.trim()).filter(Boolean), description: text.value, approved: true }); render(); }), button('Reanalyse', () => analyse([p])));
  }
  return n;
}
const grid = (...kids) => el('div', { className: 'grid' }, ...kids);
const VIEWS = {
  Overview() {
    const rows = [...ai.values()], done = rows.filter(r => r.description);
    return [el('p', { textContent: `${photos.length} portfolio photographs · ${done.length} analysed and categorised · ${photos.length - done.length} not analysed · ${rows.filter(r => r.status === 'failed').length} failed · ${done.filter(r => r.approved).length} approved · ${rows.reduce((n, r) => n + r.captions.length, 0)} saved captions` }),
      el('h2', { textContent: 'Recent AI requests' }), ...usage.slice(0, 15).map(u => el('p', { textContent: `${new Date(u.at).toLocaleString()} · ${u.action} · ${u.model} · ${u.tokens ?? 'tokens not reported'}` }))];
  },
  Analyse() {
    const todo = photos.filter(p => !ai.get(p.id)?.description);
    return [button(`Analyse selected`, () => analyse(photos.filter(p => picked.has(p.id)))), button(`Analyse next ${Math.min(10, todo.length)} new`, () => analyse(todo.slice(0, 10))), button('Stop after current', () => stop = true), grid(...photos.map(p => card(p)))];
  },
  Search() {
    const q = el('input', { type: 'search', placeholder: 'e.g. birds over water', ariaLabel: 'Describe the photograph' }), tag = el('input', { placeholder: 'Category or tag', ariaLabel: 'Category or tag filter' }), out = grid();
    const show = hits => { const t = tag.value.trim().toLowerCase();
      const found = hits.filter(h => { const r = ai.get(h.photo_id); return !t || [r?.category, ...(r?.tags || [])].some(x => x?.toLowerCase().includes(t)); });
      out.replaceChildren(...found.flatMap(h => { const p = photos.find(x => x.id === h.photo_id); return p ? [card(p, h.score == null ? '' : `Similarity ${h.score.toFixed(2)}`)] : []; })); say(`${found.length} result(s)`); };
    return [q, tag, button('Search by meaning', async () => { if (!q.value.trim()) return say('Type what to look for.'); say('Searching…'); try { show((await invoke({ action: 'search', query: q.value })).results); } catch (e) { say(e.message); } }),
      button('Filter by tag only', () => show([...ai.keys()].map(photo_id => ({ photo_id })))), button('Clear', () => { q.value = tag.value = ''; out.replaceChildren(); say(''); }), out];
  },
  Duplicates() {
    const hashed = photos.filter(p => ai.get(p.id)?.dhash), used = new Set(), groups = [];
    for (const a of hashed) {
      if (used.has(a.id)) continue;
      const near = hashed.filter(b => b !== a && !used.has(b.id) && distance(ai.get(a.id).dhash, ai.get(b.id).dhash) <= 12);
      if (near.length) { [a, ...near].forEach(p => used.add(p.id)); groups.push([a, near]); }
    }
    return [button(`Scan ${photos.length - hashed.length} unscanned`, () => batch(photos.filter(p => !ai.get(p.id)?.dhash), fingerprint, 'Scanning')),
      el('p', { textContent: `${groups.length} group(s) among ${hashed.length} scanned. Review by eye. Delete unwanted photographs in the owner studio; nothing is deleted here.` }),
      ...groups.flatMap(([a, near]) => [el('h2', { textContent: 'Compare' }), grid(card(a, 'Reference'), ...near.map(b => { const d = distance(ai.get(a.id).dhash, ai.get(b.id).dhash); return card(b, ai.get(a.id).sha256 === ai.get(b.id).sha256 ? 'Exact copy of the stored file' : d <= 4 ? `Potential duplicate (${d}/64 bits differ)` : `Similar composition (${d}/64 bits differ)`); }))])];
  },
  Writer() {
    const pick = options => el('select', {}, ...options.map(o => el('option', { textContent: o })));
    const kind = pick(['Photo caption', 'Album title suggestions', 'Album description', 'Collection introduction', 'Instagram caption with a few relevant hashtags', 'Instagram story text', 'Reel description', 'Wedding photography announcement', 'Promotional caption', 'Portfolio description', 'WhatsApp promotional message']);
    const style = pick(['Professional', 'Emotional', 'Cinematic', 'Minimal', 'Editorial', 'Social media friendly', 'Luxury', 'Creative']), language = pick(['English', 'Hindi', 'Marathi']);
    const out = el('textarea', { rows: 7, ariaLabel: 'Draft' }), ids = () => [...picked];
    const one = () => { const p = photos.find(x => x.id === ids()[0]); if (ids().length !== 1 || !out.value.trim()) { say('Select one photograph and write or generate text.'); return; } return p; };
    return [el('p', { textContent: `${picked.size} photograph(s) selected (choose them under Analyse or Search).` }), kind, style, language,
      button('Generate', async () => { say('Writing…'); try { out.value = (await invoke({ action: 'write', photos: ids(), kind: kind.value, style: style.value, language: language.value })).text; say('Draft ready. Check it before use.'); } catch (e) { say(e.message); } }), out,
      button('Save draft to photo', async () => { const p = one(); if (p) { await save(p.id, { captions: [...(ai.get(p.id)?.captions || []), out.value] }); say('Saved'); } }),
      button('Use as public caption', async () => { const p = one(); if (p && confirm(p.caption ? `Replace the existing caption “${p.caption}”?` : 'Publish this caption?')) { must(await db.from('photos').update({ caption: out.value.slice(0, 200) }).eq('id', p.id)); p.caption = out.value.slice(0, 200); say('Caption published (200 characters maximum).'); } }),
      button('Use as album description', async () => { const chosen = new Set(photos.filter(p => picked.has(p.id)).map(p => p.album_id)), a = albums.find(x => chosen.has(x.id));
        if (chosen.size !== 1 || !out.value.trim()) return say('Select photographs from one album and generate text.');
        if (confirm(`${a.description ? 'Replace' : 'Set'} the description of “${a.name}”?`)) { must(await db.from('albums').update({ description: out.value.slice(0, 600) }).eq('id', a.id)); a.description = out.value.slice(0, 600); say('Album updated.'); } }),
      el('h2', { textContent: 'Saved drafts' }), ...ids().flatMap(id => ai.get(id)?.captions || []).map(c => button(c.slice(0, 80), () => out.value = c))];
  },
  Settings() {
    const enabled = el('input', { type: 'checkbox', checked: settings.enabled }), limit = el('input', { type: 'number', min: 0, max: 2000, value: settings.daily_limit });
    return [el('p', { textContent: config.error || (config.configured ? `Provider configured. Vision: ${config.vision}. Text: ${config.text}. Embeddings: ${config.embed}.` : 'Provider secrets are not set.') }),
      el('label', {}, enabled, ' Enable AI'), el('p', {}, el('label', {}, 'Requests per 24 hours ', limit)),
      button('Save', async () => { must(await db.from('ai_settings').update({ enabled: enabled.checked, daily_limit: +limit.value }).eq('id', true)); await load(); render(); say('Saved'); }),
      button('Test connection status', async () => { await check(); render(); }),
      el('p', { textContent: `Tokens reported in the last ${usage.length} requests: ${usage.reduce((n, u) => n + (u.tokens || 0), 0)}. For actual cost, check your provider’s billing page.` })];
  }
};
async function check() { try { config = await invoke({ action: 'status' }); } catch (e) { config = { error: e.message }; } }
function render() {
  $('nav').replaceChildren(...Object.keys(VIEWS).map(k => el('button', { textContent: k, ariaPressed: k === page, onclick: () => { page = k; say(''); render(); } })));
  $('main').replaceChildren(...VIEWS[page]());
}
try {
  const { data: { session } } = await db.auth.getSession();
  if (!session || !(await db.rpc('is_owner')).data) $('main').textContent = 'Sign in as the owner on the website first, then reload this page.';
  else { await load(); await check(); render(); }
} catch (e) { $('main').textContent = 'AI studio could not load. Check that the migrations have been run.'; say(e.message); }
