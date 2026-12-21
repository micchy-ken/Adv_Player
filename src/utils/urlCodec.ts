/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

export const DEFAULT_APP_URL = 'https://towaz-pfs.github.io/Adv_Player/';
export const DEFAULT_NOTE_USERNAME = 'towaz_pfs';

/**
 * Encode a UTF-8 string (including Japanese/multibyte characters) into URL-safe Base64
 * ('+' -> '-', '/' -> '_', trailing '=' padding omitted).
 */
export function encodeUrlSafeBase64(input: string): string {
  if (!input) return '';
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Decode a URL-safe Base64 (or standard Base64) string back into a UTF-8 string.
 */
export function decodeUrlSafeBase64(encoded: string): string {
  const trimmed = encoded.trim();
  if (!trimmed) return '';
  let base64 = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (base64.length % 4)) % 4;
  if (padLength > 0) {
    base64 += '='.repeat(padLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * Extract note.com article ID from a draft editor URL:
 * - https://editor.note.com/notes/{id}/edit/
 * - https://editor.note.com/notes/{id}
 */
export function extractNoteDraftId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(
    /^https?:\/\/editor\.note\.com\/notes\/(n?[a-zA-Z0-9]+)(?:\/edit\/?|\/)?(?:[?#].*)?$/i
  );
  return match ? match[1] : null;
}

/**
 * Extract note.com article ID from:
 * - https://note.com/{user}/n/{id}
 * - https://note.com/notes/{id}
 * - https://note.com/n/{id}
 * - https://note.com/api/v3/notes/{id}
 * - https://editor.note.com/notes/{id}/edit/
 */
export function extractNoteId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(
    /^https?:\/\/(?:www\.)?note\.com\/(?:(?:[^/?#]+\/)?n\/|notes\/|api\/v3\/notes\/)(n?[a-zA-Z0-9]+)/i
  );
  if (match) return match[1];
  return extractNoteDraftId(trimmed);
}

export interface NormalizedArticleUrlResult {
  url: string;
  wasConvertedFromNoteDraft: boolean;
  noteId: string | null;
  usedNoteUsername?: string;
}

/**
 * Normalize an article URL.
 * Converts note.com draft URLs (https://editor.note.com/notes/{id}/edit/)
 * into public article URLs (https://note.com/{noteUsername}/n/{id}),
 * and strips any accidental trailing /edit/ on public note.com URLs.
 */
export function normalizeArticleUrl(
  input: string,
  noteUsername: string = DEFAULT_NOTE_USERNAME
): NormalizedArticleUrlResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { url: '', wasConvertedFromNoteDraft: false, noteId: null };
  }

  const cleanUser =
    noteUsername.trim().replace(/^@+/, '').replace(/^\/+|\/+$/g, '') || DEFAULT_NOTE_USERNAME;

  const draftId = extractNoteDraftId(trimmed);
  if (draftId) {
    return {
      url: `https://note.com/${cleanUser}/n/${draftId}`,
      wasConvertedFromNoteDraft: true,
      noteId: draftId,
      usedNoteUsername: cleanUser,
    };
  }

  const publicEditMatch = trimmed.match(
    /^(https?:\/\/(?:www\.)?note\.com\/([^/?#]+)\/n\/(n?[a-zA-Z0-9]+))\/edit\/?(?:[?#].*)?$/i
  );
  if (publicEditMatch) {
    return {
      url: publicEditMatch[1],
      wasConvertedFromNoteDraft: true,
      noteId: publicEditMatch[3],
      usedNoteUsername: publicEditMatch[2],
    };
  }

  return {
    url: trimmed,
    wasConvertedFromNoteDraft: false,
    noteId: extractNoteId(trimmed),
  };
}

/**
 * Resolve a ?n= query parameter value into note.com's official ID redirect URL (https://note.com/notes/{id}).
 * Note: https://note.com/n/{id} without a username returns 404, whereas https://note.com/notes/{id}
 * returns HTTP 301 to https://note.com/{user}/n/{id}.
 */
export function resolveNoteIdToUrl(rawNoteId: string): { noteId: string; url: string } | null {
  const trimmed = rawNoteId.trim();
  if (!trimmed) return null;

  // If a full note.com URL was accidentally passed into ?n=, extract the ID cleanly
  const fromUrl = extractNoteId(trimmed);
  if (fromUrl) {
    return { noteId: fromUrl, url: `https://note.com/notes/${fromUrl}` };
  }

  // Otherwise validate as a clean note article ID (alphanumeric/underscore/hyphen)
  const sanitized = trimmed.replace(/^\/+|\/+$/g, '');
  if (/^[a-zA-Z0-9_-]+$/.test(sanitized)) {
    return { noteId: sanitized, url: `https://note.com/notes/${sanitized}` };
  }

  return null;
}

export interface ResolvedStartupUrl {
  url: string | null;
  source: 'n' | 'u' | 'url' | null;
  noteId?: string;
  error?: string;
}

/**
 * Parse URL query string while tolerating an accidental second '?' before player parameters
 * (e.g. `?url=https%3A%2F%2Fnote.com%2F...%2Fn123?mode=ending&duration=45` -> `&mode=ending&duration=45`).
 */
export function parseNormalizedSearchParams(search: string): URLSearchParams {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const normalized = raw.replace(
    /\?(?=(?:mode|duration|tmp|kiosk|minimal|compact|ui|no_intro|skip_intro|autostart|autoplay|mute|muted|loop|pack|packs)=)/gi,
    '&'
  );
  return new URLSearchParams(normalized);
}

/**
 * Resolve startup target article URL from query parameters with strict priority:
 * 1. ?n=記事ID -> https://note.com/notes/{記事ID}
 * 2. ?u=URLセーフBase64 -> UTF-8 decoded URL
 * 3. ?url=元のURL (and legacy aliases blog_url / utm_source / ref / source)
 */
export function resolveStartupTargetUrl(searchParams: URLSearchParams): ResolvedStartupUrl {
  // Priority 1: ?n=記事ID
  const noteParam = searchParams.get('n')?.trim();
  if (noteParam) {
    const resolved = resolveNoteIdToUrl(noteParam);
    if (resolved) {
      return { url: resolved.url, source: 'n', noteId: resolved.noteId };
    }
    return {
      url: null,
      source: 'n',
      error: `note記事IDパラメータ (?n=${noteParam}) の形式が正しくありません。`,
    };
  }

  // Priority 2: ?u=URLセーフBase64
  const encodedUrlParam = searchParams.get('u')?.trim();
  if (encodedUrlParam) {
    try {
      const decoded = decodeUrlSafeBase64(encodedUrlParam).trim();
      const extracted = decoded.match(/https?:\/\/[^\s]+/)?.[0] || decoded;
      if (/^https?:\/\//i.test(extracted)) {
        return { url: extracted, source: 'u' };
      }
      return {
        url: null,
        source: 'u',
        error: 'URLパラメータ (?u) から有効なURLを復元できませんでした。',
      };
    } catch {
      // If ?url= is also provided as fallback, allow falling through; otherwise return error
      const legacyFallback = searchParams.get('url')?.trim();
      if (!legacyFallback) {
        return {
          url: null,
          source: 'u',
          error: 'URLパラメータ (?u) のBase64デコードに失敗しました。リンクが途中で切れていないかご確認ください。',
        };
      }
    }
  }

  // Priority 3: ?url=元のURL (and legacy aliases)
  let blogUrlParam =
    searchParams.get('url') ||
    searchParams.get('blog_url') ||
    searchParams.get('utm_source') ||
    searchParams.get('ref') ||
    searchParams.get('source');

  if (blogUrlParam) {
    const trimmed = blogUrlParam.trim();
    const extractedUrl = trimmed.match(/https?:\/\/[^\s]+/);
    if (extractedUrl) {
      return { url: extractedUrl[0], source: 'url' };
    }
    return { url: trimmed, source: 'url' };
  }

  return { url: null, source: null };
}

/**
 * Determine the base URL used for generated playback links.
 * On any deployed host (e.g. https://micchy-ken.github.io/Adv_Player/), uses the live deployed address.
 * In local dev / AI Studio preview, uses VITE_APP_URL if set, falling back to DEFAULT_APP_URL.
 */
export function getShareAppBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const { hostname, origin, pathname } = window.location;
    const isLocalOrPreview =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.endsWith('.run.app');

    if (!isLocalOrPreview) {
      const normalizedPath =
        !pathname || pathname === '/'
          ? '/'
          : pathname.endsWith('/')
            ? pathname
            : /\.[^/]+$/.test(pathname)
              ? pathname.replace(/[^/]+$/, '')
              : `${pathname}/`;
      return `${origin}${normalizedPath}`;
    }
  }

  const envUrl = (import.meta as any).env?.VITE_APP_URL as string | undefined;
  if (envUrl && /^https?:\/\//i.test(envUrl.trim())) {
    const trimmed = envUrl.trim();
    return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  }
  return DEFAULT_APP_URL;
}

export interface GeneratedPlaybackLinks {
  normalizedArticleUrl: string;
  wasConvertedFromNoteDraft: boolean;
  usedNoteUsername?: string;
  richCardUrl: string;
  standardUrl: string;
  noteShortUrl: string | null;
  noteId: string | null;
}

/**
 * Build playback links (?u= Base64 rich card link, ?url= standard link, and ?n= note short link).
 * Automatically converts note.com draft URLs to public URLs before encoding.
 */
export function buildPlaybackLinks(
  articleUrl: string,
  appBaseUrl: string,
  extraQuerySuffix: string = '',
  noteUsername: string = DEFAULT_NOTE_USERNAME
): GeneratedPlaybackLinks | null {
  const normalized = normalizeArticleUrl(articleUrl, noteUsername);
  if (!normalized.url) return null;

  const base = appBaseUrl.endsWith('/') ? appBaseUrl : `${appBaseUrl}/`;
  const encodedBase64 = encodeUrlSafeBase64(normalized.url);
  const richCardUrl = `${base}?u=${encodedBase64}${extraQuerySuffix}`;
  const standardUrl = `${base}?url=${encodeURIComponent(normalized.url)}${extraQuerySuffix}`;
  const noteId = normalized.noteId;
  const noteShortUrl = noteId ? `${base}?n=${encodeURIComponent(noteId)}${extraQuerySuffix}` : null;

  return {
    normalizedArticleUrl: normalized.url,
    wasConvertedFromNoteDraft: normalized.wasConvertedFromNoteDraft,
    usedNoteUsername: normalized.usedNoteUsername,
    richCardUrl,
    standardUrl,
    noteShortUrl,
    noteId,
  };
}
