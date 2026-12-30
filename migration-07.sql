begin;
alter table public.inquiries add service text check(char_length(service)<=80), add landing_page text check(char_length(landing_page)<=200),
 add utm_source text check(char_length(utm_source)<=80), add utm_medium text check(char_length(utm_medium)<=80), add utm_campaign text check(char_length(utm_campaign)<=80), add referrer text check(char_length(referrer)<=120);
alter table public.clients add marketing_consent boolean not null default false;

create table public.site_settings(id boolean primary key default true check(id), data jsonb not null default '{}');
insert into public.site_settings default values;
create table public.campaigns(id uuid primary key default gen_random_uuid(), name text not null, objective text, service text, start_date date, end_date date, audience text,
 utm_source text, utm_medium text, utm_campaign text unique, budget numeric(12,2) check(budget>=0), status text default 'Planned', landing_page text, notes text);
create table public.reviews(id uuid primary key default gen_random_uuid(), client_id uuid references public.clients, booking_id uuid references public.bookings, display_name text, quote text not null check(char_length(quote)<=800),
 reviewed_on date not null default current_date, external_link text check(external_link ~ '^https://'), consent boolean not null default false, published boolean not null default false, notes text, check(consent or not published));
create table public.referrals(id uuid primary key default gen_random_uuid(), referrer_id uuid not null references public.clients, inquiry_id uuid unique references public.inquiries on delete set null,
 referred_name text not null, referred_on date not null default current_date, status text default 'Open', notes text);
create table public.posts(id uuid primary key default gen_random_uuid(), title text not null, category text, caption text, campaign_id uuid references public.campaigns on delete set null, planned_on date, status text default 'Draft', published_on date);
do $$ declare t text; begin
 foreach t in array array['site_settings','campaigns','reviews','referrals','posts'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select,insert,update,delete on public.%I to authenticated', t);
  execute format('create policy owner_all on public.%I for all to authenticated using(public.is_owner()) with check(public.is_owner())', t);
 end loop;
end $$;
grant select(data) on public.site_settings to anon;
create policy public_settings on public.site_settings for select to anon using(true);

grant select(display_name,quote,reviewed_on) on public.reviews to anon;
create policy public_reviews on public.reviews for select to anon using(published and consent);
commit;
