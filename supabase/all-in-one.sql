-- Athletic Formula: complete database setup (fresh install). Run once in the Supabase SQL editor.
-- Upgrading from phase 8? Run only phase9.sql instead.
-- ATHLETIC FORMULA: database setup. Run ONCE in Supabase > SQL Editor.
begin;

create schema if not exists private;

-- ---------- TABLES ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'client' check (role in ('coach','client')),
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles(id),
  profile_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null,
  phone text,
  age int check (age between 5 and 100),
  photo_url text,
  sport_objective text,
  training_experience text,
  current_goals text,
  weekly_availability text,
  injury_history text,
  start_date date not null default current_date,
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now()
);
create unique index clients_email_unique on public.clients (lower(email));

-- Separate table so a client can never read these, even on their own profile.
create table public.client_private_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  notes text not null default '',
  updated_at timestamptz not null default now()
);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles(id),
  name text not null,
  category text not null check (category in ('Strength training','Plyometrics','Sprinting',
    'Change of direction','Conditioning','Mobility','Warm-up','Core training')),
  video_url text,
  instructions text,
  coaching_cues text,
  equipment text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- client_id empty = reusable template
create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles(id),
  client_id uuid references public.clients(id) on delete restrict,
  name text not null,
  description text,
  status text not null default 'draft' check (status in ('draft','active','completed','archived')),
  start_date date,
  created_at timestamptz not null default now()
);

create table public.programme_weeks (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public.programmes(id) on delete cascade,
  week_number int not null check (week_number > 0),
  unique (programme_id, week_number)
);

create table public.training_days (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.programme_weeks(id) on delete cascade,
  day_of_week int not null check (day_of_week between 1 and 7), -- 1 = Monday
  title text not null,
  session_notes text
);

-- Every prescription field is optional, so sprints, conditioning and lifting all fit.
create table public.prescribed_exercises (
  id uuid primary key default gen_random_uuid(),
  training_day_id uuid not null references public.training_days(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  section text not null default 'main' check (section in ('warmup','main')),
  position int not null default 0,
  sets int,
  reps text,
  load_intensity text,
  duration text,
  distance text,
  work_rest text,
  rest text,
  instructions text
);

-- One row per scheduled workout on a date.
create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  training_day_id uuid references public.training_days(id) on delete set null,
  title text not null,
  scheduled_date date not null,
  status text not null default 'scheduled' check (status in ('scheduled','completed','skipped')),
  completed_at timestamptz
);
create index on public.workout_sessions (client_id, scheduled_date);

-- "prescription" is a frozen copy, so later programme edits never change history.
create table public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  position int not null default 0,
  prescription jsonb not null,
  completed boolean not null default false
);

create table public.session_feedback (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.workout_sessions(id) on delete cascade,
  rpe int not null check (rpe between 1 and 10),
  had_discomfort boolean not null,
  discomfort_details text,
  general_feedback text,
  comments text,
  submitted_at timestamptz not null default now()
);

-- ---------- ACCOUNTS ----------
-- Every new login is a CLIENT. Nobody can make themselves a coach from the app.
create function private.handle_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  -- Link to the coach's client record only once the email is confirmed.
  if new.email_confirmed_at is not null then
    update public.clients c set profile_id = new.id
    where c.profile_id is null and lower(c.email) = lower(new.email)
      and exists (select 1 from public.profiles p where p.id = new.id and p.role = 'client');
  end if;
  return new;
end $$;
create trigger on_auth_user after insert or update of email_confirmed_at on auth.users
for each row execute function private.handle_user();

-- Link when the coach adds (or changes the email of) a client who already has a login.
create function private.link_client() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email := lower(trim(new.email));
  if tg_op = 'INSERT' or new.email is distinct from old.email then
    new.profile_id := (select u.id from auth.users u join public.profiles p on p.id = u.id
      where lower(u.email) = new.email and u.email_confirmed_at is not null and p.role = 'client');
  end if;
  return new;
end $$;
create trigger link_client before insert or update of email on public.clients
for each row execute function private.link_client();

-- ---------- PERMISSION HELPERS ----------
create function private.is_coach() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'coach') $$;

