-- Display Walls — A VIDEO OF THE PLACE (asked on 23 Dec 2026: "eu tenho um
-- arquivo de vídeo pra o pessoal ver o ambiente, só que só vai foto").
--
-- Step 1's photos take a short video beside them. The bucket lists the types
-- it lets in, and no video was among them: what a phone and WhatsApp hand over
-- (mp4, mov) and what a browser records (webm) are added. Its 50 MB a file
-- holds for a video as for anything else. Which drawer takes one is the
-- screen's to say (files.ts, takesVideo), as it is for a PDF among photos.

update storage.buckets b
   set allowed_mime_types = b.allowed_mime_types || (
         select coalesce(array_agg(t order by t), '{}')
           from unnest(array['video/mp4', 'video/quicktime', 'video/webm']) t
          where not (t = any (b.allowed_mime_types)))
 where b.id = 'walls';
