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
