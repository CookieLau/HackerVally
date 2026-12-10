'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  AtSign,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Heart,
  ImagePlus,
  Mail,
  Maximize2,
  MessageSquare,
  Pencil,
  Send,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { PixelAvatarPreview } from '@/components/PixelAvatarPreview';
import { BOOTH_THEMES, QUICK_EMOJIS, VENUE_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import type { Booth, BoothMediaItem } from '@/types';

export interface BoothDetailDrawerProps {
  booth: Booth | null;
  onClose: () => void;
  onEditBooth: (booth: Booth) => void;
}

function getVideoEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}`;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'embed' && parts[1]) {
        return `https://www.youtube.com/embed/${encodeURIComponent(parts[1])}`;
      }
      if (parts[0] === 'shorts' && parts[1]) {
        return `https://www.youtube.com/embed/${encodeURIComponent(parts[1])}`;
      }
    }

    if (host === 'loom.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'share' || parts[0] === 'embed') && parts[1]) {
        return `https://www.loom.com/embed/${encodeURIComponent(parts[1])}`;
      }
    }

    if (host === 'vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const id = parts.find((p) => /^\d+$/.test(p));
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }

    if (host === 'player.vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'video' && parts[1] && /^\d+$/.test(parts[1])) {
        return `https://player.vimeo.com/video/${parts[1]}`;
      }
    }

    return null;
  } catch {
    return null;
  }
}

