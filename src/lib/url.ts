export interface SanitizedUrlResult {
  valid: boolean;
  url: string;
  error?: string;
}

const UNSAFE_PROTOCOL_RE = /^(javascript|data|vbscript|file|blob|about|mailto|tel):/i;
const EXPLICIT_SCHEME_RE = /^([a-zA-Z][a-zA-Z\d+.-]*):\/\//;
const HTTP_SCHEME_RE = /^https?:\/\//i;

export function sanitizeDemoUrl(raw: string): SanitizedUrlResult {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { valid: false, url: '', error: 'Demo URL is required' };
  }

  // Strip control/whitespace characters before protocol check to defeat obfuscation like "java\nscript:".
  const compact = trimmed.replace(/[\u0000-\u0020]+/g, '');
  if (UNSAFE_PROTOCOL_RE.test(compact)) {
    return {
      valid: false,
      url: '',
      error: 'Unsafe URL protocol is not allowed',
    };
  }

  const explicitScheme = trimmed.match(EXPLICIT_SCHEME_RE);
  if (explicitScheme && !HTTP_SCHEME_RE.test(trimmed)) {
    return {
      valid: false,
      url: '',
      error: 'Only http:// and https:// URLs are supported',
    };
  }

  const candidate = HTTP_SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        url: '',
        error: 'Only http:// and https:// URLs are supported',
      };
    }

    const host = parsed.hostname;
    if (!host || (host !== 'localhost' && !host.includes('.'))) {
      return {
        valid: false,
        url: '',
        error: 'Please enter a valid domain (e.g. https://yourapp.com)',
      };
    }

    return {
      valid: true,
      url: parsed.toString(),
    };
  } catch {
    return {
      valid: false,
      url: '',
      error: 'Please enter a valid URL',
    };
  }
}
