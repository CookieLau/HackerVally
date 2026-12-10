'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import {
  STAGE_RECT,
  VENUE_THEMES,
  WORLD_WIDTH,
  getBoothRect,
  getDynamicBoothCount,
  getWorldHeight,
} from '@/lib/constants';
import {
  hitTestAvatar,
  hitTestWorld,
  isPositionBlocked,
  renderWorld,
} from '@/lib/pixelRenderer';
import type { HoveredAvatarTarget } from '@/lib/pixelRenderer';
import type {
  AvatarConfig,
  Booth,
  EmojiBurst,
  GuestProfile,
  Language,
  OnlinePlayer,
  VenueThemeId,
} from '@/types';

export interface VenueCanvasProps {
  lang: Language;
  venueTheme?: VenueThemeId;
  guest: GuestProfile;
  booths: Booth[];
  onlinePlayers: OnlinePlayer[];
  myPosition: { x: number; y: number; facing: 'left' | 'right'; isMoving: boolean };
  emojiBursts: EmojiBurst[];
  selectedSlot: number | null;
  onMove: (x: number, y: number, facing: 'left' | 'right', isMoving: boolean) => void;
  onSelectSlot: (slotIndex: number, booth: Booth | null) => void;
  onOpenAvatar: () => void;
  onOpenStageInfo?: () => void;
  focusSlot?: number | null;
  returnToSlot?: number | null;
}

const MOVE_SPEED = 225; // world px / second
const SYNC_INTERVAL_MS = 75;

function isTypingElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable;
}

function clampCamera(
  camX: number,
  camY: number,
  viewportW: number,
  viewportH: number,
  worldHeight: number
): { x: number; y: number } {
  const minX = viewportW >= WORLD_WIDTH ? -(viewportW - WORLD_WIDTH) / 2 : 0;
  const maxX = viewportW >= WORLD_WIDTH ? -(viewportW - WORLD_WIDTH) / 2 : WORLD_WIDTH - viewportW;
  const minY = viewportH >= worldHeight ? -(viewportH - worldHeight) / 2 : 0;
  const maxY = viewportH >= worldHeight ? -(viewportH - worldHeight) / 2 : worldHeight - viewportH;

  return {
    x: Math.max(minX, Math.min(maxX, camX)),
    y: Math.max(minY, Math.min(maxY, camY)),
  };
}

function computeTargetCamera(
  targetX: number,
  targetY: number,
  viewportW: number,
  viewportH: number,
  worldHeight: number
): { x: number; y: number } {
  const camX =
    viewportW >= WORLD_WIDTH
      ? -(viewportW - WORLD_WIDTH) / 2
      : Math.max(0, Math.min(WORLD_WIDTH - viewportW, targetX - viewportW / 2));

  const camY =
    viewportH >= worldHeight
      ? -(viewportH - worldHeight) / 2
      : Math.max(0, Math.min(worldHeight - viewportH, targetY - viewportH / 2));

  return { x: camX, y: camY };
}

function toExternalSocialUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+\/?/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

function MiniPixelAvatarBadge({ avatar }: { avatar: AvatarConfig }) {
  return (
    <div
      className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-black/25 bg-slate-900/80"
      aria-hidden="true"
    >
      {/* Head */}
      <div
        className="relative h-5 w-5 border border-black/40"
        style={{ backgroundColor: avatar.skinColor }}
      >
        {/* Hair */}
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: avatar.hairColor }}
        />
        {/* Eyes */}
        <div className="mt-1 flex justify-center gap-1.5">
          <span className="block h-1 w-1 bg-slate-900" />
          <span className="block h-1 w-1 bg-slate-900" />
        </div>
        {avatar.accessory === 'crown' && (
          <div className="absolute -top-1 left-1/2 h-1.5 w-3 -translate-x-1/2 bg-yellow-400" />
        )}
        {avatar.accessory === 'cap' && (
          <div className="absolute -top-0.5 inset-x-0 h-1.5 bg-emerald-500" />
        )}
        {avatar.accessory === 'glasses' && (
          <div className="pointer-events-none absolute top-2 inset-x-0.5 h-1.5 border border-sky-400/90" />
        )}
      </div>
      {/* Hoodie shoulder */}
      <div
        className="absolute bottom-0 h-2 w-6"
        style={{ backgroundColor: avatar.hoodieColor }}
      />
    </div>
  );
}

