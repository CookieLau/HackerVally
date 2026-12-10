import { NextResponse } from 'next/server';
import { BOOTH_THEMES } from '@/lib/constants';
import type { BoothThemeId, Language } from '@/types';

interface PimpBoothRequest {
  projectName?: unknown;
  tagline?: unknown;
  language?: unknown;
}

interface PimpBoothResponse {
  tagline: string;
  theme: BoothThemeId;
  tags: string[];
}

const VALID_THEMES: BoothThemeId[] = [
  'hacker-green',
  'fintech-purple',
  'cyber-orange',
  'neon-pink',
];

function isValidTheme(value: unknown): value is BoothThemeId {
  return typeof value === 'string' && VALID_THEMES.includes(value as BoothThemeId);
}

function cleanTags(raw: unknown, fallbackTags: string[]): string[] {
  if (!Array.isArray(raw)) return fallbackTags;
  const cleaned = raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.replace(/^#+/, '').trim())
    .filter((item) => item.length > 0 && item.length <= 22)
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned : fallbackTags;
}

function inferThemeAndTags(text: string, lang: Language): { theme: BoothThemeId; tags: string[] } {
  const lower = text.toLowerCase();

  if (/(pay|stripe|fintech|wallet|split|bank|invoice|credit|defi|treasury|金融|支付|钱包|分账)/.test(lower)) {
    return {
      theme: 'fintech-purple',
      tags: lang === 'zh' ? ['金融科技', 'Stripe', '实时结算'] : ['Fintech', 'Stripe', 'Payments'],
    };
  }

  if (/(ai|agent|llm|codex|copilot|bot|model|voice|rag|workflow|mcp|智能体|模型|工作流)/.test(lower)) {
    return {
      theme: 'cyber-orange',
      tags: lang === 'zh' ? ['AI Agent', 'Codex', '自动化'] : ['AI Agents', 'Codex', 'Automation'],
    };
  }

  if (/(pixel|game|avatar|social|design|music|art|creator|video|community|像素|游戏|社交|创意)/.test(lower)) {
    return {
      theme: 'neon-pink',
      tags: lang === 'zh' ? ['像素互动', '社交体验', 'Next.js'] : ['Interactive', 'Creator', 'Next.js'],
    };
  }

  return {
    theme: 'hacker-green',
    tags: lang === 'zh' ? ['Supabase', '实时协作', '开发者工具'] : ['Supabase', 'Realtime', 'DevTools'],
  };
}

function deterministicPolish(projectName: string, tagline: string, lang: Language): PimpBoothResponse {
  const safeName = projectName.trim() || (lang === 'zh' ? '极客项目' : 'Builder Project');
  const rawTagline = tagline.trim();
  const combined = `${safeName} ${rawTagline}`;
  const { theme, tags } = inferThemeAndTags(combined, lang);

  let polishedTagline: string;
  if (rawTagline.length >= 12) {
    const trimmed = rawTagline.replace(/[.。!！]+$/, '');
    if (lang === 'zh') {
      polishedTagline = trimmed.includes('Supabase') || trimmed.length > 42
        ? `${trimmed}，为黑客松极速上线打造。`
        : `${trimmed} · 一站式实时演示与极客共创体验。`;
    } else {
      polishedTagline = trimmed.length > 68
        ? `${trimmed.slice(0, 108).trim()} — built live for Builder Day.`
        : `${trimmed} — engineered for instant live demos at Builder Day.`;
    }
  } else if (lang === 'zh') {
    const themeLabel = BOOTH_THEMES[theme].labelZh;
    polishedTagline = `${safeName}：基于实时云端架构的${themeLabel}黑客松原型，开箱即试。`;
  } else {
    polishedTagline = `${safeName}: ship-ready hackathon prototype with instant live sync & zero-friction demos.`;
  }

  return {
    tagline: polishedTagline.slice(0, 140),
    theme,
    tags,
  };
}

async function callGeminiPimp(
  apiKey: string,
  projectName: string,
  tagline: string,
  lang: Language,
): Promise<Partial<PimpBoothResponse> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const prompt = [
      'You are polishing a hackathon expo booth card for Supabase Builder Day Singapore.',
      `Output language: ${lang === 'zh' ? 'Simplified Chinese (with crisp tech terms)' : 'English'}.`,
      `Project Name: ${projectName || 'Untitled Hackathon Project'}`,
      `Draft Tagline: ${tagline || '(none provided)'}`,
      'Return strict JSON with keys:',
      '- "tagline": one punchy demo-day tagline under 120 characters',
      '- "theme": one of "hacker-green", "fintech-purple", "cyber-orange", "neon-pink"',
      '- "tags": array of exactly 3 short tags (1-2 words each)',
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
            temperature: 0.7,
            maxOutputTokens: 256,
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
    const parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
    return {
      tagline: typeof parsed.tagline === 'string' ? parsed.tagline.trim() : undefined,
      theme: isValidTheme(parsed.theme) ? parsed.theme : undefined,
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.filter((t): t is string => typeof t === 'string')
        : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function POST(req: Request) {
  let payload: PimpBoothRequest = {};
  try {
    payload = (await req.json()) as PimpBoothRequest;
  } catch {
    payload = {};
  }

  const projectName = typeof payload.projectName === 'string' ? payload.projectName.slice(0, 80) : '';
  const tagline = typeof payload.tagline === 'string' ? payload.tagline.slice(0, 160) : '';
  const lang: Language = payload.language === 'zh' ? 'zh' : 'en';

  const fallback = deterministicPolish(projectName, tagline, lang);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(fallback, { status: 200 });
  }

  const aiResult = await callGeminiPimp(apiKey, projectName, tagline, lang);
  if (!aiResult) {
    return NextResponse.json(fallback, { status: 200 });
  }

  const finalResult: PimpBoothResponse = {
    tagline:
      aiResult.tagline && aiResult.tagline.length >= 6
        ? aiResult.tagline.slice(0, 140)
        : fallback.tagline,
    theme: isValidTheme(aiResult.theme) ? aiResult.theme : fallback.theme,
    tags: cleanTags(aiResult.tags, fallback.tags),
  };

  return NextResponse.json(finalResult, { status: 200 });
}
