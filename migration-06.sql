begin;
create table public.members(id uuid primary key default gen_random_uuid(), user_id uuid unique references auth.users on delete set null, name text not null, email text, phone text, job_role text, skills text, experience text, joined date,
 access text not null default 'member' check(access in('member','manager')), active boolean not null default true, notes text);
create table public.assignments(id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings on delete cascade, member_id uuid not null references public.members,
 role text not null, report_time time, instructions text, status text not null default 'Tentative' check(status in('Tentative','Confirmed','Cancelled')), unique(booking_id,member_id));
create table public.availability(id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members, from_date date not null, to_date date not null, status text not null check(status in('Unavailable','On Leave','Tentatively Reserved')), check(to_date>=from_date));
create table public.equipment(id uuid primary key default gen_random_uuid(), name text not null, category text, brand text, model text, serial text, purchased date, warranty text, condition text,
 status text not null default 'Available' check(status in('Available','Under Maintenance','Damaged','Retired')), location text, maintenance_notes text);
create table public.gear_use(id uuid primary key default gen_random_uuid(), equipment_id uuid not null references public.equipment, booking_id uuid references public.bookings on delete set null, member_id uuid references public.members,
 handed_out date, returned date, return_note text);
create table public.notifications(id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members on delete cascade, message text not null, read boolean not null default false, created_at timestamptz not null default now());
alter table public.tasks add member_id uuid references public.members, add booking_id uuid references public.bookings on delete set null, add description text,
 add priority text default 'Normal', add status text not null default 'Not Started' check(status in('Not Started','In Progress','Waiting','Under Review','Completed','Cancelled')), add completed_at timestamptz;
update public.tasks set status='Completed' where done;
update public.bookings set stage=case stage when 'Pre-Event Preparation' then 'Pre-Production' when 'Event Scheduled' then 'Team Assigned' when 'Event Completed' then 'Shoot Completed'
 when 'Editing in Progress' then 'Editing In Progress' when 'Gallery Delivered' then 'Delivered' when 'Project Completed' then 'Project Closed' else stage end;

create function public.my_member() returns uuid language sql stable security definer set search_path='' as $$ select id from public.members where user_id=auth.uid() and active $$;
create function public.is_manager() returns boolean language sql stable security definer set search_path='' as
$$ select coalesce(public.is_owner(),false) or exists(select 1 from public.members where user_id=auth.uid() and active and access='manager') $$;
create function public.link_member() returns trigger language plpgsql security definer set search_path='' as
$$ begin new.user_id=(select id from auth.users where lower(email)=lower(new.email) limit 1); return new; end $$;
create trigger link before insert or update on public.members for each row execute function public.link_member();

do $$ declare t text; begin
 foreach t in array array['members','assignments','availability','equipment','gear_use','notifications'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select,insert,update,delete on public.%I to authenticated', t);
  if t='members' then
   create policy owner_all on public.members for all to authenticated using(public.is_owner()) with check(public.is_owner());
   create policy manager_read on public.members for select to authenticated using(public.is_manager());
  else execute format('create policy staff_all on public.%I for all to authenticated using(public.is_manager()) with check(public.is_manager())', t);
  end if;
 end loop;
end $$;

create policy manager_tasks on public.tasks for all to authenticated using(public.is_manager() and client_id is null) with check(public.is_manager() and client_id is null);

create function public.on_task() returns trigger language plpgsql security definer set search_path='' as $$
begin

 if tg_op='INSERT' then
  if new.done and new.status='Not Started' then new.status='Completed'; end if;
 elsif new.done is distinct from old.done and new.status=old.status then
  new.status=case when new.done then 'Completed' else 'Not Started' end;
 end if;
 new.done = new.status in('Completed','Cancelled');
 new.completed_at = case when new.status='Completed' then coalesce(new.completed_at,now()) end;
 if new.member_id is not null and (tg_op='INSERT' or (new.member_id,new.due) is distinct from (old.member_id,old.due)) then
  insert into public.notifications(member_id,message) values(new.member_id,'Task: '||new.title||', due '||new.due); end if;
 return new;
end $$;
create trigger on_task before insert or update on public.tasks for each row execute function public.on_task();
create function public.on_assign() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(member_id,message) select new.member_id, case when tg_op='INSERT' then 'New assignment: ' else 'Assignment updated: ' end||title||', '||coalesce(event_date::text,'date to be set') from public.bookings where id=new.booking_id;
 return new;
end $$;
create trigger on_assign after insert or update on public.assignments for each row execute function public.on_assign();
create function public.on_reschedule() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.event_date,new.start_time,new.location,new.status) is distinct from (old.event_date,old.start_time,old.location,old.status) then
  insert into public.notifications(member_id,message) select member_id,'Shoot changed: '||new.title||', '||coalesce(new.event_date::text,'')||' ('||new.status||')' from public.assignments where booking_id=new.id and status<>'Cancelled'; end if;
 return new;
