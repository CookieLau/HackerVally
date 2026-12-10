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
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Corners: Event Branding (Left) + Navigation Controls (Right) */}
      <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-3">
        {/* Top-Left Corner */}
        <div className="pointer-events-auto inline-flex max-w-full shrink-0 items-center self-start rounded-2xl border border-emerald-500/30 bg-slate-950/80 px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md lg:px-3.5 lg:py-2.5">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold tracking-wide text-emerald-400 lg:text-sm">
              {EVENT_CONFIG.name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-300/90 lg:text-xs">
                {EVENT_CONFIG.venue}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 lg:px-2.5 lg:text-xs">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {lang === 'zh'
                  ? `● ${onlineCount} 人在线`
                  : `● ${onlineCount} Live`}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Right Corner */}
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-start gap-1.5 self-start md:justify-end lg:gap-2">
          {/* Language Toggle Pill */}
          <button
            type="button"
            onClick={toggleLang}
            aria-label={tr('Switch language', '切换语言')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur-md transition hover:border-emerald-500/60 hover:text-white active:scale-95 lg:gap-1.5 lg:px-3 lg:py-2 lg:text-sm"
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
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/70 hover:bg-slate-900/90 active:scale-95 lg:gap-2 lg:px-3 lg:py-1.5 lg:text-sm"
          >
            <PixelAvatarPreview avatar={guest.avatar} size={20} className="shrink-0" />
            <span>{tr('Avatar', '捏小人')}</span>
          </button>

          {/* My Booth Button */}
          <button
            type="button"
            onClick={onOpenMyBooth}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition active:scale-95 lg:px-3.5 lg:py-2 lg:text-sm ${
              myBooth
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-emerald-500/50 bg-emerald-600/90 text-slate-950 hover:bg-emerald-500'
            }`}
          >
            <Store className="h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4" />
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
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-xs font-semibold text-slate-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/70 hover:bg-slate-900/90 active:scale-95 lg:px-3.5 lg:py-2 lg:text-sm"
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-emerald-400 lg:h-4 lg:w-4" />
            <span>{tr('Directory', '全部展台')}</span>
            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              {booths.length}
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Corners + Bottom-Center Emoji Rain Bar */}
      <div className="flex items-end justify-center gap-3 lg:justify-between">
        {/* Bottom-Left Controls Hint (Desktop >= 1024px) */}
        <div className="pointer-events-auto hidden shrink-0 items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2 text-xs text-slate-400 backdrop-blur-md lg:flex">
          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
            WASD
          </span>
          <span className="whitespace-nowrap">
            {tr('Click to walk · Inspect booths', '点击移动 · 查看展台')}
          </span>
        </div>

        {/* Bottom-Center Quick Emoji Rain Bar */}
        <div className="pointer-events-auto flex max-w-full items-center gap-1.5 rounded-2xl border border-emerald-500/35 bg-slate-950/85 px-2.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur-md sm:gap-2 sm:px-3.5 sm:py-2">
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

        {/* Bottom-Right Sponsors / Live Projects Badge (Desktop >= 1024px) */}
        <div className="pointer-events-auto hidden shrink-0 items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2 text-xs text-slate-400 backdrop-blur-md lg:flex">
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