interface HoveredCardState {
  target: HoveredAvatarTarget;
  screenX: number;
  screenY: number;
}

export function VenueCanvas({
  lang,
  venueTheme = 'warm-daylight',
  guest,
  booths,
  onlinePlayers,
  myPosition,
  emojiBursts,
  selectedSlot,
  onMove,
  onSelectSlot,
  onOpenAvatar,
  onOpenStageInfo,
  focusSlot = null,
  returnToSlot = null,
}: VenueCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cursorPointer, setCursorPointer] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<HoveredCardState | null>(null);
  const [copiedField, setCopiedField] = useState<'email' | 'social' | 'website' | null>(null);
  const [isFreeCamera, setIsFreeCamera] = useState(false);

  const vt = VENUE_THEMES[venueTheme] ?? VENUE_THEMES['warm-daylight'];

  // Latest props ref so the 60fps RAF loop never restarts on prop updates
  const propsRef = useRef({
    lang,
    venueTheme,
    guest,
    booths,
    onlinePlayers,
    selectedSlot,
    emojiBursts,
    onMove,
    onSelectSlot,
    onOpenAvatar,
    onOpenStageInfo,
  });
  propsRef.current = {
    lang,
    venueTheme,
    guest,
    booths,
    onlinePlayers,
    selectedSlot,
    emojiBursts,
    onMove,
    onSelectSlot,
    onOpenAvatar,
    onOpenStageInfo,
  };

  // Smooth local physics state
  const localPosRef = useRef({
    x: myPosition.x,
    y: myPosition.y,
    facing: myPosition.facing,
    isMoving: myPosition.isMoving,
  });
  const lastPropPosRef = useRef({ x: myPosition.x, y: myPosition.y });
  const lastReportedRef = useRef({
    x: myPosition.x,
    y: myPosition.y,
    facing: myPosition.facing,
    isMoving: myPosition.isMoving,
    time: 0,
  });

  // Adopt external position resets (e.g., initial booth homing / lobby scatter)
  useEffect(() => {
    const dx = Math.abs(myPosition.x - lastPropPosRef.current.x);
    const dy = Math.abs(myPosition.y - lastPropPosRef.current.y);
    lastPropPosRef.current = { x: myPosition.x, y: myPosition.y };
    if (
      (dx > 40 || dy > 40) &&
      Math.hypot(myPosition.x - localPosRef.current.x, myPosition.y - localPosRef.current.y) > 40
    ) {
      localPosRef.current = {
        x: myPosition.x,
        y: myPosition.y,
        facing: myPosition.facing,
        isMoving: myPosition.isMoving,
      };
    }
  }, [myPosition.x, myPosition.y, myPosition.facing, myPosition.isMoving]);

  // Camera, viewport, input, hover, and remote player interpolation refs
  const viewportRef = useRef({ width: 1280, height: 800, dpr: 1 });
  const cameraRef = useRef<{ x: number; y: number; initialized: boolean }>({
    x: 0,
    y: 0,
    initialized: false,
  });
  const keysDownRef = useRef<Set<string>>(new Set());
  const walkTargetRef = useRef<{ x: number; y: number; createdAt: number } | null>(null);
  const walkPhaseRef = useRef(0);
  const hoverStateRef = useRef<{
    slot: number | null;
    me: boolean;
    stage: boolean;
    avatarKey: string | null;
  }>({
    slot: null,
    me: false,
    stage: false,
    avatarKey: null,
  });
  const lerpedPlayersRef = useRef<Map<string, OnlinePlayer>>(new Map());
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const isPointerOverCardRef = useRef(false);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveredCardKeyRef = useRef<string | null>(null);
  const freeCameraRef = useRef(false);
  const spaceDownRef = useRef(false);
  const panDragRef = useRef<{ lastX: number; lastY: number } | null>(null);

  const setFreeCamera = (val: boolean) => {
    if (freeCameraRef.current !== val) {
      freeCameraRef.current = val;
      setIsFreeCamera(val);
    }
  };

  // Walk toward focusSlot when triggered from Directory / My Booth
  useEffect(() => {
    if (focusSlot === null || focusSlot === undefined) return;
    if (focusSlot < 0) return;
    const totalBooths = getDynamicBoothCount(propsRef.current.booths);
    const worldHeight = getWorldHeight(Math.max(totalBooths, focusSlot + 1));
    const rect = getBoothRect(focusSlot);
    setFreeCamera(false);
    walkTargetRef.current = {
      x: rect.centerX,
      y: Math.min(worldHeight - 40, rect.standY + 8),
      createdAt: performance.now(),
    };
  }, [focusSlot]);

  // Return cleanly toward booth's standX, standY when returnToSlot changes
  useEffect(() => {
    if (returnToSlot === null || returnToSlot === undefined) return;
    if (returnToSlot < 0) return;
    const rect = getBoothRect(returnToSlot);
    setFreeCamera(false);
    walkTargetRef.current = {
      x: rect.standX,
      y: rect.standY,
      createdAt: performance.now(),
    };
  }, [returnToSlot]);

  // Clear timer on unmount
  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) {
        clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  // Keyboard listeners (WASD + Arrow keys + Space for drag-pan)
  useEffect(() => {
    const normalizeKey = (e: KeyboardEvent): string | null => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          return 'up';
        case 'KeyS':
        case 'ArrowDown':
          return 'down';
        case 'KeyA':
        case 'ArrowLeft':
          return 'left';
        case 'KeyD':
        case 'ArrowRight':
          return 'right';
        default:
          return null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingElement(document.activeElement)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        spaceDownRef.current = true;
        return;
      }
      const dir = normalizeKey(e);
      if (!dir) return;
      if (e.code.startsWith('Arrow')) {
        e.preventDefault();
      }
      keysDownRef.current.add(dir);
      walkTargetRef.current = null;
      setFreeCamera(false);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false;
        return;
      }
      const dir = normalizeKey(e);
      if (!dir) return;
      keysDownRef.current.delete(dir);
    };

    const handleBlur = () => {
      keysDownRef.current.clear();
      spaceDownRef.current = false;
      panDragRef.current = null;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Non-passive wheel / trackpad listener for free scrolling across 100+ booths
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const mult = e.deltaMode === 1 ? 32 : 1;
      const dx = e.deltaX * mult;
      const dy = e.deltaY * mult;

      const worldHeight = getWorldHeight(getDynamicBoothCount(propsRef.current.booths));
      const { width: vw, height: vh } = viewportRef.current;

      setFreeCamera(true);
      const next = clampCamera(
        cameraRef.current.x + dx,
        cameraRef.current.y + dy,
        vw,
        vh,
        worldHeight
      );
      cameraRef.current.x = next.x;
      cameraRef.current.y = next.y;

      if (hoveredCardKeyRef.current && !isPointerOverCardRef.current) {
        hoveredCardKeyRef.current = null;
        hoverStateRef.current.avatarKey = null;
        setHoveredCard(null);
      }
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Responsive DPR-aware ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      viewportRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      if (!cameraRef.current.initialized) {
        const worldHeight = getWorldHeight(getDynamicBoothCount(propsRef.current.booths));
        const initCam = computeTargetCamera(
          localPosRef.current.x,
          localPosRef.current.y,
          width,
          height,
          worldHeight
        );
        cameraRef.current = { x: initCam.x, y: initCam.y, initialized: true };
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    window.addEventListener('resize', updateSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Main 60fps simulation + render loop
  useEffect(() => {
    let rafId = 0;
    let prevTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const {
        lang: curLang,
        venueTheme: curTheme,
        guest: curGuest,
        booths: curBooths,
        onlinePlayers: curRemote,
        selectedSlot: curSelectedSlot,
        emojiBursts: curBursts,
        onMove: emitMove,
      } = propsRef.current;

      // 1. Update local player movement (keyboard or click-to-walk target)
      const worldHeight = getWorldHeight(getDynamicBoothCount(curBooths));
      const pos = localPosRef.current;
      const keys = keysDownRef.current;
      let vx = 0;
      let vy = 0;

      if (keys.has('left')) vx -= 1;
      if (keys.has('right')) vx += 1;
      if (keys.has('up')) vy -= 1;
      if (keys.has('down')) vy += 1;

      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        vx /= len;
        vy /= len;
      } else if (walkTargetRef.current) {
        const dx = walkTargetRef.current.x - pos.x;
        const dy = walkTargetRef.current.y - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= Math.max(4, MOVE_SPEED * dt)) {
          pos.x = Math.max(22, Math.min(WORLD_WIDTH - 22, walkTargetRef.current.x));
          pos.y = Math.max(40, Math.min(worldHeight - 40, walkTargetRef.current.y));
          walkTargetRef.current = null;
        } else {
          vx = dx / dist;
          vy = dy / dist;
        }
      }

      const moving = vx !== 0 || vy !== 0;
      if (moving) {
        const wasBlocked = isPositionBlocked(pos.x, pos.y, curBooths);
        const stepX = vx * MOVE_SPEED * dt;
        const stepY = vy * MOVE_SPEED * dt;
        const prevX = pos.x;
        const prevY = pos.y;

        const nextX = Math.max(22, Math.min(WORLD_WIDTH - 22, pos.x + stepX));
        if (wasBlocked || !isPositionBlocked(nextX, pos.y, curBooths)) {
          pos.x = nextX;
        }

        const nextY = Math.max(40, Math.min(worldHeight - 40, pos.y + stepY));
        if (wasBlocked || !isPositionBlocked(pos.x, nextY, curBooths)) {
          pos.y = nextY;
        }

        if (vx < -0.05) pos.facing = 'left';
        else if (vx > 0.05) pos.facing = 'right';

        const movedDist = Math.hypot(pos.x - prevX, pos.y - prevY);
        if (movedDist < 0.1 && walkTargetRef.current) {
          walkTargetRef.current = null;
          pos.isMoving = false;
        } else {
          pos.isMoving = true;
          walkPhaseRef.current += dt * 12;
        }
      } else {
        pos.isMoving = false;
        walkPhaseRef.current += dt * 2.5;
      }

      // Throttled position sync to parent / Supabase Realtime
      const lastRep = lastReportedRef.current;
      const changedState =
        pos.isMoving !== lastRep.isMoving || pos.facing !== lastRep.facing;
      const movedEnough = Math.hypot(pos.x - lastRep.x, pos.y - lastRep.y) >= 1;
      if (
        (changedState && (!pos.isMoving || now - lastRep.time >= 30)) ||
        (movedEnough && now - lastRep.time >= SYNC_INTERVAL_MS)
      ) {
        lastReportedRef.current = {
          x: pos.x,
          y: pos.y,
          facing: pos.facing,
          isMoving: pos.isMoving,
          time: now,
        };
        emitMove(Math.round(pos.x), Math.round(pos.y), pos.facing, pos.isMoving);
      }

      // 2. Smoothly lerp remote onlinePlayers positions
      const lerpedMap = lerpedPlayersRef.current;
      const activeIds = new Set<string>();
      const lerpAlpha = 1 - Math.exp(-12 * dt);

      for (const remote of curRemote) {
        if (remote.guestId === curGuest.id) continue;
        activeIds.add(remote.guestId);
        const existing = lerpedMap.get(remote.guestId);
        if (!existing) {
          lerpedMap.set(remote.guestId, { ...remote });
        } else {
          existing.x += (remote.x - existing.x) * lerpAlpha;
          existing.y += (remote.y - existing.y) * lerpAlpha;
          existing.facing = remote.facing;
          existing.isMoving =
            remote.isMoving ||
            Math.hypot(remote.x - existing.x, remote.y - existing.y) > 2;
          existing.name = remote.name;
          existing.email = remote.email;
          existing.socialHandle = remote.socialHandle;
          existing.personalUrl = remote.personalUrl;
          existing.avatar = remote.avatar;
          existing.lastSeen = remote.lastSeen;
        }
      }
      for (const id of Array.from(lerpedMap.keys())) {
        if (!activeIds.has(id)) {
          lerpedMap.delete(id);
        }
      }

      // 3. Smooth camera follow & boundary clamping (or clamp free-scrolled camera)
      const { width: vw, height: vh, dpr } = viewportRef.current;
      if (freeCameraRef.current) {
        const clamped = clampCamera(
          cameraRef.current.x,
          cameraRef.current.y,
          vw,
          vh,
          worldHeight
        );
        cameraRef.current.x = clamped.x;
        cameraRef.current.y = clamped.y;
      } else {
        const targetCam = computeTargetCamera(pos.x, pos.y, vw, vh, worldHeight);
        const camLerp = 1 - Math.exp(-9 * dt);
        cameraRef.current.x += (targetCam.x - cameraRef.current.x) * camLerp;
        cameraRef.current.y += (targetCam.y - cameraRef.current.y) * camLerp;
      }

      // 4. Render world on crisp pixel canvas
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;

        renderWorld({
          ctx,
          viewportWidth: vw,
          viewportHeight: vh,
          camera: cameraRef.current,
          now,
          epochNow: Date.now(),
          lang: curLang,
          venueTheme: curTheme,
          guest: curGuest,
          booths: curBooths,
          onlinePlayers: Array.from(lerpedMap.values()),
          myPosition: pos,
          walkPhase: walkPhaseRef.current,
          emojiBursts: curBursts,
          selectedSlot: curSelectedSlot,
          hoveredSlot: hoverStateRef.current.slot,
          hoveredMe: hoverStateRef.current.me,
          hoveredStage: hoverStateRef.current.stage,
          hoveredAvatarKey: hoverStateRef.current.avatarKey,
          walkTarget: walkTargetRef.current,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const clientToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, lx: 0, ly: 0 };
    const rect = canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      x: lx + cameraRef.current.x,
      y: ly + cameraRef.current.y,
      lx,
      ly,
    };
  };

  const cancelHoverClose = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    cancelHoverClose();
    hoverCloseTimerRef.current = setTimeout(() => {
      if (!isPointerOverCardRef.current) {
        hoveredCardKeyRef.current = null;
        hoverStateRef.current.avatarKey = null;
        setHoveredCard(null);
      }
    }, 180);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.lastX;
      const dy = e.clientY - panDragRef.current.lastY;
      panDragRef.current = { lastX: e.clientX, lastY: e.clientY };
      const worldHeight = getWorldHeight(getDynamicBoothCount(propsRef.current.booths));
      const { width: vw, height: vh } = viewportRef.current;
      const next = clampCamera(
        cameraRef.current.x - dx,
        cameraRef.current.y - dy,
        vw,
        vh,
        worldHeight
      );
      cameraRef.current.x = next.x;
      cameraRef.current.y = next.y;
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);

    // 1. Check hover over booth owner avatars & remote online players for Contact Card
    const avatarTarget = hitTestAvatar(
      world.x,
      world.y,
      propsRef.current.guest,
      propsRef.current.booths,
      Array.from(lerpedPlayersRef.current.values())
    );

    if (avatarTarget) {
      cancelHoverClose();
      hoverStateRef.current.avatarKey = avatarTarget.key;
      const sx = avatarTarget.worldX - cameraRef.current.x;
      const sy = avatarTarget.worldY - cameraRef.current.y;
      if (hoveredCardKeyRef.current !== avatarTarget.key) {
        hoveredCardKeyRef.current = avatarTarget.key;
        setCopiedField(null);
        setHoveredCard({
          target: avatarTarget,
          screenX: sx,
          screenY: sy,
        });
      }
    } else if (hoveredCardKeyRef.current && !isPointerOverCardRef.current) {
      scheduleHoverClose();
    }

    // 2. Check world click hover highlights & pointer cursor
    const hit = hitTestWorld(
      world.x,
      world.y,
      localPosRef.current,
      propsRef.current.booths
    );
    if (hit.type === 'me') {
      hoverStateRef.current.slot = null;
      hoverStateRef.current.me = true;
      hoverStateRef.current.stage = false;
      if (!cursorPointer) setCursorPointer(true);
    } else if (hit.type === 'booth') {
      hoverStateRef.current.slot = hit.slotIndex;
      hoverStateRef.current.me = false;
      hoverStateRef.current.stage = false;
      if (!cursorPointer) setCursorPointer(true);
    } else if (hit.type === 'stage') {
      hoverStateRef.current.slot = null;
      hoverStateRef.current.me = false;
      hoverStateRef.current.stage = true;
      if (!cursorPointer) setCursorPointer(true);
    } else {
      hoverStateRef.current.slot = null;
      hoverStateRef.current.me = false;
      hoverStateRef.current.stage = false;
      const shouldPoint = Boolean(avatarTarget);
      if (cursorPointer !== shouldPoint) setCursorPointer(shouldPoint);
    }
  };

  const handleMouseLeave = () => {
    panDragRef.current = null;
    hoverStateRef.current.slot = null;
    hoverStateRef.current.me = false;
    hoverStateRef.current.stage = false;
    if (cursorPointer) setCursorPointer(false);
    scheduleHoverClose();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      (e.button === 1 || (e.button === 0 && spaceDownRef.current)) &&
      e.pointerType === 'mouse'
    ) {
      e.preventDefault();
      setFreeCamera(true);
      panDragRef.current = { lastX: e.clientX, lastY: e.clientY };
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panDragRef.current) {
      panDragRef.current = null;
      return;
    }

    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) {
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);
    const hit = hitTestWorld(
      world.x,
      world.y,
      localPosRef.current,
      propsRef.current.booths
    );

    if (hit.type === 'me') {
      propsRef.current.onOpenAvatar();
      return;
    }

    if (hit.type === 'booth') {
      const worldHeight = getWorldHeight(getDynamicBoothCount(propsRef.current.booths));
      const rect = getBoothRect(hit.slotIndex);
      setFreeCamera(false);
      walkTargetRef.current = {
        x: rect.centerX,
        y: Math.min(worldHeight - 40, rect.standY + 8),
        createdAt: performance.now(),
      };
      propsRef.current.onSelectSlot(hit.slotIndex, hit.booth);
      return;
    }

    if (hit.type === 'stage') {
      setFreeCamera(false);
      walkTargetRef.current = {
        x: Math.max(STAGE_RECT.x + 24, Math.min(STAGE_RECT.x + STAGE_RECT.w - 24, world.x)),
        y: STAGE_RECT.y + STAGE_RECT.h + 12,
        createdAt: performance.now(),
      };
      propsRef.current.onOpenStageInfo?.();
      return;
    }

    // Ground tap/click: smoothly walk toward target
    setFreeCamera(false);
    walkTargetRef.current = {
      x: hit.x,
      y: hit.y,
      createdAt: performance.now(),
    };
  };

  const handleCopy = async (field: 'email' | 'social' | 'website', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1500);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

  // Clamp hover card inside container viewport
  const cardWidth = 276;
  const cardApproxHeight = 176;
  const vw = viewportRef.current.width;
  const vh = viewportRef.current.height;
  const cardLeft = hoveredCard
    ? Math.max(12, Math.min(vw - cardWidth - 12, hoveredCard.screenX - cardWidth / 2))
    : 0;
  const preferAbove = hoveredCard ? hoveredCard.screenY - 62 - cardApproxHeight > 12 : true;
  const cardTop = hoveredCard
    ? preferAbove
      ? Math.max(12, hoveredCard.screenY - 58 - cardApproxHeight)
      : Math.min(vh - cardApproxHeight - 12, hoveredCard.screenY + 26)
    : 0;

  const socialUrl = hoveredCard?.target.socialHandle
    ? toExternalSocialUrl(hoveredCard.target.socialHandle)
    : null;
  const safeWebsite = hoveredCard?.target.website
    ? toExternalSocialUrl(hoveredCard.target.website)
    : null;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: vt.floorBg }}
    >
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className={`block h-full w-full touch-none ${
          cursorPointer ? 'cursor-pointer' : 'cursor-crosshair'
        }`}
      />

      {isFreeCamera && (
        <button
          type="button"
          onClick={() => setFreeCamera(false)}
          className={`absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-xs font-bold shadow-lg backdrop-blur-md transition active:scale-95 ${
            vt.isLight
              ? 'border-amber-700/40 bg-amber-50/95 text-amber-900 hover:bg-amber-100'
              : 'border-emerald-400/50 bg-slate-950/90 text-emerald-300 hover:bg-slate-900'
          }`}
        >
          <span aria-hidden="true">🎯</span>
          <span>{lang === 'zh' ? '回到我的小人' : 'Back to Avatar'}</span>
        </button>
      )}

      {hoveredCard && (
        <div
          onMouseEnter={() => {
            isPointerOverCardRef.current = true;
            cancelHoverClose();
          }}
          onMouseLeave={() => {
            isPointerOverCardRef.current = false;
            scheduleHoverClose();
          }}
          style={{
            left: `${Math.round(cardLeft)}px`,
            top: `${Math.round(cardTop)}px`,
            width: `${cardWidth}px`,
          }}
          className={`absolute z-30 rounded-xl border p-3 shadow-2xl backdrop-blur-md transition-opacity duration-150 ${
            vt.isLight
              ? 'border-amber-900/20 bg-[#fffdf9]/95 text-stone-900'
              : 'border-emerald-500/35 bg-slate-950/95 text-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <MiniPixelAvatarBadge avatar={hoveredCard.target.avatar} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-xs font-bold">
                {hoveredCard.target.name}
              </div>
              {hoveredCard.target.boothBadge && (
                <div
                  className={`mt-0.5 truncate font-mono text-[11px] font-medium ${
                    vt.isLight ? 'text-amber-700' : 'text-emerald-400'
                  }`}
                >
                  {hoveredCard.target.boothBadge}
                </div>
              )}
            </div>
          </div>

          <div
            className={`mt-2.5 space-y-1.5 border-t pt-2 font-mono text-[11px] ${
              vt.isLight ? 'border-stone-200' : 'border-slate-800'
            }`}
          >
            {hoveredCard.target.email && (
              <div className="flex items-center justify-between gap-2">
                <a
                  href={`mailto:${hoveredCard.target.email}`}
                  className={`min-w-0 truncate underline-offset-2 hover:underline ${
                    vt.isLight ? 'text-sky-700' : 'text-sky-300'
                  }`}
                >
                  {hoveredCard.target.email}
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy('email', hoveredCard.target.email!)}
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    vt.isLight
                      ? 'bg-stone-200/80 text-stone-800 hover:bg-stone-300'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {copiedField === 'email'
                    ? lang === 'zh'
                      ? '已复制'
                      : 'Copied!'
                    : lang === 'zh'
                      ? '复制'
                      : 'Copy'}
                </button>
              </div>
            )}

            {hoveredCard.target.socialHandle && (
              <div className="flex items-center justify-between gap-2">
                {socialUrl ? (
                  <a
                    href={socialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`min-w-0 truncate underline-offset-2 hover:underline ${
                      vt.isLight ? 'text-emerald-700' : 'text-emerald-300'
                    }`}
                  >
                    {hoveredCard.target.socialHandle}
                  </a>
                ) : (
                  <span
                    className={`min-w-0 truncate ${
                      vt.isLight ? 'text-stone-700' : 'text-slate-200'
                    }`}
                  >
                    {hoveredCard.target.socialHandle}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy('social', hoveredCard.target.socialHandle!)}
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    vt.isLight
                      ? 'bg-stone-200/80 text-stone-800 hover:bg-stone-300'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {copiedField === 'social'
                    ? lang === 'zh'
                      ? '已复制'
                      : 'Copied!'
                    : lang === 'zh'
                      ? '复制'
                      : 'Copy'}
                </button>
              </div>
            )}

            {safeWebsite && (
              <div className="flex items-center justify-between gap-2">
                <a
                  href={safeWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-0.5 transition ${
                    vt.isLight
                      ? 'border-amber-700/25 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-emerald-500/35 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/60'
                  }`}
                >
                  <Globe className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {hoveredCard.target.website}
                  </span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy('website', safeWebsite)}
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    vt.isLight
                      ? 'bg-stone-200/80 text-stone-800 hover:bg-stone-300'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {copiedField === 'website'
                    ? lang === 'zh'
                      ? '已复制'
                      : 'Copied!'
                    : lang === 'zh'
                      ? '复制'
                      : 'Copy'}
                </button>
              </div>
            )}

            {!hoveredCard.target.email &&
              !hoveredCard.target.socialHandle &&
              !safeWebsite && (
                <div className={vt.isLight ? 'text-stone-500' : 'text-slate-400'}>
                  {lang === 'zh' ? '暂未绑定联系方式' : 'No contact shared yet'}
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  );
}

export default VenueCanvas;