function isSafeMediaUrl(url: string, type: BoothMediaItem['type']): boolean {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return false;
  if (type === 'image' && /^data:image\//i.test(trimmed)) return true;
  if (type === 'video' && /^data:video\//i.test(trimmed)) return true;
  if (/^blob:/i.test(trimmed)) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return /^https?:\/\//i.test(trimmed);
}

export function BoothDetailDrawer({
  booth,
  onClose,
  onEditBooth,
}: BoothDetailDrawerProps) {
  const { tr } = useI18n();
  const {
    guest,
    booths,
    venueTheme,
    sendEmoji,
    hasLikedBooth,
    commentsByBooth,
    loadComments,
    addComment,
  } = useVenue();

  const [copied, setCopied] = useState(false);
  const [copiedContact, setCopiedContact] = useState<'email' | 'social' | 'website' | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentWarning, setCommentWarning] = useState<string | null>(null);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const galleryRef = useRef<HTMLDivElement | null>(null);

  const liveBooth = booth
    ? booths.find((item) => item.id === booth.id) ?? booth
    : null;

  const mediaItems = useMemo(
    () =>
      (liveBooth?.media ?? []).filter((item) =>
        isSafeMediaUrl(item.url, item.type)
      ),
    [liveBooth?.media]
  );

  const imageMediaItems = useMemo(
    () => mediaItems.filter((item) => item.type === 'image'),
    [mediaItems]
  );

  useEffect(() => {
    if (!liveBooth) return;
    setCopied(false);
    setCopiedContact(null);
    setCommentWarning(null);
    setCommentText('');
    setLightboxIndex(null);
    void loadComments(liveBooth.id);
  }, [liveBooth?.id, loadComments]);

  useEffect(() => {
    if (!liveBooth) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex !== null) {
        if (e.key === 'Escape') {
          setLightboxIndex(null);
        } else if (e.key === 'ArrowLeft' && imageMediaItems.length > 1) {
          setLightboxIndex((prev) =>
            prev === null
              ? null
              : (prev - 1 + imageMediaItems.length) % imageMediaItems.length
          );
        } else if (e.key === 'ArrowRight' && imageMediaItems.length > 1) {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev + 1) % imageMediaItems.length
          );
        }
        return;
      }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [liveBooth, lightboxIndex, imageMediaItems.length, onClose]);

  if (!liveBooth) return null;

  const palette = BOOTH_THEMES[liveBooth.theme] ?? BOOTH_THEMES['hacker-green'];
  const venueSpec = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];
  const isLight = venueSpec.isLight;
  const safeUrl = sanitizeDemoUrl(liveBooth.demoUrl);
  const isOwner = liveBooth.ownerGuestId === guest.id && !liveBooth.isDemo;
  const liked = hasLikedBooth(liveBooth.id);
  const comments = commentsByBooth[liveBooth.id] ?? [];
  const highlights = (liveBooth.highlights ?? []).filter((h) => h.trim().length > 0);

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/booth/${liveBooth.id}`;
    await copyText(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyContact = async (
    kind: 'email' | 'social' | 'website',
    value: string
  ) => {
    await copyText(value);
    setCopiedContact(kind);
    window.setTimeout(() => setCopiedContact(null), 1800);
  };

  const safeWebsiteUrl = liveBooth.websiteUrl
    ? sanitizeDemoUrl(liveBooth.websiteUrl)
    : null;
  const safeGithubUrl = liveBooth.githubUrl
    ? sanitizeDemoUrl(liveBooth.githubUrl)
    : null;
  const safeOwnerWebsite = liveBooth.ownerWebsite
    ? sanitizeDemoUrl(liveBooth.ownerWebsite)
    : null;

  const socialHref = (() => {
    const raw = (liveBooth.ownerSocial ?? '').trim();
    if (!raw || raw.startsWith('@') || !raw.includes('.')) return null;
    const checked = sanitizeDemoUrl(raw);
    return checked.valid ? checked.url : null;
  })();

  const scrollGallery = (direction: -1 | 1) => {
    if (!galleryRef.current) return;
    galleryRef.current.scrollBy({
      left: direction * 380,
      behavior: 'smooth',
    });
  };

  const getModerationMessage = (reason?: string) => {
    switch (reason) {
      case 'empty':
        return tr(
          'Please write a comment before posting.',
          '请先输入评论内容再发送。'
        );
      case 'too_long':
        return tr(
          'Comment is too long (maximum 300 characters).',
          '评论字数超出限制（最多 300 字）。'
        );
      case 'spam':
        return tr(
          'Hold on — your comment looks like promotional spam or an unsafe link.',
          '提示：该评论疑似广告或包含不安全链接，未通过审核。'
        );
      case 'offensive':
        return tr(
          'Please keep feedback respectful and builder-friendly.',
          '请保持友善交流，该评论未通过社区审核。'
        );
      default:
        return tr(
          'Your comment could not be posted due to content moderation.',
          '评论未通过内容审核，请修改后再试。'
        );
    }
  };

  const handleCommentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) {
      setCommentWarning(getModerationMessage('empty'));
      return;
    }

    setCommentWarning(null);
    setIsSubmittingComment(true);
    try {
      const result = await addComment(liveBooth.id, trimmed);
      if (!result.ok) {
        setCommentWarning(getModerationMessage(result.reason));
        return;
      }
      setCommentText('');
    } catch {
      setCommentWarning(
        tr(
          'Could not post comment right now. Please try again.',
          '评论发送失败，请稍后重试。'
        )
      );
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const modalShellClass = isLight
    ? 'border-stone-300 bg-[#fffdf8] text-stone-900 shadow-2xl'
    : venueTheme === 'retro-pastel'
      ? 'border-indigo-400/35 bg-[#161b2e] text-slate-100 shadow-2xl'
      : 'border-emerald-500/35 bg-slate-950 text-slate-100 shadow-2xl';

  const subtleCardClass = isLight
    ? 'border-stone-200 bg-stone-50/95 text-stone-800'
    : venueTheme === 'retro-pastel'
      ? 'border-indigo-400/20 bg-[#1e2640]/75 text-slate-100'
      : 'border-slate-800 bg-slate-900/60 text-slate-100';

  const secondaryBtnClass = isLight
    ? 'border-stone-300 bg-white text-stone-800 hover:border-amber-600/60 hover:bg-amber-50'
    : 'border-slate-700 bg-slate-900 text-slate-100 hover:border-emerald-500/60 hover:bg-slate-800';

  const mutedTextClass = isLight ? 'text-stone-500' : 'text-slate-400';

  const activeLightboxItem =
    lightboxIndex !== null ? imageMediaItems[lightboxIndex] ?? null : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={liveBooth.projectName}
        className={`relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border ${modalShellClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Top Close Bar */}
        <div
          className={`sticky top-0 z-10 flex items-center justify-between border-b px-4 py-3 backdrop-blur-md sm:px-6 ${
            isLight
              ? 'border-stone-200 bg-[#fffdf8]/95'
              : venueTheme === 'retro-pastel'
                ? 'border-indigo-400/20 bg-[#161b2e]/95'
                : 'border-slate-800/90 bg-slate-950/95'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${
                isLight
                  ? 'border-stone-300 bg-stone-100 text-stone-800'
                  : 'border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              #{String(liveBooth.slotIndex + 1).padStart(2, '0')}
            </span>
            {liveBooth.isDemo && (
              <span className="rounded-md border border-amber-300/70 bg-amber-400 px-2 py-0.5 font-mono text-xs font-black tracking-wider text-slate-950">
                DEMO
              </span>
            )}
            <span className={`hidden text-xs sm:inline ${mutedTextClass}`}>
              {tr('App Store Showcase Card', '项目展台详情页')}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close showcase', '关闭展台详情')}
            className={`rounded-lg border p-1.5 transition ${
              isLight
                ? 'border-stone-300 bg-white text-stone-600 hover:text-stone-900'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-white'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-4 sm:p-6">
          {/* Demo Banner */}
          {liveBooth.isDemo && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/60 bg-amber-500/15 px-4 py-2.5 text-xs font-medium text-amber-500 sm:text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span className={isLight ? 'text-amber-900' : 'text-amber-200'}>
                {tr(
                  'Sample DEMO booth — not a competing project tonight',
                  '官方示例展台 · 非今晚参赛项目'
                )}
              </span>
            </div>
          )}

          {/* App Store Hero Header */}
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {/* App Icon Frame */}
              <div
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 shadow-lg sm:h-24 sm:w-24"
                style={{
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  boxShadow: `0 8px 28px ${palette.glow}`,
                }}
              >
                <PixelAvatarPreview avatar={liveBooth.ownerAvatar} size={64} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                    {liveBooth.projectName}
                  </h2>
                  {liveBooth.isDemo && (
                    <span className="rounded bg-amber-400 px-2 py-0.5 font-mono text-[11px] font-black text-slate-950">
                      DEMO
                    </span>
                  )}
                </div>

                <p
                  className={`mt-1 text-sm leading-relaxed sm:text-base ${
                    isLight ? 'text-stone-700' : 'text-slate-300'
                  }`}
                >
                  {liveBooth.tagline}
                </p>

                {liveBooth.tags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {liveBooth.tags.slice(0, 3).map((tag, idx) => (
                      <span
                        key={`${tag}-${idx}`}
                        className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                        style={{
                          borderColor: `${palette.primary}66`,
                          backgroundColor: isLight
                            ? `${palette.primary}15`
                            : palette.bg,
                          color: isLight ? palette.bg : palette.secondary,
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right CTAs */}
            <div className="flex shrink-0 flex-wrap gap-2 md:w-52 md:flex-col">
              {safeUrl.valid ? (
                <a
                  href={safeUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-md transition hover:bg-emerald-400"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  <span>{tr('Launch Live Demo', '打开在线 Demo')}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-700/50 bg-slate-800/40 px-4 py-2.5 text-sm font-semibold text-slate-500"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  <span>{tr('Demo Link Unavailable', '暂无有效 Demo 链接')}</span>
                </button>
              )}

              {safeWebsiteUrl?.valid && (
                <a
                  href={safeWebsiteUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${secondaryBtnClass}`}
                >
                  <Globe className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span>{tr('Website', '项目官网')}</span>
                </a>
              )}

              {safeGithubUrl?.valid && (
                <a
                  href={safeGithubUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${secondaryBtnClass}`}
                >
                  <Code2 className="h-4 w-4 shrink-0 text-purple-400" />
                  <span>GitHub</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleCopyShareLink}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${secondaryBtnClass}`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                    <span className="text-emerald-500">
                      {tr('Copied!', '已复制！')}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0 opacity-75" />
                    <span>{tr('Copy Share Link', '复制分享链接')}</span>
                  </>
                )}
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => onEditBooth(liveBooth)}
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${secondaryBtnClass}`}
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0" />
                  <span>{tr('Edit Booth', '编辑展台')}</span>
                </button>
              )}
            </div>
          </div>

          {/* App Store Info Strip: Booth # | Likes | Builder + Contact Chips */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${subtleCardClass}`}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div>
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${mutedTextClass}`}>
                  {tr('Booth', '展位')}
                </p>
                <p className="font-mono text-sm font-bold">
                  #{String(liveBooth.slotIndex + 1).padStart(2, '0')}
                </p>
              </div>

              <div className={`h-7 w-px ${isLight ? 'bg-stone-200' : 'bg-slate-800'}`} />

              <div>
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${mutedTextClass}`}>
                  {tr('Cheers', '点赞')}
                </p>
                <p className="inline-flex items-center gap-1 text-sm font-bold">
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      liked ? 'fill-rose-500 text-rose-500' : 'text-rose-400'
                    }`}
                  />
                  <span>{liveBooth.likesCount}</span>
                </p>
              </div>

              <div className={`h-7 w-px ${isLight ? 'bg-stone-200' : 'bg-slate-800'}`} />

              <div>
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${mutedTextClass}`}>
                  {tr('Builder', '开发者')}
                </p>
                <p className="text-sm font-bold">{liveBooth.ownerName}</p>
              </div>
            </div>

            {(liveBooth.ownerEmail ||
              liveBooth.ownerSocial ||
              safeOwnerWebsite?.valid) && (
              <div className="flex flex-wrap items-center gap-2">
                {liveBooth.ownerEmail && (
                  <div
                    className={`inline-flex max-w-full items-center overflow-hidden rounded-lg border text-xs ${
                      isLight
                        ? 'border-stone-300 bg-white text-stone-700'
                        : 'border-slate-700 bg-slate-950/80 text-slate-200'
                    }`}
                  >
                    <a
                      href={`mailto:${liveBooth.ownerEmail}`}
                      className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:opacity-80"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="truncate">{liveBooth.ownerEmail}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyContact('email', liveBooth.ownerEmail ?? '')
                      }
                      aria-label={tr('Copy email', '复制邮箱')}
                      className={`border-l px-2 py-1 transition ${
                        isLight
                          ? 'border-stone-200 hover:bg-stone-100'
                          : 'border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      {copiedContact === 'email' ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-75" />
                      )}
                    </button>
                  </div>
                )}

                {liveBooth.ownerSocial && (
                  <div
                    className={`inline-flex max-w-full items-center overflow-hidden rounded-lg border text-xs ${
                      isLight
                        ? 'border-stone-300 bg-white text-stone-700'
                        : 'border-slate-700 bg-slate-950/80 text-slate-200'
                    }`}
                  >
                    {socialHref ? (
                      <a
                        href={socialHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:opacity-80"
                      >
                        <AtSign className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                        <span className="truncate">{liveBooth.ownerSocial}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyContact('social', liveBooth.ownerSocial ?? '')
                        }
                        className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:opacity-80"
                      >
                        <AtSign className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                        <span className="truncate">{liveBooth.ownerSocial}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyContact('social', liveBooth.ownerSocial ?? '')
                      }
                      aria-label={tr('Copy social handle', '复制社交账号')}
                      className={`border-l px-2 py-1 transition ${
                        isLight
                          ? 'border-stone-200 hover:bg-stone-100'
                          : 'border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      {copiedContact === 'social' ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-75" />
                      )}
                    </button>
                  </div>
                )}

                {safeOwnerWebsite?.valid && (
                  <div
                    className={`inline-flex max-w-full items-center overflow-hidden rounded-lg border text-xs ${
                      isLight
                        ? 'border-stone-300 bg-white text-stone-700'
                        : 'border-slate-700 bg-slate-950/80 text-slate-200'
                    }`}
                  >
                    <a
                      href={safeOwnerWebsite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:opacity-80"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span className="truncate">
                        {tr('Personal Site', '个人主页')}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyContact('website', safeOwnerWebsite.url)
                      }
                      aria-label={tr('Copy personal website', '复制个人网页')}
                      className={`border-l px-2 py-1 transition ${
                        isLight
                          ? 'border-stone-200 hover:bg-stone-100'
                          : 'border-slate-800 hover:bg-slate-800'
                      }`}
                    >
                      {copiedContact === 'website' ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-75" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* App Store Horizontal Showcase Gallery */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wider">
                {tr('Product Showcase', '产品展示与演示')}
              </h3>
              {mediaItems.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollGallery(-1)}
                    aria-label={tr('Previous media', '上一张')}
                    className={`rounded-lg border p-1.5 transition ${secondaryBtnClass}`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollGallery(1)}
                    aria-label={tr('Next media', '下一张')}
                    className={`rounded-lg border p-1.5 transition ${secondaryBtnClass}`}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {mediaItems.length > 0 ? (
              <div
                ref={galleryRef}
                className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 scroll-smooth"
              >
                {mediaItems.map((item) => {
                  const embedUrl =
                    item.type === 'video' ? getVideoEmbedUrl(item.url) : null;
                  const imageIdx =
                    item.type === 'image'
                      ? imageMediaItems.findIndex((img) => img.id === item.id)
                      : -1;

                  return (
                    <div
                      key={item.id}
                      className={`w-[86%] shrink-0 snap-start overflow-hidden rounded-2xl border sm:w-[420px] ${subtleCardClass}`}
                    >
                      {item.type === 'video' ? (
                        embedUrl ? (
                          <iframe
                            src={embedUrl}
                            title={item.caption || liveBooth.projectName}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="aspect-video w-full border-0 bg-black"
                          />
                        ) : (
                          <video
                            src={item.url}
                            controls
                            playsInline
                            className="aspect-video w-full bg-black object-contain"
                          />
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (imageIdx >= 0) setLightboxIndex(imageIdx);
                          }}
                          className="group relative block w-full overflow-hidden bg-slate-950 text-left"
                        >
                          <img
                            src={item.url}
                            alt={item.caption || liveBooth.projectName}
                            className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                          />
                          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                            <Maximize2 className="h-3 w-3" />
                            <span>{tr('Zoom', '放大')}</span>
                          </span>
                        </button>
                      )}

                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <span className={`truncate font-medium ${mutedTextClass}`}>
                          {item.caption ||
                            (item.type === 'video'
                              ? tr('Demo Video', '演示视频')
                              : tr('Project Screenshot', '项目截图'))}
                        </span>
                        {item.type === 'video' && (
                          <Video className="h-3.5 w-3.5 shrink-0 text-purple-400" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center"
                style={{
                  borderColor: `${palette.primary}66`,
                  backgroundColor: isLight
                    ? `${palette.primary}0d`
                    : `${palette.bg}cc`,
                }}
              >
                <div
                  className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border"
                  style={{
                    borderColor: `${palette.primary}55`,
                    backgroundColor: `${palette.primary}20`,
                    color: isLight ? palette.bg : palette.secondary,
                  }}
                >
                  <ImagePlus className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold">
                  {tr(
                    'No screenshots or demo video uploaded yet',
                    '暂未上传产品截图或演示视频'
                  )}
                </p>
                <p className={`mt-1 max-w-md text-xs ${mutedTextClass}`}>
                  {tr(
                    'Builders can showcase up to 6 screenshots and demo videos right inside their booth card.',
                    '开发者可上传最多 6 张产品截图或嵌入演示视频，打造 App Store 级别展台。'
                  )}
                </p>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => onEditBooth(liveBooth)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{tr('Add Media', '添加截图 / 视频')}</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Key Highlights */}
          {highlights.length > 0 && (
            <section>
              <h3 className="mb-3 inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                <span>{tr('Key Highlights', '核心亮点')}</span>
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {highlights.map((highlight, idx) => (
                  <div
                    key={`${idx}-${highlight}`}
                    className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed sm:text-sm ${subtleCardClass}`}
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: palette.primary }}
                    />
                    <span>{highlight}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Reactions + Comments Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            {/* Quick Emoji / Cheer */}
            <div className={`rounded-2xl border p-4 lg:col-span-2 ${subtleCardClass}`}>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {tr('Cheer for this booth', '为该展台打气')}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    liked
                      ? 'border-rose-400/50 bg-rose-500/15 text-rose-400'
                      : isLight
                        ? 'border-stone-300 bg-white text-stone-700'
                        : 'border-slate-700 bg-slate-950 text-slate-200'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      liked ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
                    }`}
                  />
                  <span>{liveBooth.likesCount}</span>
                  {liked && <span>· {tr('Liked', '已赞')}</span>}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => sendEmoji(emoji, { boothId: liveBooth.id })}
                    aria-label={tr(`React with ${emoji}`, `发送 ${emoji}`)}
                    className={`flex h-11 flex-1 items-center justify-center rounded-xl border text-xl transition hover:scale-105 active:scale-95 ${
                      isLight
                        ? 'border-stone-200 bg-white hover:border-amber-500/60'
                        : 'border-slate-800 bg-slate-950/90 hover:border-emerald-500/50'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* Persistent Moderated Comments */}
            <div className={`rounded-2xl border p-4 lg:col-span-3 ${subtleCardClass}`}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <MessageSquare className="h-4 w-4 text-emerald-500" />
                  <span>{tr('Builder Guestbook', '展台留言墙')}</span>
                </h3>
                <span className={`font-mono text-xs ${mutedTextClass}`}>
                  {comments.length}
                </span>
              </div>

              <form onSubmit={handleCommentSubmit} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={320}
                    value={commentText}
                    onChange={(e) => {
                      setCommentText(e.target.value);
                      if (commentWarning) setCommentWarning(null);
                    }}
                    placeholder={tr(
                      'Leave feedback or ask a question...',
                      '留下你的评价或提问...'
                    )}
                    className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm outline-none transition focus:border-emerald-400 ${
                      isLight
                        ? 'border-stone-300 bg-white text-stone-900 placeholder-stone-400'
                        : 'border-slate-700 bg-slate-950 text-white placeholder-slate-500'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingComment}
                    aria-label={tr('Post comment', '发送评论')}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{tr('Send', '发送')}</span>
                  </button>
                </div>

                {commentWarning && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className={isLight ? 'text-amber-900' : 'text-amber-200'}>
                      {commentWarning}
                    </span>
                  </div>
                )}
              </form>

              <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className={`py-4 text-center text-xs ${mutedTextClass}`}>
                    {tr(
                      'No comments yet. Be the first to leave feedback!',
                      '还没有留言，快来留下第一条评价吧！'
                    )}
                  </p>
                ) : (
                  comments.map((comment) => (
                    <div
                      key={comment.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${
                        isLight
                          ? 'border-stone-200 bg-white'
                          : 'border-slate-800/90 bg-slate-950/75'
                      }`}
                    >
                      <div
                        className={`mt-0.5 shrink-0 rounded-lg border p-0.5 ${
                          isLight
                            ? 'border-stone-200 bg-stone-100'
                            : 'border-slate-800 bg-slate-900'
                        }`}
                      >
                        <PixelAvatarPreview
                          avatar={comment.authorAvatar}
                          size={28}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs font-semibold ${
                              isLight ? 'text-emerald-700' : 'text-emerald-300'
                            }`}
                          >
                            {comment.authorName}
                          </span>
                          <span className={`shrink-0 font-mono text-[10px] ${mutedTextClass}`}>
                            {new Date(comment.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="mt-0.5 break-words text-xs leading-relaxed">
                          {comment.body}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox Modal for Enlarged Screenshots */}
      {activeLightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxIndex(null);
          }}
        >
          <div
            className="relative flex max-h-[90vh] max-w-5xl flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label={tr('Close preview', '关闭大图')}
              className="absolute -top-11 right-0 rounded-lg border border-slate-700 bg-slate-900/90 p-2 text-slate-200 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative flex items-center gap-2">
              {imageMediaItems.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null
                        ? 0
                        : (prev - 1 + imageMediaItems.length) %
                          imageMediaItems.length
                    )
                  }
                  aria-label={tr('Previous image', '上一张')}
                  className="rounded-full border border-slate-700 bg-slate-900/80 p-2 text-white hover:bg-slate-800"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <img
                src={activeLightboxItem.url}
                alt={activeLightboxItem.caption || liveBooth.projectName}
                className="max-h-[78vh] max-w-full rounded-xl border border-slate-700/80 object-contain shadow-2xl"
              />

              {imageMediaItems.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null
                        ? 0
                        : (prev + 1) % imageMediaItems.length
                    )
                  }
                  aria-label={tr('Next image', '下一张')}
                  className="rounded-full border border-slate-700 bg-slate-900/80 p-2 text-white hover:bg-slate-800"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>

            {activeLightboxItem.caption && (
              <p className="rounded-full bg-slate-900/80 px-4 py-1.5 text-xs font-medium text-slate-200">
                {activeLightboxItem.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default BoothDetailDrawer;
