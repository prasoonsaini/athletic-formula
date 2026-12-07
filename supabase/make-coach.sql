-- Run AFTER creating your own login (Authentication > Users > Add user). Replace the email with yours.
update public.profiles set role = 'coach', full_name = 'Coach'
where id = (select id from auth.users where lower(email) = lower('you@example.com'));

-- Should show one row with role = coach
select u.email, p.role from public.profiles p join auth.users u on u.id = p.id where p.role = 'coach';
