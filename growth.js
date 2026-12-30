import { supabase as db } from './supabase.js';
import { build, SERVICES } from './pages.js';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const button = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
const table = (head, rows) => el('div', { className: 'scroll' }, el('table', {}, el('tr', {}, ...head.map(h => el('th', { textContent: h }))), ...rows.map(r => el('tr', {}, ...r.map(c => el('td', {}, c ?? ''))))));
const must = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };
const names = SERVICES.map(s => s.name), money = v => '₹' + Number(v).toLocaleString('en-IN');
const SPEC = {
  campaigns: ['Campaigns', [['name'],['objective'],['service',names],['start_date','date'],['end_date','date'],['audience','area'],['utm_source'],['utm_medium'],['utm_campaign'],['budget','number'],['status',['Planned','Active','Paused','Ended']],['landing_page'],['notes','area']], ['name','status','utm_campaign','budget']],
  reviews: ['Reviews', [['client_id','clients'],['booking_id','bookings'],['display_name'],['quote','area'],['reviewed_on','date'],['external_link','url'],['consent','check'],['published','check'],['notes','area']], ['display_name','reviewed_on','consent','published']],
  referrals: ['Referrals', [['referrer_id','clients'],['inquiry_id','inquiries'],['referred_name'],['referred_on','date'],['status',['Open','Contacted','Booked','Closed']],['notes','area']], ['referred_name','referrer_id','referred_on','status']],
  posts: ['Content planner', [['title'],['category',['Instagram caption','Story','Reel','Announcement','Promotion','Behind the scenes','Wedding highlight','Pre-wedding promotion']],['caption','area'],['campaign_id','campaigns'],['planned_on','date'],['status',['Draft','Ready','Published by me']],['published_on','date']], ['planned_on','title','category','status']]
};
const SETTINGS = [['url','Website address (https://…)'],['address','Studio address'],['areas','Service areas, comma separated'],['phone','Phone'],['email','Email'],['whatsapp','WhatsApp number with country code'],['hours','Business hours'],['description','Business description'],['social','Social profile links'],['maps','Google Maps link'],['review_link','Google review link'],['ga','Analytics ID (G-…)'],['cta','Inquiry button text']];
let data = {}, cfg = {}, from = '2026-01-01', to = new Date().toLocaleDateString('en-CA');
const words = c => (c.replace(/_id$/, '').replaceAll('_', ' ')).replace(/^./, x => x.toUpperCase());
const label = (t, id) => { const r = data[t]?.find(x => x.id === id); return r ? r.name || r.title : ''; };
async function load() {
  const tables = [...Object.keys(SPEC), 'clients', 'bookings', 'inquiries', 'payments'];
  const res = await Promise.all(tables.map(t => db.from(t).select('*').limit(1000)));
  tables.forEach((t, i) => data[t] = must(res[i]));
  cfg = must(await db.from('site_settings').select('data').single()).data;
}
function edit(t, row = {}) {
  const inputs = SPEC[t][1].map(([col, type = 'text']) => {
    let n;
    if (Array.isArray(type)) n = el('select', {}, ...type.map(o => el('option', { textContent: o })));
    else if (data[type]) n = el('select', {}, el('option', { value: '', textContent: '—' }), ...data[type].map(o => el('option', { value: o.id, textContent: o.name || o.title })));
    else n = el(type === 'area' ? 'textarea' : 'input', type === 'area' ? { rows: 3 } : { type: type === 'check' ? 'checkbox' : type });
    if (type === 'check') n.checked = !!row[col]; else if (row[col] != null) n.value = row[col];
    return [col, type, n, el('label', {}, words(col), n)];
  });
  const form = el('form', {}, ...inputs.map(i => i[3]), el('button', { textContent: 'Save' }));
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(inputs.map(([c, type, n]) => [c, type === 'check' ? n.checked : n.value.trim() || null]).filter(([, x]) => row.id || x !== null));
    must(await (row.id ? db.from(t).update(v).eq('id', row.id) : db.from(t).insert(v))); await load(); render();
  };
  $('main').replaceChildren(button('Back', render), el('h2', { textContent: SPEC[t][0] }), form);
}
function analytics() {
  const inRange = data.inquiries.filter(i => i.created_at.slice(0, 10) >= from && i.created_at.slice(0, 10) <= to);
  
  const leads = [...new Map([...inRange].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(i => [i.email.toLowerCase(), i])).values()];
  const booked = l => data.bookings.filter(b => ['Confirmed','In Progress','Completed'].includes(b.status) && (b.inquiry_id === l.id || (l.client_id && b.client_id === l.client_id && b.created_at >= l.created_at)));
  const collected = bs => data.payments.filter(p => bs.some(b => b.id === p.booking_id)).reduce((n, p) => n + (p.status === 'Received' ? +p.amount : p.status === 'Refunded' ? -p.amount : 0), 0);
  const head = ['', 'Leads', 'Qualified', 'Booked', 'Conversion', 'Booking value', 'Collected'];
  const by = key => Object.entries(leads.reduce((o, l) => { (o[key(l) || 'Not recorded'] ||= []).push(l); return o; }, {})).map(([k, ls]) => { const bs = [...new Set(ls.flatMap(booked))], won = ls.filter(l => booked(l).length).length;
    return [k, ls.length, ls.filter(l => !['New','Lost'].includes(l.status)).length, won, Math.round(won / ls.length * 100) + '%', money(bs.reduce((n, b) => n + +b.total, 0)), money(collected(bs))]; });
  const groups = [['Total', () => 'All'], ['Service', l => l.service || l.event_type], ['Source', l => l.utm_source || l.referrer], ['Medium', l => l.utm_medium], ['Campaign', l => l.utm_campaign], ['Landing page', l => l.landing_page]];
  const counts = {}; data.bookings.filter(b => ['Confirmed','In Progress','Completed'].includes(b.status)).forEach(b => counts[b.client_id] = (counts[b.client_id] || 0) + 1);
  const date = (v, set) => el('input', { type: 'date', value: v, onchange: e => { set(e.target.value); render(); } });
  return [el('p', {}, 'From ', date(from, v => from = v), ' to ', date(to, v => to = v)),
    el('p', { textContent: `Returning clients: ${Object.values(counts).filter(n => n > 1).length} · Referrals: ${data.referrals.length} (${data.referrals.filter(r => r.status === 'Booked').length} booked) · Visitor numbers: not collected here; ${cfg.ga ? 'see Google Analytics' : 'analytics is not configured'}.` }),
    ...groups.flatMap(([name, key]) => [el('h3', { textContent: name }), table(head, by(key))]),
    button('Download CSV', () => el('a', { download: 'marketing.csv', href: URL.createObjectURL(new Blob([groups.flatMap(([n, k]) => [[n, ...head.slice(1)], ...by(k)]).map(r => r.map(v => `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`).join()).join('\n')])) }).click())];
}
function website() {
  const inputs = SETTINGS.map(([k, text]) => [k, el('input', { value: cfg[k] || '' }), text]);
  const locations = el('textarea', { rows: 6, value: (cfg.locations || []).map(l => [l.name, l.intro, l.faq || ''].join(' | ')).join('\n') });
  const save = async () => {
    const next = Object.fromEntries(inputs.map(([k, n]) => [k, n.value.trim()]));
    next.locations = locations.value.split('\n').map(s => s.split('|').map(x => x.trim())).filter(x => x[0] && x[1]).map(([name, intro, faq]) => ({ name, intro, faq }));
    if (next.url && !/^https:\/\//.test(next.url)) return alert('Website address must start with https://');
    if (new Set(next.locations.map(l => l.intro)).size !== next.locations.length) return alert('Give every location its own introduction.');
    must(await db.from('site_settings').update({ data: next }).eq('id', true)); cfg = next; render();
  };
  const download = async () => {
    const { zipSync, strToU8 } = await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/+esm');
    const zip = zipSync(Object.fromEntries(Object.entries(build(cfg)).map(([k, v]) => [k, strToU8(v)])));
    el('a', { download: 'sk-pages.zip', href: URL.createObjectURL(new Blob([zip])) }).click();
  };
  const missing = SETTINGS.filter(([k]) => !cfg[k] && !['ga','cta'].includes(k)).map(x => x[1]);
  return [el('p', { textContent: `Profile completeness: ${missing.length ? 'missing ' + missing.join(', ') : 'all fields filled'}.` }),
    el('form', { onsubmit: e => e.preventDefault() }, ...inputs.map(([, n, text]) => el('label', {}, text, n)), el('label', {}, 'Locations you really serve, one per line: name | introduction | notes', locations)),
    button('Save', save), button('Download website pages', download),
    el('h3', { textContent: 'Google Business Profile checklist' }), el('ul', {}, ...['Claim or create the profile and verify it', 'Use the same name, phone and address or service area as on this site', 'Choose an accurate category and add your own photographs', 'Add hours and the website link', 'Copy the review link into the settings above', 'Submit sitemap.xml in Search Console'].map(t => el('li', { textContent: t })))];
}
function messages() {
  const client = el('select', {}, ...data.clients.filter(c => !c.archived).map(c => el('option', { value: c.id, textContent: c.name + (c.marketing_consent ? ' (promotions OK)' : '') })));
  const T = { 'Inquiry reply': 'thank you for your inquiry. When would be a good time to talk?', 'Quotation follow-up': 'I wanted to check whether you have questions about the quotation.', 'Booking confirmation': 'your booking with us is confirmed. We will share the plan before the day.', 'Review request': 'thank you for choosing us. If you have a moment, we would value your honest review.', 'Referral request': 'if someone you know needs a photographer, we would be glad to hear from them.', 'Seasonal promotion': 'we are taking bookings for upcoming celebrations. Would you like to hear more?', 'Returning client': 'it was a pleasure photographing for you. Is there an occasion coming up?' };
  const kind = el('select', {}, ...Object.keys(T).map(k => el('option', { textContent: k }))), text = el('textarea', { rows: 5 });
  const current = () => data.clients.find(c => c.id === client.value);
  const promo = () => ['Referral request','Seasonal promotion','Returning client'].includes(kind.value);
  const fill = () => { text.value = `Hello ${current()?.name || ''}, ${T[kind.value]}${kind.value === 'Review request' && cfg.review_link ? ' ' + cfg.review_link : ''}\nSK Photography`; };
  client.onchange = kind.onchange = fill; fill();
  return [client, kind, text, el('button', { textContent: 'Consent on/off', onclick: async () => { const c = current(); if (c && confirm(`${c.marketing_consent ? 'Withdraw' : 'Record'} promotional consent for ${c.name}?`)) { must(await db.from('clients').update({ marketing_consent: !c.marketing_consent }).eq('id', c.id)); await load(); render(); } } }),
    button('Open in WhatsApp', () => { const c = current(); if (!c) return; if (promo() && !c.marketing_consent) return alert('No promotional consent recorded for this client.');
      const d = (c.phone || '').replace(/\D/g, ''); window.open(`https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(text.value)}`, '_blank', 'noopener'); })];
}
const PAGES = { analytics: 'Analytics', website: 'SEO and local', messages: 'Messages', ...Object.fromEntries(Object.entries(SPEC).map(([k, v]) => [k, v[0]])) };
function render() {
  const page = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'analytics';
  $('nav').replaceChildren(...Object.entries(PAGES).map(([k, t]) => el('a', { href: '#' + k, textContent: t, ariaCurrent: k === page ? 'page' : null })), el('a', { href: 'ai.html', textContent: 'AI writer' }), el('a', { href: 'index.html', textContent: 'Website' }));
  let body;
  if (SPEC[page]) body = [button('Add new', () => edit(page)), table([...SPEC[page][2].map(words), ''], data[page].map(r => [...SPEC[page][2].map(c => c.endsWith('_id') ? label('clients', r[c]) : typeof r[c] === 'boolean' ? (r[c] ? 'Yes' : 'No') : r[c]), button('Edit', () => edit(page, r))]))];
  else body = { analytics, website, messages }[page]();
  $('main').replaceChildren(el('h1', { textContent: PAGES[page] }), ...body);
}
try {
  const { data: { session } } = await db.auth.getSession();
  if (!session || !(await db.rpc('is_owner')).data) $('main').textContent = 'Sign in as the owner on the website first, then reload.';
  else { await load(); render(); window.onhashchange = render; }
} catch (e) { $('main').textContent = 'Could not load. Run migration-07.sql first. ' + e.message; }
