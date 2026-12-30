begin;
create table if not exists public.owners(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.owners enable row level security;
insert into public.owners select id from auth.users where email='YOUR_OWNER_EMAIL' on conflict do nothing;
do $$ begin if not exists(select 1 from public.owners) then raise exception 'Owner email not found; nothing changed'; end if; end $$;
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.owners where user_id=auth.uid()) $$;

do $$ declare t text; c text; begin
 foreach t in array array['public.albums','public.photos','storage.objects'] loop
  foreach c in array array['insert','update','delete'] loop
   execute format('create policy "owner only %s" on %s as restrictive for %s to authenticated %s', c, t, c,
     case c when 'insert' then 'with check (public.is_owner())' else 'using (public.is_owner())' end);
  end loop;
 end loop;
end $$;
drop policy if exists "Public can view photography images" on storage.objects;
create policy "Owner can list images" on storage.objects for select to authenticated
 using (bucket_id='photography' and public.is_owner());
update storage.buckets set file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='photography';

create table public.inquiries(
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 2 and 80),
 email text not null check(char_length(email)<=120 and email like '%_@_%'),
 phone text not null check(char_length(phone) between 7 and 20),
 event_type text not null check(char_length(event_type)<=60),
 event_date date, location text check(char_length(location)<=120),
 requirements text check(char_length(requirements)<=1000),
 message text check(char_length(message)<=1000),
 status text not null default 'New' check(status in('New','Contacted','Confirmed','Closed')),
 created_at timestamptz not null default now());
alter table public.inquiries enable row level security;
grant insert on public.inquiries to anon, authenticated;
grant select, update, delete on public.inquiries to authenticated;
create policy "anyone can inquire" on public.inquiries for insert to anon, authenticated with check(status='New');
create policy "owner manages inquiries" on public.inquiries for all to authenticated using(public.is_owner()) with check(public.is_owner());
create or replace function public.limit_inquiries() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.created_at=now();
 if (select count(*) from public.inquiries where created_at>now()-interval '1 hour')>=30
 or (select count(*) from public.inquiries where email=new.email and created_at>now()-interval '1 hour')>=3
 then raise exception 'Too many inquiries. Please try later or message us on Instagram.'; end if;
 return new;
end $$;
create trigger limit_inquiries before insert on public.inquiries for each row execute function public.limit_inquiries();
commit;