end $$;
create trigger on_reschedule after update on public.bookings for each row execute function public.on_reschedule();

create trigger log after insert or update on public.assignments for each row execute function public.log_change();
create trigger log after insert or update on public.gear_use for each row execute function public.log_change();
create trigger log after insert or update on public.tasks for each row execute function public.log_change();

create function public.ops_bookings() returns table(id uuid,title text,event_date date,start_time time,end_time time,location text,category text,status text,stage text)
language sql stable security definer set search_path='' as
$$ select id,title,event_date,start_time,end_time,location,category,status,stage from public.bookings where public.is_manager() $$;
create function public.set_stage(booking uuid, new_stage text) returns void language plpgsql security definer set search_path='' as
$$ begin if not public.is_manager() then raise exception 'Not allowed'; end if; update public.bookings set stage=new_stage where id=booking; end $$;

create function public.my_work() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('name',m.name,
 'shoots',coalesce((select jsonb_agg(jsonb_build_object('title',b.title,'date',b.event_date,'start',b.start_time,'end',b.end_time,'location',b.location,'stage',b.stage,'role',a.role,'report',a.report_time,'instructions',a.instructions,'schedule',b.schedule,
   'crew',(select jsonb_agg(concat_ws(' · ',o.name,x.role,o.phone)) from public.assignments x join public.members o on o.id=x.member_id where x.booking_id=b.id and x.status<>'Cancelled'),
   'gear',(select jsonb_agg(e.name) from public.gear_use g join public.equipment e on e.id=g.equipment_id where g.booking_id=b.id and g.returned is null)) order by b.event_date)
   from public.assignments a join public.bookings b on b.id=a.booking_id where a.member_id=m.id and a.status<>'Cancelled' and b.status<>'Cancelled'),'[]'),
 'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'description',description,'due',due,'priority',priority,'status',status) order by due) from public.tasks where member_id=m.id and status<>'Cancelled'),'[]'),
 'notes',coalesce((select jsonb_agg(jsonb_build_object('id',id,'message',message,'read',read) order by created_at desc) from public.notifications where member_id=m.id),'[]'))
 from public.members m where m.id=public.my_member() $$;
create function public.my_task(task uuid, new_status text) returns void language plpgsql security definer set search_path='' as $$
begin
 if new_status not in('In Progress','Waiting','Under Review','Completed') then raise exception 'Not allowed'; end if;
 update public.tasks set status=new_status where id=task and member_id=public.my_member() and status<>'Cancelled';
 if not found then raise exception 'Not your task'; end if;
end $$;
create function public.my_read(note uuid) returns void language sql security definer set search_path='' as $$ update public.notifications set read=true where id=note and member_id=public.my_member() $$;
revoke all on function public.ops_bookings(), public.set_stage(uuid,text), public.my_work(), public.my_task(uuid,text), public.my_read(uuid) from public, anon;
grant execute on function public.ops_bookings(), public.set_stage(uuid,text), public.my_work(), public.my_task(uuid,text), public.my_read(uuid) to authenticated;
commit;
