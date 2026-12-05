-- Run after auth_stub.sql and the migrations. Any failed expectation aborts with an error.
\set ON_ERROR_STOP on
set client_min_messages = warning;

create schema test;
create function test.expect_error(q text, label text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    return;
  end;
  raise exception 'EXPECTED ERROR but succeeded: %', label;
end $$;
create function test.expect(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
end $$;
grant usage on schema test to anon, authenticated;
grant execute on all functions in schema test to anon, authenticated;

-- Users: alice, bob, carol (private), dave. Bob asks for alice's username, so he gets a generated one.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"username":"alice"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"username":"ALICE"}'),
  ('00000000-0000-0000-0000-00000000000c', '{"username":"carol"}'),
  ('00000000-0000-0000-0000-00000000000d', '{"username":"x!"}');
select test.expect((select username from profiles where id = '00000000-0000-0000-0000-00000000000a') = 'alice', 'signup keeps a valid username');
select test.expect((select username from profiles where id = '00000000-0000-0000-0000-00000000000b') like 'user\_%', 'taken username falls back');
select test.expect((select username from profiles where id = '00000000-0000-0000-0000-00000000000d') like 'user\_%', 'invalid username falls back');
update profiles set is_private = true where username = 'carol';

-- ── alice ──
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into library_entries (media, status, rating) values
  ('{"kind":"anime","id":"1","title":"Cowboy Bebop","poster":"https://s4.anilist.co/x.jpg"}', 'completed', 10);
insert into diary_entries (id, media, watched_on, rating, review) values
  ('11111111-1111-1111-1111-111111111111', '{"kind":"anime","id":"1","title":"Cowboy Bebop"}', current_date, 10, 'See you space cowboy');
insert into lists (id, name) values ('22222222-2222-2222-2222-222222222222', 'Public list');
insert into lists (id, name, is_public) values ('33333333-3333-3333-3333-333333333333', 'Secret list', false);
insert into list_items (list_id, media) values ('22222222-2222-2222-2222-222222222222', '{"kind":"movie","id":"496243","title":"Parasite"}');
select test.expect_error($q$insert into library_entries (media, status) values ('{"kind":"anime","id":"2","title":"X","poster":"https://evil.example/a.png"}', 'planning')$q$, 'poster from unknown host');
select test.expect_error($q$insert into library_entries (media, status) values ('{"kind":"book","id":"2","title":"X"}', 'planning')$q$, 'unknown media kind');
select test.expect_error($q$insert into library_entries (media, status) values ('{"kind":"anime","id":"2","title":"X"}', 'binging')$q$, 'unknown status');
select test.expect_error($q$insert into library_entries (media, status, rating) values ('{"kind":"anime","id":"2","title":"X"}', 'planning', 11)$q$, 'rating above 10');
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"anime","id":"2","title":"X"}', current_date + 30)$q$, 'diary date in the future');
-- Top four cap
insert into library_entries (media, status, favorite) select jsonb_build_object('kind','anime','id',g::text,'title','T'||g), 'completed', true from generate_series(100,103) g;
select test.expect_error($q$insert into library_entries (media, status, favorite) values ('{"kind":"anime","id":"104","title":"Fifth"}', 'completed', true)$q$, 'fifth favourite');
select test.expect_error($q$update profiles set id = '00000000-0000-0000-0000-0000000000ff' where username = 'alice'$q$, 'changing profile id');
select test.expect_error($q$update profiles set username = 'Bad Name' where username = 'alice'$q$, 'invalid username on update');
update profiles set bio = 'Space westerns' where username = 'alice';
commit;

-- ── carol (private) ──
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into diary_entries (id, media, watched_on, review) values
  ('44444444-4444-4444-4444-444444444444', '{"kind":"movie","id":"1","title":"Private watch"}', current_date, 'secret');
select test.expect((select count(*) from diary_entries where user_id = auth.uid()) = 1, 'private user sees own diary');
commit;

