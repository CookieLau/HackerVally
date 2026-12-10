'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  TOTAL_BOOTHS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  getBoothRect,
} from '@/lib/constants';
import {
  hitTestWorld,
  isPositionBlocked,
  renderWorld,
} from '@/lib/pixelRenderer';
import type {
  Booth,
  EmojiBurst,
  GuestProfile,
  Language,
  OnlinePlayer,
} from '@/types';

export interface VenueCanvasProps {
  lang: Language;
  guest: GuestProfile;
  booths: Booth[];
  onlinePlayers: OnlinePlayer[];
  myPosition: { x: number; y: number; facing: 'left' | 'right'; isMoving: boolean };
  emojiBursts: EmojiBurst[];
  selectedSlot: number | null;
  onMove: (x: number, y: number, facing: 'left' | 'right', isMoving: boolean) => void;
  onSelectSlot: (slotIndex: number, booth: Booth | null) => void;
  onOpenAvatar: () => void;
  focusSlot?: number | null;
}

const MOVE_SPEED = 225; // world px / second
const SYNC_INTERVAL_MS = 75;

function isTypingElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable;
}

function computeTargetCamera(
  targetX: number,
  targetY: number,
  viewportW: number,
  viewportH: number
): { x: number; y: number } {
  const camX =
    viewportW >= WORLD_WIDTH
      ? -(viewportW - WORLD_WIDTH) / 2
      : Math.max(0, Math.min(WORLD_WIDTH - viewportW, targetX - viewportW / 2));

  const camY =
    viewportH >= WORLD_HEIGHT
      ? -(viewportH - WORLD_HEIGHT) / 2
      : Math.max(0, Math.min(WORLD_HEIGHT - viewportH, targetY - viewportH / 2));

  return { x: camX, y: camY };
}

