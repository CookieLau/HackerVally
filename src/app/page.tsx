'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, MapPin, Sparkles, X } from 'lucide-react';
import AvatarModal from '@/components/AvatarModal';
import BoothDetailDrawer from '@/components/BoothDetailDrawer';
import BoothEditModal from '@/components/BoothEditModal';
import DirectoryDrawer from '@/components/DirectoryDrawer';
import { HudBottomBar, HudTopBar } from '@/components/HudOverlay';
import VenueCanvas from '@/components/VenueCanvas';
import { EVENT_CONFIG, VENUE_THEMES } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { useVenue } from '@/lib/venueStore';
import type { Booth } from '@/types';

export default function HomePage() {
  const { lang, tr } = useI18n();
  const {
    guest,
    booths,
    onlinePlayers,
    myPosition,
    setMyPosition,
    emojiBursts,
    getMyBooth,
    getFirstEmptySlot,
    venueTheme,
  } = useVenue();

  const [avatarOpen, setAvatarOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [stageInfoOpen, setStageInfoOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [focusSlot, setFocusSlot] = useState<number | null>(null);
  const [returnToSlot, setReturnToSlot] = useState<number | null>(null);
  const [detailBoothId, setDetailBoothId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<{
    slotIndex: number;
    existingBooth: Booth | null;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!stageInfoOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStageInfoOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stageInfoOpen]);

  const detailBooth = useMemo(
    () => (detailBoothId ? booths.find((b) => b.id === detailBoothId) ?? null : null),
    [booths, detailBoothId],
  );

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleSelectSlot = useCallback((slotIndex: number, booth: Booth | null) => {
    setSelectedSlot(slotIndex);
    setFocusSlot(slotIndex);

    if (booth) {
      setEditTarget(null);
      setDetailBoothId(booth.id);
    } else {
      setDetailBoothId(null);
      setEditTarget({ slotIndex, existingBooth: null });
    }
  }, []);

  const handleOpenMyBooth = useCallback(() => {
    const mine = getMyBooth();
    if (mine) {
      setDetailBoothId(null);
      setSelectedSlot(mine.slotIndex);
      setFocusSlot(mine.slotIndex);
      setEditTarget({ slotIndex: mine.slotIndex, existingBooth: mine });
      return;
    }

    const emptySlot = getFirstEmptySlot();
    if (emptySlot === null) {
      showNotice(
        tr(
          'All booths are currently claimed — browsing directory.',
          '当前展位已全部被认领，已为你打开全部展台目录。',
        ),
      );
      setDirectoryOpen(true);
      return;
    }

    setDetailBoothId(null);
    setSelectedSlot(emptySlot);
    setFocusSlot(emptySlot);
    setEditTarget({ slotIndex: emptySlot, existingBooth: null });
  }, [getFirstEmptySlot, getMyBooth, showNotice, tr]);

  const handleEditBooth = useCallback((booth: Booth) => {
    setDetailBoothId(null);
    setSelectedSlot(booth.slotIndex);
    setFocusSlot(booth.slotIndex);
    setEditTarget({ slotIndex: booth.slotIndex, existingBooth: booth });
  }, []);

  const handleBoothSaved = useCallback((saved: Booth) => {
    setEditTarget(null);
    setSelectedSlot(saved.slotIndex);
    setFocusSlot(null);
    setReturnToSlot(saved.slotIndex);
    setTimeout(() => {
      setReturnToSlot((prev) => (prev === saved.slotIndex ? null : prev));
    }, 80);
    setDetailBoothId(saved.id);
  }, []);

  const handleSelectFromDirectory = useCallback((booth: Booth) => {
    setDirectoryOpen(false);
    setEditTarget(null);
    setSelectedSlot(booth.slotIndex);
    setFocusSlot(booth.slotIndex);
    setDetailBoothId(booth.id);
  }, []);

  const themeSpec = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['neon-geek'];
  const isLight = themeSpec.isLight;

  return (
    <main
      className="flex h-screen w-screen flex-col overflow-hidden select-none"
      style={{ backgroundColor: themeSpec.floorBg }}
    >
      <HudTopBar
        onOpenAvatar={() => setAvatarOpen(true)}
        onOpenMyBooth={handleOpenMyBooth}
        onOpenDirectory={() => setDirectoryOpen(true)}
      />

      <div className="relative flex-1 min-h-0 overflow-hidden">
        <VenueCanvas
          lang={lang}
          venueTheme={venueTheme}
          guest={guest}
          booths={booths}
          onlinePlayers={onlinePlayers}
          myPosition={myPosition}
          emojiBursts={emojiBursts}
          selectedSlot={selectedSlot}
          onMove={setMyPosition}
          onSelectSlot={handleSelectSlot}
          onOpenAvatar={() => setAvatarOpen(true)}
          onOpenStageInfo={() => setStageInfoOpen(true)}
          focusSlot={focusSlot}
          returnToSlot={returnToSlot}
        />

        <HudBottomBar />

        {notice && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-30 rounded-xl border border-amber-400/50 bg-slate-900/95 px-4 py-2 text-xs sm:text-sm font-medium text-amber-200 shadow-lg backdrop-blur">
            {notice}
          </div>
        )}
      </div>

      {/* Main Stage Event Info Modal */}
      {stageInfoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm select-text"
          onClick={() => setStageInfoOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="stage-event-title"
        >
          <div
            className={`relative w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl ${
              isLight
                ? 'border-amber-300/80 bg-[#fffaf0] text-stone-900'
                : 'border-emerald-500/40 bg-[#0d131b] text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              className={`flex items-start justify-between gap-3 border-b px-6 py-5 ${
                isLight
                  ? 'border-amber-200 bg-amber-50/90'
                  : 'border-slate-800 bg-slate-950/75'
              }`}
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold uppercase tracking-wider border-emerald-500/40 bg-emerald-500/15 text-emerald-500">
                  <Sparkles className="h-3 w-3" />
                  <span>{tr('Main Stage · Event Guide', '主舞台 · 赛事介绍')}</span>
                </div>
                <h2 id="stage-event-title" className="text-xl font-extrabold tracking-tight">
                  {EVENT_CONFIG.name}
                </h2>
                <p
                  className={`inline-flex items-center gap-1.5 text-xs font-mono ${
                    isLight ? 'text-stone-600' : 'text-slate-400'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{EVENT_CONFIG.venue}</span>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setStageInfoOpen(false)}
                aria-label={tr('Close event info', '关闭赛事介绍')}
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
            <div className="space-y-5 px-6 py-5">
              {/* Sponsor Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-xs font-mono ${
                    isLight ? 'text-stone-500' : 'text-slate-400'
                  }`}
                >
                  {tr('Co-hosted with:', '联合主办 / 赞助：')}
                </span>
                {EVENT_CONFIG.sponsors.map((sponsor) => (
                  <span
                    key={sponsor}
                    className={`rounded-md border px-2.5 py-1 text-xs font-mono font-semibold ${
                      isLight
                        ? 'border-amber-300 bg-white text-amber-900'
                        : 'border-slate-700 bg-slate-900 text-emerald-300'
                    }`}
                  >
                    {sponsor}
                  </span>
                ))}
              </div>

              {/* Event Intro */}
              <p
                className={`text-sm leading-relaxed ${
                  isLight ? 'text-stone-700' : 'text-slate-300'
                }`}
              >
                {lang === 'zh' ? EVENT_CONFIG.introZh : EVENT_CONFIG.introEn}
              </p>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStageInfoOpen(false)}
                  className={`rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    isLight
                      ? 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {tr('Back to Hall', '返回展厅')}
                </button>

                <a
                  href={EVENT_CONFIG.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pixel-btn inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <span>{tr('Visit Official Event Page', '访问比赛官网')}</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      <AvatarModal isOpen={avatarOpen} onClose={() => setAvatarOpen(false)} />

      <BoothEditModal
        isOpen={editTarget !== null}
        slotIndex={editTarget?.slotIndex ?? null}
        existingBooth={editTarget?.existingBooth ?? null}
        onClose={() => setEditTarget(null)}
        onSaved={handleBoothSaved}
      />

      <BoothDetailDrawer
        booth={detailBooth}
        onClose={() => setDetailBoothId(null)}
        onEditBooth={handleEditBooth}
      />

      <DirectoryDrawer
        isOpen={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        onSelectBooth={handleSelectFromDirectory}
      />
    </main>
  );
}
