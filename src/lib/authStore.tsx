'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { EVENTS_CATALOG, getEventBySlug } from '@/lib/constants';
import type { AuthSession, EventAccessMode, HackathonEvent } from '@/types';

const AUTH_SESSION_STORAGE_KEY = 'hv_auth_session';
const EVENT_MODES_STORAGE_KEY = 'hv_event_modes';

export interface AuthContextValue {
  session: AuthSession | null;
  isLumaVerified: boolean;
  isGuest: boolean;
  events: HackathonEvent[];
  setEventAccessMode: (slug: string, mode: EventAccessMode) => void;
  requestOtp: (email: string) => Promise<{
    ok: boolean;
    demoCode?: string;
    authorizedEvents?: HackathonEvent[];
    error?: string;
  }>;
  verifyOtp: (
    email: string,
    code: string
  ) => Promise<{ ok: boolean; email?: string; error?: string }>;
  continueAsGuest: () => void;
  signOut: () => void;
  isAuthorizedForEvent: (slug: string) => boolean;
  canEnterEvent: (slug: string) => boolean;
  canClaimBoothInEvent: (slug: string) => boolean;
  getAuthorizedEvents: () => HackathonEvent[];
}

function readStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (parsed.mode === 'luma' && typeof parsed.email === 'string' && parsed.email.trim()) {
      return {
        mode: 'luma',
        email: parsed.email.trim().toLowerCase(),
        verifiedAt: typeof parsed.verifiedAt === 'string' ? parsed.verifiedAt : undefined,
      };
    }
    if (parsed.mode === 'guest') {
      return { mode: 'guest' };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors.
  }
}

function readStoredEventModes(): Record<string, EventAccessMode> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(EVENT_MODES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, EventAccessMode> = {};
    for (const [slug, mode] of Object.entries(parsed)) {
      if (mode === 'public' || mode === 'participants_only') {
        clean[slug] = mode;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeStoredEventModes(modes: Record<string, EventAccessMode>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EVENT_MODES_STORAGE_KEY, JSON.stringify(modes));
  } catch {
    // Ignore storage errors.
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [eventModeOverrides, setEventModeOverrides] = useState<
    Record<string, EventAccessMode>
  >({});

  useEffect(() => {
    setSession(readStoredSession());
    setEventModeOverrides(readStoredEventModes());
  }, []);

  const events = useMemo<HackathonEvent[]>(() => {
    return EVENTS_CATALOG.map((evt) => {
      const override = eventModeOverrides[evt.slug] ?? eventModeOverrides[evt.id];
      return override ? { ...evt, accessMode: override } : evt;
    });
  }, [eventModeOverrides]);

  const findEvent = useCallback(
    (slug: string): HackathonEvent => {
      return (
        events.find((e) => e.slug === slug || e.id === slug) ??
        getEventBySlug(slug)
      );
    },
    [events]
  );

  const setEventAccessMode = useCallback(
    (slug: string, mode: EventAccessMode) => {
      setEventModeOverrides((prev) => {
        const next = { ...prev, [slug]: mode };
        writeStoredEventModes(next);
        return next;
      });
    },
    []
  );

  const requestOtp = useCallback(
    async (
      email: string
    ): Promise<{
      ok: boolean;
      demoCode?: string;
      authorizedEvents?: HackathonEvent[];
      error?: string;
    }> => {
      const normalized = (email ?? '').trim().toLowerCase();
      if (!normalized) {
        return { ok: false, error: 'Please enter an email address' };
      }
      try {
        const res = await fetch('/api/auth/luma-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'send', email: normalized }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          demoCode?: string;
          authorizedEventIds?: string[];
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Failed to send verification code',
          };
        }
        const ids = new Set(data.authorizedEventIds ?? []);
        const authorizedEvents = events.filter(
          (e) => ids.has(e.id) || ids.has(e.slug)
        );
        return {
          ok: true,
          demoCode: data.demoCode,
          authorizedEvents,
        };
      } catch {
        return { ok: false, error: 'Network error while requesting code' };
      }
    },
    [events]
  );

  const verifyOtp = useCallback(
    async (
      email: string,
      code: string
    ): Promise<{ ok: boolean; email?: string; error?: string }> => {
      const normalized = (email ?? '').trim().toLowerCase();
      const trimmedCode = (code ?? '').trim();
      if (!normalized || !trimmedCode) {
        return { ok: false, error: 'Email and 6-digit code are required' };
      }
      try {
        const res = await fetch('/api/auth/luma-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'verify',
            email: normalized,
            code: trimmedCode,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          email?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error || 'Invalid or expired verification code',
          };
        }
        const verifiedEmail = (data.email ?? normalized).trim().toLowerCase();
        const nextSession: AuthSession = {
          mode: 'luma',
          email: verifiedEmail,
          verifiedAt: new Date().toISOString(),
        };
        setSession(nextSession);
        writeStoredSession(nextSession);
        return { ok: true, email: verifiedEmail };
      } catch {
        return { ok: false, error: 'Network error while verifying code' };
      }
    },
    []
  );

  const continueAsGuest = useCallback(() => {
    const nextSession: AuthSession = { mode: 'guest' };
    setSession(nextSession);
    writeStoredSession(nextSession);
  }, []);

  const signOut = useCallback(() => {
    setSession(null);
    writeStoredSession(null);
  }, []);

  const isLumaVerified = Boolean(session?.mode === 'luma' && session.email);
  const isGuest = session?.mode === 'guest';

  const isAuthorizedForEvent = useCallback(
    (slug: string): boolean => {
      if (session?.mode !== 'luma' || !session.email) return false;
      const emailLower = session.email.trim().toLowerCase();
      const evt = findEvent(slug);
      return evt.eligibleEmails.some((e) => e.toLowerCase() === emailLower);
    },
    [findEvent, session]
  );

  const canEnterEvent = useCallback(
    (slug: string): boolean => {
      const evt = findEvent(slug);
      return evt.accessMode === 'public' || isAuthorizedForEvent(slug);
    },
    [findEvent, isAuthorizedForEvent]
  );

  const canClaimBoothInEvent = useCallback(
    (slug: string): boolean => isAuthorizedForEvent(slug),
    [isAuthorizedForEvent]
  );

  const getAuthorizedEvents = useCallback((): HackathonEvent[] => {
    return events.filter((e) => isAuthorizedForEvent(e.slug));
  }, [events, isAuthorizedForEvent]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isLumaVerified,
      isGuest,
      events,
      setEventAccessMode,
      requestOtp,
      verifyOtp,
      continueAsGuest,
      signOut,
      isAuthorizedForEvent,
      canEnterEvent,
      canClaimBoothInEvent,
      getAuthorizedEvents,
    }),
    [
      session,
      isLumaVerified,
      isGuest,
      events,
      setEventAccessMode,
      requestOtp,
      verifyOtp,
      continueAsGuest,
      signOut,
      isAuthorizedForEvent,
      canEnterEvent,
      canClaimBoothInEvent,
      getAuthorizedEvents,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
