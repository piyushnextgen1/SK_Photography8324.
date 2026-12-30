begin;
create table public.clients(id uuid primary key default gen_random_uuid(), name text not null, email text, phone text, address text, type text default 'Individual', notes text, archived boolean not null default false, created_at timestamptz not null default now());
create unique index on public.clients(lower(email)) where email<>'';

alter table public.inquiries drop constraint inquiries_status_check;
update public.inquiries set status=case status when 'Confirmed' then 'Converted' when 'Closed' then 'Lost' else status end;
alter table public.inquiries add constraint inquiries_status_check check(status in('New','Contacted','Meeting Scheduled','Quotation Sent','Negotiation','Converted','Lost')),
 add column notes text, add column budget text, add column follow_up date, add column client_id uuid references public.clients on delete set null;
drop policy "anyone can inquire" on public.inquiries;
create policy "anyone can inquire" on public.inquiries for insert to anon, authenticated with check(status='New' and notes is null and budget is null and follow_up is null and client_id is null);

create table public.packages(id uuid primary key default gen_random_uuid(), name text not null, category text, description text, includes text, addons text, duration text, price numeric(12,2) check(price>=0), active boolean not null default true);
create table public.quotations(id uuid primary key default gen_random_uuid(), number bigint generated always as identity, client_id uuid not null references public.clients, title text not null, event_date date, location text,
 items jsonb not null, discount numeric(12,2) not null default 0 check(discount>=0), tax_percent numeric(5,2) not null default 0 check(tax_percent between 0 and 100), total numeric(12,2) not null default 0 check(total>=0),
 valid_until date, terms text, notes text, status text not null default 'Draft' check(status in('Draft','Sent','Accepted','Rejected','Expired')), created_at timestamptz not null default now());
create table public.bookings(id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients, inquiry_id uuid references public.inquiries on delete set null,
 quotation_id uuid unique references public.quotations, gallery_id uuid references public.galleries on delete set null, package_id uuid references public.packages on delete set null,
 title text not null, category text, event_date date, start_time time, end_time time, location text, description text, team text, total numeric(12,2) not null default 0 check(total>=0),
 status text not null default 'Tentative' check(status in('Tentative','Confirmed','In Progress','Completed','Cancelled')), stage text default 'Booking Confirmed',
 schedule text, checklist text, equipment text, deliverables text, editing_status text, delivery_status text, project_notes text, created_at timestamptz not null default now(), check(end_time is null or end_time>start_time));
create table public.payments(id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings, amount numeric(12,2) not null check(amount>0), paid_on date not null default current_date,
 method text not null check(method in('Cash','UPI','Bank Transfer','Card','Other')), reference text, status text not null check(status in('Pending','Received','Failed','Refunded')), notes text);
create table public.tasks(id uuid primary key default gen_random_uuid(), title text not null, kind text not null, due date not null, at time, client_id uuid references public.clients, done boolean not null default false, notes text);
create table public.comms(id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients, kind text not null, happened_on date not null default current_date, summary text not null);
create table public.audit(id bigint generated always as identity primary key, tbl text, row_id uuid, old jsonb, new jsonb, at timestamptz default now());
create index on public.bookings(client_id); create index on public.bookings(event_date); create index on public.payments(booking_id);

create function public.quote_total() returns trigger language plpgsql set search_path='' as $$
declare sub numeric; item_count int;
begin
 if tg_op='UPDATE' and old.status<>'Draft' and (new.items,new.discount,new.tax_percent,new.client_id) is distinct from (old.items,old.discount,old.tax_percent,old.client_id)
  then raise exception 'Only draft quotations can change amounts'; end if;
 select sum((i->>'qty')::numeric*(i->>'price')::numeric), count(*) into sub,item_count from jsonb_array_elements(new.items) i
  where (i->>'qty')::numeric>0 and (i->>'price')::numeric>=0;
 if item_count=0 or item_count<>jsonb_array_length(new.items) then raise exception 'Every item needs a quantity and price'; end if;
 if new.discount>sub then raise exception 'Discount exceeds subtotal'; end if;
 new.total=round((sub-new.discount)*(1+new.tax_percent/100),2); return new;
end $$;
create trigger total before insert or update on public.quotations for each row execute function public.quote_total();

create function public.guard_payment() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status in('Received','Refunded') and (new.amount,new.status,new.booking_id) is distinct from (old.amount,old.status,old.booking_id)
  then raise exception 'Settled payments are locked. Add a Refunded entry instead.'; end if;
 return new;
end $$;
create trigger guard before update on public.payments for each row execute function public.guard_payment();
create function public.log_change() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.audit(tbl,row_id,old,new) values(tg_table_name,new.id,case when tg_op='UPDATE' then to_jsonb(old) end,to_jsonb(new)); return new; end $$;
create trigger log after insert or update on public.payments for each row execute function public.log_change();
create trigger log after update of total,status on public.bookings for each row execute function public.log_change();

create function public.convert_lead(lead uuid) returns uuid language plpgsql set search_path='' as $$
declare l public.inquiries; c uuid;
begin
 select * into l from public.inquiries where id=lead for update;
 if not found then raise exception 'Lead not found'; end if;
 c=l.client_id;
 if c is null then select id into c from public.clients where lower(email)=lower(l.email); end if;
 if c is null then insert into public.clients(name,email,phone) values(l.name,l.email,l.phone) returning id into c; end if;
 update public.inquiries set client_id=c,status='Converted' where id=lead;
 return c;
end $$;
create function public.book_quote(q uuid) returns uuid language plpgsql set search_path='' as $$
declare r public.quotations; b uuid;
begin
 select * into r from public.quotations where id=q and status='Accepted';
 if not found then raise exception 'Mark the quotation Accepted first'; end if;
 insert into public.bookings(client_id,quotation_id,title,event_date,location,total) values(r.client_id,r.id,r.title,r.event_date,r.location,r.total) returning id into b;
 return b;
end $$;

do $$ declare t text; begin
 foreach t in array array['clients','packages','quotations','bookings','payments','tasks','comms','audit'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select%s on public.%I to authenticated', case when t='audit' then '' when t='payments' then ',insert,update' else ',insert,update,delete' end, t);
  execute format('create policy owner_all on public.%I for all to authenticated using(public.is_owner()) with check(public.is_owner())', t);
 end loop;
end $$;
revoke all on function public.convert_lead(uuid), public.book_quote(uuid) from public, anon;
grant execute on function public.convert_lead(uuid), public.book_quote(uuid) to authenticated;
commit;
