/**
 * BDU Müraciət Sistemi — kimlik doğrulama qatı (Supabase Auth)
 * ------------------------------------------------------------------
 *   • Qeydiyyat (e-poçt + şifrə)
 *   • Giriş / çıxış
 *   • Sessiyanın saxlanması (localStorage) və avtomatik yenilənməsi
 *   • Şifrə bərpası (e-poçt linki → yeni şifrə)
 *   • Profil (public.profiles cədvəli, RLS ilə)
 *
 * Bütün xətalar istifadəçi üçün aydın Azərbaycanca mesajlara çevrilir.
 */
import { CONFIG } from './config.js';
import { getSupabase, supabaseUnavailableReason } from './supabase.js';
import { t } from './i18n/index.js';

const authState = {
  ready: false,
  available: true,
  session: null,
  user: null,
  profile: null,
  profileTableMissing: false,
  recovery: false
};

const listeners = new Set();

export function getAuthState() {
  return authState;
}

export function subscribeAuth(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try {
      fn(authState);
    } catch (err) {
      console.error('auth listener xətası:', err);
    }
  }
}

function redirectUrl() {
  const origin = typeof location !== 'undefined' ? location.origin : '';
  return `${origin}${CONFIG.auth.redirectPath || '/'}`;
}

/* ------------------------------------------------------------------ */
/* Xəta mesajları                                                      */
/* ------------------------------------------------------------------ */

export function translateAuthError(error) {
  const code = String(error?.code || error?.error_code || '').toLowerCase();
  const message = String(error?.message || error?.msg || '').toLowerCase();

  if (code === 'invalid_credentials' || /invalid login credentials|invalid_credentials/.test(message)) {
    return t('auth.err.invalidCredentials');
  }
  if (code === 'email_not_confirmed' || /email not confirmed/.test(message)) {
    return t('auth.err.emailNotConfirmed');
  }
  if (code === 'user_already_exists' || code === 'email_exists' || /already been registered|already registered|already exists/.test(message)) {
    return t('auth.err.userExists');
  }
  if (code === 'weak_password' || /password should be at least|weak password/.test(message)) {
    return t('auth.err.weakPassword', { n: CONFIG.auth.minPasswordLength });
  }
  if (code === 'email_address_invalid' || /email address .* is invalid|unable to validate email address/.test(message)) {
    return t('auth.err.emailInvalid');
  }
  if (code === 'email_address_not_authorized' || /not authorized/.test(message)) {
    return t('auth.err.emailNotAuthorized');
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || /rate limit|too many requests/.test(message)) {
    return t('auth.err.rateLimit');
  }
  if (code === 'signup_disabled' || /signups not allowed/.test(message)) {
    return t('auth.err.signupDisabled');
  }
  if (code === 'otp_expired' || /link is invalid or has expired|expired/.test(message)) {
    return t('auth.err.otpExpired');
  }
  if (code === 'session_not_found' || code === 'refresh_token_not_found' || /session.*not found/.test(message)) {
    return t('auth.err.sessionNotFound');
  }
  if (code === 'same_password' || /should be different from the old password/.test(message)) {
    return t('auth.err.samePassword');
  }
  if (code === 'reauthentication_needed') {
    return t('auth.err.reauthNeeded');
  }
  if (error?.name === 'AuthRetryableFetchError' || /failed to fetch|network|load failed/.test(message)) {
    return t('auth.err.network');
  }
  if (!message) return t('auth.err.generic');
  return error?.message || t('auth.err.generic');
}

function fail(error) {
  return { ok: false, message: translateAuthError(error), code: error?.code || '', raw: error };
}

/* ------------------------------------------------------------------ */
/* Profil                                                              */
/* ------------------------------------------------------------------ */

function isMissingTableError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  return code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(message);
}

