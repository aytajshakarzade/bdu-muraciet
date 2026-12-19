-- ============================================================================
--  BDU Müraciət Sistemi — Supabase sxemi (PostgreSQL)
-- ============================================================================
--  Bu skripti Supabase Dashboard → SQL Editor açıb BİR DƏFƏ işlədin:
--      https://supabase.com/dashboard/project/oiarsdlsfcrlanjfuwkh/sql/new
--  Skript idempotent-dir: təkrar işlətmək təhlükəsizdir (mövcud məlumat silinmir).
--
--  Nə yaradılır:
--    1. public.profiles        — istifadəçi profilləri (ad, e-poçt, telefon, fakültə…)
--    2. public.user_appeals    — istifadəçi ↔ müraciət əlaqəsi
--    3. auth.users → profiles  — yeni qeydiyyatda profil avtomatik yaranır
--    4. RLS siyasətləri        — hər istifadəçi yalnız öz məlumatını görür/dəyişir
--    5. Storage siyasətləri    — "bdu-muraciet" bucket-i üçün (müraciət JSON-ları,
--                                əlavələr, settings/app.json)
--
--  Qeyd: service_role açarı frontend-də İSTİFADƏ OLUNMUR. Storage əməliyyatları
--  publishable (anon) açarı ilə, aşağıdakı RLS siyasətləri əsasında aparılır.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0) Lazımi sxemlər və rollar (Supabase-də artıq mövcuddur — təhlükəsiz yoxlama)
-- ----------------------------------------------------------------------------
create schema if not exists auth;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end
$$;

-- ============================================================================
-- 1) PROFILES — istifadəçi profil məlumatları
-- ============================================================================
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null default '',
  full_name     text not null default '',
  phone         text not null default '',
  faculty       text not null default '',
  study_level   text not null default '',
  student_id    text not null default '',
  bio           text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.profiles is
  'BDU Müraciət Sistemi — istifadəçi profilləri (auth.users ilə 1:1 əlaqə)';

create index if not exists profiles_email_idx on public.profiles (lower(email));

-- updated_at avtomatik yenilənməsi
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Yeni auth istifadəçisi yarananda profil sətri avtomatik yaradılır
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  display_name text;
begin
  display_name := coalesce(
    nullif(trim(meta ->> 'display_name'), ''),
    nullif(trim(meta ->> 'full_name'), ''),
    nullif(trim(meta ->> 'name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, email, full_name, phone, faculty, study_level, student_id, bio)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(display_name, ''),
    coalesce(meta ->> 'phone', ''),
    coalesce(meta ->> 'faculty', ''),
    coalesce(meta ->> 'study_level', ''),
    coalesce(meta ->> 'student_id', ''),
    coalesce(meta ->> 'bio', '')
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2) USER_APPEALS — istifadəçi ↔ müraciət əlaqəsi
--    (müraciətin özü Storage-da: bdu-muraciet/appeals/<KOD>.json)
-- ============================================================================
create table if not exists public.user_appeals (
  id          bigserial primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  appeal_code text not null check (appeal_code = upper(appeal_code)),
  created_at  timestamptz not null default now(),
  unique (user_id, appeal_code)
);

comment on table public.user_appeals is
  'İstifadəçinin göndərdiyi müraciətlərin kodları (şəxsi hesabdakı «Müraciətlərim»)';

create index if not exists user_appeals_user_idx on public.user_appeals (user_id);
create index if not exists user_appeals_code_idx on public.user_appeals (appeal_code);

-- ============================================================================
-- 3) Mövcud istifadəçilər üçün profil sətirlərini tamamla
-- ============================================================================
insert into public.profiles (id, email, full_name)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(u.email, ''), '@', 1)
  )
from auth.users u
on conflict (id) do nothing;

-- ============================================================================
-- 4) RLS — sətir səviyyəli təhlükəsizlik (hər istifadəçi yalnız öz sətrini görür)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.user_appeals enable row level security;

-- profiles: yalnız öz profili (auth.uid() = id)
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- user_appeals: yalnız öz müraciət kodları
drop policy if exists user_appeals_select_own on public.user_appeals;
create policy user_appeals_select_own on public.user_appeals
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists user_appeals_insert_own on public.user_appeals;
create policy user_appeals_insert_own on public.user_appeals
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists user_appeals_delete_own on public.user_appeals;
create policy user_appeals_delete_own on public.user_appeals
  for delete to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 5) İcazələr (Supabase-də default grant-lar var; açıq şəkildə təkrar verilir)
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.user_appeals to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ============================================================================
-- 6) STORAGE — "bdu-muraciet" bucket-i üçün RLS siyasətləri
--    Saytın işləməsi üçün publishable (anon) açarı ilə aşağıdakı əməliyyatlar
--    lazımdır:
--      • appeals/<KOD>.json            — oxumaq, yaratmaq, yeniləmək, silmək
--      • attachments/<KOD>/<fayl>      — yükləmək, oxumaq (imzalı link), silmək
--      • settings/app.json             — oxumaq, yazmaq
--    Siyasətlər YALNIZ "bdu-muraciet" bucket-i ilə məhdudlaşır.
-- ============================================================================
do $$
begin
  -- RLS-in aktiv olduğundan əmin ol (Supabase-də standart olaraq aktivdir)
  begin
    alter table storage.objects enable row level security;
  exception when insufficient_privilege then
    raise notice 'storage.objects üçün RLS-i aktiv etmək mümkün olmadı (artıq aktivdir).';
  end;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'bdu_muraciet_select'
  ) then
    execute $pol$
      create policy bdu_muraciet_select on storage.objects
        for select to anon, authenticated
        using (bucket_id = 'bdu-muraciet')
    $pol$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'bdu_muraciet_insert'
  ) then
    execute $pol$
      create policy bdu_muraciet_insert on storage.objects
        for insert to anon, authenticated
        with check (bucket_id = 'bdu-muraciet')
    $pol$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'bdu_muraciet_update'
  ) then
    execute $pol$
      create policy bdu_muraciet_update on storage.objects
        for update to anon, authenticated
        using (bucket_id = 'bdu-muraciet')
        with check (bucket_id = 'bdu-muraciet')
    $pol$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'bdu_muraciet_delete'
  ) then
    execute $pol$
      create policy bdu_muraciet_delete on storage.objects
        for delete to anon, authenticated
        using (bucket_id = 'bdu-muraciet')
    $pol$;
  end if;
exception when insufficient_privilege then
  raise notice 'Storage siyasətlərini SQL ilə yaratmaq mümkün olmadı. Supabase Dashboard → Storage → Policies bölməsindən "bdu-muraciet" bucket-i üçün SELECT/INSERT/UPDATE/DELETE siyasətlərini anon və authenticated rollarına əlavə edin.';
end
$$;

-- ============================================================================
-- 7) Yoxlama (nəticə cədvəli qaytarır)
-- ============================================================================
select
  (select count(*) from public.profiles)      as profiles,
  (select count(*) from public.user_appeals)  as user_appeals,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in ('profiles', 'user_appeals')) as public_policies,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'bdu_muraciet_%') as storage_policies;
