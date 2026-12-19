-- First set SUPABASE_SECRET_KEY (sb_secret_...) ONLY on the Render web
-- service bdu-muraciet-desk, redeploy, verify list/create/update, then run
-- in Supabase SQL Editor as the project owner. Never add the key to Git,
-- the static site's build, a frontend config or the browser.
-- Blocks public clients even when legacy permissive bucket policies exist.
begin;
drop policy if exists desk_server_only on storage.objects;
create policy desk_server_only on storage.objects as restrictive
for all to anon, authenticated
using (bucket_id <> 'bdu-muraciet' or name not like 'desk-v1/%')
with check (bucket_id <> 'bdu-muraciet' or name not like 'desk-v1/%');
commit;
