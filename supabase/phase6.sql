-- PHASE 6 update: training days are numbered (Day 1, Day 2...) instead of fixed weekdays.
-- Run ONCE in Supabase > SQL Editor, after phase5.sql.
begin;

-- ---------- training days: Day 1, Day 2, ... ----------
alter table public.training_days add column day_number int;
update public.training_days d set day_number = x.n
from (select id, row_number() over (partition by week_id order by day_of_week, id) as n from public.training_days) x
where x.id = d.id;
alter table public.training_days alter column day_number set not null;
alter table public.training_days add constraint training_days_day_number_check check (day_number > 0);
alter table public.training_days alter column day_of_week drop not null;   -- no longer used
alter table public.training_days alter column title set default '';        -- title is now an optional label, e.g. "Lower body"
update public.training_days set title = '' where title ~ '^Session [0-9]+$';

-- ---------- sessions belong to a programme week, not to a weekday ----------
alter table public.workout_sessions add column week_start date, add column week_number int, add column day_number int;
with wp as (select id, programme_id, row_number() over (partition by programme_id order by week_number) as pos from public.programme_weeks)
update public.workout_sessions s
set week_number = wp.pos, day_number = d.day_number, week_start = p.start_date + ((wp.pos - 1) * 7)::int
from public.training_days d
join wp on wp.id = d.week_id
join public.programmes p on p.id = wp.programme_id
where s.training_day_id = d.id and p.start_date is not null;
update public.workout_sessions set scheduled_date = week_start where week_start is not null and status = 'scheduled';
update public.workout_sessions set title = '' where title ~ '^Session [0-9]+$';
create index on public.workout_sessions (client_id, week_start);

-- Allow week numbers to shift when a week is inserted
do $$ declare c text; begin
  select conname into c from pg_constraint where conrelid = 'public.programme_weeks'::regclass and contype = 'u';
  execute format('alter table public.programme_weeks drop constraint %I', c);
end $$;
alter table public.programme_weeks add constraint programme_weeks_order unique (programme_id, week_number) deferrable initially deferred;