function profileFromUser(user) {
  const meta = user?.user_metadata || {};
  const email = user?.email || '';
  return {
    id: user?.id || '',
    email,
    full_name: meta.display_name || meta.full_name || meta.name || (email ? email.split('@')[0] : ''),
    phone: meta.phone || '',
    faculty: meta.faculty || '',
    study_level: meta.study_level || '',
    student_id: meta.student_id || '',
    bio: meta.bio || '',
    created_at: user?.created_at || '',
    updated_at: user?.updated_at || ''
  };
}

/** Cari istifadəçinin profilini oxuyur (yoxdursa auth metadata-dan qurur). */
export async function refreshProfile() {
  const sb = getSupabase();
  const user = authState.user;
  if (!sb || !user) {
    authState.profile = null;
    return null;
  }
  const { data, error } = await sb
    .from(CONFIG.supabase.tables.profiles)
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      authState.profileTableMissing = true;
      authState.profile = profileFromUser(user);
      return authState.profile;
    }
    authState.profile = profileFromUser(user);
    return authState.profile;
  }

  authState.profileTableMissing = false;

  if (!data) {
    // Trigger işləməyibsə profili burada yaradırıq (RLS: yalnız öz id-si).
    const fallback = profileFromUser(user);
    const { data: inserted, error: insertError } = await sb
      .from(CONFIG.supabase.tables.profiles)
      .upsert(
        {
          id: user.id,
          email: fallback.email,
          full_name: fallback.full_name,
          phone: fallback.phone,
          faculty: fallback.faculty,
          study_level: fallback.study_level,
          student_id: fallback.student_id,
          bio: fallback.bio
        },
        { onConflict: 'id' }
      )
      .select('*')
      .maybeSingle();
    if (!insertError && inserted) {
      authState.profile = inserted;
    } else {
      authState.profile = fallback;
    }
    return authState.profile;
  }

  authState.profile = data;
  return authState.profile;
}

/** Profili yeniləyir (ad, telefon, fakültə, təhsil səviyyəsi, tələbə ID, bio). */
export async function updateProfile(patch) {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: supabaseUnavailableReason() || 'Supabase əlçatan deyil.' };
  if (!authState.user) return { ok: false, message: t('account.tab.login') };

  const user = authState.user;
  const clean = {
    full_name: String(patch?.full_name ?? '').trim().slice(0, 120),
    phone: String(patch?.phone ?? '').trim().slice(0, 30),
    faculty: String(patch?.faculty ?? '').trim().slice(0, 120),
    study_level: String(patch?.study_level ?? '').trim().slice(0, 60),
    student_id: String(patch?.student_id ?? '').trim().slice(0, 30),
    bio: String(patch?.bio ?? '').trim().slice(0, 1000)
  };

  if (clean.full_name.length < 2) {
    return { ok: false, message: t('account.err.nameShort'), field: 'full_name' };
  }

  const { data, error } = await sb
    .from(CONFIG.supabase.tables.profiles)
    .update({ ...clean, updated_at: new Date().toISOString() })
    .eq('id', user.id)
    .select('*')
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        ok: false,
        setup: true,
        message: 'Profil cədvəli yoxdur. Supabase SQL Editor-də supabase/schema.sql skriptini işlədin.'
      };
    }
    return { ok: false, message: `Profil yadda saxlanmadı: ${error.message}` };
  }

  if (!data) {
    // Sətir hələ yoxdursa yaradırıq
    const { data: inserted, error: insertError } = await sb
      .from(CONFIG.supabase.tables.profiles)
      .upsert({
        id: user.id,
        email: user.email || '',
        ...clean,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
      .select('*')
      .maybeSingle();
    if (insertError) {
      return { ok: false, message: `Profil yadda saxlanmadı: ${insertError.message}` };
    }
    authState.profile = inserted;
  } else {
    authState.profile = data;
  }

  // Auth metadata-dakı adı da sinxronlaşdırırıq (görünən ad üçün)
  try {
    await sb.auth.updateUser({ data: { display_name: clean.full_name } });
  } catch { /* vacib deyil */ }

  emit();
  return { ok: true, profile: authState.profile };
}

/* ------------------------------------------------------------------ */
/* Qeydiyyat / giriş / çıxış                                           */
/* ------------------------------------------------------------------ */

export async function signUp({ email, password, displayName = '' }) {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: supabaseUnavailableReason() || 'Supabase əlçatan deyil.' };
  const mail = String(email || '').trim().toLowerCase();
  const { data, error } = await sb.auth.signUp({
    email: mail,
    password,
    options: {
      data: { display_name: String(displayName || '').trim().slice(0, 120) },
      emailRedirectTo: redirectUrl()
    }
  });
  if (error) return fail(error);

  if (!data?.session) {
    return {
      ok: true,
      needsConfirmation: true,
      message: t('account.msg.signupConfirm')
    };
  }
  return { ok: true, session: data.session, needsConfirmation: false };
}

