import { NextResponse } from 'next/server';
import { EVENTS_CATALOG } from '@/lib/constants';

interface OtpEntry {
  code: string;
  expiresAt: number;
}

declare global {
  var __hvLumaOtpMap: Map<string, OtpEntry> | undefined;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getOtpStore(): Map<string, OtpEntry> {
  if (!globalThis.__hvLumaOtpMap) {
    globalThis.__hvLumaOtpMap = new Map<string, OtpEntry>();
  }
  return globalThis.__hvLumaOtpMap;
}

function getAuthorizedEventIds(normalizedEmail: string): string[] {
  return EVENTS_CATALOG.filter((evt) =>
    evt.eligibleEmails.some((e) => e.trim().toLowerCase() === normalizedEmail),
  ).map((evt) => evt.id);
}

interface LumaOtpRequest {
  action?: unknown;
  email?: unknown;
  code?: unknown;
}

export async function POST(req: Request) {
  let payload: LumaOtpRequest = {};
  try {
    payload = (await req.json()) as LumaOtpRequest;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid request body' },
      { status: 400 },
    );
  }

  const action = payload.action;
  const rawEmail = typeof payload.email === 'string' ? payload.email : '';
  const normalizedEmail = rawEmail.trim().toLowerCase();

  if (!EMAIL_RE.test(normalizedEmail)) {
    return NextResponse.json(
      { ok: false, error: 'Please enter a valid email address' },
      { status: 400 },
    );
  }

  const store = getOtpStore();

  if (action === 'send') {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    store.set(normalizedEmail, {
      code,
      expiresAt: Date.now() + OTP_TTL_MS,
    });

    const authorizedEventIds = getAuthorizedEventIds(normalizedEmail);
    return NextResponse.json(
      {
        ok: true,
        demoCode: code,
        expiresInSeconds: 600,
        authorizedEventIds,
      },
      { status: 200 },
    );
  }

  if (action === 'verify') {
    const submittedCode =
      typeof payload.code === 'string' ? payload.code.trim() : '';
    const entry = store.get(normalizedEmail);

    if (!entry) {
      return NextResponse.json(
        { ok: false, error: 'Invalid or expired verification code' },
        { status: 400 },
      );
    }

    if (entry.expiresAt <= Date.now()) {
      store.delete(normalizedEmail);
      return NextResponse.json(
        { ok: false, error: 'Invalid or expired verification code' },
        { status: 400 },
      );
    }

    if (entry.code !== submittedCode) {
      return NextResponse.json(
        { ok: false, error: 'Invalid or expired verification code' },
        { status: 400 },
      );
    }

    store.delete(normalizedEmail);
    const authorizedEventIds = getAuthorizedEventIds(normalizedEmail);
    return NextResponse.json(
      {
        ok: true,
        email: normalizedEmail,
        authorizedEventIds,
      },
      { status: 200 },
    );
  }

  return NextResponse.json(
    { ok: false, error: 'Unsupported action' },
    { status: 400 },
  );
}
