'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Heart, LayoutGrid, Search, X } from 'lucide-react';
import { BOOTH_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { useVenue } from '@/lib/venueStore';
import type { Booth } from '@/types';

export interface DirectoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBooth: (booth: Booth) => void;
}

type SortMode = 'likes' | 'slot';

export function DirectoryDrawer({
  isOpen,
  onClose,
  onSelectBooth,
}: DirectoryDrawerProps) {
  const { tr } = useI18n();
  const { booths } = useVenue();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('likes');
  const [hideDemo, setHideDemo] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredBooths = useMemo(() => {
    const q = query.trim().toLowerCase();

    return booths
      .filter((booth) => {
        if (hideDemo && booth.isDemo) return false;
        if (!q) return true;
        const slotLabel = `#${String(booth.slotIndex + 1).padStart(2, '0')}`;
        return (
          booth.projectName.toLowerCase().includes(q) ||
          booth.tagline.toLowerCase().includes(q) ||
          booth.ownerName.toLowerCase().includes(q) ||
          slotLabel.toLowerCase().includes(q) ||
          booth.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        // Real competing booths (!isDemo) ALWAYS sort ahead of DEMO booths by default
        if (a.isDemo !== b.isDemo) {
          return a.isDemo ? 1 : -1;
        }
        if (sortBy === 'likes') {
          if (b.likesCount !== a.likesCount) {
            return b.likesCount - a.likesCount;
          }
          return a.slotIndex - b.slotIndex;
        }
        return a.slotIndex - b.slotIndex;
      });
  }, [booths, query, sortBy, hideDemo]);

  if (!isOpen) return null;

  const realCount = booths.filter((b) => !b.isDemo).length;
  const demoCount = booths.filter((b) => b.isDemo).length;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={tr('Booth Directory', '展台目录')}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-950/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                {tr('Expo Directory', '全部展台目录')}
              </h2>
              <p className="text-xs text-slate-400">
                {tr(
                  `${realCount} live projects · ${demoCount} demo`,
                  `${realCount} 个参赛项目 · ${demoCount} 个示例`
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close directory', '关闭目录')}
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search, Sort & Filter Controls */}
        <div className="space-y-3 border-b border-slate-800/80 px-5 py-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(
                'Search projects, tags, builders, or #01...',
                '搜索项目名、标签、开发者或 #01...'
              )}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Sort Toggle */}
            <div className="inline-flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSortBy('likes')}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 font-semibold transition ${
                  sortBy === 'likes'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ArrowUpDown className="h-3 w-3" />
                <span>{tr('Most Liked', '最多点赞')}</span>
              </button>
              <button
                type="button"
                onClick={() => setSortBy('slot')}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 font-semibold transition ${
                  sortBy === 'slot'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tr('Booth #', '展位号')}
              </button>
            </div>

            {/* Hide Demo Toggle */}
            <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700">
              <input
                type="checkbox"
                checked={hideDemo}
                onChange={(e) => setHideDemo(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 accent-emerald-500"
              />
              <span>{tr('Hide Demo', '隐藏示例')}</span>
            </label>
          </div>
        </div>

        {/* Booth List */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {filteredBooths.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-400">
              {tr(
                'No matching booths found.',
                '没有找到匹配的展台。'
              )}
            </div>
          ) : (
            filteredBooths.map((booth) => {
              const palette =
                BOOTH_THEMES[booth.theme] ?? BOOTH_THEMES['hacker-green'];
              return (
                <button
                  key={booth.id}
                  type="button"
                  onClick={() => {
                    onSelectBooth(booth);
                    onClose();
                  }}
                  className="group w-full rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5 text-left transition hover:border-emerald-500/60 hover:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: palette.primary }}
                      />
                      <span className="shrink-0 font-mono text-xs font-bold text-slate-400">
                        #{String(booth.slotIndex + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-sm font-bold text-white group-hover:text-emerald-300">
                        {booth.projectName}
                      </span>
                      {booth.isDemo && (
                        <span className="shrink-0 rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-slate-950">
                          DEMO
                        </span>
                      )}
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-700/80 bg-slate-950 px-2 py-0.5 text-xs font-semibold text-slate-200">
                      <Heart className="h-3 w-3 text-rose-400" />
                      <span>{booth.likesCount}</span>
                    </span>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                    {booth.tagline}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {booth.tags.slice(0, 3).map((tag, idx) => (
                        <span
                          key={`${tag}-${idx}`}
                          className="rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <span className="truncate text-[11px] text-slate-400">
                      {booth.ownerName}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}

export default DirectoryDrawer;
