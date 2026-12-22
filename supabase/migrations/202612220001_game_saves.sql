create table public.game_saves (
  owner_id uuid not null references auth.users(id) on delete cascade,
  playthrough_id text not null check (playthrough_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  kind text not null check (kind in ('auto', 'manual')),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and snapshot @> jsonb_build_object('version', 1, 'id', playthrough_id)
    and snapshot ?& array['night', 'apps']
    and snapshot - array['version', 'id', 'night', 'variation', 'apps', 'layout', 'chat', 'copy'] = '{}'::jsonb
  ),
  revision bigint not null default 1 check (revision > 0),
  change_id text not null check (change_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  updated_at timestamptz not null default now(),
  primary key (owner_id, playthrough_id, kind)
);

alter table public.game_saves enable row level security;

create policy "Players manage their own saves"
  on public.game_saves for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Only game data can be changed. Identity and version fields are immutable
-- from the client, even when the caller owns the row.
revoke all on table public.game_saves from public, anon, authenticated;
grant select, delete on table public.game_saves to authenticated;
grant insert (owner_id, playthrough_id, kind, snapshot, change_id)
  on public.game_saves to authenticated;
grant update (snapshot, change_id) on public.game_saves to authenticated;

create function public.bump_game_save_revision()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke execute on function public.bump_game_save_revision() from public, anon, authenticated;

create trigger bump_game_save_revision
  before update on public.game_saves
  for each row execute function public.bump_game_save_revision();