-- ---------- scheduling: each programme week is a 7-day window; days can be done in that window ----------
create or replace function private.sync_schedule(pid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.programmes; r record; wk_start date;
begin
  select * into p from public.programmes where id = pid;
  if not found or p.status <> 'active' or p.client_id is null or p.start_date is null then return; end if;
  for r in
    select d.id, d.title, d.day_number, w.position
    from public.training_days d
    join (select id, row_number() over (order by week_number) as position
          from public.programme_weeks where programme_id = pid) w on w.id = d.week_id
  loop
    wk_start := p.start_date + ((r.position - 1) * 7)::int;
    if exists (select 1 from public.workout_sessions s where s.training_day_id = r.id) then
      -- Open workouts follow the plan. Finished and already-missed ones stay as they are.
      if wk_start + 6 >= private.today() then
        update public.workout_sessions s
        set title = r.title, day_number = r.day_number, week_number = r.position, week_start = wk_start, scheduled_date = wk_start
        where s.training_day_id = r.id and s.status = 'scheduled'
          and coalesce(s.week_start, s.scheduled_date) + 6 >= private.today();
      else
        delete from public.workout_sessions s
        where s.training_day_id = r.id and s.status = 'scheduled'
          and coalesce(s.week_start, s.scheduled_date) + 6 >= private.today();
      end if;
    elsif wk_start + 6 >= private.today() then
      insert into public.workout_sessions (client_id, training_day_id, title, scheduled_date, week_start, week_number, day_number)
      values (p.client_id, r.id, r.title, wk_start, wk_start, r.position, r.day_number);
    end if;
  end loop;
end $$;

create or replace function private.day_removed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_sessions s where s.training_day_id = old.id and s.status = 'scheduled'
    and coalesce(s.week_start, s.scheduled_date) + 6 >= private.today();
  return old;
end $$;

create or replace function private.programme_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' then
    perform private.sync_schedule(new.id);
  elsif old.status = 'active' then
    delete from public.workout_sessions s using public.training_days d, public.programme_weeks w
    where s.training_day_id = d.id and d.week_id = w.id and w.programme_id = new.id
      and s.status = 'scheduled' and coalesce(s.week_start, s.scheduled_date) + 6 >= private.today();
  end if;
  return new;
end $$;

-- ---------- client workout functions: a workout can be started any time during its week ----------
create or replace function public.start_workout(sid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.workout_sessions;
begin
  select * into s from public.workout_sessions where id = sid for update;
  if not found or not private.is_my_client(s.client_id) then raise exception 'Workout not found'; end if;
  if s.status <> 'scheduled' then return; end if;
  if coalesce(s.week_start, s.scheduled_date) > private.today() then raise exception 'This workout is not open yet'; end if;
  if s.training_day_id is null then raise exception 'This workout is no longer in your programme'; end if;

  delete from public.exercise_logs l where l.session_id = sid and not exists (
    select 1 from public.prescribed_exercises pe
    where pe.training_day_id = s.training_day_id and pe.id::text = l.prescription->>'prescribed_id');

  with latest as (
    select (row_number() over (order by (pe.section = 'main'), pe.position))::int as position,
      jsonb_build_object('prescribed_id', pe.id, 'exercise_id', e.id, 'name', e.name, 'category', e.category,
        'video_url', e.video_url, 'video_path', e.video_path, 'equipment', e.equipment,
        'exercise_instructions', e.instructions, 'coaching_cues', e.coaching_cues,
        'session_notes', d.session_notes, 'section', pe.section, 'sets', pe.sets, 'reps', pe.reps,
        'load_intensity', pe.load_intensity, 'duration', pe.duration, 'distance', pe.distance,
        'work_rest', pe.work_rest, 'rest', pe.rest, 'instructions', pe.instructions) as prescription
    from public.prescribed_exercises pe
    join public.exercises e on e.id = pe.exercise_id
    join public.training_days d on d.id = pe.training_day_id
    where pe.training_day_id = s.training_day_id
  ), updated as (
    update public.exercise_logs l set prescription = latest.prescription, position = latest.position
    from latest where l.session_id = sid and l.prescription->>'prescribed_id' = latest.prescription->>'prescribed_id'
    returning l.prescription->>'prescribed_id' as pid
  )
  insert into public.exercise_logs (session_id, position, prescription)
  select sid, position, prescription from latest
  where latest.prescription->>'prescribed_id' not in (select pid from updated);
end $$;

create or replace function public.complete_workout(sid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.workout_sessions s set status = 'completed', completed_at = now()
  where s.id = sid and s.status = 'scheduled' and coalesce(s.week_start, s.scheduled_date) <= private.today()
    and private.is_my_client(s.client_id)
    and exists (select 1 from public.exercise_logs l where l.session_id = sid and l.completed);
  if not found then raise exception 'Tick at least one exercise before submitting'; end if;
end $$;

-- ---------- builder functions (they run with the coach's own permissions) ----------
drop function public.copy_day(uuid, uuid, int);

create function public.tidy_week(wid uuid) returns void language plpgsql set search_path = '' as $$
begin
  update public.training_days d set day_number = x.n
  from (select id, row_number() over (order by day_number, id)::int as n from public.training_days where week_id = wid) x
  where x.id = d.id and d.day_number <> x.n;
end $$;

-- Copies a day. In the same week the copy goes right after the original; in another week it goes at the end.
create function public.copy_day(source_day uuid, target_week uuid default null)
returns uuid language plpgsql set search_path = '' as $$
declare src public.training_days; wk uuid; pos int; new_id uuid;
begin
  select * into src from public.training_days where id = source_day;
  if not found then raise exception 'Training day not found'; end if;
  wk := coalesce(target_week, src.week_id);
  if wk = src.week_id then
    perform public.tidy_week(wk);
    select day_number into pos from public.training_days where id = source_day;
    pos := pos + 1;
    update public.training_days set day_number = day_number + 1 where week_id = wk and day_number >= pos;
  else
    select coalesce(max(day_number), 0) + 1 into pos from public.training_days where week_id = wk;
  end if;
  insert into public.training_days (week_id, day_number, title, session_notes)
  values (wk, pos, src.title, src.session_notes) returning id into new_id;
  insert into public.prescribed_exercises
    (training_day_id, exercise_id, section, position, sets, reps, load_intensity, duration, distance, work_rest, rest, instructions)
  select new_id, exercise_id, section, position, sets, reps, load_intensity, duration, distance, work_rest, rest, instructions
  from public.prescribed_exercises where training_day_id = source_day;
  return new_id;
end $$;

-- Copies a week. In the same programme the copy goes right after the original and later weeks move down.
create or replace function public.copy_week(source_week uuid, target_programme uuid default null)
returns uuid language plpgsql set search_path = '' as $$
declare src public.programme_weeks; pid uuid; pos int; new_week uuid; d record;
begin
  select * into src from public.programme_weeks where id = source_week;
  if not found then raise exception 'Week not found'; end if;
  pid := coalesce(target_programme, src.programme_id);
  if pid = src.programme_id then
    pos := src.week_number + 1;
    update public.programme_weeks set week_number = week_number + 1 where programme_id = pid and week_number >= pos;
  else
    select coalesce(max(week_number), 0) + 1 into pos from public.programme_weeks where programme_id = pid;
  end if;
  insert into public.programme_weeks (programme_id, week_number) values (pid, pos) returning id into new_week;
  for d in select id from public.training_days where week_id = source_week order by day_number, id loop
    perform public.copy_day(d.id, new_week);
  end loop;
  perform private.sync_schedule(pid);
  return new_week;
end $$;

-- Makes a week have exactly n days (adds empty days, or removes from the end)
create function public.set_week_days(wid uuid, n int) returns void language plpgsql set search_path = '' as $$
declare cur int;
begin
  if n < 0 or n > 7 then raise exception 'Choose between 0 and 7 days'; end if;
  if not exists (select 1 from public.programme_weeks where id = wid) then raise exception 'Week not found'; end if;
  perform public.tidy_week(wid);
  select count(*) into cur from public.training_days where week_id = wid;
  if cur > n then
    delete from public.training_days where id in
      (select id from public.training_days where week_id = wid order by day_number desc, id desc limit cur - n);
  elsif cur < n then
    insert into public.training_days (week_id, day_number, title) select wid, g, '' from generate_series(cur + 1, n) g;
  end if;
end $$;

create function public.delete_day(did uuid) returns void language plpgsql set search_path = '' as $$
declare wk uuid;
begin
  delete from public.training_days where id = did returning week_id into wk;
  if wk is null then raise exception 'Training day not found'; end if;
  perform public.tidy_week(wk);
end $$;

create function public.move_day(did uuid, step int) returns void language plpgsql set search_path = '' as $$
declare wk uuid; me int; other uuid;
begin
  select week_id into wk from public.training_days where id = did;
  if wk is null then raise exception 'Training day not found'; end if;
  perform public.tidy_week(wk);
  select day_number into me from public.training_days where id = did;
  select id into other from public.training_days where week_id = wk and day_number = me + step;
  if other is null then return; end if;
  update public.training_days set day_number = me + step where id = did;
  update public.training_days set day_number = me where id = other;
end $$;

create or replace function public.assign_programme(pid uuid, starts date)
returns void language plpgsql set search_path = '' as $$
declare cid uuid;
begin
  select client_id into cid from public.programmes where id = pid and status = 'draft';
  if cid is null then raise exception 'Only a draft programme with a client can be assigned'; end if;
  if not exists (select 1 from public.training_days d join public.programme_weeks w on w.id = d.week_id where w.programme_id = pid) then
    raise exception 'Add at least one training day before assigning';
  end if;
  update public.programmes set status = 'completed' where client_id = cid and status = 'active';
  update public.programmes set status = 'active', start_date = starts where id = pid;
end $$;

revoke execute on function public.tidy_week, public.copy_day, public.copy_week, public.set_week_days,
  public.delete_day, public.move_day, public.assign_programme, public.start_workout, public.complete_workout from public, anon;
grant execute on function public.tidy_week, public.copy_day, public.copy_week, public.set_week_days,
  public.delete_day, public.move_day, public.assign_programme, public.start_workout, public.complete_workout to authenticated;

commit;
