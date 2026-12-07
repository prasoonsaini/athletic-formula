-- PHASE 3 update. Run ONCE in Supabase > SQL Editor, after phase2.sql.
begin;

-- Only one active programme per client
create unique index one_active_programme on public.programmes (client_id) where status = 'active';

-- "Today" in your timezone. Change here if you move.
create function private.today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Keeps FUTURE scheduled workouts in step with an active programme.
-- Past and completed workouts are never touched.
create function private.sync_schedule(pid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.programmes; r record; target date;
begin
  select * into p from public.programmes where id = pid;
  if not found or p.status <> 'active' or p.client_id is null or p.start_date is null then return; end if;
  for r in
    select d.id, d.title, d.day_of_week, w.position
    from public.training_days d
    join (select id, row_number() over (order by week_number) - 1 as position
          from public.programme_weeks where programme_id = pid) w on w.id = d.week_id
  loop
    -- Each programme week is a 7-day block counted from the start date
    target := p.start_date + (r.position::int * 7)
              + ((r.day_of_week - extract(isodow from p.start_date)::int + 7) % 7);
    if exists (select 1 from public.workout_sessions s where s.training_day_id = r.id) then
      delete from public.workout_sessions s where s.training_day_id = r.id and s.status = 'scheduled'
        and s.scheduled_date >= private.today() and target < private.today();
      update public.workout_sessions s set title = r.title, scheduled_date = target
        where s.training_day_id = r.id and s.status = 'scheduled' and s.scheduled_date >= private.today();
    elsif target >= private.today() then
      insert into public.workout_sessions (client_id, training_day_id, title, scheduled_date)
      values (p.client_id, r.id, r.title, target);
    end if;
  end loop;
end $$;

create function private.day_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_schedule(private.week_programme(new.week_id));
  return new;
end $$;
create trigger day_changed after insert or update on public.training_days
for each row execute function private.day_changed();

create function private.day_removed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_sessions where training_day_id = old.id
    and status = 'scheduled' and scheduled_date >= private.today();
  return old;
end $$;
create trigger day_removed before delete on public.training_days
for each row execute function private.day_removed();

create function private.week_removed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_schedule(old.programme_id);
  return old;
end $$;
create trigger week_removed after delete on public.programme_weeks
for each row execute function private.week_removed();

create function private.programme_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' then
    perform private.sync_schedule(new.id);
  elsif old.status = 'active' then
    delete from public.workout_sessions s using public.training_days d, public.programme_weeks w
    where s.training_day_id = d.id and d.week_id = w.id and w.programme_id = new.id
      and s.status = 'scheduled' and s.scheduled_date >= private.today();
  end if;
  return new;
end $$;
create trigger programme_changed after update of status, start_date on public.programmes
for each row execute function private.programme_changed();

grant execute on all functions in schema private to authenticated;

-- ---------- COPYING (runs with your own permissions) ----------
create function public.copy_day(source_day uuid, target_week uuid, weekday int default null)
returns uuid language plpgsql set search_path = '' as $$
declare new_id uuid;
begin
  insert into public.training_days (week_id, day_of_week, title, session_notes)
  select target_week, coalesce(weekday, day_of_week), title, session_notes
  from public.training_days where id = source_day returning id into new_id;
  if new_id is null then raise exception 'Training day not found'; end if;
  insert into public.prescribed_exercises
    (training_day_id, exercise_id, section, position, sets, reps, load_intensity, duration, distance, work_rest, rest, instructions)
  select new_id, exercise_id, section, position, sets, reps, load_intensity, duration, distance, work_rest, rest, instructions
  from public.prescribed_exercises where training_day_id = source_day;
  return new_id;
end $$;

create function public.copy_week(source_week uuid, target_programme uuid default null)
returns uuid language plpgsql set search_path = '' as $$
declare pid uuid; new_week uuid; d record;
begin
  select coalesce(target_programme, programme_id) into pid from public.programme_weeks where id = source_week;
  if pid is null then raise exception 'Week not found'; end if;
  insert into public.programme_weeks (programme_id, week_number)
  select pid, coalesce(max(week_number), 0) + 1 from public.programme_weeks where programme_id = pid
  returning id into new_week;
  for d in select id from public.training_days where week_id = source_week loop
    perform public.copy_day(d.id, new_week);
  end loop;
  return new_week;
end $$;

create function public.copy_programme(source uuid, new_name text, for_client uuid default null)
returns uuid language plpgsql set search_path = '' as $$
declare new_id uuid; w record;
begin
  insert into public.programmes (name, description, client_id)
  select new_name, description, for_client from public.programmes where id = source returning id into new_id;
  if new_id is null then raise exception 'Programme not found'; end if;
  for w in select id from public.programme_weeks where programme_id = source order by week_number loop
    perform public.copy_week(w.id, new_id);
  end loop;
  return new_id;
end $$;

create function public.assign_programme(pid uuid, starts date)
returns void language plpgsql set search_path = '' as $$
declare cid uuid;
begin
  select client_id into cid from public.programmes where id = pid and status = 'draft';
  if cid is null then raise exception 'Only a draft programme with a client can be assigned'; end if;
  -- The previous block is kept as history
  update public.programmes set status = 'completed' where client_id = cid and status = 'active';
  update public.programmes set status = 'active', start_date = starts where id = pid;
end $$;

-- ---------- DELETE A CLIENT (permanent) ----------
create function public.delete_client(cid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare login uuid;
begin
  if not coalesce(private.coaches_client(cid), false) then raise exception 'Not allowed'; end if;
  select profile_id into login from public.clients where id = cid;
  delete from public.workout_sessions where client_id = cid;
  delete from public.programmes where client_id = cid;
  delete from public.clients where id = cid;
  delete from auth.users u where u.id = login
    and exists (select 1 from public.profiles p where p.id = u.id and p.role = 'client');
end $$;

revoke execute on function public.copy_day, public.copy_week, public.copy_programme,
  public.assign_programme, public.delete_client from public, anon;
grant execute on function public.copy_day, public.copy_week, public.copy_programme,
  public.assign_programme, public.delete_client to authenticated;

commit;
