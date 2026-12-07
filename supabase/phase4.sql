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
