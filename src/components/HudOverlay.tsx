'use client';

import { LayoutGrid, Sparkles, Store } from 'lucide-react';
import { PixelAvatarPreview } from '@/components/PixelAvatarPreview';
import { EVENT_CONFIG, QUICK_EMOJIS } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { useVenue } from '@/lib/venueStore';

export interface HudOverlayProps {
  onOpenAvatar: () => void;
  onOpenMyBooth: () => void;
  onOpenDirectory: () => void;
}

export function HudOverlay({
  onOpenAvatar,
  onOpenMyBooth,
  onOpenDirectory,
}: HudOverlayProps) {
  const { lang, toggleLang, tr } = useI18n();
  const { guest, booths, onlineCount, sendEmoji, getMyBooth } = useVenue();

  const myBooth = getMyBooth();
  const liveProjectCount = booths.filter((b) => !b.isDemo).length;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Corners: Event Branding (Left) + Navigation Controls (Right) */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
        {/* Top-Left Corner */}
        <div className="pointer-events-auto inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 self-start rounded-2xl border border-emerald-500/30 bg-slate-950/80 px-3.5 py-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold tracking-wide text-emerald-400 sm:text-sm">
                {EVENT_CONFIG.name}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {lang === 'zh'
                  ? `● ${onlineCount} 人在线`
                  : `● ${onlineCount} Live`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-300/90">
              {EVENT_CONFIG.venue}
            </p>
          </div>
        </div>

        {/* Top-Right Corner */}
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-start gap-2 self-start lg:self-auto lg:justify-end">
          {/* Language Toggle Pill */}
          <button
            type="button"
            onClick={toggleLang}
            aria-label={tr('Switch language', '切换语言')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur-md transition hover:border-emerald-500/60 hover:text-white active:scale-95 sm:text-sm"
          >
            <span className={lang === 'en' ? 'text-emerald-400' : 'text-slate-400'}>
              EN
            </span>
            <span className="text-slate-600">|</span>
            <span className={lang === 'zh' ? 'text-emerald-400' : 'text-slate-400'}>
              中文
            </span>
          </button>

          {/* Avatar Button */}
          <button
            type="button"
            onClick={onOpenAvatar}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/70 hover:bg-slate-900/90 active:scale-95 sm:text-sm"
          >
            <PixelAvatarPreview avatar={guest.avatar} size={22} className="shrink-0" />
            <span>{tr('Avatar', '捏小人')}</span>
          </button>

          {/* My Booth Button */}
          <button
            type="button"
            onClick={onOpenMyBooth}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-lg backdrop-blur-md transition active:scale-95 sm:text-sm ${
              myBooth
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-emerald-500/50 bg-emerald-600/90 text-slate-950 hover:bg-emerald-500'
            }`}
          >
            <Store className="h-4 w-4 shrink-0" />
            <span>{tr('My Booth', '我的展台')}</span>
            {myBooth && (
              <span className="rounded bg-emerald-950/70 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                #{String(myBooth.slotIndex + 1).padStart(2, '0')}
              </span>
            )}
          </button>

          {/* Directory Button */}
          <button
            type="button"
            onClick={onOpenDirectory}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/70 hover:bg-slate-900/90 active:scale-95 sm:text-sm"
          >
            <LayoutGrid className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{tr('Directory', '全部展台')}</span>
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              {booths.length}
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Corners + Bottom-Center Emoji Rain Bar */}
      <div className="flex items-end justify-center gap-3 md:justify-between">
        {/* Bottom-Left Controls Hint (Desktop) */}
        <div className="pointer-events-auto hidden items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2 text-xs text-slate-400 backdrop-blur-md md:flex">
          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
            WASD
          </span>
          <span className="whitespace-nowrap">
            {tr('or click to walk · click booth to inspect', '或点击地面移动 · 点击展台查看')}
          </span>
        </div>

        {/* Bottom-Center Quick Emoji Rain Bar */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-emerald-500/35 bg-slate-950/85 px-2.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur-md sm:gap-2 sm:px-3.5 sm:py-2">
          <span className="hidden items-center gap-1 pr-1 text-xs font-medium text-slate-400 sm:inline-flex">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span className="whitespace-nowrap">{tr('Cheer', '打气')}</span>
          </span>
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => sendEmoji(emoji)}
              aria-label={tr(`Send ${emoji} emoji`, `发送 ${emoji} 表情`)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-transparent bg-slate-900/80 text-lg transition hover:scale-110 hover:border-emerald-500/40 hover:bg-slate-800 active:scale-90 sm:h-10 sm:w-10 sm:text-xl"
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Bottom-Right Sponsors / Live Projects Badge (Desktop) */}
        <div className="pointer-events-auto hidden items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2 text-xs text-slate-400 backdrop-blur-md md:flex">
          <span className="whitespace-nowrap font-mono text-emerald-400">
            {liveProjectCount} {tr('Builders', '个参赛项目')}
          </span>
          <span className="text-slate-700">·</span>
          <span className="whitespace-nowrap text-slate-300">
            {EVENT_CONFIG.sponsors.join(' · ')}
          </span>
        </div>
      </div>
    </div>
  );
}

export default HudOverlay;
