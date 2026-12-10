'use client';

import React, { useCallback, useMemo, useState } from 'react';
import AvatarModal from '@/components/AvatarModal';
import BoothDetailDrawer from '@/components/BoothDetailDrawer';
import BoothEditModal from '@/components/BoothEditModal';
import DirectoryDrawer from '@/components/DirectoryDrawer';
import { HudBottomBar, HudTopBar } from '@/components/HudOverlay';
import VenueCanvas from '@/components/VenueCanvas';
import { VENUE_THEMES } from '@/lib/constants';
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
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [focusSlot, setFocusSlot] = useState<number | null>(null);
  const [returnToSlot, setReturnToSlot] = useState<number | null>(null);
  const [detailBoothId, setDetailBoothId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<{
    slotIndex: number;
    existingBooth: Booth | null;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
          'All 24 booths are currently claimed — browsing directory.',
          '当前 24 个展位已全部被认领，已为你打开全部展台目录。',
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
