import React, { useState } from 'react';
import { Truck, Wrench, Radio, ArrowRight, ShieldCheck, LogIn, UserPlus, Loader2 } from 'lucide-react';
import { AuthSession, Language, UserRole, Workshop } from '../types/truckaid';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchCurrentProfileFromSupabase, upsertProfileInSupabase } from '../lib/supabaseService';

interface AuthLoginPortalProps {
  language: Language;
  initialRole?: UserRole;
  workshops: Workshop[];
  onToggleLanguage: () => void;
  onLogin: (session: AuthSession, userId?: string) => void;
  onClose?: () => void;
}

const ROLE_META: Record<
  UserRole,
  {
    titleAr: string;
    titleEn: string;
    subAr: string;
    subEn: string;
    accent: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  driver: {
    titleAr: 'دخول السائق',
    titleEn: 'Driver Login',
    subAr: 'حدد موقعك على الخريطة وشاهد السائقين والورش المتواجدة الآن بالقرب منك.',
    subEn: 'Share your live GPS pin to see nearby active drivers, mobile rigs, and OSM shops.',
    accent: '#F5B800',
    icon: Truck,
  },
  workshop: {
    titleAr: 'دخول الورشة',
    titleEn: 'Workshop Login',
    subAr: 'إدارة حالة التوفر 24/7، نطاق التغطية، واستقبال طلبات الطوارئ الواردة.',
    subEn: 'Manage 24/7 availability, service radius, and incoming roadside repair orders.',
    accent: '#4ADE80',
    icon: Wrench,
  },
  dispatch: {
    titleAr: 'دخول الدسباتش',
    titleEn: 'Dispatch Login',
    subAr: 'غرفة العمليات المركزية لمتابعة جميع السائقين المتواجدين وتوجيه الورش لحظياً.',
    subEn: 'Central command console to monitor live road presence and route rescue units.',
    accent: '#60A5FA',
    icon: Radio,
  },
};

