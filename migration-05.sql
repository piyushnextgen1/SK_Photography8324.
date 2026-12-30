begin;
create extension if not exists vector with schema extensions;
create table public.ai_settings(id boolean primary key default true check(id), enabled boolean not null default false, daily_limit int not null default 100 check(daily_limit between 0 and 2000));
insert into public.ai_settings default values;

create table public.ai_photo(photo_id uuid primary key references public.photos on delete cascade,
 status text not null default 'pending' check(status in('pending','done','failed')), error text, category text, tags text[] not null default '{}', description text,
 captions jsonb not null default '[]', embedding extensions.vector, embed_model text, sha256 text, dhash text, approved boolean not null default false, updated_at timestamptz not null default now());
create table public.ai_usage(id bigint generated always as identity primary key, at timestamptz not null default now(), action text not null, model text, tokens int);
do $$ declare t text; begin
 foreach t in array array['ai_settings','ai_photo','ai_usage'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant %s on public.%I to authenticated', case t when 'ai_usage' then 'select,insert' when 'ai_settings' then 'select,update' else 'select,insert,update,delete' end, t);
  execute format('create policy owner_all on public.%I for all to authenticated using(public.is_owner()) with check(public.is_owner())', t);
 end loop;
end $$;
create function public.match_photos(q text, model text) returns table(photo_id uuid, score float) language sql stable set search_path=public,extensions as
$$ select photo_id, 1-(embedding <=> q::vector) from ai_photo where embed_model=model and embedding is not null order by embedding <=> q::vector limit 24 $$;
revoke all on function public.match_photos(text,text) from public, anon;
grant execute on function public.match_photos(text,text) to authenticated;
commit;