create function private.coaches_client(cid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select private.is_coach() and exists (select 1 from public.clients where id = cid and coach_id = auth.uid()) $$;

create function private.is_my_client(cid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.clients where id = cid and profile_id = auth.uid()) $$;

create function private.owns_programme(pid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select private.is_coach() and exists (select 1 from public.programmes where id = pid and coach_id = auth.uid()) $$;

create function private.sees_programme(pid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.programmes where id = pid and status <> 'draft' and private.is_my_client(client_id)) $$;

create function private.week_programme(wid uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select programme_id from public.programme_weeks where id = wid $$;

create function private.day_programme(did uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select w.programme_id from public.training_days d join public.programme_weeks w on w.id = d.week_id where d.id = did $$;

create function private.owns_exercise(eid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.exercises where id = eid and coach_id = auth.uid()) $$;

create function private.sees_exercise(eid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.prescribed_exercises pe
     where pe.exercise_id = eid and private.sees_programme(private.day_programme(pe.training_day_id))) $$;

create function private.session_client(sid uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select client_id from public.workout_sessions where id = sid $$;

-- ---------- ROW LEVEL SECURITY ----------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.client_private_notes enable row level security;
alter table public.exercises enable row level security;
alter table public.programmes enable row level security;
alter table public.programme_weeks enable row level security;
alter table public.training_days enable row level security;
alter table public.prescribed_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.exercise_logs enable row level security;
alter table public.session_feedback enable row level security;

create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());

create policy coach_all on public.clients for all to authenticated
  using (private.is_coach() and coach_id = auth.uid())
  with check (private.is_coach() and coach_id = auth.uid());
create policy client_read on public.clients for select to authenticated using (profile_id = auth.uid());

create policy coach_all on public.client_private_notes for all to authenticated
  using (private.coaches_client(client_id)) with check (private.coaches_client(client_id));

create policy coach_all on public.exercises for all to authenticated
  using (private.is_coach() and coach_id = auth.uid())
  with check (private.is_coach() and coach_id = auth.uid());
create policy client_read on public.exercises for select to authenticated using (private.sees_exercise(id));

create policy coach_all on public.programmes for all to authenticated
  using (private.is_coach() and coach_id = auth.uid())
  with check (private.is_coach() and coach_id = auth.uid()
    and (client_id is null or private.coaches_client(client_id)));
create policy client_read on public.programmes for select to authenticated
  using (status <> 'draft' and private.is_my_client(client_id));

create policy coach_all on public.programme_weeks for all to authenticated
  using (private.owns_programme(programme_id)) with check (private.owns_programme(programme_id));
create policy client_read on public.programme_weeks for select to authenticated
  using (private.sees_programme(programme_id));

create policy coach_all on public.training_days for all to authenticated
  using (private.owns_programme(private.week_programme(week_id)))
  with check (private.owns_programme(private.week_programme(week_id)));
create policy client_read on public.training_days for select to authenticated
  using (private.sees_programme(private.week_programme(week_id)));

create policy coach_all on public.prescribed_exercises for all to authenticated
  using (private.owns_programme(private.day_programme(training_day_id)))
  with check (private.owns_programme(private.day_programme(training_day_id)) and private.owns_exercise(exercise_id));
create policy client_read on public.prescribed_exercises for select to authenticated
  using (private.sees_programme(private.day_programme(training_day_id)));

-- Clients get READ access only for now. Phase 4/5 adds safe "complete workout" functions.
create policy coach_all on public.workout_sessions for all to authenticated
  using (private.coaches_client(client_id)) with check (private.coaches_client(client_id));
create policy client_read on public.workout_sessions for select to authenticated
  using (private.is_my_client(client_id));

create policy coach_all on public.exercise_logs for all to authenticated
  using (private.coaches_client(private.session_client(session_id)))
  with check (private.coaches_client(private.session_client(session_id)));
create policy client_read on public.exercise_logs for select to authenticated
  using (private.is_my_client(private.session_client(session_id)));

create policy coach_read on public.session_feedback for select to authenticated
  using (private.coaches_client(private.session_client(session_id)));
create policy client_read on public.session_feedback for select to authenticated
  using (private.is_my_client(private.session_client(session_id)));

-- ---------- GRANTS ----------
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public, private to authenticated;
grant execute on all functions in schema private to authenticated;
grant select on public.profiles, public.session_feedback to authenticated;
grant select, insert, update, delete on public.client_private_notes, public.exercises,
  public.programmes, public.programme_weeks, public.training_days, public.prescribed_exercises,
  public.workout_sessions, public.exercise_logs to authenticated;
grant select, delete on public.clients to authenticated;
-- profile_id is deliberately missing: only the database can link a login to a client.
grant insert (coach_id, full_name, email, phone, age, photo_url, sport_objective, training_experience,
  current_goals, weekly_availability, injury_history, start_date, status),
  update (full_name, email, phone, age, photo_url, sport_objective, training_experience,
  current_goals, weekly_availability, injury_history, start_date, status)
  on public.clients to authenticated;

-- Create profiles for any logins that existed before this script.
insert into public.profiles (id) select id from auth.users on conflict do nothing;

commit;
-- PHASE 2 update. Run ONCE in Supabase > SQL Editor, after schema.sql.
begin;

alter table public.clients add column photo_path text;
alter table public.exercises add column video_path text;
grant insert (photo_path), update (photo_path) on public.clients to authenticated;

-- Private file storage (50 MB per video, 5 MB per photo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('exercise-videos', 'exercise-videos', false, 52428800, array['video/mp4','video/quicktime','video/webm']),
  ('client-photos', 'client-photos', false, 5242880, array['image/jpeg','image/png','image/webp']);

-- Videos live in a folder named after the coach
create policy af_video_coach on storage.objects for all to authenticated
  using (bucket_id = 'exercise-videos' and private.is_coach() and split_part(name, '/', 1) = auth.uid()::text)
  with check (bucket_id = 'exercise-videos' and private.is_coach() and split_part(name, '/', 1) = auth.uid()::text);
-- A client can watch a video only if they can see an exercise that uses it
create policy af_video_client on storage.objects for select to authenticated
  using (bucket_id = 'exercise-videos'
    and exists (select 1 from public.exercises e where e.video_path = storage.objects.name));

-- Photos live in a folder named after the client. The clients table rules decide who matches.
create policy af_photo_coach on storage.objects for all to authenticated
  using (bucket_id = 'client-photos' and private.is_coach()
    and exists (select 1 from public.clients c where c.id::text = split_part(storage.objects.name, '/', 1)))
  with check (bucket_id = 'client-photos' and private.is_coach()
    and exists (select 1 from public.clients c where c.id::text = split_part(storage.objects.name, '/', 1)));
create policy af_photo_client on storage.objects for select to authenticated
  using (bucket_id = 'client-photos'
    and exists (select 1 from public.clients c where c.id::text = split_part(storage.objects.name, '/', 1)));

commit;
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
-- PHASE 4 update. Run ONCE in Supabase > SQL Editor, after phase3.sql.
begin;

-- Clients never write to tables directly. These functions are the only things they can change.
create function public.start_workout(sid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.workout_sessions;
begin
  -- "for update" stops two quick taps creating duplicate rows
  select * into s from public.workout_sessions where id = sid for update;
  if not found or not private.is_my_client(s.client_id) then raise exception 'Workout not found'; end if;
  if s.status <> 'scheduled' then return; end if;
  if s.scheduled_date > private.today() then raise exception 'This workout is not due yet'; end if;
  if s.training_day_id is null then raise exception 'This workout is no longer in your programme'; end if;

  -- Until submitted, the copy follows the coach's latest prescription. Ticks are kept.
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

create function public.set_exercise_done(log_id uuid, done boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.exercise_logs l set completed = done
  from public.workout_sessions s
  where l.id = log_id and s.id = l.session_id and s.status = 'scheduled' and private.is_my_client(s.client_id);
  if not found then raise exception 'This exercise cannot be changed'; end if;
end $$;

create function public.complete_workout(sid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.workout_sessions s set status = 'completed', completed_at = now()
  where s.id = sid and s.status = 'scheduled' and s.scheduled_date <= private.today()
    and private.is_my_client(s.client_id)
    and exists (select 1 from public.exercise_logs l where l.session_id = sid and l.completed);
  if not found then raise exception 'Tick at least one exercise before submitting'; end if;
end $$;

revoke execute on function public.start_workout, public.set_exercise_done, public.complete_workout from public, anon;
grant execute on function public.start_workout, public.set_exercise_done, public.complete_workout to authenticated;

-- Clients keep access to videos of exercises in their history
create or replace function private.sees_exercise(eid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.prescribed_exercises pe
     where pe.exercise_id = eid and private.sees_programme(private.day_programme(pe.training_day_id)))
   or exists (select 1 from public.exercise_logs l join public.workout_sessions s on s.id = l.session_id
     where l.prescription->>'exercise_id' = eid::text and private.is_my_client(s.client_id)) $$;

commit;
-- PHASE 5 update. Run ONCE in Supabase > SQL Editor, after phase4.sql.
begin;

alter table public.session_feedback add column reviewed_at timestamptz;
alter table public.session_feedback add constraint feedback_choice_valid
  check (general_feedback is null or general_feedback in ('Great','Good','Okay','Tough','Poor'));

-- The coach can only change "reviewed_at" (marking discomfort as seen)
create policy coach_update on public.session_feedback for update to authenticated
  using (private.coaches_client(private.session_client(session_id)))
  with check (private.coaches_client(private.session_client(session_id)));
grant update (reviewed_at) on public.session_feedback to authenticated;

-- Clients submit feedback only through this function: own, completed workouts, once each.
create function public.submit_feedback(sid uuid, rpe_value int, discomfort boolean,
  details text default null, feedback_choice text default null, extra_comments text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if rpe_value is null or rpe_value not between 1 and 10 then raise exception 'Choose an effort rating from 1 to 10'; end if;
  if discomfort is null then raise exception 'Tell your coach whether you had any discomfort'; end if;
  if feedback_choice is null or feedback_choice not in ('Great','Good','Okay','Tough','Poor') then
    raise exception 'Choose how the session felt'; end if;
  perform 1 from public.workout_sessions s
    where s.id = sid and s.status = 'completed' and private.is_my_client(s.client_id);
  if not found then raise exception 'Workout not found or not completed yet'; end if;
  insert into public.session_feedback (session_id, rpe, had_discomfort, discomfort_details, general_feedback, comments)
  values (sid, rpe_value, discomfort, case when discomfort then nullif(trim(details), '') end,
          feedback_choice, nullif(trim(extra_comments), ''))
  on conflict (session_id) do nothing;
  if not found then raise exception 'Feedback was already submitted for this workout'; end if;
end $$;

revoke execute on function public.submit_feedback from public, anon;
grant execute on function public.submit_feedback to authenticated;

commit;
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
-- PHASE 9 update: a shared exercise library that every coach can see and use, plus the starter list of 67 exercises.
-- Run ONCE in Supabase > SQL Editor, after phase8.sql. Safe to run again (it never adds the same shared exercise twice).
begin;

-- New categories (the old ones stay)
alter table public.exercises drop constraint if exists exercises_category_check;
alter table public.exercises add constraint exercises_category_check check (category in (
  'Lower body','Upper body','Core training','Stability with movement','Plyometrics','Injury prevention / mobility',
  'Change of direction','Strength training','Sprinting','Conditioning','Mobility','Warm-up'));

-- Shared exercises have no single owner
alter table public.exercises add column if not exists is_shared boolean not null default false;
alter table public.exercises alter column coach_id drop not null;
alter table public.exercises drop constraint if exists exercises_owner;
alter table public.exercises add constraint exercises_owner check (is_shared or coach_id is not null);

-- Every coach can READ shared exercises. Only the owner can change their own; nobody can change shared ones through the app.
drop policy if exists coach_read_shared on public.exercises;
create policy coach_read_shared on public.exercises for select to authenticated using (is_shared and private.is_coach());

-- A coach may put their own OR a shared exercise into a programme
create or replace function private.owns_exercise(eid uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.exercises where id = eid and (coach_id = auth.uid() or (is_shared and private.is_coach()))) $$;

create unique index if not exists exercises_shared_name on public.exercises (lower(name)) where is_shared;

insert into public.exercises (name, category, video_url, is_shared, coach_id)
select v.name, v.category, v.url, true, null
from (values
  ('Step ups', 'Lower body', 'https://youtube.com/shorts/Vvctn_iHGtE'),
  ('Reverse Lunges', 'Lower body', 'https://youtube.com/shorts/MmIgaELvPec'),
  ('Hip Thrust', 'Lower body', 'https://youtube.com/shorts/PWfPgzH-r3Y'),
  ('Calf ISO Hold', 'Lower body', 'https://youtube.com/shorts/hPdS4yaBqPU'),
  ('Alt. Lateral Lunges', 'Lower body', 'https://youtube.com/shorts/UVajIVQdkhk'),
  ('Back Squat', 'Lower body', 'https://youtube.com/shorts/5mk4OtPb1S8'),
  ('Front Squat', 'Lower body', 'https://youtube.com/shorts/50z4g58tGBU'),
  ('Glute Bridge', 'Lower body', 'https://youtube.com/shorts/x4EtPhNojTk'),
  ('Long Lever ISO', 'Lower body', 'https://youtube.com/shorts/L6vc4J-DR6U'),
  ('RDL', 'Lower body', 'https://youtube.com/shorts/bzkFa3P5mdY'),
  ('SL Glute Bridge', 'Lower body', 'https://youtube.com/shorts/SFp4yTzYfco'),
  ('SL RDL', 'Lower body', 'https://youtube.com/shorts/HPEJQFdysFw'),
  ('OH Lunges', 'Lower body', 'https://youtube.com/shorts/wwY7ZOJ-jlk'),
  ('Reverse Lunge to Knee Drive', 'Lower body', 'https://youtube.com/shorts/94-pTKKwRww'),
  ('Triceps Pushdown', 'Upper body', 'https://youtube.com/shorts/y-JpJ7OZjZI'),
  ('Kneel Down Shoulder Press', 'Upper body', 'https://youtube.com/shorts/_jI6zhiu7SY'),
  ('BB Curl', 'Upper body', 'https://youtube.com/shorts/6HzMSNnag4U'),
  ('Incline DB Press', 'Upper body', 'https://youtube.com/shorts/4cfSzNtimII'),
  ('Lat Pull Down', 'Upper body', 'https://youtube.com/shorts/TQJsc16L9OI'),
  ('Seated BB Press', 'Upper body', 'https://youtube.com/shorts/ws92QbPLWTs'),
  ('Chest Supported Row', 'Upper body', 'https://youtube.com/shorts/ZHml0dgj4Fk'),
  ('Lateral Raises', 'Upper body', 'https://youtube.com/shorts/LihAx0MEeTI'),
  ('Pec Dec Fly', 'Upper body', 'https://youtube.com/shorts/KISHgQQFx5M'),
  ('Bent Over Reverse Fly', 'Upper body', 'https://youtube.com/shorts/YGa9orJqUkg'),
  ('Incline Curls', 'Upper body', 'https://youtube.com/shorts/8ozGqhaHG5s'),
  ('Wide Grip Row', 'Upper body', 'https://youtube.com/shorts/ITJQ-JGnS68'),
  ('Preacher Curl', 'Upper body', 'https://youtube.com/shorts/2wAPh2A8-Mo'),
  ('Straight Arm to Pulldown', 'Upper body', 'https://youtube.com/shorts/W7MKBOcksm8'),
  ('BB Bent Over Row', 'Upper body', 'https://youtube.com/shorts/CX9ZMwuYIiw'),
  ('Chin Ups', 'Upper body', 'https://youtube.com/shorts/OVQUqKX5fwA'),
  ('DB Bicep Curls', 'Upper body', 'https://youtube.com/shorts/D7LW-khCSzg'),
  ('Knee Pushups', 'Upper body', 'https://youtube.com/shorts/uPL5wn9FhV4'),
  ('Military Press', 'Upper body', 'https://youtube.com/shorts/zbNd_xKTkpk'),
  ('OH Triceps Extension', 'Upper body', 'https://youtube.com/shorts/Udp_Phb92zs'),
  ('Pull Ups', 'Upper body', 'https://youtube.com/shorts/pNYl_rs1NwU'),
  ('Push Ups', 'Upper body', 'https://youtube.com/shorts/pwCfnqQONW0'),
  ('Bird Dog Row', 'Upper body', 'https://youtube.com/shorts/OuL2OCmhOxI'),
  ('Cable Woodchopper', 'Core training', 'https://youtube.com/shorts/DCuDmGl-u3c'),
  ('Russian Twist Advance', 'Core training', 'https://youtube.com/shorts/ntm0LF24hYI'),
  ('Back Hyperextension', 'Core training', 'https://youtube.com/shorts/dOKNOrPIh-Y'),
  ('Leg Wipers', 'Core training', 'https://youtube.com/shorts/Ryv6B0s9C3E'),
  ('Med Ball Twist', 'Core training', 'https://youtube.com/shorts/z_CFiiVNy9Q'),
  ('Palloff press', 'Core training', 'https://youtube.com/shorts/fftWP2b4I6s'),
  ('Touch Plank', 'Core training', 'https://youtube.com/shorts/FOsxTGpwyzo'),
  ('Depth Jumps', 'Plyometrics', 'https://youtube.com/shorts/O1FZMwWBySk'),
  ('Explosive Woodchopper', 'Plyometrics', 'https://youtube.com/shorts/hhyUJjsMEJ4'),
  ('OH Ball Throw', 'Plyometrics', 'https://youtube.com/shorts/3yI8agLZD6s'),
  ('Box Jumps', 'Plyometrics', 'https://youtube.com/shorts/vgR7AyE41UU'),
  ('Triple Broad Jump', 'Plyometrics', 'https://youtube.com/shorts/7BUCyVl1Zvo'),
  ('Lateral Pogo Jumps', 'Plyometrics', 'https://youtube.com/shorts/KUhl-lbySK4'),
  ('Pogo Jumps', 'Plyometrics', 'https://youtube.com/shorts/AvycZpeFZCs'),
  ('Skater Jumps', 'Plyometrics', 'https://youtube.com/shorts/iv72aGrufpI'),
  ('Snap Down to Rebound', 'Plyometrics', 'https://youtube.com/shorts/LL43saomsuQ'),
  ('SL Snap Down', 'Plyometrics', 'https://youtube.com/shorts/IwZ4txGFUm0'),
  ('Snap Down to Rebound (variation 2)', 'Plyometrics', 'https://youtube.com/shorts/kCD5-C6epLI'),
  ('Plate Drop', 'Plyometrics', 'https://youtube.com/shorts/2YHtYxRNLnM'),
  ('Power Pushups', 'Plyometrics', 'https://youtube.com/shorts/ZzZnB1691MA'),
  ('Push Press', 'Plyometrics', 'https://youtube.com/shorts/4xRIR6eTPWc'),
  ('Squat Jumps', 'Plyometrics', 'https://youtube.com/shorts/PyTL743awLU'),
  ('Jump to SL Land', 'Plyometrics', 'https://youtube.com/shorts/yQ2NXRfhapo'),
  ('Resisted Lateral Walks', 'Injury prevention / mobility', 'https://youtube.com/shorts/OV14NNUdQE4'),
  ('Thread the needle', 'Injury prevention / mobility', 'https://youtube.com/shorts/iyqU_FhgI9g'),
  ('Copenhagen Plank', 'Injury prevention / mobility', 'https://youtube.com/shorts/YcuLBvY2AiY'),
  ('Pull to rotate', 'Injury prevention / mobility', 'https://youtube.com/shorts/OKHrijaj4Z4'),
  ('Box Drill 1', 'Change of direction', 'https://youtube.com/shorts/a1neEt7jXQE'),
  ('Sprint to Stop', 'Change of direction', 'https://youtube.com/shorts/HTxfpiJv-GQ'),
  ('Side Shuffle', 'Change of direction', 'https://youtube.com/shorts/GhPCPm8c3Wk')
) as v(name, category, url)
where not exists (select 1 from public.exercises e where e.is_shared and lower(e.name) = lower(v.name));

commit;
