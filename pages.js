const S = (name, intro, points, q, a) => ({ name: name + ' Photography', slug: name.toLowerCase().replaceAll(' ', '-') + '-photography', intro, points, q, a });
export const SERVICES = [
 S('Wedding', 'A wedding moves quickly, from quiet preparation to the noise of the celebration. We cover the rituals, the portraits and the unplanned moments in between.', ['Rituals and ceremony coverage', 'Couple and family portraits', 'Candid moments with guests'], 'What should we share before the wedding?', 'The schedule, venues and a list of family photographs that matter to you.'),
 S('Pre-Wedding', 'An unhurried session for the two of you before the wedding, planned around places and activities that feel like your own.', ['Location and outfit planning', 'Guided but natural posing', 'Time for close and wide frames'], 'We are not used to cameras. Is that a problem?', 'No. The session can start with simple walking and conversation while you settle in.'),
 S('Event', 'Coverage for gatherings, launches and functions, with attention to the programme, the people and the setting.', ['Key moments on the programme', 'Guests and group photographs', 'Venue and detail shots'], 'What helps you cover an event well?', 'A running order and the name of a contact person on the day.'),
 S('Birthday', 'Cake, candles, games and the faces around them: a record of the celebration as it happens.', ['Decor and cake details', 'Family groups', 'Candid play and reactions'], 'When should photography start?', 'Ideally before guests arrive, while the decorations are still untouched.'),
 S('Portrait', 'Portraits made with care over light, background and expression, for individuals who want to look like themselves.', ['Personal or professional portraits', 'Indoor or outdoor settings', 'Direction on posture and expression'], 'What should I wear?', 'Simple, well-fitting clothes you are comfortable in usually work best.'),
 S('Cinematic', 'Moving pictures shaped around light, rhythm and sound, so the feeling of a day can be watched again.', ['Planned shot list', 'Highlight-style editing', 'Attention to natural sound and music'], 'What should we discuss first?', 'The length you have in mind, where the film will be shown and the mood you want.'),
 S('Nature', 'Landscapes, skies and small details, photographed with patience for the right light.', ['Landscape and sky studies', 'Details of plants and water', 'Prints or digital use by arrangement'], 'Can I ask for a particular scene?', 'Yes. Describe the place and the use, and we will say what is practical.'),
 S('Wildlife', 'Animals and birds photographed from a respectful distance, without disturbing them for a picture.', ['Behaviour in natural surroundings', 'No baiting or disturbance', 'Planning around permitted areas'], 'Can a particular animal be guaranteed?', 'No. Wild animals cannot be promised.'),
 S('Family', 'Photographs of a family as it is now, at home or somewhere that matters to you.', ['Whole-family and smaller groups', 'Children at their own pace', 'Home or outdoor sessions'], 'What if a child will not pose?', 'That is expected. Play and movement often make the better photographs.')];
export const slugify = s => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const json = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

function page(cfg, path, title, desc, body, extra = []) {
  const up = '../'.repeat(path.split('/').filter(Boolean).length), base = (cfg.url || '').replace(/\/$/, '');
  const business = { '@type': 'ProfessionalService', name: 'SK Photography', ...(base && { url: base }), ...(cfg.phone && { telephone: cfg.phone }), ...(cfg.address && { address: cfg.address }), ...(cfg.areas && { areaServed: cfg.areas.split(',').map(a => a.trim()) }) };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
${base ? `<link rel="canonical" href="${esc(base + '/' + path)}"><meta property="og:url" content="${esc(base + '/' + path)}">` : ''}<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
${json({ '@context': 'https://schema.org', '@graph': [business, ...extra] })}<link rel="preconnect" href="https://fonts.gstatic.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Playfair+Display:wght@500&display=swap"><link rel="stylesheet" href="${up}landing.css"></head><body data-root="${up}">
<nav><a href="${up}index.html">SK Photography</a> / <span>${esc(title.split(' |')[0])}</span></nav><main>${body(up)}</main><script type="module" src="${up}landing.js"></script></body></html>`;
}
export function build(cfg = {}) {
  const files = {}, locations = (cfg.locations || []).filter(l => l.name && l.intro);
  const cta = (up, service) => `<p class="cta"><a href="${up}index.html?service=${encodeURIComponent(service)}#book">${esc(cfg.cta || 'Send an inquiry')}</a>${cfg.whatsapp ? `<a href="https://wa.me/${esc(cfg.whatsapp.replace(/\D/g, ''))}?text=${encodeURIComponent('Hello SK Photography, I am interested in ' + service)}">WhatsApp</a>` : ''}</p>`;
  for (const s of SERVICES) {
    const path = `services/${s.slug}/`;
    files[path + 'index.html'] = page(cfg, path, `${s.name} | SK Photography`, s.intro.slice(0, 155), up => `<header class="hero"><h1>${s.name}</h1><p>${esc(s.intro)}</p>${cta(up, s.name)}</header><section><h2>Our ${s.name.replace(' Photography', '').toLowerCase()} work</h2><div class="shots" data-category="${s.name}"><p>Albums for this service will appear here.</p></div></section>
<h2>What we cover</h2><ul class="points">${s.points.map(p => `<li>${p}</li>`).join('')}</ul><h2>How it works</h2><ol><li>Send your date, place and ideas.</li><li>Agree the scope and quotation.</li><li>We photograph.</li><li>You receive the edited work as agreed.</li></ol>
<h2>Questions</h2><h3>${s.q}</h3><p>${s.a}</p><h3>What does it cost?</h3><p>It depends on the scope. Send an inquiry for a quotation.</p>${cta(up, s.name)}<h2>Other services</h2><p>${SERVICES.filter(o => o !== s).map(o => `<a href="${up}services/${o.slug}/index.html">${o.name}</a>`).join(' · ')}</p>`,
      [{ '@type': 'Service', name: s.name, description: s.intro }, { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: s.name }] }]);
  }
  for (const l of locations) {
    const path = `locations/${slugify(l.name)}/`;
    files[path + 'index.html'] = page(cfg, path, `Photography in ${l.name} | SK Photography`, l.intro.slice(0, 155), up => `<h1>Photography in ${esc(l.name)}</h1><p>${esc(l.intro)}</p>${cta(up, 'photography in ' + l.name)}<div class="shots" data-category=""></div><h2>Services</h2><ul>${SERVICES.map(s => `<li><a href="${up}services/${s.slug}/index.html">${s.name}</a></li>`).join('')}</ul>${l.faq ? `<h2>Good to know</h2><p>${esc(l.faq)}</p>` : ''}<p>${esc([cfg.phone, cfg.email, cfg.hours].filter(Boolean).join(' · '))}</p>`);
  }
  if (cfg.url) {
    const base = cfg.url.replace(/\/$/, '');
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...Object.keys(files).map(f => f.replace('index.html', ''))].map(p => `<url><loc>${esc(base + '/' + p)}</loc></url>`).join('')}</urlset>`;
  }
  files['robots.txt'] = `User-agent: *\nAllow: /\n${cfg.url ? `Sitemap: ${cfg.url.replace(/\/$/, '')}/sitemap.xml\n` : ''}`;
  return files;
}
