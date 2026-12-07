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