-- ── bob ──
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select test.expect((select count(*) from diary_entries where id = '11111111-1111-1111-1111-111111111111') = 1, 'bob sees alice''s public diary');
select test.expect((select count(*) from diary_entries where id = '44444444-4444-4444-4444-444444444444') = 0, 'bob cannot see carol''s private diary');
select test.expect((select count(*) from lists where id = '33333333-3333-3333-3333-333333333333') = 0, 'bob cannot see alice''s secret list');
select test.expect((select count(*) from list_items where list_id = '22222222-2222-2222-2222-222222222222') = 1, 'bob sees items on alice''s public list');
select test.expect_error($q$insert into library_entries (user_id, media, status) values ('00000000-0000-0000-0000-00000000000a', '{"kind":"anime","id":"9","title":"Forged"}', 'planning')$q$, 'insert as someone else');
select test.expect_error($q$insert into list_items (list_id, media) values ('22222222-2222-2222-2222-222222222222', '{"kind":"anime","id":"9","title":"Forged"}')$q$, 'add item to someone else''s list');
update library_entries set rating = 1 where user_id = '00000000-0000-0000-0000-00000000000a';
delete from diary_entries where id = '11111111-1111-1111-1111-111111111111';
update profiles set bio = 'hacked' where username = 'alice';
insert into library_entries (media, status) values ('{"kind":"anime","id":"5","title":"Mine"}', 'planning');
select test.expect_error($q$update library_entries set user_id = '00000000-0000-0000-0000-00000000000a' where media_key = 'anime:5'$q$, 'hand an entry to someone else');
insert into follows (followee_id) values ('00000000-0000-0000-0000-00000000000a');
select test.expect_error($q$insert into follows (followee_id) values ('00000000-0000-0000-0000-00000000000b')$q$, 'follow yourself');
select test.expect_error($q$insert into follows (follower_id, followee_id) values ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a')$q$, 'follow on behalf of someone else');
insert into review_likes (diary_id) values ('11111111-1111-1111-1111-111111111111');
insert into review_comments (id, diary_id, body) values ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'Bang.');
select test.expect_error($q$insert into review_comments (diary_id, body) values ('44444444-4444-4444-4444-444444444444', 'peek')$q$, 'comment on a private review');
select test.expect_error($q$insert into review_likes (diary_id) values ('44444444-4444-4444-4444-444444444444')$q$, 'like a private review');
select test.expect_error($q$insert into review_comments (diary_id, body) values ('11111111-1111-1111-1111-111111111111', '   ')$q$, 'blank comment');
select test.expect_error($q$update review_comments set body = 'edited' where id = '55555555-5555-5555-5555-555555555555'$q$, 'editing a comment');
commit;
-- Bob's silent writes changed nothing.
select test.expect((select rating from library_entries where media_key = 'anime:1') = 10, 'bob could not change alice''s rating');
select test.expect((select count(*) from diary_entries where id = '11111111-1111-1111-1111-111111111111') = 1, 'bob could not delete alice''s diary');
select test.expect((select bio from profiles where username = 'alice') = 'Space westerns', 'bob could not edit alice''s profile');

-- ── hardening (from the security audit) ──
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"movie","id":"5","title":{"x":1}}', current_date)$q$, 'object as title');
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"movie","id":"5","title":"T","year":"1999"}', current_date)$q$, 'string as year');
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"movie","id":"5","title":"T","genres":[{"a":1}]}', current_date)$q$, 'object as genre');
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"movie","id":"5","title":"T","extra":1}', current_date)$q$, 'unknown media key');
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"movie","id":5,"title":"T"}', current_date)$q$, 'numeric id');
-- A full media snapshot is still accepted.
insert into diary_entries (id, media, watched_on, created_at) values ('66666666-6666-6666-6666-666666666666',
  '{"kind":"movie","id":"5","title":"T","year":1999,"poster":null,"format":"Movie","runtime":90,"episodes":null,"genres":["Drama"],"score":7.5}', current_date, '2999-01-01');
