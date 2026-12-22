-- Run after the migration in a disposable Supabase development database.
-- The transaction uses synthetic identities and rolls all changes back.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
insert into public.game_saves (owner_id, playthrough_id, kind, snapshot, change_id)
select auth.uid(), 'story', kind,
  '{"version":1,"id":"story","night":"encore","apps":{}}'::jsonb, 'first'
from (values ('manual'), ('auto')) s(kind);

do $$
begin
  update public.game_saves set change_id = 'second'
    where playthrough_id = 'story' and kind = 'auto' and revision = 1;
  if not found then raise exception 'Owner could not save'; end if;
  update public.game_saves set change_id = 'stale'
    where playthrough_id = 'story' and kind = 'auto' and revision = 1;
  if found then raise exception 'Stale revision matched'; end if;
  if (select count(*) from public.game_saves where
    (kind = 'auto' and revision = 2 and change_id = 'second') or
    (kind = 'manual' and revision = 1 and change_id = 'first')) <> 2
    then raise exception 'Checkpoints were mixed'; end if;
  begin
    update public.game_saves set owner_id = '00000000-0000-4000-8000-000000000002';
    raise exception 'Ownership changed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.game_saves set revision = 10;
    raise exception 'Client set revision';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select from public.game_saves) then raise exception 'Cross-account read'; end if;
  update public.game_saves set change_id = 'cross';
  if found then raise exception 'Cross-account update'; end if;
  delete from public.game_saves;
  if found then raise exception 'Cross-account delete'; end if;
  begin
    insert into public.game_saves (owner_id, playthrough_id, kind, snapshot, change_id)
    values ('00000000-0000-4000-8000-000000000001', 'other', 'auto',
      '{"version":1,"id":"other","night":"encore","apps":{}}', 'bad');
    raise exception 'Cross-account insert';
  exception when insufficient_privilege then null;
  end;
  insert into public.game_saves (owner_id, playthrough_id, kind, snapshot, change_id)
  values (auth.uid(), 'story', 'auto', '{"version":1,"id":"story","night":"encore","apps":{}}', 'third');
  delete from public.game_saves where playthrough_id = 'story' and kind = 'auto' and revision = 1;
  if not found then raise exception 'Owner could not delete'; end if;
end;
$$;

set local role anon;
do $$
begin
  begin
    perform 1 from public.game_saves;
    raise exception 'Anonymous read';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.game_saves;
    raise exception 'Anonymous delete';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
