-- PHASE 7 update: in-app notifications for clients.
--   * "New week added" / "Week N updated" when the coach changes a live programme
--   * "New programme" when a programme is assigned
--   * "2 workouts left this week" after each workout, plus a once-a-day reminder while days are still open
-- Run ONCE in Supabase > SQL Editor, after phase6.sql.
begin;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (client_id, dedupe_key)
);
create index on public.notifications (client_id, created_at desc);

alter table public.notifications enable row level security;
create policy "clients read own notifications" on public.notifications for select to authenticated
  using (private.is_my_client(client_id));
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

-- Workouts in a week that can still be done (scheduled, and the day has exercises)
create function private.open_count(cid uuid, wk date) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.workout_sessions s
  where s.client_id = cid and s.status = 'scheduled' and s.week_start = wk
    and exists (select 1 from public.prescribed_exercises p where p.training_day_id = s.training_day_id)
$$;

-- ---------- coach changes a live programme ----------
create function private.notify_week_added() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.programmes;
begin
  select * into p from public.programmes where id = new.programme_id;
  if p.status = 'active' and p.client_id is not null and p.start_date + 7 * new.week_number - 1 >= private.today() then
    insert into public.notifications (client_id, kind, title, body, link, dedupe_key)
    values (p.client_id, 'new_week', 'A new week was added', 'Your coach added Week ' || new.week_number || ' to your programme.', '/client',
            'week:' || new.id || ':' || private.today())
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger notify_week_added after insert on public.programme_weeks for each row execute function private.notify_week_added();

create function private.notify_day_added() returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.programmes; w public.programme_weeks;
begin
  select * into w from public.programme_weeks where id = new.week_id;
  select * into p from public.programmes where id = w.programme_id;
  if p.status = 'active' and p.client_id is not null and p.start_date + 7 * w.week_number - 1 >= private.today()
     and not exists (select 1 from public.notifications where client_id = p.client_id and dedupe_key = 'week:' || w.id || ':' || private.today()) then
    insert into public.notifications (client_id, kind, title, body, link, dedupe_key)
    values (p.client_id, 'new_day', 'Week ' || w.week_number || ' was updated', 'Your coach added a new day to Week ' || w.week_number || '.', '/client',
            'days:' || w.id || ':' || private.today())
    on conflict (client_id, dedupe_key) do update set created_at = now(), read_at = null;
  end if;
  return new;
end $$;
create trigger notify_day_added after insert on public.training_days for each row execute function private.notify_day_added();

create function private.notify_assigned() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and old.status <> 'active' and new.client_id is not null then
    insert into public.notifications (client_id, kind, title, body, link, dedupe_key)
    values (new.client_id, 'assigned', 'New programme: ' || new.name, 'Week 1 starts on ' || to_char(new.start_date, 'FMDD Mon') || '.', '/client',
            'assigned:' || new.id || ':' || new.start_date)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger notify_assigned after update of status on public.programmes for each row execute function private.notify_assigned();

-- ---------- client finishes a workout: how many are left ----------
create function private.notify_left() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.status = 'completed' and old.status <> 'completed' and new.week_start is not null then
    n := private.open_count(new.client_id, new.week_start);
    insert into public.notifications (client_id, kind, title, body, link, dedupe_key)
    values (new.client_id, 'left',
            case when n = 0 then 'Week complete. Great work!' else n || (case when n = 1 then ' workout' else ' workouts' end) || ' left this week' end,
            case when n = 0 then 'You finished every workout this week.' else 'Keep going, finish the rest before the week ends.' end,
            '/client', 'left:' || new.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger notify_left after update of status on public.workout_sessions for each row execute function private.notify_left();

-- ---------- once-a-day reminder, created when the client opens the app ----------
create function public.ensure_reminders() returns void language plpgsql security definer set search_path = '' as $$
declare c uuid; wk date; n int;
begin
  select id into c from public.clients where profile_id = auth.uid();
  if c is null then return; end if;
  for wk in select distinct s.week_start from public.workout_sessions s
            where s.client_id = c and s.status = 'scheduled' and s.week_start <= private.today() and s.week_start + 6 >= private.today() loop
    n := private.open_count(c, wk);
    if n > 0 then
      insert into public.notifications (client_id, kind, title, body, link, dedupe_key)
      values (c, 'reminder', n || (case when n = 1 then ' workout' else ' workouts' end) || ' left this week',
              'This week ends on ' || to_char(wk + 6, 'FMDay FMDD Mon') || '.', '/client', 'remind:' || wk || ':' || private.today())
      on conflict do nothing;
    end if;
  end loop;
end $$;

create function public.mark_notifications_read(ids uuid[] default null) returns void language sql security definer set search_path = '' as $$
  update public.notifications n set read_at = now()
  where n.read_at is null and private.is_my_client(n.client_id) and (ids is null or n.id = any(ids))
$$;

revoke execute on function public.ensure_reminders, public.mark_notifications_read from public, anon;
grant execute on function public.ensure_reminders, public.mark_notifications_read to authenticated;

commit;
