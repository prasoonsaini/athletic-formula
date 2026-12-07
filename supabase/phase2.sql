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
