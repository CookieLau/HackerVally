'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Globe,
  LayoutGrid,
  Lock,
  Palette,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { PixelAvatarPreview } from '@/components/PixelAvatarPreview';
import { EVENT_CONFIG, QUICK_EMOJIS, VENUE_THEMES } from '@/lib/constants';
import { useAuth } from '@/lib/authStore';
import { useI18n } from '@/lib/i18n';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import type { HackathonEvent, VenueThemeId } from '@/types';

export interface HudOverlayProps {
  onOpenAvatar: () => void;
  onOpenMyBooth: () => void;
  onOpenDirectory: () => void;
  event?: HackathonEvent;
  canClaimBooth?: boolean;
  onOpenAuth?: () => void;
}

const VENUE_THEME_LIST = Object.values(VENUE_THEMES);

export function HudTopBar({
  onOpenAvatar,
  onOpenMyBooth,
  onOpenDirectory,
  event,
  canClaimBooth,
  onOpenAuth,
}: HudOverlayProps) {
  const { lang, toggleLang, tr } = useI18n();
  const { session, isLumaVerified } = useAuth();
  const {
    guest,
    updateGuest,
    booths,
    onlineCount,
    getMyBooth,
    venueTheme,
    setVenueTheme,
  } = useVenue();

  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [draftName, setDraftName] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftSocial, setDraftSocial] = useState('');
  const [draftPersonalUrl, setDraftPersonalUrl] = useState('');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  const myBooth = getMyBooth();
  const themeSpec = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];
  const isLight = themeSpec.isLight;
  const displayEventName = event?.name ?? EVENT_CONFIG.name;
  const displayEventVenue = event?.venue ?? EVENT_CONFIG.venue;
  const isParticipantsOnly = event?.accessMode === 'participants_only';

  useEffect(() => {
    if (!themeMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        themeMenuRef.current &&
        !themeMenuRef.current.contains(e.target as Node)
      ) {
        setThemeMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [themeMenuOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    setDraftName(guest.name ?? '');
    setDraftEmail(guest.email ?? '');
    setDraftSocial(guest.socialHandle ?? '');
    setDraftPersonalUrl(guest.personalUrl ?? '');
    setSettingsError(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    settingsOpen,
    guest.name,
    guest.email,
    guest.socialHandle,
    guest.personalUrl,
  ]);

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    setSettingsError(null);

    let nextPersonalUrl: string | undefined;
    const rawPersonal = draftPersonalUrl.trim();
    if (rawPersonal) {
      const checked = sanitizeDemoUrl(rawPersonal);
      if (!checked.valid) {
        setSettingsError(
          checked.error ??
            tr(
              'Please enter a valid Personal Website URL.',
              '请输入有效的个人网页链接。'
            )
        );
        return;
      }
      nextPersonalUrl = checked.url;
    }

    updateGuest({
      name: draftName.trim() || guest.name,
      email: draftEmail.trim() || undefined,
      socialHandle: draftSocial.trim() || undefined,
      personalUrl: nextPersonalUrl,
    });
    setSettingsOpen(false);
  };

  const headerSurface = isLight
    ? 'border-amber-900/15 bg-amber-50/95 text-stone-900 shadow-sm'
    : venueTheme === 'retro-pastel'
      ? 'border-indigo-400/25 bg-[#161b2e]/95 text-slate-100 shadow-lg'
      : 'border-emerald-500/25 bg-[#090d12]/95 text-slate-100 shadow-lg';

  const buttonSurface = isLight
    ? 'border-stone-300 bg-white/95 text-stone-800 hover:border-amber-600/60 hover:bg-amber-50'
    : venueTheme === 'retro-pastel'
      ? 'border-indigo-400/30 bg-[#1e2640]/95 text-slate-100 hover:border-indigo-300/70 hover:bg-[#263052]'
      : 'border-slate-700/80 bg-slate-900/90 text-slate-100 hover:border-emerald-400/70 hover:bg-slate-800';

  const dropdownSurface = isLight
    ? 'border-stone-300 bg-white text-stone-900 shadow-xl'
    : 'border-slate-700 bg-slate-950 text-slate-100 shadow-2xl';

  return (
    <>
      <header
        className={`relative z-30 w-full shrink-0 border-b backdrop-blur-md transition-colors ${headerSurface}`}
      >
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 sm:px-4">
          {/* Left: Back to Events + Event Title, Venue, Live Counter & Access Mode */}
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label={tr('Back to all events', '返回全部活动')}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${buttonSurface}`}
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span>{tr('Events', '全部活动')}</span>
            </Link>

            <div className="min-w-0">
              <p
                className={`truncate font-mono text-xs font-bold tracking-wide lg:text-sm ${
                  isLight ? 'text-amber-800' : 'text-emerald-400'
                }`}
              >
                {displayEventName}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`truncate text-[11px] lg:text-xs ${
                    isLight ? 'text-stone-600' : 'text-slate-300/90'
                  }`}
                >
                  {displayEventVenue}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    isLight
                      ? 'border-emerald-600/35 bg-emerald-500/15 text-emerald-800'
                      : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  {lang === 'zh'
                    ? `● ${onlineCount} 人在线`
                    : `● ${onlineCount} Live`}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    isParticipantsOnly
                      ? isLight
                        ? 'border-purple-600/35 bg-purple-500/10 text-purple-800'
                        : 'border-purple-400/40 bg-purple-500/15 text-purple-300'
                      : isLight
                        ? 'border-stone-300 bg-white/80 text-stone-700'
                        : 'border-slate-700 bg-slate-900/80 text-slate-300'
                  }`}
                >
                  {isParticipantsOnly ? (
                    <>
                      <Lock className="h-2.5 w-2.5 shrink-0" />
                      <span>{tr('Participants Only', '仅限参赛者')}</span>
                    </>
                  ) : (
                    <>
                      <Globe className="h-2.5 w-2.5 shrink-0" />
                      <span>{tr('Public', '公开逛展')}</span>
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex max-w-full flex-wrap items-center justify-start gap-1.5 md:justify-end lg:gap-2">
            {/* Luma Auth Status Pill */}
            <button
              type="button"
              onClick={onOpenAuth}
              title={
                isLumaVerified && session?.email
                  ? session.email
                  : tr('Verify Luma email', '验证 Luma 邮箱')
              }
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                isLumaVerified
                  ? isLight
                    ? 'border-emerald-600/40 bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/25'
                    : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : buttonSurface
              }`}
            >
              {isLumaVerified && session?.email ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[120px] truncate">
                    ✓ {session.email}
                  </span>
                </>
              ) : (
                <span>{tr('Guest · Sign In', '游客 · 验证 Luma')}</span>
              )}
            </button>
            {/* Theme Switcher Dropdown */}
            <div ref={themeMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((prev) => !prev)}
                aria-label={tr('Venue theme', '切换场地主题')}
                title={tr('Venue theme', '切换场地主题')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 lg:px-3 lg:py-1.5 ${buttonSurface}`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-full border border-black/20"
                  style={{ backgroundColor: themeSpec.swatch }}
                />
                <span className="hidden lg:inline">
                  {lang === 'zh' ? themeSpec.labelZh : themeSpec.labelEn}
                </span>
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </button>

              {themeMenuOpen && (
                <div
                  className={`absolute right-0 mt-2 w-48 rounded-xl border p-1.5 ${dropdownSurface}`}
                >
                  <p
                    className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                      isLight ? 'text-stone-500' : 'text-slate-400'
                    }`}
                  >
                    {tr('Venue Theme', '场地氛围主题')}
                  </p>
                  {VENUE_THEME_LIST.map((item) => {
                    const active = item.id === venueTheme;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setVenueTheme(item.id as VenueThemeId);
                          setThemeMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                          active
                            ? isLight
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-500/20 text-emerald-300'
                            : isLight
                              ? 'text-stone-700 hover:bg-stone-100'
                              : 'text-slate-200 hover:bg-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/20"
                            style={{ backgroundColor: item.swatch }}
                          />
                          <span>
                            {lang === 'zh' ? item.labelZh : item.labelEn}
                          </span>
                        </span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Settings / Identity Button */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={tr('Settings & contact info', '设置与联系方式')}
              title={tr('Settings & contact info', '设置与联系方式')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 lg:px-3 lg:py-1.5 ${buttonSurface}`}
            >
              <Settings className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden lg:inline">
                {tr('Settings', '设置')}
              </span>
            </button>

            {/* Language Toggle Pill */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label={tr('Switch language', '切换语言')}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 lg:gap-1.5 lg:px-3 ${buttonSurface}`}
            >
              <span
                className={
                  lang === 'en'
                    ? isLight
                      ? 'text-amber-700'
                      : 'text-emerald-400'
                    : isLight
                      ? 'text-stone-400'
                      : 'text-slate-400'
                }
              >
                EN
              </span>
              <span className={isLight ? 'text-stone-300' : 'text-slate-600'}>
                |
              </span>
              <span
                className={
                  lang === 'zh'
                    ? isLight
                      ? 'text-amber-700'
                      : 'text-emerald-400'
                    : isLight
                      ? 'text-stone-400'
                      : 'text-slate-400'
                }
              >
                中文
              </span>
            </button>

            {/* Avatar Button */}
            <button
              type="button"
              onClick={onOpenAvatar}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-xs font-semibold transition active:scale-95 lg:gap-2 lg:px-3 ${buttonSurface}`}
            >
              <PixelAvatarPreview
                avatar={guest.avatar}
                size={20}
                className="shrink-0"
              />
              <span>{tr('Avatar', '捏小人')}</span>
            </button>

            {/* My Booth Button */}
            <button
              type="button"
              onClick={onOpenMyBooth}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 lg:px-3.5 ${
                myBooth
                  ? isLight
                    ? 'border-emerald-600/40 bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : canClaimBooth === false
                    ? buttonSurface
                    : 'border-emerald-500/50 bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {canClaimBooth === false && !myBooth ? (
                <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              ) : (
                <Store className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{tr('My Booth', '我的展台')}</span>
              {myBooth && (
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    isLight
                      ? 'bg-emerald-800/40 text-white'
                      : 'bg-emerald-950/70 text-emerald-300'
                  }`}
                >
                  #{String(myBooth.slotIndex + 1).padStart(2, '0')}
                </span>
              )}
            </button>

            {/* Directory Button */}
            <button
              type="button"
              onClick={onOpenDirectory}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 lg:px-3.5 ${buttonSurface}`}
            >
              <LayoutGrid
                className={`h-3.5 w-3.5 shrink-0 ${
                  isLight ? 'text-amber-700' : 'text-emerald-400'
                }`}
              />
              <span>{tr('Directory', '全部展台')}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] ${
                  isLight
                    ? 'bg-stone-200 text-stone-700'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {booths.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Inline Identity & Preferences Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hv-settings-title"
            className="w-full max-w-md rounded-2xl border border-emerald-500/35 bg-slate-950 p-5 text-slate-100 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="hv-settings-title"
                  className="text-lg font-bold text-white"
                >
                  {tr('Identity & Preferences', '身份名片与偏好设置')}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {tr(
                    'Bind your name & contact info so other builders can hover your booth avatar to connect.',
                    '绑定昵称与联系方式后，其他参会者悬停在您的展台小人上即可查看并联系您。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label={tr('Close settings', '关闭设置')}
                className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label
                  htmlFor="settings-display-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  {tr('Display Name', '显示昵称')}
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={40}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Builder#428"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  {tr('Email (Optional)', '联系邮箱（选填）')}
                </label>
                <input
                  id="settings-email"
                  type="email"
                  maxLength={80}
                  value={draftEmail}
                  onChange={(e) => setDraftEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-social"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  {tr('Social Handle / Link (Optional)', '社交账号 / 链接（选填）')}
                </label>
                <input
                  id="settings-social"
                  type="text"
                  maxLength={100}
                  value={draftSocial}
                  onChange={(e) => setDraftSocial(e.target.value)}
                  placeholder="@handle or https://github.com/you"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-personal-url"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  {tr('Personal Website (Optional)', '个人网页（选填）')}
                </label>
                <input
                  id="settings-personal-url"
                  type="text"
                  maxLength={160}
                  value={draftPersonalUrl}
                  onChange={(e) => setDraftPersonalUrl(e.target.value)}
                  placeholder="https://your-site.com"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 font-mono text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
                />
              </div>

              {settingsError && (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {settingsError}
                </p>
              )}

              {/* Venue Theme Selector */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Palette className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{tr('Venue Theme', '场地主题')}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {VENUE_THEME_LIST.map((item) => {
                    const active = item.id === venueTheme;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setVenueTheme(item.id)}
                        className={`flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                            style={{ backgroundColor: item.swatch }}
                          />
                          {active && (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                        </div>
                        <span className="text-xs font-semibold leading-tight">
                          {lang === 'zh' ? item.labelZh : item.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
                >
                  {tr('Cancel', '取消')}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  {tr('Save Identity', '保存名片')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function HudBottomBar() {
  const { tr } = useI18n();
  const { booths, sendEmoji, venueTheme } = useVenue();

  const liveProjectCount = booths.filter((b) => !b.isDemo).length;
  const themeSpec = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];
  const isLight = themeSpec.isLight;

  const pillSurface = isLight
    ? 'border-amber-900/15 bg-white/90 text-stone-700 shadow-md'
    : venueTheme === 'retro-pastel'
      ? 'border-indigo-400/30 bg-[#161b2e]/85 text-slate-300 shadow-lg'
      : 'border-slate-800/90 bg-slate-950/80 text-slate-400 shadow-lg';

  const emojiBarSurface = isLight
    ? 'border-amber-700/25 bg-white/90 shadow-[0_8px_28px_rgba(120,90,40,0.18)]'
    : 'border-emerald-500/35 bg-slate-950/85 shadow-[0_8px_30px_rgba(0,0,0,0.5)]';

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-center gap-3 p-2.5 sm:p-4 lg:justify-between">
      {/* Bottom-Left Controls Hint (Desktop >= 1024px) */}
      <div
        className={`pointer-events-auto hidden shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs backdrop-blur-md lg:flex ${pillSurface}`}
      >
        <span
          className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
            isLight
              ? 'border-stone-300 bg-stone-100 text-stone-800'
              : 'border-slate-700 bg-slate-900 text-slate-200'
          }`}
        >
          WASD
        </span>
        <span className="whitespace-nowrap">
          {tr('Click to walk · Inspect booths', '点击移动 · 查看展台')}
        </span>
      </div>

      {/* Bottom-Center Quick Emoji Rain Bar */}
      <div
        className={`pointer-events-auto flex max-w-full items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 backdrop-blur-md sm:gap-2 sm:px-3.5 sm:py-2 ${emojiBarSurface}`}
      >
        <span
          className={`hidden items-center gap-1 pr-1 text-xs font-medium sm:inline-flex ${
            isLight ? 'text-stone-600' : 'text-slate-400'
          }`}
        >
          <Sparkles
            className={`h-3.5 w-3.5 ${
              isLight ? 'text-amber-600' : 'text-emerald-400'
            }`}
          />
          <span className="whitespace-nowrap">{tr('Cheer', '打气')}</span>
        </span>
        {QUICK_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => sendEmoji(emoji)}
            aria-label={tr(`Send ${emoji} emoji`, `发送 ${emoji} 表情`)}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-transparent text-lg transition hover:scale-110 active:scale-90 sm:h-10 sm:w-10 sm:text-xl ${
              isLight
                ? 'bg-amber-50/90 hover:border-amber-500/40 hover:bg-amber-100'
                : 'bg-slate-900/80 hover:border-emerald-500/40 hover:bg-slate-800'
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Bottom-Right Sponsors / Live Projects Badge (Desktop >= 1024px) */}
      <div
        className={`pointer-events-auto hidden shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs backdrop-blur-md lg:flex ${pillSurface}`}
      >
        <span
          className={`whitespace-nowrap font-mono ${
            isLight ? 'text-emerald-700' : 'text-emerald-400'
          }`}
        >
          {liveProjectCount} {tr('Builders', '个参赛项目')}
        </span>
        <span className={isLight ? 'text-stone-300' : 'text-slate-700'}>
          ·
        </span>
        <span
          className={`whitespace-nowrap ${
            isLight ? 'text-stone-700' : 'text-slate-300'
          }`}
        >
          {EVENT_CONFIG.sponsors.join(' · ')}
        </span>
      </div>
    </div>
  );
}

export function HudOverlay(props: HudOverlayProps) {
  return (
    <>
      <HudTopBar {...props} />
      <HudBottomBar />
    </>
  );
}

export default HudOverlay;
