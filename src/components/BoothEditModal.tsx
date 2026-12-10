'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import { BOOTH_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { sanitizeDemoUrl } from '@/lib/url';
import { useVenue } from '@/lib/venueStore';
import type { Booth, BoothThemeId } from '@/types';

export interface BoothEditModalProps {
  isOpen: boolean;
  slotIndex: number | null;
  existingBooth: Booth | null;
  onClose: () => void;
  onSaved?: (booth: Booth) => void;
}

const THEME_LIST = Object.values(BOOTH_THEMES);

function isValidThemeId(value: unknown): value is BoothThemeId {
  return typeof value === 'string' && value in BOOTH_THEMES;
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
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerSocial, setOwnerSocial] = useState('');

  const [isPimping, setIsPimping] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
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
    setOwnerName(existingBooth?.ownerName ?? guest.name ?? '');
    setOwnerEmail(existingBooth?.ownerEmail ?? guest.email ?? '');
    setOwnerSocial(existingBooth?.ownerSocial ?? guest.socialHandle ?? '');
    setAiNotice(null);
    setErrorMsg(null);
    setIsPimping(false);
    setIsSaving(false);
  }, [isOpen, slotIndex, existingBooth, guest.name, guest.email, guest.socialHandle]);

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

  const handleAiPimp = async () => {
    setAiNotice(null);
    setErrorMsg(null);
    setIsPimping(true);
    try {
      const response = await fetch('/api/ai/pimp-booth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: projectName.trim(),
          tagline: tagline.trim(),
          language: lang,
        }),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as {
        tagline?: unknown;
        theme?: unknown;
        tags?: unknown;
      };
      if (typeof data.tagline === 'string' && data.tagline.trim()) {
        setTagline(data.tagline.trim().slice(0, 140));
      }
      if (isValidThemeId(data.theme)) {
        setTheme(data.theme);
      }
      if (Array.isArray(data.tags)) {
        const cleanTags = data.tags
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 24))
          .slice(0, 3);
        if (cleanTags.length > 0) {
          setTags(cleanTags);
          setTagDraft('');
        }
      }
    } catch {
      setAiNotice(
        tr(
          'AI polish is unavailable right now — you can keep editing manually.',
          'AI 装修暂时不可用，你可以继续手动编辑。'
        )
      );
    } finally {
      setIsPimping(false);
    }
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

    const finalTags = mergeTagDraft(tags, tagDraft);
    setDemoUrl(urlCheck.url);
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
        theme,
        ownerName: ownerName.trim() || guest.name,
        ownerEmail: ownerEmail.trim() || undefined,
        ownerSocial: ownerSocial.trim() || undefined,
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
        className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-emerald-500/35 bg-slate-950 p-5 text-slate-100 shadow-2xl sm:p-6"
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
                'Publish your hackathon project to the live pixel hall and permanent archive.',
                '把你的黑客松项目发布到实时像素展厅与永久展台档案。'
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

          {/* Project Name + AI Pimp */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="booth-project-name"
                className="text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                {tr('Project Name *', '项目名称 *')}
              </label>
              <button
                type="button"
                onClick={handleAiPimp}
                disabled={isPimping}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/50 bg-purple-500/15 px-2.5 py-1 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25 disabled:opacity-60"
              >
                {isPimping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-purple-300" />
                )}
                <span>{tr('AI Pimp My Booth', 'AI 一键装修')}</span>
              </button>
            </div>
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
            {aiNotice && (
              <p className="mt-1.5 text-xs text-amber-300">{aiNotice}</p>
            )}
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
              {tr('Live Demo / Repo URL *', '在线 Demo / 项目链接 *')}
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
              disabled={isSaving}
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
