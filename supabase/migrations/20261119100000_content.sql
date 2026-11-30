-- Content the team manages from /admin: opportunities, clubs, contacts, guides.
-- A row adds an item or replaces the built-in one with the same id; `hidden`
-- takes it out of the app. `private` (contact coordinates, guide text) never
-- leaves the server except for its rightful reader.

create table public.content_items (
  kind text not null check (kind in ('opportunity', 'club', 'contact', 'guide')),
  id text not null check (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  data jsonb not null,
  private jsonb,
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (kind, id)
);

alter table public.content_items enable row level security;

-- No policy: only server routes read or write, with the service role.
revoke all on table public.content_items from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.content_items to service_role;

-- Pictures uploaded from /admin. Public read, writes through the server only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content', 'content', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
