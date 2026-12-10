'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  ImagePlus,
  Link2,
  Loader2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { BOOTH_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import type { Booth, BoothMediaItem, BoothThemeId } from '@/types';

export interface BoothEditModalProps {
  isOpen: boolean;
  slotIndex: number | null;
  existingBooth: Booth | null;
  onClose: () => void;
  onSaved?: (booth: Booth) => void;
}

const THEME_LIST = Object.values(BOOTH_THEMES);
const MAX_MEDIA_ITEMS = 6;
const MAX_VIDEO_BYTES = 8 * 1024 * 1024; // 8 MB hard limit (recommend <= 6 MB)

function makeMediaId(): string {
  return `media-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

async function compressImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = objectUrl;
    });

    const maxWidth = 960;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable');
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function BoothEditModal({
  isOpen,
  slotIndex,
  existingBooth,
  onClose,
  onSaved,
}: BoothEditModalProps) {
  const { lang, tr } = useI18n();
  const { guest, claimOrUpdateBooth } = useVenue();

  const [theme, setTheme] = useState<BoothThemeId>('hacker-green');
  const [projectName, setProjectName] = useState('');
  const [tagline, setTagline] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerSocial, setOwnerSocial] = useState('');
  const [ownerWebsite, setOwnerWebsite] = useState('');

  const [media, setMedia] = useState<BoothMediaItem[]>([]);
  const [mediaUrlType, setMediaUrlType] = useState<'image' | 'video'>('image');
  const [mediaUrlDraft, setMediaUrlDraft] = useState('');
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);

  const [highlights, setHighlights] = useState<string[]>(['', '', '']);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTheme(existingBooth?.theme ?? 'hacker-green');
    setProjectName(existingBooth?.projectName ?? '');
    setTagline(existingBooth?.tagline ?? '');
    setTags(existingBooth?.tags ? existingBooth.tags.slice(0, 3) : []);
    setTagDraft('');
    setDemoUrl(existingBooth?.demoUrl ?? '');
    setWebsiteUrl(existingBooth?.websiteUrl ?? '');
    setGithubUrl(existingBooth?.githubUrl ?? '');
    setOwnerName(existingBooth?.ownerName ?? guest.name ?? '');
    setOwnerEmail(existingBooth?.ownerEmail ?? guest.email ?? '');
    setOwnerSocial(existingBooth?.ownerSocial ?? guest.socialHandle ?? '');
    setOwnerWebsite(existingBooth?.ownerWebsite ?? guest.personalUrl ?? '');

    setMedia(existingBooth?.media ? existingBooth.media.slice(0, MAX_MEDIA_ITEMS) : []);
    setMediaUrlType('image');
    setMediaUrlDraft('');
    setMediaNotice(null);
    setIsProcessingMedia(false);

    const existingHighlights = existingBooth?.highlights ?? [];
    setHighlights([
      existingHighlights[0] ?? '',
      existingHighlights[1] ?? '',
      existingHighlights[2] ?? '',
    ]);

    setErrorMsg(null);
    setIsSaving(false);
  }, [
    isOpen,
    slotIndex,
    existingBooth,
    guest.name,
    guest.email,
    guest.socialHandle,
    guest.personalUrl,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const effectiveSlot = existingBooth ? existingBooth.slotIndex : slotIndex;

  const mergeTagDraft = (currentTags: string[], draft: string): string[] => {
    const pieces = draft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...currentTags];
    for (const piece of pieces) {
      if (next.length >= 3) break;
      if (!next.some((t) => t.toLowerCase() === piece.toLowerCase())) {
        next.push(piece.slice(0, 24));
      }
    }
    return next.slice(0, 3);
  };

  const commitTagDraft = () => {
    if (!tagDraft.trim()) {
      setTagDraft('');
      return;
    }
    setTags((prev) => mergeTagDraft(prev, tagDraft));
    setTagDraft('');
  };

  const handleTagInputChange = (value: string) => {
    if (value.includes(',')) {
      const parts = value.split(',');
      const tail = parts.pop() ?? '';
      const completed = parts.join(',');
      setTags((prev) => mergeTagDraft(prev, completed));
      setTagDraft(tail);
    } else {
      setTagDraft(value);
    }
  };

  const handleRemoveTag = (index: number) => {
    setTags((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleImageFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_MEDIA_ITEMS - media.length;
    if (remaining <= 0) {
      setMediaNotice(
        tr(
          `Maximum ${MAX_MEDIA_ITEMS} showcase media items reached.`,
          `最多支持上传 ${MAX_MEDIA_ITEMS} 个展示媒体。`
        )
      );
      return;
    }

    setMediaNotice(null);
    setIsProcessingMedia(true);
    try {
      const selected = files.slice(0, remaining);
      const created: BoothMediaItem[] = [];
      for (const file of selected) {
        const compressed = await compressImageFile(file);
        created.push({
          id: makeMediaId(),
          type: 'image',
          url: compressed,
          caption: file.name.replace(/\.[^.]+$/, '').slice(0, 48),
        });
      }
      setMedia((prev) => [...prev, ...created].slice(0, MAX_MEDIA_ITEMS));
      if (files.length > remaining) {
        setMediaNotice(
          tr(
            `Only the first ${remaining} image(s) were added (max ${MAX_MEDIA_ITEMS} items total).`,
            `已添加前 ${remaining} 张图片（最多共 ${MAX_MEDIA_ITEMS} 个展示项）。`
          )
        );
      }
    } catch {
      setMediaNotice(
        tr(
          'Could not process one of the selected images.',
          '部分图片处理失败，请尝试其他格式。'
        )
      );
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleVideoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (media.length >= MAX_MEDIA_ITEMS) {
      setMediaNotice(
        tr(
          `Maximum ${MAX_MEDIA_ITEMS} showcase media items reached.`,
          `最多支持上传 ${MAX_MEDIA_ITEMS} 个展示媒体。`
        )
      );
      return;
    }

    if (file.size > MAX_VIDEO_BYTES) {
      setMediaNotice(
        tr(
          'Video exceeds 8 MB (recommended <= 6 MB). Please paste a YouTube, Loom, or Vimeo URL instead.',
          '视频文件超过 8 MB（建议 <= 6 MB），请改用 YouTube、Loom 或 Vimeo 视频链接。'
        )
      );
      return;
    }

    setMediaNotice(null);
    setIsProcessingMedia(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setMedia((prev) =>
        [
          ...prev,
          {
            id: makeMediaId(),
            type: 'video' as const,
            url: dataUrl,
            caption: file.name.replace(/\.[^.]+$/, '').slice(0, 48),
          },
        ].slice(0, MAX_MEDIA_ITEMS)
      );
    } catch {
      setMediaNotice(
        tr('Could not read the selected video file.', '读取视频文件失败，请重试。')
      );
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleAddMediaUrl = () => {
    setMediaNotice(null);
    if (media.length >= MAX_MEDIA_ITEMS) {
      setMediaNotice(
        tr(
          `Maximum ${MAX_MEDIA_ITEMS} showcase media items reached.`,
          `最多支持上传 ${MAX_MEDIA_ITEMS} 个展示媒体。`
        )
      );
      return;
    }

    const checked = sanitizeDemoUrl(mediaUrlDraft);
    if (!checked.valid) {
      setMediaNotice(
        checked.error ??
          tr('Please enter a valid http(s) media URL.', '请输入有效的 http(s) 媒体链接。')
      );
      return;
    }

    setMedia((prev) =>
      [
        ...prev,
        {
          id: makeMediaId(),
          type: mediaUrlType,
          url: checked.url,
        },
      ].slice(0, MAX_MEDIA_ITEMS)
    );
    setMediaUrlDraft('');
  };

  const handleUpdateMediaCaption = (id: string, caption: string) => {
    setMedia((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, caption: caption.slice(0, 60) } : item
      )
    );
  };

  const handleRemoveMedia = (id: string) => {
    setMedia((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (effectiveSlot === null || effectiveSlot === undefined) {
      setErrorMsg(tr('No booth slot selected.', '未选择展位号。'));
      return;
    }

    const trimmedName = projectName.trim();
    if (!trimmedName) {
      setErrorMsg(tr('Please enter a project name.', '请填写项目名称。'));
      return;
    }

    const trimmedTagline = tagline.trim();
    if (!trimmedTagline) {
      setErrorMsg(tr('Please enter a one-line tagline.', '请填写一句话项目简介。'));
      return;
    }

    const urlCheck = sanitizeDemoUrl(demoUrl);
    if (!urlCheck.valid) {
      setErrorMsg(
        urlCheck.error ??
          tr('Please enter a valid http(s) Demo URL.', '请输入有效的 http(s) Demo 链接。')
      );
      return;
    }

    let cleanWebsiteUrl: string | undefined;
    if (websiteUrl.trim()) {
      const check = sanitizeDemoUrl(websiteUrl);
      if (!check.valid) {
        setErrorMsg(
          tr(
            `Project Link URL is invalid: ${check.error ?? 'use http(s)://'}`,
            `项目链接无效：${check.error ?? '请使用 http(s)://'}`
          )
        );
        return;
      }
      cleanWebsiteUrl = check.url;
    }

    let cleanGithubUrl: string | undefined;
    if (githubUrl.trim()) {
      const check = sanitizeDemoUrl(githubUrl);
      if (!check.valid) {
        setErrorMsg(
          tr(
            `GitHub URL is invalid: ${check.error ?? 'use http(s)://'}`,
            `GitHub 链接无效：${check.error ?? '请使用 http(s)://'}`
          )
        );
        return;
      }
      cleanGithubUrl = check.url;
    }

    let cleanOwnerWebsite: string | undefined;
    if (ownerWebsite.trim()) {
      const check = sanitizeDemoUrl(ownerWebsite);
      if (!check.valid) {
        setErrorMsg(
          tr(
            `Personal Site URL is invalid: ${check.error ?? 'use http(s)://'}`,
            `个人网页链接无效：${check.error ?? '请使用 http(s)://'}`
          )
        );
        return;
      }
      cleanOwnerWebsite = check.url;
    }

    const finalTags = mergeTagDraft(tags, tagDraft);
    const cleanedHighlights = highlights
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 3);

    const cleanedMedia = media
      .map((item) => ({
        ...item,
        caption: item.caption?.trim() || undefined,
      }))
      .slice(0, MAX_MEDIA_ITEMS);

    setDemoUrl(urlCheck.url);
    if (cleanWebsiteUrl) setWebsiteUrl(cleanWebsiteUrl);
    if (cleanGithubUrl) setGithubUrl(cleanGithubUrl);
    if (cleanOwnerWebsite) setOwnerWebsite(cleanOwnerWebsite);
    setTags(finalTags);
    setTagDraft('');

    setIsSaving(true);
    try {
      const result = await claimOrUpdateBooth({
        slotIndex: effectiveSlot,
        projectName: trimmedName,
        tagline: trimmedTagline,
        tags: finalTags,
        demoUrl: urlCheck.url,
        websiteUrl: cleanWebsiteUrl,
        githubUrl: cleanGithubUrl,
        theme,
        ownerName: ownerName.trim() || guest.name,
        ownerEmail: ownerEmail.trim() || undefined,
        ownerSocial: ownerSocial.trim() || undefined,
        ownerWebsite: cleanOwnerWebsite,
        media: cleanedMedia,
        highlights: cleanedHighlights,
      });

      if (result.error || !result.booth) {
        setErrorMsg(
          result.error ??
            tr('Could not save booth. Please try again.', '保存展台失败，请重试。')
        );
        return;
      }

      onSaved?.(result.booth);
      onClose();
    } catch {
      setErrorMsg(
        tr('Network error while saving booth.', '保存展台时网络异常，请重试。')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booth-edit-title"
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-emerald-500/35 bg-slate-950 p-5 text-slate-100 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                {effectiveSlot !== null
                  ? `#${String(effectiveSlot + 1).padStart(2, '0')}`
                  : '#--'}
              </span>
              <h2 id="booth-edit-title" className="text-lg font-bold text-white sm:text-xl">
                {existingBooth
                  ? tr('Edit Your Booth', '编辑我的展台')
                  : tr('Claim Expo Booth', '认领项目展台')}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {tr(
                'Publish your hackathon project with screenshots, demo video, and highlights.',
                '上传项目截图、演示视频与核心亮点，发布到实时像素展厅与永久展台档案。'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close modal', '关闭弹窗')}
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Theme Picker */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              {tr('Booth Theme', '展台主题风格')}
            </label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {THEME_LIST.map((palette) => {
                const selected = theme === palette.id;
                return (
                  <button
                    key={palette.id}
                    type="button"
                    onClick={() => setTheme(palette.id)}
                    style={{
                      backgroundColor: palette.bg,
                      borderColor: selected ? palette.primary : 'rgba(51,65,85,0.8)',
                      boxShadow: selected ? `0 0 16px ${palette.glow}` : undefined,
                    }}
                    className="relative flex flex-col items-start rounded-xl border p-2.5 text-left transition hover:scale-[1.02]"
                  >
                    <div className="mb-1.5 flex w-full items-center justify-between">
                      <span
                        className="h-3.5 w-3.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: palette.primary }}
                      />
                      {selected && (
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: palette.secondary }}
                        />
                      )}
                    </div>
                    <span className="text-xs font-semibold text-white">
                      {lang === 'zh' ? palette.labelZh : palette.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Project Name */}
          <div>
            <label
              htmlFor="booth-project-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              {tr('Project Name *', '项目名称 *')}
            </label>
            <input
              id="booth-project-name"
              type="text"
              maxLength={60}
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder={tr('e.g. SupaPulse Realtime', '例如：SupaPulse 实时遥测')}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
            />
          </div>

          {/* Tagline */}
          <div>
            <label
              htmlFor="booth-tagline"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              {tr('One-line Tagline *', '一句话简介 *')}
            </label>
            <input
              id="booth-tagline"
              type="text"
              maxLength={140}
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder={tr(
                'What does your project build or solve in one punchy line?',
                '用一句话说明你的项目解决了什么问题？'
              )}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
            />
          </div>

          {/* Tags (up to 3 pill / comma-separated) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="booth-tags"
                className="text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Tags (up to 3)', '项目标签（最多 3 个）')}
              </label>
              <span className="font-mono text-[11px] text-slate-400">
                {tags.length}/3
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-2.5 py-2 focus-within:border-emerald-400">
              {tags.map((tag, idx) => (
                <span
                  key={`${tag}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-200"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(idx)}
                    aria-label={tr(`Remove ${tag}`, `移除 ${tag}`)}
                    className="text-emerald-300/80 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {tags.length < 3 && (
                <input
                  id="booth-tags"
                  type="text"
                  value={tagDraft}
                  onChange={(e) => handleTagInputChange(e.target.value)}
                  onBlur={commitTagDraft}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTagDraft();
                    } else if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
                      handleRemoveTag(tags.length - 1);
                    }
                  }}
                  placeholder={tr(
                    'Comma-separated e.g. AI, Supabase, Edge',
                    '逗号分隔，如 AI, Supabase, 开发者工具'
                  )}
                  className="min-w-[160px] flex-1 bg-transparent px-1 py-0.5 text-sm text-white placeholder-slate-500 outline-none"
                />
              )}
            </div>
          </div>

          {/* Demo URL */}
          <div>
            <label
              htmlFor="booth-demo-url"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              {tr('Live Website URL *', '在线网站链接 *')}
            </label>
            <input
              id="booth-demo-url"
              type="text"
              required
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
              placeholder="https://your-demo.vercel.app"
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {tr(
                'https:// is added automatically if omitted.',
                '若未填写协议头，将自动补全 https://。'
              )}
            </p>
          </div>

          {/* Optional Project Website & GitHub Repo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="booth-website-url"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Project Link / Submission Page (Optional)', '项目链接 / 参赛页（选填）')}
              </label>
              <input
                id="booth-website-url"
                type="text"
                maxLength={160}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://your-project.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 font-mono text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
              />
            </div>
            <div>
              <label
                htmlFor="booth-github-url"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('GitHub Repo (Optional)', 'GitHub 地址（选填）')}
              </label>
              <input
                id="booth-github-url"
                type="text"
                maxLength={160}
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/org/repo"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 font-mono text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
              />
            </div>
          </div>

          {/* Showcase Media Uploader (up to 6 images & videos) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5 sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {tr(
                    'Showcase Media (Screenshots & Demo Video)',
                    '展台展示媒体（产品截图与演示视频）'
                  )}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {tr(
                    'Images are auto-compressed; video uploads <= 6 MB or paste YouTube/Loom/Vimeo links.',
                    '截图会自动压缩；视频上传建议 <= 6 MB，或直接粘贴 YouTube/Loom/Vimeo 链接。'
                  )}
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                {media.length}/{MAX_MEDIA_ITEMS}
              </span>
            </div>

            {/* Upload Buttons + URL Adder */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{tr('Upload Images', '上传截图（多选）')}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={isProcessingMedia || media.length >= MAX_MEDIA_ITEMS}
                  onChange={handleImageFilesChange}
                  className="hidden"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25">
                <Video className="h-3.5 w-3.5" />
                <span>{tr('Upload Video', '上传视频')}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  disabled={isProcessingMedia || media.length >= MAX_MEDIA_ITEMS}
                  onChange={handleVideoFileChange}
                  className="hidden"
                />
              </label>

              {isProcessingMedia && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {tr('Processing...', '处理中...')}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMediaUrlType('image')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    mediaUrlType === 'image'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tr('Image', '图片')}
                </button>
                <button
                  type="button"
                  onClick={() => setMediaUrlType('video')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    mediaUrlType === 'video'
                      ? 'bg-purple-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tr('Video', '视频')}
                </button>
              </div>
              <input
                type="text"
                value={mediaUrlDraft}
                onChange={(e) => setMediaUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMediaUrl();
                  }
                }}
                placeholder={
                  mediaUrlType === 'video'
                    ? 'https://youtube.com/watch?v=... or loom.com/...'
                    : 'https://example.com/screenshot.png'
                }
                className="min-w-[180px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={handleAddMediaUrl}
                disabled={media.length >= MAX_MEDIA_ITEMS}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-emerald-500/50 disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>{tr('Add URL', '添加链接')}</span>
              </button>
            </div>

            {mediaNotice && (
              <p className="mt-2 text-xs text-amber-300">{mediaNotice}</p>
            )}

            {/* Media Thumbnail Strip */}
            {media.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {media.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/90 p-2"
                  >
                    <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                      {item.type === 'image' ? (
                        <img
                          src={item.url}
                          alt={item.caption || 'Screenshot'}
                          className="h-full w-full object-cover"
                        />
                      ) : /^data:video\/|^blob:/i.test(item.url) ? (
                        <video
                          src={item.url}
                          muted
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10px] text-purple-300">
                          <Video className="h-4 w-4" />
                          <span>VIDEO</span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        type="text"
                        value={item.caption ?? ''}
                        onChange={(e) =>
                          handleUpdateMediaCaption(item.id, e.target.value)
                        }
                        placeholder={tr('Optional caption...', '可选说明文字...')}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                      />
                      <p className="truncate font-mono text-[10px] text-slate-500">
                        {item.url.startsWith('data:')
                          ? item.type === 'image'
                            ? tr('Uploaded image', '已上传图片')
                            : tr('Uploaded video', '已上传视频')
                          : item.url}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveMedia(item.id)}
                      aria-label={tr('Remove media item', '移除媒体')}
                      className="shrink-0 rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-rose-500/50 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Key Highlights (up to 3 bullet points) */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              {tr('Key Highlights (up to 3)', '核心亮点（最多 3 条）')}
            </label>
            <div className="space-y-2">
              {highlights.map((val, idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={120}
                  value={val}
                  onChange={(e) =>
                    setHighlights((prev) =>
                      prev.map((item, i) => (i === idx ? e.target.value : item))
                    )
                  }
                  placeholder={tr(
                    `Highlight #${idx + 1} (optional)`,
                    `项目亮点 ${idx + 1}（选填）`
                  )}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none transition focus:border-emerald-400 sm:text-sm"
                />
              ))}
            </div>
          </div>

          {/* Optional Builder Name, Email & Social */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="booth-owner-name"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Builder Name (Optional)', '开发者昵称（选填）')}
              </label>
              <input
                id="booth-owner-name"
                type="text"
                maxLength={40}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder={guest.name}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
              />
            </div>
            <div>
              <label
                htmlFor="booth-owner-email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Contact Email (Optional)', '联系邮箱（选填）')}
              </label>
              <input
                id="booth-owner-email"
                type="email"
                maxLength={80}
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="builder@example.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="booth-owner-social"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Social Handle / Link (Optional)', '社交账号 / 链接（选填）')}
              </label>
              <input
                id="booth-owner-social"
                type="text"
                maxLength={100}
                value={ownerSocial}
                onChange={(e) => setOwnerSocial(e.target.value)}
                placeholder="@handle or https://github.com/you"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
              />
            </div>
            <div>
              <label
                htmlFor="booth-owner-website"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Builder Personal Site (Optional)', '个人网页（选填）')}
              </label>
              <input
                id="booth-owner-website"
                type="text"
                maxLength={160}
                value={ownerWebsite}
                onChange={(e) => setOwnerWebsite(e.target.value)}
                placeholder="https://your-site.com"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 font-mono text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              {tr('Cancel', '取消')}
            </button>
            <button
              type="submit"
              disabled={isSaving || isProcessingMedia}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {existingBooth
                  ? tr('Save Changes', '保存修改')
                  : tr('Launch Booth', '发布展台')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default BoothEditModal;