export async function signIn({ email, password }) {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: supabaseUnavailableReason() || 'Supabase əlçatan deyil.' };
  const mail = String(email || '').trim().toLowerCase();
  const { data, error } = await sb.auth.signInWithPassword({ email: mail, password });
  if (error) return fail(error);
  return { ok: true, session: data.session };
}

export async function signOut() {
  const sb = getSupabase();
  if (!sb) return { ok: true };
  try {
    const { error } = await sb.auth.signOut();
    if (error) return fail(error);
  } catch (err) {
    return fail(err);
  }
  authState.session = null;
  authState.user = null;
  authState.profile = null;
  authState.recovery = false;
  emit();
  return { ok: true };
}

export async function requestPasswordReset(email) {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: supabaseUnavailableReason() || 'Supabase əlçatan deyil.' };
  const mail = String(email || '').trim().toLowerCase();
  const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: redirectUrl() });
  if (error) return fail(error);
  return {
    ok: true,
    message: t('account.msg.resetSent')
  };
}

export async function updatePassword(newPassword) {
  const sb = getSupabase();
  if (!sb) return { ok: false, message: supabaseUnavailableReason() || 'Supabase əlçatan deyil.' };
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) return fail(error);
  authState.recovery = false;
  emit();
  return { ok: true, message: t('account.toast.pwUpdated') };
}

export function clearRecovery() {
  authState.recovery = false;
  emit();
}

/* ------------------------------------------------------------------ */
/* Başlanğıc                                                           */
/* ------------------------------------------------------------------ */

let initPromise = null;

/**
 * Auth vəziyyətini işə salır:
 *   - URL-də sessiya (e-poçt təsdiqi / şifrə bərpası) varsa qəbul edir
 *   - onAuthStateChange abunəliyi qurur
 *   - mövcud sessiyanı localStorage-dan oxuyur
 */
export function initAuth() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const sb = getSupabase();
    if (!sb) {
      authState.available = false;
      authState.ready = true;
      emit();
      return authState;
    }

    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') authState.recovery = true;
      if (event === 'SIGNED_OUT') authState.recovery = false;
      authState.session = session || null;
      authState.user = session?.user || null;
      // Supabase callback-i lock daxilində çağırır — digər çağırışları növbəti tick-ə keçiririk.
      setTimeout(async () => {
        if (authState.user) await refreshProfile();
        else authState.profile = null;
        emit();
      }, 0);
    });

    try {
      const { data } = await sb.auth.getSession();
      authState.session = data?.session || null;
      authState.user = authState.session?.user || null;
      if (authState.user) await refreshProfile();
    } catch {
      authState.session = null;
      authState.user = null;
    }
    authState.ready = true;
    emit();
    return authState;
  })();
  return initPromise;
}

/** Token yeniləmək / sessiyanı qaytarmaq üçün kiçik köməkçi (app.js istifadə edir). */
export async function getFreshSession() {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return data?.session || null;
  } catch {
    return null;
  }
}
