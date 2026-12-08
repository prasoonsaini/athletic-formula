-- PHASE 8 update: phone push notifications (database part).
-- Run ONCE in Supabase > SQL Editor, after phase7.sql. Then follow "Phone notifications" in README.md.
begin;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (profile_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;   -- only the functions below touch it

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language sql security definer set search_path = '' as $$
  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
  select auth.uid(), p_endpoint, p_p256dh, p_auth where auth.uid() is not null
  on conflict (endpoint) do update set profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth
$$;

create function public.delete_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and profile_id = auth.uid()
$$;

create function public.has_push_subscription(p_endpoint text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.push_subscriptions where endpoint = p_endpoint and profile_id = auth.uid())
$$;

revoke execute on function public.save_push_subscription, public.delete_push_subscription, public.has_push_subscription from public, anon;
grant execute on function public.save_push_subscription, public.delete_push_subscription, public.has_push_subscription to authenticated;

-- Daily reminders for every client with a login (used by the optional schedule in the README)
create function public.create_all_reminders() returns void language plpgsql security definer set search_path = '' as $$
declare c record; wk date; n int;
begin
  for c in select id from public.clients where profile_id is not null and status = 'active' loop
    for wk in select distinct s.week_start from public.workout_sessions s
              where s.client_id = c.id and s.status = 'scheduled' and s.week_start <= private.today() and s.week_start + 6 >= private.today() loop
      n := private.open_count(c.id, wk);
      if n > 0 then
        insert into public.notifications (client_id, kind, title, body, link, dedupe_key)
        values (c.id, 'reminder', n || (case when n = 1 then ' workout' else ' workouts' end) || ' left this week',
                'This week ends on ' || to_char(wk + 6, 'FMDay FMDD Mon') || '.', '/client', 'remind:' || wk || ':' || private.today())
        on conflict do nothing;
      end if;
    end loop;
  end loop;
end $$;
revoke execute on function public.create_all_reminders from public, anon, authenticated;

commit;