export function AuthLoginPortal({
  language,
  initialRole = 'driver',
  workshops,
  onToggleLanguage,
  onLogin,
  onClose,
}: AuthLoginPortalProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [workshopId, setWorkshopId] = useState(workshops[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const meta = ROLE_META[role];
  const RoleIcon = meta.icon;

  const handleSelectRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setError('');
    setInfoMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(
        language === 'ar'
          ? 'يرجى إدخال بريد إلكتروني صحيح.'
          : 'Please enter a valid email address.'
      );
      return;
    }
    if (password.length < 6) {
      setError(
        language === 'ar'
          ? 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (authMode === 'signup' && name.trim().length < 2) {
      setError(language === 'ar' ? 'يرجى إدخال الاسم الكامل.' : 'Please enter your full name.');
      return;
    }
    if (authMode === 'signup' && role === 'driver' && vehiclePlate.trim().length < 2) {
      setError(
        language === 'ar'
          ? 'يرجى إدخال نوع الشاحنة أو رقم اللوحة.'
          : 'Please enter your truck model or plate number.'
      );
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError(
        language === 'ar'
          ? 'اتصال Supabase غير مهيأ — تحقق من متغيرات البيئة.'
          : 'Supabase is not configured — check your environment variables.'
      );
      return;
    }

    setBusy(true);
    try {
      if (authMode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              role,
              full_name: name.trim(),
              vehicle_plate: role === 'driver' ? vehiclePlate.trim() : null,
              workshop_id: role === 'workshop' ? workshopId || null : null,
            },
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }
        if (!data.user) {
          setError(language === 'ar' ? 'تعذر إنشاء الحساب.' : 'Could not create account.');
          return;
        }

        if (!data.session) {
          setInfoMsg(
            language === 'ar'
              ? 'تم إنشاء الحساب بنجاح. تحقق من بريدك الإلكتروني لتأكيد الحساب ثم سجل الدخول.'
              : 'Account created! Please check your email to confirm, then sign in.'
          );
          setAuthMode('signin');
          return;
        }

        await upsertProfileInSupabase(data.user.id, {
          role,
          full_name: name.trim(),
          identifier: trimmedEmail,
          vehicle_plate: role === 'driver' ? vehiclePlate.trim() : null,
          workshop_id: role === 'workshop' ? workshopId || null : null,
        });

        onLogin(
          {
            role,
            name: name.trim(),
            identifier: trimmedEmail,
            vehiclePlate: role === 'driver' ? vehiclePlate.trim() : undefined,
            workshopId: role === 'workshop' ? workshopId || undefined : undefined,
            loggedInAt: new Date().toISOString(),
          },
          data.user.id
        );
      } else {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInErr) {
          setError(
            language === 'ar'
              ? `فشل تسجيل الدخول: ${signInErr.message}`
              : `Sign in failed: ${signInErr.message}`
          );
          return;
        }
        const user = data.user;
        if (!user) {
          setError(language === 'ar' ? 'تعذر التحقق من الحساب.' : 'Could not verify account.');
          return;
        }

        const profile = await fetchCurrentProfileFromSupabase(user.id);
        const resolvedRole = (profile?.role ??
          (user.user_metadata?.role as UserRole | undefined) ??
          role) as UserRole;
        const metaFullName =
          typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
            ? user.user_metadata.full_name.trim()
            : undefined;
        const resolvedName = profile?.name ?? metaFullName ?? trimmedEmail.split('@')[0];

        onLogin(
          profile ?? {
            role: resolvedRole,
            name: resolvedName,
            identifier: user.email ?? trimmedEmail,
            vehiclePlate:
              typeof user.user_metadata?.vehicle_plate === 'string'
                ? user.user_metadata.vehicle_plate
                : undefined,
            workshopId:
              typeof user.user_metadata?.workshop_id === 'string'
                ? user.user_metadata.workshop_id
                : undefined,
            loggedInAt: new Date().toISOString(),
          },
          user.id
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="stage-3d-auth min-h-screen px-5 py-8 text-[#F1F3F6]"
      data-testid="auth-login-portal"
      data-role={role}
    >
      <div className="mx-auto flex max-w-[1160px] flex-col gap-8">
        <div className="flex items-center justify-between gap-4">
          <span className="font-display text-3xl font-extrabold tracking-wide text-[#F5B800]">
            hemoservice
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="btn-3d-steel rounded-lg px-3.5 py-2 text-xs font-bold"
            >
              {language === 'ar' ? 'English' : 'العربية'}
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="btn-3d-steel rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                {language === 'ar' ? 'العودة للمنصة' : 'Back to Platform'}
              </button>
            )}
          </div>
        </div>

        <div className="max-w-2xl">
          <h1 className="text-balance text-3xl font-extrabold text-white sm:text-4xl">
            {language === 'ar'
              ? 'بوابة الدخول الموحدة لمنصة hemoservice'
              : 'hemoservice Unified 3D Access Portal'}
          </h1>
          <p className="mt-2 text-sm text-[#9AA4B5]">
            {language === 'ar'
              ? 'سجّل الدخول أو أنشئ حساباً جديداً مرتبطاً مباشرةً بقاعدة بيانات Supabase.'
              : 'Sign in or create an account connected directly to Supabase Auth & profiles.'}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {(['driver', 'workshop', 'dispatch'] as UserRole[]).map((r) => {
            const info = ROLE_META[r];
            const Icon = info.icon;
            const active = r === role;
            return (
              <button
                key={r}
                type="button"
                onClick={() => handleSelectRole(r)}
                className={`card-3d-tilt flex flex-col items-start rounded-2xl border p-5 text-start ${
                  active
                    ? 'border-[#F5B800] bg-gradient-to-br from-[#1C212A] to-[#12161D]'
                    : 'border-[#272E3B] bg-[#12161D]/90'
                }`}
              >
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10"
                  style={{ backgroundColor: `${info.accent}1A`, color: info.accent }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-white">
                  {language === 'ar' ? info.titleAr : info.titleEn}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#9AA4B5]">
                  {language === 'ar' ? info.subAr : info.subEn}
                </p>
              </button>
            );
          })}
        </div>

        <div
          key={`${role}-${authMode}`}
          className="page-transition-3d surface-3d mx-auto w-full max-w-xl rounded-2xl p-6 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272D38] pb-4">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10"
                style={{ backgroundColor: `${meta.accent}1F`, color: meta.accent }}
              >
                <RoleIcon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">
                  {language === 'ar' ? meta.titleAr : meta.titleEn}
                </h3>
                <p className="text-[11px] text-[#9AA4B5]">
                  {language === 'ar'
                    ? 'مصادقة حقيقية عبر Supabase Auth'
                    : 'Authenticated via Supabase Auth'}
                </p>
              </div>
            </div>

            <div className="flex rounded-lg border border-[#282E3A] bg-[#0B0D10] p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setError('');
                  setInfoMsg('');
                }}
                className={`rounded-md px-3 py-1.5 ${
                  authMode === 'signin' ? 'bg-[#F5B800] text-[#0B0D10]' : 'text-[#9AA4B5]'
                }`}
              >
                {language === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setError('');
                  setInfoMsg('');
                }}
                className={`rounded-md px-3 py-1.5 ${
                  authMode === 'signup' ? 'bg-[#F5B800] text-[#0B0D10]' : 'text-[#9AA4B5]'
                }`}
              >
                {language === 'ar' ? 'حساب جديد' : 'Sign Up'}
              </button>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {authMode === 'signup' && (
              <label className="block text-xs font-semibold text-[#CFD6E3]">
                {language === 'ar' ? 'الاسم الكامل' : 'Full Name'} *
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={language === 'ar' ? 'أحمد السالم' : 'Alex Carter'}
                  className="recessed-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-white"
                />
              </label>
            )}

            <label className="block text-xs font-semibold text-[#CFD6E3]">
              {language === 'ar' ? 'البريد الإلكتروني' : 'Email Address'} *
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
                placeholder="name@company.com"
                className="recessed-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-white"
              />
            </label>

            {authMode === 'signup' && role === 'driver' && (
              <label className="block text-xs font-semibold text-[#CFD6E3]">
                {language === 'ar' ? 'نوع الشاحنة / رقم اللوحة' : 'Truck Model / Plate Number'} *
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  placeholder="Mercedes Actros · KSA 4821"
                  className="recessed-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-white"
                />
              </label>
            )}

            {authMode === 'signup' && role === 'workshop' && (
              <label className="block text-xs font-semibold text-[#CFD6E3]">
                {language === 'ar' ? 'اختر الورشة المرتبطة' : 'Assigned Workshop'}
                <select
                  value={workshopId}
                  onChange={(e) => setWorkshopId(e.target.value)}
                  className="recessed-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 text-sm text-white"
                >
                  {workshops.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {language === 'ar' ? ws.nameAr : ws.nameEn}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-xs font-semibold text-[#CFD6E3]">
              {language === 'ar' ? 'كلمة المرور' : 'Password'} *
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                placeholder="••••••••"
                className="recessed-input mt-1.5 w-full rounded-lg px-3.5 py-2.5 font-mono text-sm text-white"
              />
            </label>

            {infoMsg && (
              <p className="rounded-lg border border-[#14532D] bg-[#052E16] px-3 py-2 text-xs text-[#86EFAC]">
                {infoMsg}
              </p>
            )}

            {error && (
              <p className="rounded-lg border border-[#7F1D1D] bg-[#3B1212] px-3 py-2 text-xs text-[#FCA5A5]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="btn-3d-amber flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : authMode === 'signup' ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>
                {authMode === 'signup'
                  ? language === 'ar'
                    ? 'إنشاء الحساب والمتابعة'
                    : 'Create Account'
                  : language === 'ar'
                    ? role === 'driver'
                      ? 'الدخول إلى حساب السائق'
                      : role === 'workshop'
                        ? 'الدخول إلى بوابة الورشة'
                        : 'الدخول إلى غرفة الدسباتش'
                    : `Enter ${meta.titleEn}`}
              </span>
              {!busy && <ArrowRight className={`h-4 w-4 ${language === 'ar' ? 'rotate-180' : ''}`} />}
            </button>

            <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-[#7E8799]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
              <span>
                {language === 'ar'
                  ? 'يتم حفظ الحساب والملف الشخصي بأمان في Supabase Auth وجدول profiles.'
                  : 'Accounts and profiles are secured via Supabase Auth and profiles RLS.'}
              </span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
