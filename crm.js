import { supabase as db } from './supabase.js';
import { CATEGORIES } from './categories.js';
import { STAGES } from './stages.js';
const CURRENCY = 'INR', TZ = 'Asia/Kolkata';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const money = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: CURRENCY }).format(v || 0);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const button = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
const table = (head, rows) => el('div', { className: 'scroll' }, el('table', {}, el('tr', {}, ...head.map(h => el('th', { textContent: h }))), ...rows.map(r => el('tr', {}, ...r.map(c => el('td', {}, c ?? ''))))));
const csv = (name, rows) => { const safe = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
  el('a', { download: name, href: URL.createObjectURL(new Blob([rows.map(r => r.map(safe).join(',')).join('\n')], { type: 'text/csv' })) }).click(); };


const LEAD = ['New','Contacted','Meeting Scheduled','Quotation Sent','Negotiation','Converted','Lost'];
const SPEC = {
  inquiries: ['Leads', [['name','Name'],['email','Email'],['phone','Phone'],['event_type','Event type'],['event_date','Event date','date'],['location','Location'],['budget','Budget range'],['message','Message','area'],['status','Status',LEAD],['follow_up','Follow up on','date'],['notes','Internal notes','area']], ['name','event_type','event_date','status','follow_up']],
  clients: ['Clients', [['name','Name'],['email','Email'],['phone','Phone'],['address','Address'],['type','Customer type'],['notes','Internal notes','area'],['archived','Archived','check']], ['name','phone','email','archived']],
  bookings: ['Bookings & projects', [['client_id','Client','clients'],['inquiry_id','From lead','inquiries'],['title','Event title'],['category','Service',CATEGORIES],['package_id','Package','packages'],['event_date','Date','date'],['start_time','Start','time'],['end_time','End','time'],['location','Location'],['description','Description','area'],['team','Team (comma separated)'],['total','Agreed amount','number'],['status','Status',['Tentative','Confirmed','In Progress','Completed','Cancelled']],['stage','Project stage',STAGES],['gallery_id','Client gallery','galleries'],['schedule','Event schedule','area'],['checklist','Checklist','area'],['equipment','Equipment','area'],['deliverables','Deliverables','area'],['editing_status','Editing status'],['delivery_status','Delivery status'],['project_notes','Project and client notes','area']], ['title','client_id','event_date','status','stage','total','balance']],
  quotations: ['Quotations', [['client_id','Client','clients'],['title','Event title'],['event_date','Event date','date'],['location','Location'],['items','Items, one per line: description | quantity | unit price','items'],['discount','Discount','number'],['tax_percent','Tax %','number'],['valid_until','Valid until','date'],['terms','Terms','area'],['notes','Notes','area'],['status','Status',['Draft','Sent','Accepted','Rejected','Expired']]], ['number','title','client_id','total','status']],
  payments: ['Payments', [['booking_id','Booking','bookings'],['amount','Amount','number'],['paid_on','Payment or due date','date'],['method','Method',['UPI','Cash','Bank Transfer','Card','Other']],['status','Status',['Pending','Received','Failed','Refunded']],['reference','Reference'],['notes','Notes','area']], ['paid_on','booking_id','amount','method','status']],
  packages: ['Packages', [['name','Name'],['category','Category',CATEGORIES],['description','Description','area'],['includes','Included services','area'],['addons','Optional extras','area'],['duration','Duration'],['price','Price','number'],['active','Active','check']], ['name','category','price','active']],
  tasks: ['Follow-ups & events', [['title','Title'],['kind','Type',['Follow-up','Meeting','Quotation follow-up','Advance payment','Final payment','Event','Delivery']],['due','Date','date'],['at','Time','time'],['client_id','Client','clients'],['done','Done','check'],['notes','Notes','area']], ['due','title','kind','done']],
  comms: ['Communication', [['client_id','Client','clients'],['kind','Type',['Phone call','Meeting','WhatsApp','Email','Decision','Note']],['happened_on','Date','date'],['summary','Summary','area']], ['happened_on','client_id','kind','summary']]
};
const data = {};
const label = (t, id) => { const r = data[t]?.find(x => x.id === id); return r ? r.name || r.title : ''; };
const show = (col, v) => col.endsWith('_id') ? label(col === 'client_id' ? 'clients' : 'bookings', v) : ['total','amount','price'].includes(col) ? money(v) : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v;
const paid = b => data.payments.filter(p => p.booking_id === b.id).reduce((n, p) => n + (p.status === 'Received' ? +p.amount : p.status === 'Refunded' ? -p.amount : 0), 0);
const committed = b => ['Confirmed','In Progress','Completed'].includes(b.status);

