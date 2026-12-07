-- OPTIONAL: adds a starter exercise library to your coach account. Replace the email, run once.
insert into public.exercises (coach_id, name, category, equipment, instructions, coaching_cues)
select p.id, v.name, v.category, v.equipment, v.instructions, v.cues
from public.profiles p join auth.users u on u.id = p.id,
(values
 ('Back Squat','Strength training','Barbell, rack','Bar on upper back, squat to parallel or below, drive up.','Brace core. Knees track over toes. Drive the floor away.'),
 ('Romanian Deadlift','Strength training','Barbell','Hinge at the hips with soft knees, lower to mid-shin, stand tall.','Bar close to legs. Flat back. Squeeze glutes at the top.'),
 ('Bench Press','Strength training','Barbell, bench','Lower the bar to the chest with control, press to lockout.','Shoulder blades back and down. Feet planted.'),
 ('Box Jump','Plyometrics','Plyo box','Jump onto the box with both feet, land softly, step down.','Swing arms. Land quiet. Reset each rep.'),
 ('Broad Jump','Plyometrics','None','Jump forward as far as possible and stick the landing.','Load the hips. Explode through the toes.'),
 ('30 m Sprint','Sprinting','Cones, open space','Sprint at maximal effort for 30 metres from a standing or 2-point start.','Strong first steps. Tall by 20 m. Relax the face.'),
 ('Flying 20 m','Sprinting','Cones, open space','Build up for 20 m, then sprint 20 m at top speed.','Relaxed build-up. Fast feet. Stay tall.'),
 ('5-10-5 Shuttle','Change of direction','Cones','Sprint 5 yd, change direction, 10 yd, change direction, 5 yd.','Low hips. Push off the outside foot. Eyes up.'),
 ('Tempo Run 100 m','Conditioning','Track or field','Run at about 70 percent effort over 100 m, walk back for recovery.','Smooth and controlled. Same pace each rep.'),
 ('Assault Bike Intervals','Conditioning','Air bike','Work hard for the set time, then recover as prescribed.','Push and pull the handles. Breathe steadily.'),
 ('90/90 Hip Mobility','Mobility','None','Sit in the 90/90 position and rotate between sides.','Tall chest. Move slowly. Breathe.'),
 ('World''s Greatest Stretch','Warm-up','None','Lunge, rotate the chest to the sky, hamstring stretch, repeat each side.','Slow and controlled. Open the chest.'),
 ('Dead Bug','Core training','None','Lie on your back, lower opposite arm and leg while the back stays flat.','Ribs down. Move slowly. Exhale on the way out.'),
 ('Pallof Press','Core training','Cable or band','Press the handle straight out and resist rotation.','Hips square. Tall posture.')
) as v(name, category, equipment, instructions, cues)
where lower(u.email) = lower('coach@example.com') and p.role = 'coach';
