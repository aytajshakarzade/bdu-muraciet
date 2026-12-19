-- Run ONLY after backing up existing data and setting server-only SUPABASE_SECRET_KEY.
-- Legacy appeals/attachments/settings are archived: never restore public bucket access.
begin;
drop policy if exists desk_server_only on storage.objects;
drop policy if exists bdu_private_bucket on storage.objects;
create policy bdu_private_bucket on storage.objects as restrictive
 for all to anon, authenticated using (bucket_id <> 'bdu-muraciet')
 with check (bucket_id <> 'bdu-muraciet');
drop policy if exists bdu_muraciet_select on storage.objects;
drop policy if exists bdu_muraciet_insert on storage.objects;
drop policy if exists bdu_muraciet_update on storage.objects;
drop policy if exists bdu_muraciet_delete on storage.objects;
update storage.buckets set public=false where id='bdu-muraciet';
-- Browser-created links are no longer a source of ownership.
drop policy if exists user_appeals_insert_own on public.user_appeals;
revoke insert, update on public.user_appeals from authenticated;
commit;
