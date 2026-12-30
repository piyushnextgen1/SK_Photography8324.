import { supabase as db } from './supabase.js';
import { STAGES } from './stages.js';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const button = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const table = (head, rows) => el('div', { className: 'scroll' }, el('table', {}, el('tr', {}, ...head.map(h => el('th', { textContent: h }))), ...rows.map(r => el('tr', {}, ...r.map(c => el('td', {}, c ?? ''))))));
const select = (options, value, onchange) => { const n = el('select', { onchange: () => onchange?.(n.value) }, ...options.map(o => el('option', { textContent: o }))); n.value = value; return n; };
const TASK = ['Not Started','In Progress','Waiting','Under Review','Completed','Cancelled'];
const SPEC = {
  members: ['Team', [['name','Name'],['email','Login email'],['phone','Phone'],['job_role','Professional role',['Lead Photographer','Photographer','Assistant Photographer','Cinematographer','Video Editor','Photo Editor','Drone Operator','Lighting Assistant','Production Assistant','Other']],['skills','Skills'],['experience','Experience','area'],['joined','Joined','date'],['access','Access',['member','manager']],['active','Active','check'],['notes','Internal notes','area']], ['name','job_role','access','phone','active']],
  assignments: ['Assignments', [['booking_id','Booking','bookings'],['member_id','Member','members'],['role','Responsibility'],['report_time','Reporting time','time'],['instructions','Instructions','area'],['status','Status',['Tentative','Confirmed','Cancelled']]], ['booking_id','member_id','role','report_time','status']],
  tasks: ['Tasks', [['title','Title'],['description','Description','area'],['member_id','Assigned to','members'],['booking_id','Booking','bookings'],['priority','Priority',['Normal','High','Urgent','Low']],['due','Due','date'],['status','Status',TASK],['notes','Internal notes','area']], ['title','member_id','booking_id','priority','due','status']],
  availability: ['Availability', [['member_id','Member','members'],['from_date','From','date'],['to_date','To','date'],['status','Status',['Unavailable','On Leave','Tentatively Reserved']]], ['member_id','from_date','to_date','status']],
  equipment: ['Equipment', [['name','Name'],['category','Category',['Camera','Lens','Lighting','Tripod','Gimbal','Microphone','Drone','Battery','Memory card','Accessory','Other']],['brand','Brand'],['model','Model'],['serial','Serial number'],['purchased','Purchased','date'],['warranty','Warranty'],['condition','Condition'],['status','Status',['Available','Under Maintenance','Damaged','Retired']],['location','Storage location'],['maintenance_notes','Maintenance history','area']], ['name','category','status','condition','location']],
  gear_use: ['Gear checklist', [['equipment_id','Equipment','equipment'],['booking_id','Booking','bookings'],['member_id','Held by','members'],['handed_out','Handed out','date'],['returned','Returned','date'],['return_note','Missing or damage note','area']], ['booking_id','equipment_id','member_id','handed_out','returned','return_note']]
};
let data = {}, owner = false, filter = '', day = today(), span = 'Week';
const REF = { booking_id: 'bookings', member_id: 'members', equipment_id: 'equipment' };
const find = (t, id) => data[t]?.find(x => x.id === id);
const label = (t, id) => find(t, id)?.name || find(t, id)?.title || '';
const booking = id => find('bookings', id) || {};
const overlap = (a, b) => a.event_date && a.event_date === b.event_date && (!a.start_time || !a.end_time || !b.start_time || !b.end_time || (a.start_time < b.end_time && b.start_time < a.end_time));
const must = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };
async function load() {
  const res = await Promise.all([...Object.keys(SPEC).map(t => db.from(t).select('*').limit(1000)), db.rpc('ops_bookings')]);
  [...Object.keys(SPEC), 'bookings'].forEach((t, i) => data[t] = must(res[i]));
}
const reload = async () => { await load(); render(); };

