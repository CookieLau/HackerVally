'use client';

import React, { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/authStore';
import { DEMO_LUMA_EMAILS, VENUE_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { useVenue } from '@/lib/venueStore';
import type { HackathonEvent } from '@/types';

export interface LumaAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  reason?: 'signin' | 'claim_locked' | 'participants_only';
  eventName?: string;
  onSuccess?: () => void;
}

export function LumaAuthModal({
  isOpen,
  onClose,
  reason = 'signin',
  eventName,
  onSuccess,
}: LumaAuthModalProps) {
  const { tr } = useI18n();
  const { requestOtp, verifyOtp, continueAsGuest } = useAuth();
  const { updateGuest, venueTheme, guest } = useVenue();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [authorizedEvents, setAuthorizedEvents] = useState<HackathonEvent[]>([]);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEmail((prev) => prev || guest.email || '');
    setCode('');
    setDemoCode(null);
    setAuthorizedEvents([]);
    setError(null);
  }, [isOpen, guest.email]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const themeSpec = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];
  const isLight = themeSpec.isLight;

  const targetEventLabel = eventName || tr('this event', '当前活动');

  const headerContent = (() => {
    if (reason === 'claim_locked') {
      return {
        badge: tr('Booth Claim Locked', '展位认领权限验证'),
        title: tr('Verify Luma Participant Email', '验证 Luma 参赛邮箱'),
        subtitle: tr(
          `You can explore, cheer, and comment freely — claiming a booth in ${targetEventLabel} requires a registered Luma participant email.`,
          `您可以自由逛展、点赞与留言；但在「${targetEventLabel}」认领或编辑展位，需使用已报名该活动的 Luma 邮箱进行验证。`,
        ),
        icon: <Lock className="h-4 w-4 text-amber-400" />,
      };
    }
    if (reason === 'participants_only') {
      return {
        badge: tr('Participants Only', '仅限受邀参赛者'),
        title: tr('Luma Verification Required', '需要 Luma 邮箱认证'),
        subtitle: tr(
          `${targetEventLabel} is restricted to registered Luma participants. Verify your Luma email to enter the venue.`,
          `「${targetEventLabel}」当前仅对已报名的 Luma 参赛者开放。请验证您的 Luma 邮箱以进入会场。`,
        ),
        icon: <ShieldCheck className="h-4 w-4 text-purple-400" />,
      };
    }
    return {
      badge: tr('Luma Email Verification', 'Luma 邮箱验证'),
      title: tr('Sign In with Luma Email', '使用 Luma 邮箱登录'),
      subtitle: tr(
        'Verify the email you registered on Luma to unlock authorized hackathon venues and booth claiming.',
        '验证您在 Luma 报名活动时填写的邮箱，即可解锁对应黑客松会场与展位认领权限。',
      ),
      icon: <UserCheck className="h-4 w-4 text-emerald-400" />,
    };
  })();

  const handleSendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (sending) return;

    const trimmed = email.trim();
    if (!trimmed) {
      setError(tr('Please enter your Luma email address.', '请输入您的 Luma 邮箱地址。'));
      return;
    }

    setSending(true);
    setError(null);
    try {
      const res = await requestOtp(trimmed);
      if (!res.ok) {
        setError(res.error || tr('Failed to send verification code.', '发送验证码失败，请重试。'));
        return;
      }
      setDemoCode(res.demoCode ?? null);
      setAuthorizedEvents(res.authorizedEvents ?? []);
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (verifying) return;

    const trimmedEmail = email.trim();
    const trimmedCode = code.trim();
    if (!trimmedEmail || !trimmedCode) {
      setError(tr('Enter both your email and the 6-digit code.', '请输入邮箱与 6 位数字验证码。'));
      return;
    }

    setVerifying(true);
    setError(null);
    try {
      const res = await verifyOtp(trimmedEmail, trimmedCode);
      if (!res.ok) {
        setError(res.error || tr('Invalid or expired verification code.', '验证码无效或已过期。'));
        return;
      }
      updateGuest({ email: res.email ?? trimmedEmail.toLowerCase() });
      onSuccess?.();
      onClose();
    } finally {
      setVerifying(false);
    }
  };

  const handleGuestContinue = () => {
    continueAsGuest();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm select-text"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="luma-auth-title"
    >
      <div
        className={`relative w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl ${
          isLight
            ? 'border-amber-300/90 bg-[#fffaf0] text-stone-900'
            : 'border-emerald-500/40 bg-[#0d131b] text-slate-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-3 border-b px-5 py-4 ${
            isLight
              ? 'border-amber-200 bg-amber-50/90'
              : 'border-slate-800 bg-slate-950/75'
          }`}
        >
          <div className="space-y-1.5">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold ${
                isLight
                  ? 'border-amber-300 bg-white text-amber-800'
                  : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              {headerContent.icon}
              <span>{headerContent.badge}</span>
            </div>
            <h2 id="luma-auth-title" className="text-lg font-extrabold tracking-tight">
              {headerContent.title}
            </h2>
            <p
              className={`text-xs leading-relaxed ${
                isLight ? 'text-stone-600' : 'text-slate-400'
              }`}
            >
              {headerContent.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close verification modal', '关闭验证弹窗')}
            className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
              isLight
                ? 'border-stone-300 bg-white text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500 hover:text-white'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-4">
          {/* Quick-fill Demo Luma Emails */}
          <div className="space-y-1.5">
            <p
              className={`text-[11px] font-mono font-semibold ${
                isLight ? 'text-stone-600' : 'text-slate-400'
              }`}
            >
              {tr('Quick-fill test Luma emails:', '快速填入测试 Luma 邮箱：')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_LUMA_EMAILS.map((item) => {
                const active = email.trim().toLowerCase() === item.email;
                return (
                  <button
                    key={item.email}
                    type="button"
                    onClick={() => {
                      setEmail(item.email);
                      setDemoCode(null);
                      setCode('');
                      setError(null);
                    }}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-mono transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400 font-semibold'
                        : isLight
                          ? 'border-stone-300 bg-white text-stone-700 hover:border-amber-500'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/60'
                    }`}
                    title={tr(item.labelEn, item.labelZh)}
                  >
                    {item.email}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 1: Email + Send Code */}
          <form onSubmit={handleSendCode} className="space-y-2">
            <label
              htmlFor="luma-email-input"
              className={`block text-xs font-semibold ${
                isLight ? 'text-stone-700' : 'text-slate-300'
              }`}
            >
              {tr('Luma Registered Email', 'Luma 报名邮箱')}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="luma-email-input"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="builder@lorong.ai"
                  className={`w-full rounded-xl border py-2 pl-9 pr-3 text-sm focus:outline-none ${
                    isLight
                      ? 'border-stone-300 bg-white text-stone-900 focus:border-amber-500'
                      : 'border-slate-700 bg-slate-950/90 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? tr('Sending...', '发送中...') : tr('Send Code', '发送验证码')}</span>
              </button>
            </div>
          </form>

          {/* Inline Demo OTP Banner */}
          {demoCode && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 space-y-1.5 ${
                isLight
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                  : 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{tr('Demo OTP Code (10m TTL):', '演示验证码（10 分钟有效）：')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setCode(demoCode)}
                  className="rounded-md bg-emerald-500 px-2 py-0.5 text-xs font-mono font-bold tracking-widest text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  title={tr('Click to auto-fill code', '点击自动填入')}
                >
                  {demoCode}
                </button>
              </div>
              <p className="text-[11px] opacity-85">
                {authorizedEvents.length > 0
                  ? tr(
                      `Matches ${authorizedEvents.length} authorized event(s): ${authorizedEvents.map((e) => e.name).join(', ')}`,
                      `已匹配 ${authorizedEvents.length} 个已报名活动：${authorizedEvents.map((e) => e.name).join('、')}`,
                    )
                  : tr(
                      'Valid email, but 0 hackathon booth grants matched (explore-only guest access).',
                      '邮箱格式有效，但未匹配到参赛活动名单（可作为访客浏览互动）。',
                    )}
              </p>
            </div>
          )}

          {/* Step 2: 6-digit OTP Code Verification */}
          <form onSubmit={handleVerify} className="space-y-3">
            <div>
              <label
                htmlFor="luma-otp-input"
                className={`block text-xs font-semibold mb-1.5 ${
                  isLight ? 'text-stone-700' : 'text-slate-300'
                }`}
              >
                {tr('6-Digit Verification Code', '6 位数字验证码')}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="luma-otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (error) setError(null);
                  }}
                  placeholder="123456"
                  className={`w-full rounded-xl border py-2 pl-9 pr-3 text-sm font-mono tracking-[0.25em] focus:outline-none ${
                    isLight
                      ? 'border-stone-300 bg-white text-stone-900 focus:border-amber-500'
                      : 'border-slate-700 bg-slate-950/90 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
                  }`}
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {reason === 'signin' && (
                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className={`rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    isLight
                      ? 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {tr('Continue as Guest', '游客直接逛展')}
                </button>
              )}

              <button
                type="submit"
                disabled={verifying || code.trim().length !== 6}
                className="pixel-btn inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {verifying
                    ? tr('Verifying...', '验证中...')
                    : tr('Verify & Continue', '验证并继续')}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default LumaAuthModal;
