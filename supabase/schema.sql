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
