'use client';

import React, { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Github,
  Globe,
  Heart,
  Image as ImageIcon,
  Mail,
  Maximize2,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import PixelAvatarPreview from '@/components/PixelAvatarPreview';
import { BOOTH_THEMES, EVENT_CONFIG, QUICK_EMOJIS } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import type { Booth, BoothMediaItem } from '@/types';

export interface BoothShareCardProps {
  boothId: string;
}

function isSafeMediaUrl(raw: string, kind: 'image' | 'video'): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return true;
  if (kind === 'image' && /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml)[;,]/i.test(trimmed)) {
    return true;
  }
  if (kind === 'video' && /^data:video\/(mp4|webm|quicktime|ogg)[;,]/i.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return sanitizeDemoUrl(trimmed).valid;
}

function getVideoEmbedUrl(raw: string): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  const safe = sanitizeDemoUrl(trimmed);
  if (!safe.valid) return null;

  try {
    const parsed = new URL(safe.url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname.startsWith('/embed/')) return safe.url;
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/')[2];
        return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
      }
      const v = parsed.searchParams.get('v');
      return v ? `https://www.youtube.com/embed/${encodeURIComponent(v)}` : null;
    }
    if (host === 'loom.com') {
      const match = parsed.pathname.match(/\/(?:share|embed)\/([a-zA-Z0-9]+)/);
      return match?.[1] ? `https://www.loom.com/embed/${encodeURIComponent(match[1])}` : null;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d+)/);
      return match?.[1] ? `https://player.vimeo.com/video/${encodeURIComponent(match[1])}` : null;
    }
  } catch {
    return null;
  }

  return null;
}