async function load() {
  const names = [...Object.keys(SPEC), 'galleries'];
  const res = await Promise.all(names.map(t => db.from(t).select('*').limit(1000)));
  const bad = res.find(r => r.error);
  if (bad) throw new Error(bad.error.message);
  names.forEach((t, i) => data[t] = res[i].data);
}
async function act(query) { const { error } = await query; if (error) return alert(error.message); await load(); render(); }

function form(t, row = {}) {
  const inputs = SPEC[t][1].map(([col, text, type = 'text']) => {
    let n;
    if (Array.isArray(type)) n = el('select', {}, ...type.map(o => el('option', { textContent: o })));
    else if (data[type]) n = el('select', {}, el('option', { value: '', textContent: '—' }), ...data[type].map(o => el('option', { value: o.id, textContent: o.name || o.title })));
    else if (type === 'area' || type === 'items') n = el('textarea', { rows: 3 });
    else n = el('input', { type: type === 'check' ? 'checkbox' : type, step: type === 'number' ? '0.01' : '' });
    const v = row[col];
    if (type === 'check') n.checked = v ?? col === 'active';
    else if (type === 'items') n.value = (v || []).map(i => `${i.description} | ${i.qty} | ${i.price}`).join('\n');
    else if (v != null) n.value = v;
    return [col, type, n, el('label', {}, text, n)];
  });
  const f = el('form', {}, ...inputs.map(i => i[3]), el('button', { textContent: 'Save' }));
  const pkg = inputs.find(i => i[0] === 'package_id'), total = inputs.find(i => i[0] === 'total');
  
  if (pkg) pkg[2].onchange = () => { const p = data.packages.find(x => x.id === pkg[2].value); if (p?.price != null) total[2].value = p.price; };
  f.onsubmit = e => {
    e.preventDefault();
    const v = {};
    for (const [col, type, n] of inputs) {
      if (type === 'check') v[col] = n.checked;
      else if (type === 'items') v[col] = n.value.split('\n').filter(s => s.trim()).map(s => { const [description, qty, price] = s.split('|').map(x => x.trim()); return { description, qty: Number(qty), price: price ? Number(price) : null }; });
      else if (n.value !== '') v[col] = n.value;
      else if (row.id) v[col] = null;
    }
    if (t === 'bookings' && committed(v)) {
      const team = s => (s || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
      const mine = team(v.team), mins = s => s?.slice(0, 5);
      const clash = data.bookings.filter(b => b.id !== row.id && committed(b) && b.status !== 'Completed' && b.event_date === v.event_date
        && (!v.start_time || !v.end_time || !b.start_time || !b.end_time || (mins(v.start_time) < mins(b.end_time) && mins(b.start_time) < mins(v.end_time)))
        && (!mine.length || !team(b.team).length || team(b.team).some(m => mine.includes(m))));
      if (v.event_date && clash.length && !confirm(`Possible clash with: ${clash.map(b => b.title).join(', ')}. Save anyway?`)) return;
    }
    act(row.id ? db.from(t).update(v).eq('id', row.id) : db.from(t).insert(v));
  };
  return f;
}
function print(title, lines, rows) {
  $('doc').replaceChildren(el('h1', { textContent: 'SK Photography' }), el('h2', { textContent: title }), ...lines.filter(Boolean).map(l => el('p', { textContent: l })), rows || '');
  window.print();
}
const quoteDoc = q => print(`Quotation SKQ-${q.number}`, [`For: ${label('clients', q.client_id)}`, `Event: ${q.title} ${q.event_date || ''} ${q.location || ''}`], el('div', {},
  table(['Item','Qty','Unit price','Amount'], q.items.map(i => [i.description, i.qty, money(i.price), money(i.qty * i.price)])),
  ...[`Discount: ${money(q.discount)}`, `Tax: ${q.tax_percent}%`, `Total: ${money(q.total)}`, `Valid until: ${q.valid_until || '—'}`, q.terms, q.notes].filter(Boolean).map(x => el('p', { textContent: x }))));
const phone = p => { const d = (p || '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d; };
function actions(t, r) {
  const out = [button('Edit', () => open(t, r))];
  if (t === 'inquiries') out.push(button('Convert to client', () => act(db.rpc('convert_lead', { lead: r.id }))));
  if (t === 'clients') out.push(button('Profile', () => profile(r)));
  if (t === 'quotations') {
    const text = `Hello, your SK Photography quotation SKQ-${r.number} for ${r.title} is ${money(r.total)}.`, c = data.clients.find(x => x.id === r.client_id);
    out.push(button('PDF', () => quoteDoc(r)), button('WhatsApp', () => window.open(`https://wa.me/${phone(c?.phone)}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')),
      button('Email', () => location.href = `mailto:${c?.email || ''}?subject=Quotation SKQ-${r.number}&body=${encodeURIComponent(text)}`), button('Create booking', () => act(db.rpc('book_quote', { q: r.id }))));
  }
  if (t === 'payments' && r.status === 'Received') out.push(button('Receipt', () => print('Payment receipt', [`Receipt ${r.id.slice(0, 8).toUpperCase()}`, `Received from: ${label('clients', data.bookings.find(b => b.id === r.booking_id)?.client_id)}`, `For: ${label('bookings', r.booking_id)}`, `Amount: ${money(r.amount)}`, `Date: ${r.paid_on}`, `Method: ${r.method} ${r.reference || ''}`])));
  return el('div', {}, ...out);
}
const open = (t, row) => $('main').replaceChildren(button('Back', render), el('h2', { textContent: `${row?.id ? 'Edit' : 'New'}: ${SPEC[t][0]}` }), form(t, row));
const list = (t, rows) => table([...SPEC[t][2].map(c => SPEC[t][1].find(f => f[0] === c)?.[1] || (c === 'balance' ? 'Outstanding' : c)), ''], rows.map(r => [...SPEC[t][2].map(c => c === 'balance' ? money(committed(r) ? r.total - paid(r) : 0) : show(c, r[c])), actions(t, r)]));
function profile(c) {
  const mine = data.bookings.filter(b => b.client_id === c.id);
  $('main').replaceChildren(button('Back', render), el('h2', { textContent: c.name }), el('p', { textContent: [c.phone, c.email, c.address, c.notes].filter(Boolean).join(' · ') }),
    button('Open WhatsApp', () => window.open(`https://wa.me/${phone(c.phone)}`, '_blank', 'noopener')), button('Record communication', () => open('comms', { client_id: c.id })),
    ...[['inquiries', data.inquiries.filter(x => x.client_id === c.id)], ['bookings', mine], ['quotations', data.quotations.filter(x => x.client_id === c.id)], ['payments', data.payments.filter(p => mine.some(b => b.id === p.booking_id))], ['comms', data.comms.filter(x => x.client_id === c.id)]].flatMap(([t, rows]) => [el('h3', { textContent: SPEC[t][0] }), list(t, rows)]),
    el('h3', { textContent: 'Private galleries' }), ...mine.filter(b => b.gallery_id).map(b => el('p', {}, el('a', { href: `client.html?g=${b.gallery_id}`, textContent: label('galleries', b.gallery_id) }))));
}
let from = today().slice(0, 4) + '-01-01', to = today().slice(0, 4) + '-12-31', month = today().slice(0, 7);
function dashboard() {
  const within = d => d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
  const books = data.bookings.filter(b => within(b.event_date)), live = books.filter(committed), pays = data.payments.filter(p => within(p.paid_on));
  const sum = s => pays.filter(p => p.status === s).reduce((n, p) => n + +p.amount, 0), leads = data.inquiries.filter(l => within(l.created_at));
  const won = leads.filter(l => l.status === 'Converted').length, due = b => Math.max(0, b.total - paid(b));
  const counts = {}; data.bookings.filter(committed).forEach(b => counts[b.client_id] = (counts[b.client_id] || 0) + 1);
  const cards = [['Inquiries', leads.length], ['New leads', leads.filter(l => l.status === 'New').length], ['Active clients', data.clients.filter(c => !c.archived).length], ['Returning clients', Object.values(counts).filter(n => n > 1).length],
    ['Confirmed bookings', live.length], ['Upcoming events', data.bookings.filter(b => committed(b) && b.event_date >= today() && b.status !== 'Completed').length], ['Completed', books.filter(b => b.status === 'Completed').length], ['Cancelled', books.filter(b => b.status === 'Cancelled').length],
    ['Booking value', money(live.reduce((n, b) => n + +b.total, 0))], ['Collected (net)', money(sum('Received') - sum('Refunded'))], ['Refunds', money(sum('Refunded'))], ['Pending payments', money(sum('Pending'))], ['Outstanding (all dates)', money(data.bookings.filter(committed).reduce((n, b) => n + due(b), 0))], ['Lead conversion', leads.length ? Math.round(won / leads.length * 100) + '%' : '—']];
  const chart = (title, pairs, fmt = String) => { const max = Math.max(1, ...pairs.map(p => p[1])); return el('section', {}, el('h3', { textContent: title }), table(['', '', ''], pairs.map(([k, v]) => [k, fmt(v), el('div', { className: 'bar', style: `width:${Math.max(0, v) / max * 200}px` })]))); };
  const group = (rows, key, val = () => 1) => Object.entries(rows.reduce((o, r) => (o[key(r)] = (o[key(r)] || 0) + val(r), o), {})).sort();
  const date = (v, set) => el('input', { type: 'date', value: v, onchange: e => { set(e.target.value); render(); } });
  return [el('p', {}, 'From ', date(from, v => from = v), ' to ', date(to, v => to = v)), el('div', { className: 'cards' }, ...cards.map(([k, v]) => el('div', { textContent: k }, el('b', { textContent: v })))),
    chart('Monthly bookings', group(live, b => b.event_date.slice(0, 7))), chart('Monthly revenue collected', group(pays.filter(p => ['Received','Refunded'].includes(p.status)), p => p.paid_on.slice(0, 7), p => p.status === 'Refunded' ? -p.amount : +p.amount), money),
    chart('Bookings by service', group(live, b => b.category || 'Not set')), chart('Booking value by service', group(live, b => b.category || 'Not set', b => +b.total), money),
    button('Download bookings CSV', () => csv('bookings.csv', [['Title','Client','Date','Service','Status','Value','Received','Outstanding'], ...books.map(b => [b.title, label('clients', b.client_id), b.event_date, b.category, b.status, b.total, paid(b), committed(b) ? due(b) : 0])])),
    button('Download payments CSV', () => csv('payments.csv', [['Date','Booking','Amount','Method','Status','Reference'], ...pays.map(p => [p.paid_on, label('bookings', p.booking_id), p.amount, p.method, p.status, p.reference])]))];
}
function calendar() {
  const events = [...data.bookings.filter(b => b.status !== 'Cancelled' && b.event_date).map(b => [b.event_date, b.title, b.status, 'bookings', b]),
    ...data.tasks.filter(x => !x.done).map(x => [x.due, `${x.kind}: ${x.title}`, 'task', 'tasks', x]),
    ...data.inquiries.filter(l => l.follow_up && !['Converted','Lost'].includes(l.status)).map(l => [l.follow_up, `Follow up: ${l.name}`, 'task', 'inquiries', l]),
    ...data.payments.filter(p => p.status === 'Pending').map(p => [p.paid_on, `Payment due: ${money(p.amount)}`, 'task', 'payments', p])].sort((a, b) => a[0].localeCompare(b[0]));
  const [y, m] = month.split('-').map(Number), blank = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`;
    return el('div', { textContent: i + 1 }, ...events.filter(e => e[0] === d).map(e => el('span', { className: e[2], textContent: e[1], onclick: () => open(e[3], e[4]) }))); });
  const rows = f => table(['Date','What',''], events.filter(f).slice(0, 20).map(e => [e[0], e[1], button('Open / reschedule', () => open(e[3], e[4]))]));
  return [el('input', { type: 'month', value: month, onchange: e => { month = e.target.value || month; render(); } }), button('New event or reminder', () => open('tasks', {})),
    el('div', { className: 'cal' }, ...['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => el('b', { textContent: d })), ...Array.from({ length: blank }, () => el('span')), ...days),
    el('h3', { textContent: 'Overdue' }), rows(e => e[2] === 'task' && e[0] < today()), el('h3', { textContent: 'Upcoming' }), rows(e => e[0] >= today())];
}
function render() {
  const page = location.hash.slice(1) || 'dashboard';
  $('nav').replaceChildren(...[['dashboard','Dashboard'], ['calendar','Calendar'], ...Object.entries(SPEC).map(([k, v]) => [k, v[0]])].map(([k, t]) => el('a', { href: '#' + k, textContent: t, ariaCurrent: k === page ? 'page' : null })), el('a', { href: 'index.html', textContent: 'Website' }));
  let body;
  if (page === 'dashboard') body = dashboard();
  else if (page === 'calendar') body = calendar();
  else if (SPEC[page]) {
    const holder = el('div'), find = q => holder.replaceChildren(list(page, data[page].filter(r => Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase()) || label('clients', r.client_id).toLowerCase().includes(q.toLowerCase()))));
    find('');
    body = [page === 'inquiries' ? null : button('Add new', () => open(page, {})), el('input', { type: 'search', placeholder: 'Search or filter by name, status…', oninput: e => find(e.target.value) }), holder];
  } else body = dashboard();
  $('main').replaceChildren(el('h1', { textContent: SPEC[page]?.[0] || (page === 'calendar' ? 'Calendar' : 'Dashboard') }), ...body.filter(Boolean));
}
(async () => {
  const { data: { session } } = await db.auth.getSession();
  const { data: owner } = session ? await db.rpc('is_owner') : {};
  if (!owner) return $('main').replaceChildren(el('p', {}, 'Please sign in as the owner on the ', el('a', { href: 'index.html', textContent: 'website' }), ', then return here.'));
  try { await load(); render(); window.addEventListener('hashchange', render); } catch (e) { $('main').textContent = e.message; }
})();
