begin;
alter table public.albums
 add column description text check(char_length(description)<=600),
 add column category text not null default 'Other Photography',
 add column featured boolean not null default false,
 add column sort_order int not null default 0;
alter table public.photos
 add column caption text check(char_length(caption)<=200),
 add column featured boolean not null default false,
 add column is_cover boolean not null default false,
 add column sort_order int not null default 0,
 add column thumb_path text, add column width int, add column height int;
commit;
