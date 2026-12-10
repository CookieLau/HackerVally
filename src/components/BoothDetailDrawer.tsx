'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  AtSign,
  Check,
  Copy,
  ExternalLink,
  Heart,
  Mail,
  MessageSquare,
  Pencil,
  Send,
  X,
} from 'lucide-react';
import { PixelAvatarPreview } from '@/components/PixelAvatarPreview';
import { BOOTH_THEMES, QUICK_EMOJIS } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import type { Booth } from '@/types';

export interface BoothDetailDrawerProps {
  booth: Booth | null;
  onClose: () => void;
  onEditBooth: (booth: Booth) => void;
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
    sendEmoji,
    hasLikedBooth,
    commentsByBooth,
    loadComments,
    addComment,
  } = useVenue();

  const [copied, setCopied] = useState(false);
  const [copiedContact, setCopiedContact] = useState<'email' | 'social' | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentWarning, setCommentWarning] = useState<string | null>(null);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  const liveBooth = booth
    ? booths.find((item) => item.id === booth.id) ?? booth
    : null;

  useEffect(() => {
    if (!liveBooth) return;
    setCopied(false);
    setCopiedContact(null);
    setCommentWarning(null);
    setCommentText('');
    void loadComments(liveBooth.id);
  }, [liveBooth?.id, loadComments]);

  useEffect(() => {
    if (!liveBooth) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [liveBooth, onClose]);

  if (!liveBooth) return null;

  const palette = BOOTH_THEMES[liveBooth.theme] ?? BOOTH_THEMES['hacker-green'];
  const safeUrl = sanitizeDemoUrl(liveBooth.demoUrl);
  const isOwner = liveBooth.ownerGuestId === guest.id && !liveBooth.isDemo;
  const liked = hasLikedBooth(liveBooth.id);
  const comments = commentsByBooth[liveBooth.id] ?? [];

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

  const handleCopyContact = async (kind: 'email' | 'social', value: string) => {
    await copyText(value);
    setCopiedContact(kind);
    window.setTimeout(() => setCopiedContact(null), 1800);
  };

  const socialHref = (() => {
    const raw = (liveBooth.ownerSocial ?? '').trim();
    if (!raw || raw.startsWith('@') || !raw.includes('.')) return null;
    const checked = sanitizeDemoUrl(raw);
    return checked.valid ? checked.url : null;
  })();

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

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={liveBooth.projectName}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-950/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-slate-200">
              #{String(liveBooth.slotIndex + 1).padStart(2, '0')}
            </span>
            {liveBooth.isDemo && (
              <span className="rounded-md border border-amber-300/70 bg-amber-400 px-2 py-0.5 font-mono text-xs font-black tracking-wider text-slate-950">
                DEMO
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close drawer', '关闭详情')}
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Demo Banner */}
          {liveBooth.isDemo && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2.5 text-xs font-medium text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {tr(
                  'Sample DEMO booth — not a competing project tonight',
                  '官方示例展台 · 非今晚参赛项目'
                )}
              </span>
            </div>
          )}

          {/* Themed Booth Header Card */}
          <div
            className="rounded-2xl border p-4 shadow-lg"
            style={{
              backgroundColor: palette.bg,
              borderColor: palette.border,
              boxShadow: `0 0 24px ${palette.glow}`,
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-extrabold leading-tight text-white">
                  {liveBooth.projectName}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200/95">
                  {liveBooth.tagline}
                </p>
              </div>
              {liveBooth.isDemo && (
                <span className="shrink-0 rounded bg-amber-400 px-2 py-0.5 font-mono text-[11px] font-black text-slate-950">
                  DEMO
                </span>
              )}
            </div>

            {/* Tags */}
            {liveBooth.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {liveBooth.tags.slice(0, 3).map((tag, idx) => (
                  <span
                    key={`${tag}-${idx}`}
                    className="rounded-md border px-2 py-0.5 text-xs font-medium"
                    style={{
                      borderColor: `${palette.primary}66`,
                      backgroundColor: 'rgba(15, 23, 42, 0.55)',
                      color: palette.secondary,
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Owner Row */}
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl border border-white/15 bg-slate-950/70 p-1">
                  <PixelAvatarPreview avatar={liveBooth.ownerAvatar} size={44} />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    {tr('Builder', '开发者')}
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {liveBooth.ownerName}
                  </p>
                </div>
              </div>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => onEditBooth(liveBooth)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/75 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-900"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{tr('Edit Booth', '编辑展台')}</span>
                </button>
              )}
            </div>

            {/* Builder Contact Chips */}
            {(liveBooth.ownerEmail || liveBooth.ownerSocial) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {liveBooth.ownerEmail && (
                  <div className="inline-flex max-w-full items-center overflow-hidden rounded-lg border border-white/15 bg-slate-950/70 text-xs text-slate-200">
                    <a
                      href={`mailto:${liveBooth.ownerEmail}`}
                      className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:bg-white/10 hover:text-white"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span className="truncate">{liveBooth.ownerEmail}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyContact('email', liveBooth.ownerEmail ?? '')
                      }
                      aria-label={tr('Copy email', '复制邮箱')}
                      className="border-l border-white/15 px-2 py-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
                    >
                      {copiedContact === 'email' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                )}

                {liveBooth.ownerSocial && (
                  <div className="inline-flex max-w-full items-center overflow-hidden rounded-lg border border-white/15 bg-slate-950/70 text-xs text-slate-200">
                    {socialHref ? (
                      <a
                        href={socialHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:bg-white/10 hover:text-white"
                      >
                        <AtSign className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                        <span className="truncate">{liveBooth.ownerSocial}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyContact('social', liveBooth.ownerSocial ?? '')
                        }
                        className="inline-flex min-w-0 items-center gap-1.5 px-2.5 py-1 transition hover:bg-white/10 hover:text-white"
                      >
                        <AtSign className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                        <span className="truncate">{liveBooth.ownerSocial}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyContact('social', liveBooth.ownerSocial ?? '')
                      }
                      aria-label={tr('Copy social handle', '复制社交账号')}
                      className="border-l border-white/15 px-2 py-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
                    >
                      {copiedContact === 'social' ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary CTAs */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {safeUrl.valid ? (
              <a
                href={safeUrl.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span>{tr('Launch Live Demo', '打开在线 Demo')}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-500"
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span>{tr('Demo Link Unavailable', '暂无有效 Demo 链接')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-emerald-500/60 hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="text-emerald-300">
                    {tr('Copied!', '已复制！')}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0 text-slate-300" />
                  <span>{tr('Copy Share Link', '复制分享链接')}</span>
                </>
              )}
            </button>
          </div>

          {/* Reactions / Likes */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                {tr('Cheer for this booth', '为该展台打气')}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  liked
                    ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                    : 'border-slate-700 bg-slate-950 text-slate-200'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${liked ? 'fill-rose-400 text-rose-400' : 'text-slate-400'}`}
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
                  className="flex h-10 flex-1 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/90 text-xl transition hover:scale-105 hover:border-emerald-500/50 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Persistent Moderated Comments */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span>{tr('Builder Guestbook', '展台留言墙')}</span>
              </h3>
              <span className="font-mono text-xs text-slate-400">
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
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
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
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>{commentWarning}</span>
                </div>
              )}
            </form>

            <div className="mt-4 space-y-2.5">
              {comments.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  {tr(
                    'No comments yet. Be the first to leave feedback!',
                    '还没有留言，快来留下第一条评价吧！'
                  )}
                </p>
              ) : (
                comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-800/90 bg-slate-950/75 p-2.5"
                  >
                    <div className="mt-0.5 shrink-0 rounded-lg border border-slate-800 bg-slate-900 p-0.5">
                      <PixelAvatarPreview avatar={comment.authorAvatar} size={28} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-emerald-300">
                          {comment.authorName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">
                          {new Date(comment.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-200">
                        {comment.body}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

export default BoothDetailDrawer;