select test.expect((select created_at <= now() from diary_entries where id = '66666666-6666-6666-6666-666666666666'), 'future created_at is clamped');
update diary_entries set created_at = '1970-01-01', review = 'edited' where id = '66666666-6666-6666-6666-666666666666';
select test.expect((select created_at > '2000-01-01' from diary_entries where id = '66666666-6666-6666-6666-666666666666'), 'created_at fixed after insert');
insert into diary_entries (media, watched_on, created_at) values ('{"kind":"movie","id":"6","title":"Old"}', '2015-03-01', '2015-03-01');
select test.expect((select created_at::date = '2015-03-01' from diary_entries where media_key = 'movie:6'), 'imported past dates are kept');
-- Comments: server time, and rate-limited.
insert into review_comments (diary_id, body, created_at) values ('11111111-1111-1111-1111-111111111111', 'hi', '1970-01-01');
select test.expect((select min(created_at) > now() - interval '1 minute' from review_comments where user_id = auth.uid()), 'comment time comes from the server');
insert into review_comments (diary_id, body) select '11111111-1111-1111-1111-111111111111', 'c' || g from generate_series(1, 9) g;
select test.expect_error($q$insert into review_comments (diary_id, body) values ('11111111-1111-1111-1111-111111111111', 'spam')$q$, 'eleventh comment in a minute');
-- Lists: per-person cap, and the item cap can't be dodged by moving items between lists.
select test.expect_error($q$insert into lists (name) select 'L' || g from generate_series(1, 501) g$q$, 'more than 500 lists');
insert into lists (id, name) values ('77777777-7777-7777-7777-777777777777', 'Full'), ('88888888-8888-8888-8888-888888888888', 'Other');
insert into list_items (list_id, media) select '77777777-7777-7777-7777-777777777777', jsonb_build_object('kind','anime','id',g::text,'title','T') from generate_series(1, 1000) g;
insert into list_items (list_id, media) values ('88888888-8888-8888-8888-888888888888', '{"kind":"anime","id":"5000","title":"T"}');
select test.expect_error($q$update list_items set list_id = '77777777-7777-7777-7777-777777777777' where list_id = '88888888-8888-8888-8888-888888888888'$q$, 'moving items into a full list');
-- Names.
select test.expect_error($q$update profiles set username = 'admin' where id = auth.uid()$q$, 'reserved username');
select test.expect_error($q$update profiles set username = 'kinoko_staff' where id = auth.uid()$q$, 'reserved username prefix');
select test.expect_error($q$update profiles set display_name = E'Kinoko‮Staff' where id = auth.uid()$q$, 'bidi override in display name');
update profiles set bio = E'line one\nline two' where id = auth.uid();
-- Private people can't be followed.
select test.expect_error($q$insert into follows (followee_id) values ('00000000-0000-0000-0000-00000000000c')$q$, 'following a private profile');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
insert into follows (followee_id) values ('00000000-0000-0000-0000-00000000000a');
insert into review_likes (diary_id) values ('11111111-1111-1111-1111-111111111111');
commit;
begin;
set local role anon;
select test.expect((select count(*) from follows where follower_id = '00000000-0000-0000-0000-00000000000c') = 0, 'a private person''s follows are hidden');
select test.expect((select count(*) from review_likes where user_id = '00000000-0000-0000-0000-00000000000c') = 0, 'a private person''s likes are hidden');
commit;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select test.expect((select count(*) from follows where follower_id = '00000000-0000-0000-0000-00000000000c') = 1, 'you can see who follows you');
delete from follows where follower_id = '00000000-0000-0000-0000-00000000000c';
commit;
select test.expect((select count(*) from follows where follower_id = '00000000-0000-0000-0000-00000000000c') = 0, 'you can remove a follower');
delete from review_likes where user_id = '00000000-0000-0000-0000-00000000000c';
delete from review_comments where user_id = '00000000-0000-0000-0000-00000000000d';
delete from diary_entries where user_id = '00000000-0000-0000-0000-00000000000d';
delete from lists where user_id = '00000000-0000-0000-0000-00000000000d';

-- ── dave cannot delete bob's comment; alice (review owner) can ──
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', true);
delete from review_comments where id = '55555555-5555-5555-5555-555555555555';
commit;
select test.expect((select count(*) from review_comments) = 1, 'dave could not delete bob''s comment');
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
delete from review_comments where id = '55555555-5555-5555-5555-555555555555';
commit;
select test.expect((select count(*) from review_comments) = 0, 'review owner removed a comment on their review');

-- ── anonymous visitor ──
begin;
set local role anon;
select test.expect((select count(*) from diary_entries) = 1, 'anon sees only public diaries');
select test.expect((select count(*) from profiles) = 4, 'anon sees profiles');
select test.expect_error($q$insert into diary_entries (media, watched_on) values ('{"kind":"anime","id":"1","title":"X"}', current_date)$q$, 'anon write');
select test.expect_error($q$insert into follows (follower_id, followee_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$q$, 'anon follow');
commit;

-- Deleting an auth user removes everything they own.
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select test.expect((select count(*) from library_entries where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'account deletion cascades');
select test.expect((select count(*) from follows) = 0, 'follows removed with account');

\echo ALL RLS TESTS PASSED
