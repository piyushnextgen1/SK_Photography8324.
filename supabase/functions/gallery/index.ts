import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const bucket = () => db.storage.from('client-galleries');
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const sign = async (path: string, download?: string) => {
  const { data, error } = await bucket().createSignedUrl(path, 3600, download ? { download } : undefined);
  if (error) throw error;
  return data.signedUrl;
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const b = await req.json();
    if (b.action === 'login') {
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown';
      const { data, error } = await db.rpc('gallery_login', { g: b.gallery, pw: String(b.password), client_ip: ip });
      if (error) throw error;
      if (data === 'locked') return reply({ error: 'Too many attempts. Please wait 15 minutes.' }, 429);
      return data ? reply({ token: data }) : reply({ error: 'That password did not work, or the gallery is unavailable.' }, 401);
    }
    const key = await hash(String(b.token));
    const { data: session } = await db.from('gallery_sessions').select('*, galleries(*)').eq('token_hash', key).eq('gallery_id', b.gallery).maybeSingle();
    const g = session?.galleries, now = new Date();
   
    if (!g || new Date(session.expires_at) < now || g.status !== 'published' || (g.expires_at && new Date(g.expires_at) < now))
      return reply({ error: 'Please enter the password again.' }, 401);
    const photos = () => db.from('gallery_photos').select('*', { count: 'exact' }).eq('gallery_id', g.id).order('position').order('id');

    if (b.action === 'view') {
      const from = Math.max(0, Number(b.from) || 0);
      let q = photos(); if (b.favourites) q = q.eq('favourite', true);
      const [page, total, favs, cover] = await Promise.all([q.range(from, from + 47), photos().limit(1),
        photos().eq('favourite', true).limit(1), photos().order('is_cover', { ascending: false }).limit(1)]);
      if (page.error) throw page.error;
      const first = cover.data?.[0];
      return reply({
        gallery: { title: g.title, client: g.client_name, type: g.event_type, date: g.event_date, description: g.description, download: g.allow_download, all: g.allow_download && g.allow_all, limit: g.selection_limit },
        total: total.count ?? 0, favourites: favs.count ?? 0, matching: page.count ?? 0,
        cover: first ? await sign(first.web_path) : null,
        photos: await Promise.all(page.data!.map(async p => ({ id: p.id, name: p.name, favourite: p.favourite, thumb: await sign(p.thumb_path), web: await sign(p.web_path) })))
      });
    }
    if (b.action === 'favourite') {
      const { data, error } = await db.rpc('toggle_favourite', { g: g.id, p: b.photo });
      return error ? reply({ error: error.message }, 400) : reply({ favourite: data });
    }
    if (b.action === 'download') {
      if (!g.allow_download || (b.scope === 'all' && !g.allow_all)) return reply({ error: 'Downloads are not enabled.' }, 403);
      if (session.downloads >= 60) return reply({ error: 'Download limit reached. Sign in again later.' }, 429);
      let q = photos();
      if (b.scope === 'one') q = q.eq('id', b.photo);
      else if (b.scope === 'favourites') q = q.eq('favourite', true);
      else if (b.scope !== 'all') return reply({ error: 'Unknown request' }, 400);
      const from = Math.max(0, Number(b.from) || 0);
      const { data, count, error } = await q.range(from, from + 49);
      if (error) throw error;
      await db.from('gallery_sessions').update({ downloads: session.downloads + 1 }).eq('token_hash', key);
      await db.from('galleries').update({ download_count: g.download_count + data.length }).eq('id', g.id);
      const original = b.size === 'original';
      return reply({ total: count, files: await Promise.all(data.map(async (p, i) => {
        const path = original ? p.orig_path : p.web_path;
        const name = `${from + i + 1}-${p.name.replace(/\.\w+$/, '')}.${path.split('.').pop()}`;
        return { name, url: await sign(path, name) };
      })) });
    }
    return reply({ error: 'Unknown request' }, 400);
  } catch (e) {
    console.error(e);
    return reply({ error: 'Something went wrong. Please try again.' }, 500);
  }
});
