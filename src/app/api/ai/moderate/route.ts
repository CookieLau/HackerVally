import { NextResponse } from 'next/server';

export type ModerationReason = 'empty' | 'too_long' | 'spam' | 'offensive';

export interface ModerateResponse {
  allowed: boolean;
  reason?: ModerationReason;
}

const SPAM_PATTERNS: RegExp[] = [
  /\b(airdrop|free\s*crypto|claim\s*token|presale|rugpull|pump\s*and\s*dump|guaranteed\s*profit|double\s*your\s*(btc|eth|sol|usdt|money))\b/i,
  /\b(whatsapp\s*me|telegram|t\.me\/|wa\.me\/)\b/i,
  /\b(casino|online\s*betting|slot\s*machine|sportsbook|buy\s*followers|cheap\s*followers|seo\s*service)\b/i,
  /(加微信|免费领币|空投福利|刷粉|菠菜平台|博彩|兼职日结)/,
];

const OFFENSIVE_PATTERNS: RegExp[] = [
  /\b(fuck\s*you|motherfucker|bitch|cunt|nigger|faggot|retard|kys|kill\s*yourself|dickhead|asshole)\b/i,
  /(操你妈|草泥马|傻逼|智障|去死吧|nmsl)/i,
];

function runLocalModeration(rawBody: unknown): ModerateResponse {
  if (typeof rawBody !== 'string') {
    return { allowed: false, reason: 'empty' };
  }

  const trimmed = rawBody.trim();
  if (trimmed.length === 0) {
    return { allowed: false, reason: 'empty' };
  }

  if (trimmed.length > 300) {
    return { allowed: false, reason: 'too_long' };
  }

  for (const pattern of OFFENSIVE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { allowed: false, reason: 'offensive' };
    }
  }

  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { allowed: false, reason: 'spam' };
    }
  }

  // Catch repeated-character flooding (e.g., "aaaaaaaaaa" or "!!!!!!!!!!") while allowing short emoji bursts
  if (/([a-zA-Z0-9!?.,_\-*$#@])\1{9,}/.test(trimmed)) {
    return { allowed: false, reason: 'spam' };
  }

  // Catch multi-link drop spam
  const urlMatches = trimmed.match(/https?:\/\/\S+/gi);
  if (urlMatches && urlMatches.length >= 3) {
    return { allowed: false, reason: 'spam' };
  }

  return { allowed: true };
}

async function runGeminiSafetyCheck(apiKey: string, body: string): Promise<ModerateResponse | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  try {
    const prompt = [
      'Moderate a public comment left on a hackathon demo booth.',
      'Reject only clear spam/scams/crypto phishing ("spam") or hate speech/harassment/profanity ("offensive").',
      'Allow genuine technical feedback, questions, praise, emojis, and bilingual EN/ZH comments.',
      `Comment: ${JSON.stringify(body)}`,
      'Return strict JSON: {"allowed": boolean, "reason": "spam" | "offensive" | null}',
    ].join('\n');

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0,
            maxOutputTokens: 96,
          },
        }),
      },
    );

    if (!response.ok) return null;

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const cleanedJson = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const parsed = JSON.parse(cleanedJson) as { allowed?: unknown; reason?: unknown };

    if (typeof parsed.allowed !== 'boolean') return null;
    if (parsed.allowed) return { allowed: true };

    const reason: ModerationReason =
      parsed.reason === 'spam' || parsed.reason === 'offensive' ? parsed.reason : 'offensive';
    return { allowed: false, reason };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function POST(req: Request) {
  let payload: { body?: unknown } = {};
  try {
    payload = (await req.json()) as { body?: unknown };
  } catch {
    return NextResponse.json({ allowed: false, reason: 'empty' } satisfies ModerateResponse, {
      status: 200,
    });
  }

  const localResult = runLocalModeration(payload.body);
  if (!localResult.allowed) {
    return NextResponse.json(localResult, { status: 200 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || typeof payload.body !== 'string') {
    return NextResponse.json(localResult, { status: 200 });
  }

  const aiResult = await runGeminiSafetyCheck(apiKey, payload.body.trim());
  return NextResponse.json(aiResult ?? localResult, { status: 200 });
}
