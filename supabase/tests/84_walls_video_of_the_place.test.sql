-- Display Walls · tests 84 (20261228100000_wall_video_of_the_place.sql).
--
-- THE BUCKET LETS A VIDEO IN: mp4, mov and webm beside what it took before,
-- each listed once, and nothing it took is gone.

begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select ok(
  (select allowed_mime_types @> array['video/mp4', 'video/quicktime', 'video/webm']
     from storage.buckets where id = 'walls'),
  'a video from a phone, from WhatsApp or from a browser is let in');
select ok(
  (select allowed_mime_types @> array['image/jpeg', 'image/heic', 'application/pdf', 'text/csv',
                                      'application/octet-stream']
     from storage.buckets where id = 'walls'),
  'and everything it took before is still let in');
select is(
  (select count(*) - count(distinct t) from storage.buckets b, unnest(b.allowed_mime_types) t where b.id = 'walls'),
  0::bigint, 'no type is listed twice');
select is(
  (select file_size_limit from storage.buckets where id = 'walls'), 52428800::bigint,
  'the 50 MB a file holds for a video too');

select * from finish();
rollback;
