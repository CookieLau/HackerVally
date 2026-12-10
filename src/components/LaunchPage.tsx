'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Compass,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Palette,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
} from 'lucide-react';
import LumaAuthModal from '@/components/LumaAuthModal';
import { useAuth } from '@/lib/authStore';
import { DEMO_LUMA_EMAILS, VENUE_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { useVenue } from '@/lib/venueStore';
import type { HackathonEvent, VenueThemeId } from '@/types';

type EventFilter = 'all' | 'authorized';

export function LaunchPage() {
  const router = useRouter();
  const { lang, toggleLang, tr } = useI18n();
  const {
    session,
    isLumaVerified,
    isGuest,
    events,
    setEventAccessMode,
    requestOtp,
    verifyOtp,
    continueAsGuest,
    signOut,
    isAuthorizedForEvent,
    canEnterEvent,
    getAuthorizedEvents,
  } = useAuth();
  const { venueTheme, setVenueTheme, updateGuest } = useVenue();

  // Inline Luma OTP state
  const [emailInput, setEmailInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Events filter & modal state
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    reason: 'signin' | 'claim_locked' | 'participants_only';
    event?: HackathonEvent;
  }>({ open: false, reason: 'signin' });

  const themeSpec = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];
  const isLight = themeSpec.isLight;
  const themeOrder: VenueThemeId[] = ['warm-daylight', 'neon-geek', 'retro-pastel'];

  const authorizedEvents = useMemo(() => getAuthorizedEvents(), [getAuthorizedEvents]);
  const visibleEvents = eventFilter === 'authorized' ? authorizedEvents : events;

  const surfaceCardClass = isLight
    ? 'border-stone-300/90 bg-white/95 text-stone-900 shadow-sm'
    : venueTheme === 'retro-pastel'
      ? 'border-indigo-400/25 bg-[#1b223a]/90 text-slate-100 shadow-xl'
      : 'border-emerald-500/25 bg-[#0d141d]/95 text-slate-100 shadow-xl';

  const subtleBoxClass = isLight
    ? 'border-stone-200 bg-stone-50/90 text-stone-700'
    : 'border-slate-800 bg-[#090d12]/80 text-slate-300';

  const mutedTextClass = isLight ? 'text-stone-600' : 'text-slate-400';

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = emailInput.trim();
    if (!trimmed) {
      setAuthError(
        tr('Please enter your Luma registration email.', '请输入您的 Luma 报名邮箱。')
      );
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await requestOtp(trimmed);
      if (!res.ok) {
        setAuthError(
          res.error ??
            tr('Could not send verification code.', '验证码发送失败，请重试。')
        );
        return;
      }
      setOtpSentTo(trimmed.toLowerCase());
      setDemoCode(res.demoCode ?? null);
      setOtpInput('');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = (otpSentTo ?? emailInput).trim();
    const code = otpInput.trim();
    if (!code) {
      setAuthError(tr('Enter the 6-digit verification code.', '请输入 6 位验证码。'));
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await verifyOtp(targetEmail, code);
      if (!res.ok) {
        setAuthError(
          res.error ??
            tr('Invalid or expired verification code.', '验证码无效或已过期。')
        );
        return;
      }
      updateGuest({ email: res.email ?? targetEmail.toLowerCase() });
      setOtpSentTo(null);
      setDemoCode(null);
      setOtpInput('');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleContinueAsGuest = () => {
    continueAsGuest();
    const hub = document.getElementById('events-hub');
    if (hub) {
      hub.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const primaryVenueHref =
    authorizedEvents[0]?.slug
      ? `/venue/${authorizedEvents[0].slug}`
      : '/venue/supabase-builder-day-sg';

  return (
    <div
      className="min-h-screen w-full transition-colors duration-200"
      style={{
        backgroundColor: themeSpec.floorBg,
        backgroundImage: `linear-gradient(to right, ${themeSpec.gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${themeSpec.gridColor} 1px, transparent 1px)`,
        backgroundSize: '36px 36px',
      }}
    >
      {/* Top Header Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isLight
            ? 'border-stone-300/90 bg-[#fffaf0]/90 text-stone-900'
            : venueTheme === 'retro-pastel'
              ? 'border-indigo-400/25 bg-[#161b2e]/90 text-slate-100'
              : 'border-emerald-500/25 bg-[#090d12]/90 text-slate-100'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/50 bg-emerald-500/15 font-mono text-sm font-black text-emerald-400 shadow-[0_0_16px_rgba(34,197,94,0.2)]">
              HV
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight">
                  HackerVally
                </span>
                <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                  v2.0
                </span>
              </div>
              <p className={`text-[11px] ${mutedTextClass}`}>
                {tr(
                  '2D Pixel Hackathon Venue & Archive',
                  '2D 像素黑客松会场与项目档案库'
                )}
              </p>
            </div>
          </Link>

          {/* Controls: Theme Switcher, EN|中文, Auth Badge */}
          <div className="flex flex-wrap items-center gap-2">
            {/* 3-Theme Switcher */}
            <div
              className={`inline-flex items-center gap-1 rounded-lg border p-1 ${
                isLight
                  ? 'border-stone-300 bg-white/80'
                  : 'border-slate-700/80 bg-slate-900/80'
              }`}
              role="group"
              aria-label={tr('Venue theme', '展厅主题')}
            >
              <Palette className={`ml-1.5 h-3.5 w-3.5 ${mutedTextClass}`} />
              {themeOrder.map((id) => {
                const t = VENUE_THEMES[id];
                const active = venueTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setVenueTheme(id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : isLight
                          ? 'text-stone-700 hover:bg-stone-100'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full border border-black/20"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="hidden sm:inline">
                      {tr(t.labelEn, t.labelZh)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition cursor-pointer ${
                isLight
                  ? 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/50 hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-emerald-400" />
              <span>{lang === 'en' ? 'EN | 中文' : '中文 | EN'}</span>
            </button>

            {/* Auth Status Pill */}
            {isLumaVerified && session?.email ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[160px] truncate">{session.email}</span>
                <button
                  type="button"
                  onClick={signOut}
                  className="ml-1 inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-black/20 px-1.5 py-0.5 text-[11px] font-medium hover:bg-black/40 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  <span>{tr('Sign Out', '退出')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModal({ open: true, reason: 'signin' })}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isGuest
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-400 hover:bg-amber-500/20'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {isGuest
                    ? tr('Guest Mode · Verify Luma Email', '游客模式 · 验证 Luma 邮箱')
                    : tr('Verify Luma Email', '验证 Luma 邮箱')}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Section (2-column on desktop) */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left Hero Overview + Preview Card */}
          <div
            className={`flex flex-col justify-between gap-6 rounded-2xl border p-6 sm:p-7 lg:col-span-7 ${surfaceCardClass}`}
          >
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {tr(
                    'Supabase Builder Day · Lorong AI & ASEAN Hackathons',
                    'Supabase Builder Day · Lorong AI 与黑客松数字展馆'
                  )}
                </span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
                {tr(
                  'Live 2D Pixel Hackathon Venue × Permanent Project Archive',
                  '2D 像素实时黑客松展厅 × 永久项目展示档案'
                )}
              </h1>

              <p className={`text-sm leading-relaxed sm:text-base ${mutedTextClass}`}>
                {tr(
                  'Walk the pixel expo floor, inspect live hackathon prototypes in an App Store-style showcase, cheer with realtime emoji rain, and keep every builder booth shareable forever.',
                  '在可自由走动的 2D 像素展厅逛展，通过 App Store 级弹窗查看多图视频演示、发送实时表情雨点赞，并永久保留每位参赛者的专属分享链接。'
                )}
              </p>

              {/* 3 Concise Feature Bullets */}
              <ul className="grid grid-cols-1 gap-2.5 pt-1 text-xs sm:text-sm">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    {tr(
                      'Walkable 100+ booth pixel hall with live multiplayer avatars, 3 venue themes & builder contact hover cards',
                      '可自动扩容的百级像素展位大厅，支持多人同屏走动、3 套主题切换与悬停名片联系'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    {tr(
                      'App Store-style project showcase cards with screenshots, demo videos, GitHub links & moderated guestbook',
                      'App Store 风格项目弹窗与公开分享名片，支持多图、视频播放、GitHub 链接与 AI 审核留言板'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    {tr(
                      'Luma email verification unlocks booth claiming & invite-only venues while public halls remain open for guests',
                      'Luma 邮箱验证解锁展位认领与闭门活动权限，同时支持游客免登录自由逛展点赞'
                    )}
                  </span>
                </li>
              </ul>
            </div>

            {/* Clickable #01 HackerVally Preview Card */}
            <Link
              href="/booth/quqi-hackervally"
              className={`group flex flex-col gap-3 rounded-xl border p-3 transition sm:flex-row sm:items-center ${subtleBoxClass} hover:border-emerald-500/60`}
            >
              <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-lg border border-emerald-500/30 bg-black sm:h-24 sm:w-44">
                <img
                  src="/showcase/venue-neon.png"
                  alt="HackerVally live 2D pixel venue preview"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <span className="absolute top-1.5 left-1.5 rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                  #01
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold group-hover:text-emerald-400">
                    HackerVally · {tr('Featured Booth #01', '1号示范展台')}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-emerald-400 transition-transform group-hover:translate-x-1" />
                </div>
                <p className={`line-clamp-2 text-xs ${mutedTextClass}`}>
                  {tr(
                    'Inspect the live #01 HackerVally showcase card by Quqi Liu — screenshots, highlights & visitor guestbook.',
                    '查看由 Quqi Liu 创建的 #01 HackerVally 展台名片——含实景截图、亮点与访客留言板。'
                  )}
                </p>
              </div>
            </Link>
          </div>

          {/* Right: Luma Email Verification & Guest Entry Card */}
          <div
            className={`flex flex-col justify-between gap-5 rounded-2xl border p-6 sm:p-7 lg:col-span-5 ${surfaceCardClass}`}
          >
            {isLumaVerified && session?.email ? (
              <div className="flex h-full flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                    <ShieldCheck className="h-4 w-4" />
                    <span>{tr('Luma Verified Builder', '已通过 Luma 参赛验证')}</span>
                  </div>

                  <div>
                    <h2 className="text-xl font-bold tracking-tight">
                      {tr('Ready to build & present!', '已解锁参赛权限，随时开展！')}
                    </h2>
                    <p className={`mt-1 text-xs ${mutedTextClass}`}>
                      {tr('Signed in as', '当前验证邮箱：')}{' '}
                      <span className="font-mono font-semibold text-emerald-400">
                        {session.email}
                      </span>
                    </p>
                  </div>

                  <div className={`rounded-xl border p-4 space-y-2.5 ${subtleBoxClass}`}>
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>
                        {tr('Authorized Events Unlocked', '已解锁可认领活动')}
                      </span>
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-emerald-400">
                        {authorizedEvents.length}
                      </span>
                    </div>

                    {authorizedEvents.length > 0 ? (
                      <ul className="space-y-1.5">
                        {authorizedEvents.map((ev) => (
                          <li
                            key={ev.slug}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium">{ev.name}</span>
                            <span className="shrink-0 font-mono text-[11px] text-emerald-400">
                              ✓ {tr('Booth Claim', '可认领')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className={`text-xs ${mutedTextClass}`}>
                        {tr(
                          'This email is verified as a visitor — you can explore public events freely, while booth claiming requires a registered event email.',
                          '该邮箱当前为普通访客身份：可自由逛展公开场，认领展位需使用活动报名邮箱。'
                        )}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Link
                    href={primaryVenueHref}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(34,197,94,0.3)] transition hover:bg-emerald-400"
                  >
                    <span>
                      {tr('Enter Authorized Venue', '立即进入已授权会场')}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <button
                    type="button"
                    onClick={signOut}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                      isLight
                        ? 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{tr('Switch Account / Sign Out', '切换邮箱 / 退出登录')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-400">
                      <Mail className="h-3 w-3" />
                      <span>{tr('Luma Participant Access', 'Luma 参赛者验证')}</span>
                    </div>
                    <h2 className="mt-2 text-xl font-bold tracking-tight">
                      {tr('Verify Luma Email or Explore', '验证 Luma 邮箱或游客逛展')}
                    </h2>
                    <p className={`mt-1 text-xs leading-relaxed ${mutedTextClass}`}>
                      {tr(
                        'Registered builders unlock booth claiming & participants-only rooms. Guests can jump straight into public expos.',
                        '使用 Luma 报名邮箱验证后可认领展位与进入闭门场；也可作为游客直接浏览公开场展台。'
                      )}
                    </p>
                  </div>

                  {/* Quick-Fill Demo Luma Emails */}
                  <div className="space-y-1.5">
                    <div className={`text-[11px] font-semibold uppercase tracking-wider ${mutedTextClass}`}>
                      {tr('Quick-fill test emails:', '快捷测试邮箱：')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DEMO_LUMA_EMAILS.map((item) => (
                        <button
                          key={item.email}
                          type="button"
                          onClick={() => {
                            setEmailInput(item.email);
                            setAuthError(null);
                          }}
                          className={`rounded-md border px-2 py-1 text-left text-[11px] transition cursor-pointer ${
                            emailInput.trim().toLowerCase() === item.email
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                              : isLight
                                ? 'border-stone-300 bg-stone-50 text-stone-700 hover:border-emerald-500'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50 hover:text-white'
                          }`}
                        >
                          <div className="font-mono font-semibold">{item.email}</div>
                          <div className="text-[10px] opacity-80">
                            {tr(item.labelEn, item.labelZh)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Email -> Send Code -> Verify OTP Form */}
                  <form onSubmit={handleSendOtp} className="space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        className={`min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-sm outline-none transition ${
                          isLight
                            ? 'border-stone-300 bg-white text-stone-900 placeholder-stone-400 focus:border-emerald-500'
                            : 'border-slate-700 bg-[#090d12] text-white placeholder-slate-500 focus:border-emerald-500'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="shrink-0 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                      >
                        {authLoading && !otpSentTo
                          ? tr('Sending…', '发送中…')
                          : tr('Send Code', '发送验证码')}
                      </button>
                    </div>
                  </form>

                  {otpSentTo && (
                    <form
                      onSubmit={handleVerifyOtp}
                      className={`space-y-2.5 rounded-xl border p-3.5 ${subtleBoxClass}`}
                    >
                      {demoCode && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300">
                          <span>
                            {tr('Demo OTP Code:', '演示验证码：')}{' '}
                            <strong className="font-mono text-sm tracking-widest">
                              {demoCode}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setOtpInput(demoCode)}
                            className="rounded border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold hover:bg-emerald-500/30 cursor-pointer"
                          >
                            {tr('Auto-fill', '自动填入')}
                          </button>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value)}
                          placeholder={tr('6-digit code', '6 位验证码')}
                          className={`min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-sm tracking-widest outline-none transition ${
                            isLight
                              ? 'border-stone-300 bg-white text-stone-900 focus:border-emerald-500'
                              : 'border-slate-700 bg-[#090d12] text-white focus:border-emerald-500'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="shrink-0 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                        >
                          {tr('Verify Luma Email', '确认验证')}
                        </button>
                      </div>
                    </form>
                  )}

                  {authError && (
                    <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                      {authError}
                    </p>
                  )}
                </div>

                {/* Guest Entry */}
                <div className="space-y-2 border-t border-slate-800/50 pt-4">
                  <button
                    type="button"
                    onClick={handleContinueAsGuest}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                      isLight
                        ? 'border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-200'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/50 hover:text-white'
                    }`}
                  >
                    <Compass className="h-4 w-4 text-emerald-400" />
                    <span>{tr('Continue as Guest', '游客直接逛展')}</span>
                  </button>
                  <div className="text-center">
                    <Link
                      href="/venue/supabase-builder-day-sg"
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
                    >
                      <span>
                        {tr(
                          'Or jump straight into Singapore Builder Day →',
                          '或直接进入新加坡站实时展厅 →'
                        )}
                      </span>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Events Hub Section */}
        <section id="events-hub" className="space-y-5 scroll-mt-20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                className={`text-xl font-extrabold tracking-tight sm:text-2xl ${
                  isLight ? 'text-stone-900' : 'text-white'
                }`}
              >
                {tr('Hackathon Events Hub', '黑客松活动大厅')}
              </h2>
              <p className={`text-xs sm:text-sm ${mutedTextClass}`}>
                {tr(
                  'Toggle Public ↔ Participants Only on any event card to test live access gating.',
                  '可在任意活动卡片上实时切换「公开场 ↔ 仅限参赛者」以体验权限控制效果。'
                )}
              </p>
            </div>

            {/* Filter Tabs */}
            <div
              className={`inline-flex rounded-xl border p-1 ${
                isLight
                  ? 'border-stone-300 bg-white'
                  : 'border-slate-800 bg-[#0d141d]'
              }`}
            >
              <button
                type="button"
                onClick={() => setEventFilter('all')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  eventFilter === 'all'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : isLight
                      ? 'text-stone-600 hover:text-stone-900'
                      : 'text-slate-300 hover:text-white'
                }`}
              >
                {tr('All Events', '全部活动')} ({events.length})
              </button>
              <button
                type="button"
                onClick={() => setEventFilter('authorized')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  eventFilter === 'authorized'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : isLight
                        ? 'text-stone-600 hover:text-stone-900'
                        : 'text-slate-300 hover:text-white'
                }`}
              >
                {tr('My Authorized Events', '我已授权的活动')} ({authorizedEvents.length})
              </button>
            </div>
          </div>

          {visibleEvents.length === 0 ? (
            <div
              className={`rounded-2xl border p-8 text-center space-y-3 ${surfaceCardClass}`}
            >
              <Lock className="mx-auto h-8 w-8 text-amber-400" />
              <div className="text-base font-bold">
                {tr(
                  'No authorized events for the current session yet',
                  '当前身份尚未关联任何参赛活动'
                )}
              </div>
              <p className={`mx-auto max-w-md text-xs sm:text-sm ${mutedTextClass}`}>
                {tr(
                  'Verify a registered Luma participant email (such as alex@hackervally.dev or builder@lorong.ai) to unlock booth claiming.',
                  '使用已在 Luma 报名的邮箱（如 alex@hackervally.dev 或 builder@lorong.ai）验证后即可解锁对应活动。'
                )}
              </p>
              <button
                type="button"
                onClick={() => setAuthModal({ open: true, reason: 'signin' })}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{tr('Verify Luma Email', '立即验证 Luma 邮箱')}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {visibleEvents.map((event) => {
                const authorized = isAuthorizedForEvent(event.slug);
                const canEnter = canEnterEvent(event.slug);
                const isPublic = event.accessMode === 'public';

                return (
                  <article
                    key={event.slug}
                    className={`flex flex-col overflow-hidden rounded-2xl border transition hover:border-emerald-500/50 ${surfaceCardClass}`}
                  >
                    {/* Cover Thumbnail */}
                    <div className="relative h-40 w-full overflow-hidden bg-slate-950">
                      {event.coverImage ? (
                        <img
                          src={event.coverImage}
                          alt={event.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="h-full w-full"
                          style={{ backgroundColor: event.accentColor }}
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                      {/* Live / Archive pill */}
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        {event.isLive ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-950" />
                            {tr('LIVE', '进行中')}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 border border-slate-700">
                            {tr('ARCHIVE', '成果存档')}
                          </span>
                        )}
                      </div>

                      {/* Access Mode Live Toggle Pill */}
                      <button
                        type="button"
                        onClick={() =>
                          setEventAccessMode(
                            event.slug,
                            isPublic ? 'participants_only' : 'public'
                          )
                        }
                        title={tr(
                          'Click to toggle access mode live',
                          '点击实时切换公开/仅限参赛者模式'
                        )}
                        className={`absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur transition cursor-pointer ${
                          isPublic
                            ? 'border-emerald-400/60 bg-slate-950/80 text-emerald-300 hover:bg-slate-900'
                            : 'border-rose-400/60 bg-slate-950/80 text-rose-300 hover:bg-slate-900'
                        }`}
                      >
                        {isPublic ? (
                          <Unlock className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        <span>
                          {isPublic
                            ? tr('Public', '公开场')
                            : tr('Participants Only', '仅限参赛者')}
                        </span>
                      </button>

                      {/* Event Title Overlay */}
                      <div className="absolute right-3 bottom-2.5 left-3">
                        <h3 className="truncate text-base font-extrabold text-white">
                          {event.name}
                        </h3>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                      <div className="space-y-3">
                        <div className={`space-y-1 text-xs ${mutedTextClass}`}>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span className="truncate">{event.venue}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span className="truncate">{event.dateLabel}</span>
                          </div>
                        </div>

                        {/* Sponsors */}
                        <div className="flex flex-wrap gap-1.5">
                          {event.sponsors.map((sponsor) => (
                            <span
                              key={sponsor}
                              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                isLight
                                  ? 'border-stone-200 bg-stone-100 text-stone-700'
                                  : 'border-slate-700 bg-slate-900 text-slate-300'
                              }`}
                            >
                              {sponsor}
                            </span>
                          ))}
                        </div>

                        <p className={`line-clamp-3 text-xs leading-relaxed ${mutedTextClass}`}>
                          {lang === 'zh' ? event.introZh : event.introEn}
                        </p>

                        {/* Authorization Status Badge */}
                        <div>
                          {authorized ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {tr(
                                  '✓ Authorized · Can Claim Booth',
                                  '✓ 已授权 · 可认领展位'
                                )}
                              </span>
                            </div>
                          ) : isPublic ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-400">
                              <Users className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {tr(
                                  'Public · Explore Only (Claim Locked)',
                                  '公开场 · 仅可逛展（认领锁定）'
                                )}
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-400">
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {tr(
                                  '🔒 Participants Only · Luma Email Required',
                                  '🔒 仅限参赛者 · 需验证 Luma 邮箱'
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Primary Card CTA */}
                      {canEnter ? (
                        <Link
                          href={`/venue/${event.slug}`}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                        >
                          <span>{tr('Enter Live Venue', '进入实时展厅')}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setAuthModal({
                              open: true,
                              reason: 'participants_only',
                              event,
                            })
                          }
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/50 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/25 cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {tr('Verify Luma Email to Enter', '验证 Luma 邮箱以进入')}
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <LumaAuthModal
        isOpen={authModal.open}
        onClose={() => setAuthModal({ open: false, reason: 'signin' })}
        reason={authModal.reason}
        eventName={authModal.event?.name}
        onSuccess={() => {
          if (authModal.event) {
            router.push(`/venue/${authModal.event.slug}`);
          }
        }}
      />
    </div>
  );
}

export default LaunchPage;
