create table public.albums (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  is_published boolean not null default true,
  created_at timestamptz default now()
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  file_path text not null,
  file_name text,
  created_at timestamptz default now()
);

alter table public.albums enable row level security;
alter table public.photos enable row level security;

create policy "Public can view published albums"
on public.albums for select
using (is_published = true);


create policy "Owners manage their albums"
on public.albums for all to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

create policy "Public can view published photos"
on public.photos for select
using (
  exists (
    select 1 from public.albums
    where albums.id = photos.album_id
    and albums.is_published = true
  )
);

create policy "Owners manage their photos"
on public.photos for all to authenticated
using (
  exists (
    select 1 from public.albums
    where albums.id = photos.album_id
    and albums.owner_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.albums
    where albums.id = photos.album_id
    and albums.owner_id = auth.uid()
  )
);

insert into storage.buckets (id, name, public)
values ('photography', 'photography', true)
on conflict (id) do nothing;

create policy "Public can view photography images"
on storage.objects for select
using (bucket_id = 'photography');

create policy "Owner can upload photography images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'photography'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Owner can update photography images"
on storage.objects for update to authenticated
using (
  bucket_id = 'photography'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'photography'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Owner can delete photography images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'photography'
  and (storage.foldername(name))[1] = auth.uid()::text
);
