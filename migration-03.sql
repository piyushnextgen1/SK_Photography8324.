begin;
create extension if not exists pgcrypto with schema extensions;
create table public.galleries(
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(title) between 2 and 120),
 client_name text not null check(char_length(client_name) between 1 and 80),
 event_type text check(char_length(event_type)<=60), event_date date,
 description text check(char_length(description)<=600),
 status text not null default 'draft' check(status in('draft','published','revoked')),
 password_hash text, expires_at timestamptz,
 allow_download boolean not null default false, allow_all boolean not null default false,
 selection_limit int check(selection_limit>0),
 created_at timestamptz not null default now(), published_at timestamptz, last_accessed_at timestamptz,
 download_count int not null default 0,
 check(status<>'published' or password_hash is not null));
create table public.gallery_photos(
 id uuid primary key default gen_random_uuid(),
 gallery_id uuid not null references public.galleries on delete cascade,
 name text not null, orig_path text not null, web_path text not null, thumb_path text not null,
 is_cover boolean not null default false, favourite boolean not null default false,
 position int not null default 0);
create index on public.gallery_photos(gallery_id, position, id);
create table public.gallery_sessions(token_hash text primary key,
 gallery_id uuid not null references public.galleries on delete cascade,
 expires_at timestamptz not null, downloads int not null default 0);
create table public.gallery_attempts(gallery_id uuid references public.galleries on delete cascade, ip text, at timestamptz default now());
create index on public.gallery_attempts(gallery_id, at);

do $$ declare t text; begin
 foreach t in array array['galleries','gallery_photos','gallery_sessions','gallery_attempts'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon', t);
  execute format('grant all on public.%I to authenticated, service_role', t);
 end loop;
end $$;
create policy owner_all on public.galleries for all to authenticated using(public.is_owner()) with check(public.is_owner());
create policy owner_all on public.gallery_photos for all to authenticated using(public.is_owner()) with check(public.is_owner());

create function public.set_gallery_password(g uuid, pw text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.is_owner(),false) then raise exception 'Not allowed'; end if;
 if pw is null or length(pw)<8 or octet_length(pw)>72 then raise exception 'Use 8 to 72 characters'; end if;
 update public.galleries set password_hash=extensions.crypt(pw, extensions.gen_salt('bf',10)) where id=g;
 delete from public.gallery_sessions where gallery_id=g;
end $$;

create function public.gallery_login(g uuid, pw text, client_ip text) returns text language plpgsql security definer set search_path='' as $$
declare h text; token text;
begin
 perform pg_advisory_xact_lock(hashtext(g::text));
 select password_hash into h from public.galleries where id=g and status='published' and (expires_at is null or expires_at>now());
 if h is null then return null; end if;
 if (select count(*) from public.gallery_attempts where gallery_id=g and ip=client_ip and at>now()-interval '15 minutes')>=5
 or (select count(*) from public.gallery_attempts where gallery_id=g and at>now()-interval '15 minutes')>=30 then return 'locked'; end if;
 if extensions.crypt(pw,h)<>h then insert into public.gallery_attempts(gallery_id,ip) values(g,client_ip); return null; end if;
 token=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.gallery_sessions(token_hash,gallery_id,expires_at) values(encode(extensions.digest(token,'sha256'),'hex'),g,now()+interval '12 hours');
 update public.galleries set last_accessed_at=now() where id=g;
 return token;
end $$;
create function public.toggle_favourite(g uuid, p uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare lim int; fav boolean;
begin
 select selection_limit into lim from public.galleries where id=g for update;
 select favourite into fav from public.gallery_photos where id=p and gallery_id=g;
 if fav is null then raise exception 'Photograph not found'; end if;
 if not fav and lim is not null and (select count(*) from public.gallery_photos where gallery_id=g and favourite)>=lim
  then raise exception 'You can select up to % photographs', lim; end if;
 update public.gallery_photos set favourite=not fav where id=p;
 return not fav;
end $$;
revoke all on function public.set_gallery_password(uuid,text), public.gallery_login(uuid,text,text), public.toggle_favourite(uuid,uuid) from public, anon, authenticated;
grant execute on function public.set_gallery_password(uuid,text) to authenticated;
grant execute on function public.gallery_login(uuid,text,text), public.toggle_favourite(uuid,uuid) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('client-galleries','client-galleries',false,26214400,array['image/jpeg','image/png','image/webp']);
create policy client_files_owner on storage.objects for all to authenticated
 using(bucket_id='client-galleries' and public.is_owner()) with check(bucket_id='client-galleries' and public.is_owner());
commit;