function warnings(t, v, id) {
  const out = [], b = booking(v.booking_id);
  if (t === 'assignments' && v.status !== 'Cancelled') {
    data.assignments.filter(a => a.id !== id && a.member_id === v.member_id && a.status !== 'Cancelled' && overlap(b, booking(a.booking_id))).forEach(a => out.push(`Also on ${label('bookings', a.booking_id)}`));
    data.availability.filter(a => a.member_id === v.member_id && b.event_date >= a.from_date && b.event_date <= a.to_date).forEach(a => out.push(a.status));
  }
  if (t === 'gear_use' && !v.returned) {
    data.gear_use.filter(g => g.id !== id && g.equipment_id === v.equipment_id && !g.returned && (g.handed_out || overlap(b, booking(g.booking_id)))).forEach(g => out.push(`Still allocated to ${label('bookings', g.booking_id) || 'a member'}`));
    const e = find('equipment', v.equipment_id); if (e && e.status !== 'Available') out.push(`Equipment is ${e.status}`);
  }
  return out;
}
function edit(t, row = {}) {
  const inputs = SPEC[t][1].map(([col, text, type = 'text']) => {
    let n;
    if (Array.isArray(type)) n = select(type, type[0]);
    else if (data[type]) n = el('select', {}, el('option', { value: '', textContent: '—' }), ...data[type].map(o => el('option', { value: o.id, textContent: o.name || o.title })));
    else n = el(type === 'area' ? 'textarea' : 'input', type === 'area' ? { rows: 3 } : { type: type === 'check' ? 'checkbox' : type });
    if (type === 'check') n.checked = row[col] ?? true; else if (row[col] != null) n.value = row[col];
    return [col, type, n, el('label', {}, text, n)];
  });
  const form = el('form', {}, ...inputs.map(i => i[3]), el('button', { textContent: 'Save' }));
  form.onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(inputs.map(([c, type, n]) => [c, type === 'check' ? n.checked : n.value || null]).filter(([, x]) => row.id || x !== null));
    const w = warnings(t, v, row.id);
    if (w.length && !confirm(`${w.join('\n')}\nSave anyway?`)) return;
    if (t === 'tasks') v.kind = row.kind || 'Task';
    must(await (row.id ? db.from(t).update(v).eq('id', row.id) : db.from(t).insert(v))); reload();
  };
  $('main').replaceChildren(button('Back', render), el('h2', { textContent: `${row.id ? 'Edit' : 'New'}: ${SPEC[t][0]}` }), form);
}
function callSheet(b) {
  const crew = data.assignments.filter(a => a.booking_id === b.id && a.status !== 'Cancelled').map(a => `${find('members', a.member_id)?.name}: ${a.role}, report ${a.report_time?.slice(0, 5) || 'TBC'}, ${find('members', a.member_id)?.phone || ''}${a.instructions ? ' (' + a.instructions + ')' : ''}`);
  const gear = data.gear_use.filter(g => g.booking_id === b.id && !g.returned).map(g => '☐ ' + label('equipment', g.equipment_id));
  const text = [`SK Photography call sheet`, b.title, `Date: ${b.event_date || 'TBC'}  ${b.start_time?.slice(0, 5) || ''}–${b.end_time?.slice(0, 5) || ''} IST`, `Venue: ${b.location || 'TBC'}`, '', 'Team', ...crew, '', 'Equipment', ...gear].join('\n');
  $('doc').replaceChildren(el('pre', { textContent: text, style: 'white-space:pre-wrap;font:14px/1.6 system-ui' }));
  $('main').replaceChildren(button('Back', render), el('article', { textContent: text }), button('Print or save PDF', () => window.print()), button('Share on WhatsApp', () => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')));
}
function views(page) {
  if (page === 'overview') {
    const d = data, t = today(), upcoming = d.assignments.filter(a => a.status !== 'Cancelled' && booking(a.booking_id).event_date >= t);
    const away = new Set(d.availability.filter(a => t >= a.from_date && t <= a.to_date).map(a => a.member_id)), busy = new Set(upcoming.filter(a => booking(a.booking_id).event_date === t).map(a => a.member_id));
    const active = d.members.filter(m => m.active), tasks = d.tasks.filter(x => x.member_id);
    const cards = [['Members', d.members.length], ['Active', active.length], ['Available today', active.filter(m => !away.has(m.id) && !busy.has(m.id)).length], ['Shooting today', busy.size], ['Upcoming assignments', upcoming.length],
      ['Ongoing projects', d.bookings.filter(b => ['Confirmed','In Progress'].includes(b.status)).length], ['Pending tasks', tasks.filter(x => !['Completed','Cancelled'].includes(x.status)).length], ['Overdue', tasks.filter(x => !x.done && x.due < t).length], ['Completed tasks', tasks.filter(x => x.status === 'Completed').length], ['Gear out', d.gear_use.filter(g => g.handed_out && !g.returned).length]];
    const msg = el('input', { placeholder: 'Announcement to all active members' });
    return [el('div', { className: 'cards' }, ...cards.map(([k, v]) => el('div', { textContent: k }, el('b', { textContent: v })))), msg, button('Post', async () => { if (msg.value.trim()) { must(await db.from('notifications').insert(active.map(m => ({ member_id: m.id, message: msg.value.trim() })))); alert('Posted in-app'); } })];
  }
  if (page === 'schedule') {
    const start = new Date(day + 'T00:00:00Z'); if (span === 'Week') start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7); if (span === 'Month') start.setUTCDate(1);
    const length = span === 'Day' ? 1 : span === 'Week' ? 7 : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
    const rows = Array.from({ length }, (_, i) => { const d = new Date(+start + i * 864e5).toISOString().slice(0, 10);
      return [d, data.bookings.filter(b => b.event_date === d && b.status !== 'Cancelled').map(b => `${b.start_time?.slice(0, 5) || ''} ${b.title}: ${data.assignments.filter(a => a.booking_id === b.id && a.status !== 'Cancelled').map(a => label('members', a.member_id)).join(', ') || 'unassigned'}`).join('; '),
        data.availability.filter(a => d >= a.from_date && d <= a.to_date).map(a => `${label('members', a.member_id)} (${a.status})`).join(', ')]; });
    return [el('input', { type: 'date', value: day, onchange: e => { day = e.target.value || day; render(); } }), select(['Day','Week','Month'], span, v => { span = v; render(); }), table(['Date','Shoots and team','Away'], rows)];
  }
  if (page === 'projects') return [table(['Booking','Date','Stage','Progress','Tasks done',''], data.bookings.filter(b => b.status !== 'Cancelled').map(b => { const ts = data.tasks.filter(t => t.booking_id === b.id && t.status !== 'Cancelled');
    return [b.title, b.event_date, select(STAGES, b.stage, async v => { must(await db.rpc('set_stage', { booking: b.id, new_stage: v })); reload(); }), el('progress', { max: STAGES.length, value: STAGES.indexOf(b.stage) + 1 }), `${ts.filter(t => t.status === 'Completed').length}/${ts.length}`, button('Call sheet', () => callSheet(b))]; }))];
  if (page === 'reports') {
    const rows = data.members.map(m => { const a = data.assignments.filter(x => x.member_id === m.id && x.status !== 'Cancelled'), t = data.tasks.filter(x => x.member_id === m.id);
      return [m.name, a.filter(x => booking(x.booking_id).status === 'Completed').length, a.filter(x => booking(x.booking_id).event_date >= today()).length, t.filter(x => x.status === 'Completed').length, t.filter(x => !x.done && x.due < today()).length]; });
    const gear = data.equipment.map(e => [e.name, data.gear_use.filter(g => g.equipment_id === e.id).length]);
    const head = ['Member','Completed shoots','Upcoming','Tasks done','Overdue'];
    return [table(head, rows), el('h3', { textContent: 'Equipment use (allocations)' }), table(['Item','Count'], gear), button('Download CSV', () => el('a', { download: 'team.csv', href: URL.createObjectURL(new Blob([[head, ...rows].map(r => r.map(v => `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`).join()).join('\n')])) }).click())];
  }
  const canEdit = owner || page !== 'members';
  const rows = data[page].filter(r => (page !== 'tasks' || r.member_id || r.booking_id) && (!filter || [...Object.values(r), ...Object.keys(r).filter(k => REF[k]).map(k => label(REF[k], r[k]))].join(' ').toLowerCase().includes(filter)));
  const controls = [canEdit ? button('Add new', () => edit(page)) : null, el('input', { placeholder: 'Search, then press Enter', value: filter, onchange: e => { filter = e.target.value.toLowerCase(); render(); } })];
  const list = table([...SPEC[page][2].map(c => SPEC[page][1].find(f => f[0] === c)[1]), ''], rows.map(r => [...SPEC[page][2].map(c => REF[c] ? label(REF[c], r[c]) : typeof r[c] === 'boolean' ? (r[c] ? 'Yes' : 'No') : r[c]), canEdit ? button('Edit', () => edit(page, r)) : null]));
  const board = page === 'tasks' ? el('div', { className: 'board' }, ...TASK.map(s => el('div', {}, el('h3', { textContent: s }), ...rows.filter(r => r.status === s).map(r => el('article', { textContent: `${r.title}\n${label('members', r.member_id)} · ${r.due}\n` }, select(TASK, s, async v => { must(await db.from('tasks').update({ status: v }).eq('id', r.id)); reload(); })))))) : null;
  return [...controls, board, list];
}
const PAGES = { overview: 'Overview', schedule: 'Schedule', projects: 'Projects', reports: 'Reports', ...Object.fromEntries(Object.entries(SPEC).map(([k, v]) => [k, v[0]])) };
function render() {
  const page = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'overview';
  $('nav').replaceChildren(...Object.entries(PAGES).map(([k, t]) => el('a', { href: '#' + k, textContent: t, ariaCurrent: k === page ? 'page' : null })));
  $('main').replaceChildren(el('h1', { textContent: PAGES[page] }), ...views(page).filter(Boolean));
}
const signOut = () => button('Sign out', async () => { await db.auth.signOut(); location.reload(); });
async function workspace() {
  const w = must(await db.rpc('my_work'));
  $('nav').replaceChildren();
  if (!w) return $('main').replaceChildren(el('p', { textContent: 'This account has no active team access.' }), signOut());
  $('main').replaceChildren(el('h1', { textContent: `Welcome, ${w.name}` }), signOut(), button('Refresh', workspace),
    el('h2', { textContent: 'My shoots' }), ...w.shoots.map(s => el('article', {}, el('h3', { textContent: `${s.date || 'Date TBC'} · ${s.title}` }),
      el('p', { textContent: [`Report: ${s.report?.slice(0, 5) || 'TBC'} · ${s.role} · ${s.stage}`, `Time: ${s.start?.slice(0, 5) || 'TBC'}–${s.end?.slice(0, 5) || ''} IST`, `Venue: ${s.location || 'TBC'}`, s.instructions, s.schedule, `Team: ${(s.crew || []).join('; ')}`, `Equipment: ${(s.gear || []).join(', ') || 'none listed'}`].filter(Boolean).join('\n') }),
      s.location ? el('a', { textContent: 'Open in Maps', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.location)}` }) : null)),
    el('h2', { textContent: 'My tasks' }), ...w.tasks.map(t => el('article', { textContent: `${t.title} · ${t.priority} · due ${t.due}\n${t.description || ''}\n` }, select(TASK.slice(0, 5), t.status, async v => { const { error } = await db.rpc('my_task', { task: t.id, new_status: v }); if (error) alert(error.message); workspace(); }))),
    el('h2', { textContent: 'Notifications' }), ...w.notes.slice(0, 30).map(n => el('article', { textContent: (n.read ? '' : '● ') + n.message + ' ' }, n.read ? null : button('Mark read', async () => { must(await db.rpc('my_read', { note: n.id })); workspace(); }))));
}
async function start() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) {
    const email = el('input', { type: 'email', required: true }), password = el('input', { type: 'password', required: true });
    const form = el('form', {}, el('label', {}, 'Email', email), el('label', {}, 'Password', password), el('button', { textContent: 'Sign in' }));
    form.onsubmit = async e => { e.preventDefault(); must(await db.auth.signInWithPassword({ email: email.value, password: password.value })); start(); };
    return $('main').replaceChildren(el('h1', { textContent: 'SK Photography team' }), form);
  }
  owner = !!(await db.rpc('is_owner')).data;
  if (!owner && !(await db.rpc('is_manager')).data) return workspace();
  await load(); render(); window.onhashchange = () => { filter = ''; render(); };
}
start().catch(e => $('main').textContent = e.message);