export function BoothShareCard({ boothId }: BoothShareCardProps) {
  const { lang, toggleLang, tr } = useI18n();
  const {
    booths,
    getBoothById,
    loadComments,
    commentsByBooth,
    addComment,
    sendEmoji,
    hasLikedBooth,
  } = useVenue();

  const [fetchedBooth, setFetchedBooth] = useState<Booth | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<BoothMediaItem | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const galleryRef = useRef<HTMLDivElement | null>(null);

  const liveBooth = useMemo(
    () => booths.find((b) => b.id === boothId) ?? null,
    [booths, boothId],
  );
  const booth = liveBooth ?? fetchedBooth;

  useEffect(() => {
    let active = true;
    setLoading(true);

    getBoothById(boothId)
      .then((found) => {
        if (!active) return;
        setFetchedBooth(found);
        if (found) {
          void loadComments(found.id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [boothId, getBoothById, loadComments]);

  const handleCopyShareLink = async () => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/booth/${boothId}`
        : `/booth/${boothId}`;

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const scrollGallery = (direction: -1 | 1) => {
    const el = galleryRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 340, behavior: 'smooth' });
  };

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!booth || submittingComment) return;

    const trimmed = commentText.trim();
    if (!trimmed) {
      setCommentError(tr('Please write a message first.', '请先输入留言内容。'));
      return;
    }

    setSubmittingComment(true);
    setCommentError(null);
    try {
      const res = await addComment(booth.id, trimmed);
      if (res.ok) {
        setCommentText('');
      } else {
        const reasonMap: Record<string, string> = {
          empty: tr('Please enter a non-empty comment.', '请输入非空留言内容。'),
          too_long: tr('Keep comments under 300 characters.', '留言请控制在 300 字以内。'),
          spam: tr(
            'Comment blocked as potential spam or promo link.',
            '留言包含疑似广告或垃圾信息，已被拦截。',
          ),
          offensive: tr(
            'Please keep the guestbook respectful and constructive.',
            '请保持友善与尊重，修改后再发送。',
          ),
        };
        setCommentError(
          reasonMap[res.reason ?? ''] ??
            tr('Unable to post comment right now.', '暂时无法发送留言，请稍后再试。'),
        );
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const comments = booth ? commentsByBooth[booth.id] ?? [] : [];
  const theme = booth
    ? BOOTH_THEMES[booth.theme] ?? BOOTH_THEMES['hacker-green']
    : BOOTH_THEMES['hacker-green'];
  const safeUrl = booth ? sanitizeDemoUrl(booth.demoUrl) : { valid: false, url: '' };
  const safeWebsite = booth?.websiteUrl
    ? sanitizeDemoUrl(booth.websiteUrl)
    : { valid: false, url: '' };
  const safeGithub = booth?.githubUrl
    ? sanitizeDemoUrl(booth.githubUrl)
    : { valid: false, url: '' };
  const safeOwnerWebsite = booth?.ownerWebsite
    ? sanitizeDemoUrl(booth.ownerWebsite)
    : { valid: false, url: '' };
  const liked = booth ? hasLikedBooth(booth.id) : false;

  const mediaItems = useMemo(
    () => (booth?.media ?? []).filter((m) => isSafeMediaUrl(m.url, m.type)),
    [booth?.media],
  );
  const highlights = useMemo(
    () => (booth?.highlights ?? []).map((h) => h.trim()).filter(Boolean),
    [booth?.highlights],
  );

  const venueHref = `/venue/${booth?.eventId || 'supabase-builder-day-sg'}`;

  return (
    <div className="hv-grid-bg min-h-screen text-slate-100">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-4 space-y-4">
        {/* Compact Top Utility Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={venueHref}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{tr('Enter HackerVally Venue', '进入 HackerVally 展厅')}</span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300 transition-colors"
            >
              <span>{tr('All Events', '全部活动')}</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">{tr('Copied!', '已复制链接')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{tr('Copy Share Link', '复制分享链接')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language"
              className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-mono font-semibold text-slate-200 hover:border-emerald-500/60 hover:text-emerald-300 transition-colors cursor-pointer"
            >
              <span className={lang === 'en' ? 'text-emerald-400' : 'text-slate-400'}>EN</span>
              <span className="mx-1.5 text-slate-600">|</span>
              <span className={lang === 'zh' ? 'text-emerald-400' : 'text-slate-400'}>中文</span>
            </button>
          </div>
        </header>

        {/* Main Body */}
        {loading && !booth ? (
          <div className="pixel-card rounded-2xl border border-slate-800 bg-slate-900/90 p-12 text-center">
            <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent mb-3" />
            <p className="text-sm font-mono text-slate-400">
              {tr('Loading booth card...', '正在加载展台卡片...')}
            </p>
          </div>
        ) : !booth ? (
          <div className="pixel-card mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900/95 p-8 sm:p-10 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-amber-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white">
              {tr('Booth Not Found', '未找到该展台')}
            </h1>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              {tr(
                'This booth link may belong to another local session or has not been published yet.',
                '该展台链接可能仅保存在其他本地会话中，或尚未发布。',
              )}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href={venueHref}
                className="pixel-btn inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Sparkles className="w-4 h-4" />
                <span>{tr('Enter HackerVally Venue', '进入 HackerVally 展厅')}</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-emerald-500/60"
              >
                <span>{tr('All Events', '全部活动')}</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4 lg:grid lg:grid-cols-12 lg:gap-5 lg:items-start lg:space-y-0">
            {/* LEFT COLUMN: Hero + Media Gallery + Highlights */}
            <div className="lg:col-span-7 space-y-4">
              {/* 1. Compact Hero Card */}
              <section
                className="pixel-card rounded-2xl overflow-hidden border bg-[#0d131b]/95"
                style={{
                  borderColor: theme.border,
                  boxShadow: `0 0 28px -10px ${theme.glow}, 4px 4px 0 0 rgba(0,0,0,0.75)`,
                }}
              >
                <div
                  className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: theme.bg,
                    borderColor: `${theme.border}55`,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-mono font-bold tracking-wider border"
                      style={{
                        color: theme.secondary,
                        borderColor: theme.border,
                        backgroundColor: 'rgba(9, 13, 18, 0.72)',
                      }}
                    >
                      #{String(booth.slotIndex + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate text-xs font-mono text-slate-300/90">
                      {EVENT_CONFIG.name} · {EVENT_CONFIG.venue}
                    </span>
                  </div>

                  {booth.isDemo && (
                    <span className="inline-flex shrink-0 items-center rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-mono font-extrabold uppercase tracking-wider text-slate-950">
                      DEMO
                    </span>
                  )}
                </div>

                {booth.isDemo && (
                  <div className="bg-amber-500/15 border-b border-amber-400/35 px-5 py-2 flex items-center gap-2 text-xs text-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    <span>
                      {tr(
                        'Sample DEMO booth — showcased as inspiration, not a competing project tonight.',
                        '官方示例展台 · 仅供灵感参考，非今晚参赛项目。',
                      )}
                    </span>
                  </div>
                )}

                <div className="p-5 space-y-3.5">
                  <div className="space-y-1.5">
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white break-words">
                      {booth.projectName}
                    </h1>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {booth.tagline}
                    </p>
                  </div>

                  {booth.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {booth.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md px-2 py-0.5 text-[11px] font-mono font-medium border"
                          style={{
                            color: theme.secondary,
                            borderColor: `${theme.border}66`,
                            backgroundColor: `${theme.bg}cc`,
                          }}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Inline Primary CTA Row */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {safeUrl.valid ? (
                      <a
                        href={safeUrl.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pixel-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 transition-opacity hover:opacity-95"
                        style={{ backgroundColor: theme.primary }}
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>{tr('Launch Live Demo', '打开在线 Demo')}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-500 cursor-not-allowed"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>{tr('Demo URL Unavailable', '暂无 Demo 链接')}</span>
                      </button>
                    )}

                    {safeWebsite.valid && (
                      <a
                        href={safeWebsite.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-100 hover:border-emerald-400/60 hover:text-emerald-300 transition-colors"
                      >
                        <Globe className="w-4 h-4 text-emerald-400" />
                        <span>{tr('Website', '项目官网')}</span>
                      </a>
                    )}

                    {safeGithub.valid && (
                      <a
                        href={safeGithub.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-100 hover:border-sky-400/60 hover:text-sky-300 transition-colors"
                      >
                        <Github className="w-4 h-4 text-sky-400" />
                        <span>GitHub</span>
                      </a>
                    )}
                  </div>
                </div>
              </section>

              {/* 2. App Store Media Showcase Gallery */}
              <section className="pixel-card rounded-2xl border border-slate-800 bg-[#0d131b]/95 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-mono font-bold text-slate-200">
                    <ImageIcon className="w-4 h-4" style={{ color: theme.primary }} />
                    <span>
                      {tr('Product Showcase', '产品演示画廊')}
                      {mediaItems.length > 0 ? ` (${mediaItems.length})` : ''}
                    </span>
                  </h2>

                  {mediaItems.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => scrollGallery(-1)}
                        aria-label={tr('Scroll left', '向左滚动')}
                        className="rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:border-emerald-500/60 hover:text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollGallery(1)}
                        aria-label={tr('Scroll right', '向右滚动')}
                        className="rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:border-emerald-500/60 hover:text-white cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {mediaItems.length > 0 ? (
                  <div
                    ref={galleryRef}
                    className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1"
                  >
                    {mediaItems.map((item) => {
                      const embedUrl = item.type === 'video' ? getVideoEmbedUrl(item.url) : null;
                      return (
                        <div
                          key={item.id}
                          className="snap-start shrink-0 w-[88%] sm:w-[380px] rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden flex flex-col"
                        >
                          <div className="relative h-48 sm:h-52 w-full bg-slate-900">
                            {item.type === 'image' ? (
                              <button
                                type="button"
                                onClick={() => setLightboxItem(item)}
                                className="group relative block h-full w-full cursor-zoom-in"
                              >
                                <img
                                  src={item.url}
                                  alt={item.caption || booth.projectName}
                                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                                />
                                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-slate-950/85 px-2 py-0.5 text-[11px] font-mono text-slate-200 border border-slate-700/80 opacity-85 group-hover:opacity-100">
                                  <Maximize2 className="w-3 h-3" />
                                  <span>{tr('Zoom', '放大')}</span>
                                </span>
                              </button>
                            ) : embedUrl ? (
                              <iframe
                                src={embedUrl}
                                title={item.caption || `${booth.projectName} demo video`}
                                className="h-full w-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                              />
                            ) : (
                              <video
                                src={item.url}
                                controls
                                playsInline
                                className="h-full w-full object-contain bg-black"
                              />
                            )}
                          </div>

                          {item.caption && (
                            <p className="px-3 py-1.5 text-xs text-slate-300 border-t border-slate-800/80 truncate">
                              {item.caption}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className="rounded-xl border border-dashed px-4 py-6 text-center space-y-1.5"
                    style={{
                      borderColor: `${theme.border}55`,
                      backgroundColor: `${theme.bg}66`,
                    }}
                  >
                    <p className="text-xs sm:text-sm font-semibold text-slate-200">
                      {booth.projectName} · {tr('Live Hackathon Booth', '黑客松实机展台')}
                    </p>
                    <p className="text-xs text-slate-400">
                      {tr(
                        'No screenshots uploaded yet — launch the live demo or visit inside the pixel hall.',
                        '暂未上传演示截图，可直接点击上方打开在线 Demo 或进入展厅体验。',
                      )}
                    </p>
                  </div>
                )}
              </section>

              {/* 3. Compact Key Highlights */}
              {highlights.length > 0 && (
                <section className="pixel-card rounded-2xl border border-slate-800 bg-[#0d131b]/95 p-4 space-y-2.5">
                  <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-mono font-bold text-slate-200">
                    <Sparkles className="w-4 h-4" style={{ color: theme.primary }} />
                    <span>{tr('Key Highlights', '核心亮点')}</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {highlights.map((item, idx) => (
                      <div
                        key={`${idx}-${item.slice(0, 16)}`}
                        className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2.5 text-xs text-slate-200 leading-relaxed flex items-start gap-2"
                      >
                        <span
                          className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10px] font-mono font-bold"
                          style={{
                            color: theme.secondary,
                            backgroundColor: theme.bg,
                            border: `1px solid ${theme.border}66`,
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span className="break-words">{item}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* RIGHT COLUMN: Builder Contact + Quick Cheer + Compact Guestbook */}
            <div className="lg:col-span-5 space-y-4">
              {/* 1. Builder Identity & Contact + Quick Cheer / Like Bar */}
              <section className="pixel-card rounded-2xl border border-slate-800 bg-[#0d131b]/95 p-4 space-y-3.5">
                <div className="flex items-start gap-3.5">
                  <div
                    className="shrink-0 rounded-xl border p-1.5 bg-slate-950/85"
                    style={{ borderColor: `${theme.border}66` }}
                  >
                    <PixelAvatarPreview avatar={booth.ownerAvatar} size={56} />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        {tr('Builder', '创作者')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-rose-300">
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            liked ? 'fill-rose-400 text-rose-400' : 'text-rose-400'
                          }`}
                        />
                        <span>{booth.likesCount}</span>
                      </span>
                    </div>

                    <p className="text-base font-bold text-white truncate">
                      {booth.ownerName}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {booth.ownerEmail && (
                        <a
                          href={`mailto:${booth.ownerEmail}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300"
                        >
                          <Mail className="w-3 h-3" />
                          <span className="truncate max-w-[170px]">{booth.ownerEmail}</span>
                        </a>
                      )}
                      {booth.ownerSocial && (
                        <span className="rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-sky-300">
                          {booth.ownerSocial}
                        </span>
                      )}
                      {safeOwnerWebsite.valid && (
                        <a
                          href={safeOwnerWebsite.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-amber-300 hover:border-amber-400/60 hover:text-amber-200"
                        >
                          <Globe className="w-3 h-3" />
                          <span>{tr('Personal Site', '个人主页')}</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Cheer / Like Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 pt-3">
                  <button
                    type="button"
                    onClick={() => sendEmoji('🔥', { boothId: booth.id })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                      liked
                        ? 'border-rose-500/70 bg-rose-500/15 text-rose-300'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-rose-400/60'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        liked ? 'fill-rose-400 text-rose-400' : 'text-rose-400'
                      }`}
                    />
                    <span>{liked ? tr('Liked', '已点赞') : tr('Like', '点赞')}</span>
                    <span className="text-slate-400">({booth.likesCount})</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => sendEmoji(emoji, { boothId: booth.id })}
                        aria-label={tr(`Cheer with ${emoji}`, `发送 ${emoji} 鼓励`)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 text-base transition hover:scale-110 hover:border-emerald-500/50 active:scale-95 cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* 2. Compact Visitor Guestbook */}
              <section className="pixel-card rounded-2xl border border-slate-800 bg-[#0d131b]/95 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-mono font-bold text-slate-200">
                    <MessageSquare className="w-4 h-4 text-emerald-400" />
                    <span>
                      {tr('Visitor Guestbook', '展台留言板')} ({comments.length})
                    </span>
                  </h2>
                </div>

                {comments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-800 bg-slate-950/45 px-3.5 py-5 text-xs font-mono text-slate-500 text-center">
                    {tr(
                      'No comments yet — leave the first note for this builder!',
                      '暂无留言，快来留下第一条鼓励吧！',
                    )}
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-[240px] lg:max-h-[280px] overflow-y-auto pr-1">
                    {comments.map((comment) => (
                      <li
                        key={comment.id}
                        className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/75 px-3 py-2"
                      >
                        <div className="shrink-0 pt-0.5">
                          <PixelAvatarPreview avatar={comment.authorAvatar} size={28} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-200 truncate">
                              {comment.authorName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {new Date(comment.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-300 break-words leading-relaxed">
                            {comment.body}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Inline Moderated Comment Form */}
                <form onSubmit={handleSubmitComment} className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => {
                        setCommentText(e.target.value);
                        if (commentError) setCommentError(null);
                      }}
                      maxLength={300}
                      placeholder={tr('Leave feedback or cheer...', '写下反馈或鼓励...')}
                      className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submittingComment}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{tr('Post', '发送')}</span>
                    </button>
                  </div>
                  {commentError && (
                    <p className="text-xs text-amber-300">{commentError}</p>
                  )}
                </form>
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Image Lightbox Modal */}
      {lightboxItem && lightboxItem.type === 'image' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="relative max-w-5xl w-full max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label={tr('Close preview', '关闭预览')}
              className="self-end rounded-lg border border-slate-700 bg-slate-900/90 p-2 text-slate-200 hover:border-emerald-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxItem.url}
              alt={lightboxItem.caption || booth?.projectName || 'Showcase image'}
              className="max-h-[78vh] w-auto max-w-full rounded-xl border border-slate-700 object-contain shadow-2xl"
            />
            {lightboxItem.caption && (
              <p className="text-sm text-slate-200 text-center bg-slate-900/80 px-4 py-1.5 rounded-lg border border-slate-800">
                {lightboxItem.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default BoothShareCard;
