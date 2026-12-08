# Athletic Formula

A strength and conditioning coaching app: coach and client logins, exercise library, programme builder,
workout logging, RPE/pain feedback, history and an adherence dashboard. Installable on phones (PWA).

Stack: React + Vite + Tailwind, Supabase (login, database, Row Level Security, file storage), Vercel.

## 1. Run it on your computer

1. Unzip this folder. It is a complete project, so the easiest route is to use it as a NEW folder
   (if you keep your old project, copy `src`, `public`, `supabase`, `index.html`, `package.json`,
   `vite.config.js`, `vercel.json` over it).
2. In the folder: `npm install`
3. Supabase (supabase.com) > create a project, then:
   - SQL Editor: paste ALL of `supabase/all-in-one.sql` and Run (once).
     Already ran phases 1 to 5 earlier? Run `supabase/phase6.sql`, then `supabase/phase7.sql`, `phase8.sql` and `phase9.sql` (it converts your existing
     weekday programmes to Day 1, Day 2... automatically, nothing is lost).
     IMPORTANT: also replace your whole `src` folder, not just some files.
   - Authentication > Users > Add user: your email + password, tick Auto Confirm.
   - SQL Editor: edit your email into `supabase/make-coach.sql` and run it. You are now the coach.
   - Optional: `supabase/sample-exercises.sql` (edit the email) adds 14 starter exercises.
   - Authentication > URL Configuration: Site URL `http://localhost:5173`, and add
     `http://localhost:5173/set-password` under Redirect URLs.
   - Authentication > sign-in settings (Email): keep "Confirm email" ON.
4. Copy `.env.example` to `.env.local`, fill in the Project URL and the PUBLISHABLE key
   (Settings > API Keys). NEVER use the secret / service_role key in this app.
5. `npm run dev` and open http://localhost:5173

## 2. Add clients
1. Coach > Clients > Add client (use the client's real email).
2. Create their login: Supabase > Authentication > Users > Add user (same email, a password, Auto Confirm).
   They are linked automatically. Or they can press "New client? Create your account" on the sign-in
   page with that same email, once your email service (below) is set up.
3. Tell the client the app link and their password. They can change it under "My profile".

## 3. Put it online (Vercel) and install on phones
1. Put the project on GitHub, then vercel.com > Add New Project > import it.
2. Add the two environment variables from `.env.local` in Vercel, then Deploy.
3. In Supabase > Authentication > URL Configuration: set Site URL to your Vercel address and add
   `https://YOUR-ADDRESS/set-password` to Redirect URLs.
4. Send clients the link. Android/Chrome: an "Install" banner appears. iPhone: Share > Add to Home Screen.

## 4. Email (needed for real clients)
Supabase's built-in email is for testing only (about 2 emails per hour, team members only).
Before using sign-up or "Forgot password" with real clients, connect Resend or Brevo under
Authentication > SMTP Settings. Creating logins with "Add user" needs no email.

## 5. How the main features work
- **Programmes:** weeks > training days > warm-up and main exercises. Each exercise has sets, reps,
  load, duration, distance, work:rest, rest and instructions (formats for lifting, sprints,
  conditioning, timed work). Duplicate days or weeks, copy a block, or save templates.
- **Assigning:** pick a start date. Week 1 is the 7 days from the start date; each session falls on its weekday.
  The previous block is kept as read-only history. Editing a live block updates today's and future workouts.
- **Client workouts:** Start Workout > tick exercises (saved instantly) > Submit > feedback (RPE 1 to 10,
  pain yes/no with details, how it felt, comments). Submitted workouts are frozen.
- **Adherence statuses** (last 14 days; one missed workout never changes a status):
  - Follow-up required: unreviewed pain/discomfort, 3+ missed workouts, or RPE 9+ in the last 3 sessions.
  - Needs attention: 2 missed workouts, RPE 8+ in the last 3 sessions, or 2+ completed workouts with no feedback.
  - On track: everything else. Mark reported discomfort "reviewed" to clear it.
- **Deleting a client** permanently removes everything, including their login. "Inactive" keeps the history.
- Times use India time (Asia/Kolkata). To change it, edit `private.today()` in the SQL.

## 6. Files
`supabase/` SQL (all-in-one.sql is schema + phases 2 to 5), `src/` the app, `public/` PWA files and icons.


## How programmes work now (final update)
- No weekdays. A programme is Week 1, Week 2... and each week has its own number of days (Day 1, Day 2...).
- Create: pick number of weeks and days per week, then change any single week if needed.
- In the builder: "Days this week" changes a week's day count; "Duplicate" copies a day;
  "Duplicate week" copies a whole week right after it; "Copy to another week" sends one day elsewhere.
- Assigning picks a start date. Week 1 is the 7 days from that date, Week 2 the next 7, and so on.
  The client does a week's days in any order, on any day inside that week.
- A workout counts as missed only after its whole week has ended (one missed workout never marks a client as failing).

## Notifications (phase 7)
Clients get a bell in the top bar (with an unread count) and a Notifications page. They are in-app only, not phone push or email.
- Coach assigns a programme: "New programme".
- Coach adds a week or a day to a live programme: "A new week was added" / "Week N was updated".
- After each finished workout: "2 workouts left this week", then "1 workout left", then "Week complete".
- Once a day, when the client opens the app, while workouts are still open: "3 workouts left this week".

## Phone notifications (phase 8) - one-time setup
Notifications then arrive on the client's phone even when the app is closed. Clients turn them on once
(Notifications page > "Turn on"). Needs Supabase + Node on your computer.

1. SQL Editor: run `supabase/phase8.sql`.
2. In the project folder, make your VAPID keys (the app's notification ID card):
   `npx web-push generate-vapid-keys`   (copy both keys)
3. Put the PUBLIC key in `.env.local` as `VITE_VAPID_PUBLIC_KEY=...`, and add the same variable in Vercel > Settings > Environment Variables, then redeploy.
4. Install the Supabase CLI (`npm i -g supabase`), then in the project folder:
   - `supabase login` and `supabase link --project-ref YOUR-PROJECT-REF`
   - `supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com`
   - `supabase functions deploy send-push`
5. Supabase dashboard > Database > Webhooks > Create: table `notifications`, event `Insert`,
   type "Supabase Edge Functions", function `send-push`. Save.
6. Daily reminders without the client opening the app (optional): Database > Extensions > enable `pg_cron`, then in the SQL Editor run
   `select cron.schedule('daily-workout-reminders', '30 3 * * *', $$select public.create_all_reminders()$$);`
   (03:30 UTC = 9:00 AM India time. Change the time if you like.)

On iPhone (iOS 16.4+): the client must first Add to Home Screen, open the app from that icon, then tap "Turn on".
Android/Chrome works straight from the browser. Never put the VAPID PRIVATE key in the app or in `.env.local`.

## Shared exercise library (phase 9)
`supabase/phase9.sql` adds 67 starter exercises (name, category, YouTube link) that every coach sees, including coaches added later.
They show a "Shared" tag, can be used in any programme, and cannot be edited or deleted from the app. "Make my own copy" gives a coach an editable version.
To add more shared exercises later, add rows with `is_shared = true` and `coach_id = null` in the SQL Editor (or send me the updated sheet).
