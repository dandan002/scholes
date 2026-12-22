-- One save per player. Each player can only ever see and change their own.
create table public.player_saves (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state      jsonb not null check (jsonb_typeof(state) = 'object' and pg_column_size(state) < 262144),
  chapter    int  not null default 1 check (chapter between 1 and 99),
  revision   int  not null default 1,          -- goes up by one on every save
  updated_at timestamptz not null default now()
);

create function public.stamp_player_save() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := case when tg_op = 'INSERT' then 1 else old.revision + 1 end;
  new.updated_at := now();
  return new;
end $$;

create trigger stamp_player_save before insert or update on public.player_saves
for each row execute function public.stamp_player_save();

alter table public.player_saves enable row level security;

create policy "read own save"   on public.player_saves for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "create own save" on public.player_saves for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "update own save" on public.player_saves for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.player_saves from anon, authenticated;
grant select, insert, update on public.player_saves to authenticated;