export function VenueCanvas({
  lang,
  guest,
  booths,
  onlinePlayers,
  myPosition,
  emojiBursts,
  selectedSlot,
  onMove,
  onSelectSlot,
  onOpenAvatar,
  focusSlot = null,
}: VenueCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cursorPointer, setCursorPointer] = useState(false);

  // Latest props ref so the 60fps RAF loop never restarts on prop updates
  const propsRef = useRef({
    lang,
    guest,
    booths,
    onlinePlayers,
    selectedSlot,
    emojiBursts,
    onMove,
    onSelectSlot,
    onOpenAvatar,
  });
  propsRef.current = {
    lang,
    guest,
    booths,
    onlinePlayers,
    selectedSlot,
    emojiBursts,
    onMove,
    onSelectSlot,
    onOpenAvatar,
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

  // Adopt external position resets (e.g., teleport/initial hydration)
  useEffect(() => {
    const dx = Math.abs(myPosition.x - lastPropPosRef.current.x);
    const dy = Math.abs(myPosition.y - lastPropPosRef.current.y);
    lastPropPosRef.current = { x: myPosition.x, y: myPosition.y };
    if (
      (dx > 48 || dy > 48) &&
      Math.hypot(myPosition.x - localPosRef.current.x, myPosition.y - localPosRef.current.y) > 48
    ) {
      localPosRef.current = {
        x: myPosition.x,
        y: myPosition.y,
        facing: myPosition.facing,
        isMoving: myPosition.isMoving,
      };
    }
  }, [myPosition.x, myPosition.y, myPosition.facing, myPosition.isMoving]);

  // Camera, viewport, input, and remote player interpolation refs
  const viewportRef = useRef({ width: 1280, height: 800, dpr: 1 });
  const cameraRef = useRef<{ x: number; y: number; initialized: boolean }>({
    x: 0,
    y: 0,
    initialized: false,
  });
  const keysDownRef = useRef<Set<string>>(new Set());
  const walkTargetRef = useRef<{ x: number; y: number; createdAt: number } | null>(null);
  const walkPhaseRef = useRef(0);
  const hoverStateRef = useRef<{ slot: number | null; me: boolean }>({
    slot: null,
    me: false,
  });
  const lerpedPlayersRef = useRef<Map<string, OnlinePlayer>>(new Map());
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  // Walk toward focusSlot when triggered from Directory / My Booth
  useEffect(() => {
    if (focusSlot === null || focusSlot === undefined) return;
    if (focusSlot < 0 || focusSlot >= TOTAL_BOOTHS) return;
    const rect = getBoothRect(focusSlot);
    walkTargetRef.current = {
      x: rect.centerX,
      y: Math.min(WORLD_HEIGHT - 28, rect.standY + 8),
      createdAt: performance.now(),
    };
  }, [focusSlot]);

  // Keyboard listeners (WASD + Arrow keys)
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
      const dir = normalizeKey(e);
      if (!dir) return;
      if (e.code.startsWith('Arrow')) {
        e.preventDefault();
      }
      keysDownRef.current.add(dir);
      walkTargetRef.current = null;
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const dir = normalizeKey(e);
      if (!dir) return;
      keysDownRef.current.delete(dir);
    };

    const handleBlur = () => {
      keysDownRef.current.clear();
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
        const initCam = computeTargetCamera(
          localPosRef.current.x,
          localPosRef.current.y,
          width,
          height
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
        guest: curGuest,
        booths: curBooths,
        onlinePlayers: curRemote,
        selectedSlot: curSelectedSlot,
        emojiBursts: curBursts,
        onMove: emitMove,
      } = propsRef.current;

      // 1. Update local player movement (keyboard or click-to-walk target)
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
          pos.y = Math.max(28, Math.min(WORLD_HEIGHT - 24, walkTargetRef.current.y));
          walkTargetRef.current = null;
        } else {
          vx = dx / dist;
          vy = dy / dist;
        }
      }

      const moving = vx !== 0 || vy !== 0;
      if (moving) {
        const wasBlocked = isPositionBlocked(pos.x, pos.y);
        const stepX = vx * MOVE_SPEED * dt;
        const stepY = vy * MOVE_SPEED * dt;
        const prevX = pos.x;
        const prevY = pos.y;

        const nextX = Math.max(22, Math.min(WORLD_WIDTH - 22, pos.x + stepX));
        if (wasBlocked || !isPositionBlocked(nextX, pos.y)) {
          pos.x = nextX;
        }

        const nextY = Math.max(28, Math.min(WORLD_HEIGHT - 24, pos.y + stepY));
        if (wasBlocked || !isPositionBlocked(pos.x, nextY)) {
          pos.y = nextY;
        }

        if (vx < -0.05) pos.facing = 'left';
        else if (vx > 0.05) pos.facing = 'right';

        const movedDist = Math.hypot(pos.x - prevX, pos.y - prevY);
        if (movedDist < 0.1 && walkTargetRef.current) {
          // Blocked by booth/stage wall: stop walking smoothly instead of spinning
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
          existing.avatar = remote.avatar;
          existing.lastSeen = remote.lastSeen;
        }
      }
      for (const id of Array.from(lerpedMap.keys())) {
        if (!activeIds.has(id)) {
          lerpedMap.delete(id);
        }
      }

      // 3. Smooth camera follow & boundary clamping
      const { width: vw, height: vh, dpr } = viewportRef.current;
      const targetCam = computeTargetCamera(pos.x, pos.y, vw, vh);
      const camLerp = 1 - Math.exp(-9 * dt);
      cameraRef.current.x += (targetCam.x - cameraRef.current.x) * camLerp;
      cameraRef.current.y += (targetCam.y - cameraRef.current.y) * camLerp;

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
          guest: curGuest,
          booths: curBooths,
          onlinePlayers: Array.from(lerpedMap.values()),
          myPosition: pos,
          walkPhase: walkPhaseRef.current,
          emojiBursts: curBursts,
          selectedSlot: curSelectedSlot,
          hoveredSlot: hoverStateRef.current.slot,
          hoveredMe: hoverStateRef.current.me,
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
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left + cameraRef.current.x,
      y: clientY - rect.top + cameraRef.current.y,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse') return;
    const world = clientToWorld(e.clientX, e.clientY);
    const hit = hitTestWorld(
      world.x,
      world.y,
      localPosRef.current,
      propsRef.current.booths
    );
    if (hit.type === 'me') {
      hoverStateRef.current = { slot: null, me: true };
      if (!cursorPointer) setCursorPointer(true);
    } else if (hit.type === 'booth') {
      hoverStateRef.current = { slot: hit.slotIndex, me: false };
      if (!cursorPointer) setCursorPointer(true);
    } else {
      hoverStateRef.current = { slot: null, me: false };
      if (cursorPointer) setCursorPointer(false);
    }
  };

  const handlePointerLeave = () => {
    hoverStateRef.current = { slot: null, me: false };
    if (cursorPointer) setCursorPointer(false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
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
      const rect = getBoothRect(hit.slotIndex);
      walkTargetRef.current = {
        x: rect.centerX,
        y: Math.min(WORLD_HEIGHT - 28, rect.standY + 8),
        createdAt: performance.now(),
      };
      propsRef.current.onSelectSlot(hit.slotIndex, hit.booth);
      return;
    }

    // Ground tap/click: smoothly walk toward target
    walkTargetRef.current = {
      x: hit.x,
      y: hit.y,
      createdAt: performance.now(),
    };
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#090d12] select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerUp={handlePointerUp}
        className={`block h-full w-full touch-none ${
          cursorPointer ? 'cursor-pointer' : 'cursor-crosshair'
        }`}
      />
    </div>
  );
}

export default VenueCanvas;
