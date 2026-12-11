/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterConfig, ItemConfig, ScenarioConfig } from '../types';

export interface ExternalPackEntry {
  url: string;
  scenarioIds: string[];
  loadedAt: string;
  status: 'loading' | 'loaded' | 'error';
  error?: string;
}

/**
 * Validates and normalizes an external pack URL.
 * Only http: and https: URLs are permitted.
 * Automatically converts GitHub blob URLs to raw.githubusercontent.com URLs.
 */
export function normalizeExternalPackUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  // Convert https://github.com/{owner}/{repo}/blob/{branch}/{path} -> raw.githubusercontent.com
  if (parsed.hostname === 'github.com') {
    const blobMatch = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    if (blobMatch) {
      return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
    }
  }

  return parsed.toString();
}

/**
 * Safely resolves an asset image URL relative to the pack manifest URL.
 * Allows https:, http:, and data:image/ URLs only.
 */
export function resolvePackAssetUrl(rawAssetUrl: unknown, packBaseUrl: string): string {
  if (typeof rawAssetUrl !== 'string') return '';
  const trimmed = rawAssetUrl.trim();
  if (!trimmed) return '';

  // Allow safe image data URLs (exclude SVG to prevent embedded scripts)
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const resolved = new URL(trimmed, packBaseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
  } catch {
    return '';
  }

  return '';
}

function normalizeCharacter(
  key: string,
  raw: unknown,
  packBaseUrl: string
): CharacterConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const charKey = typeof obj.key === 'string' && obj.key.trim() ? obj.key.trim() : key;
  const displayName =
    typeof obj.displayName === 'string' ? obj.displayName : charKey;
  const avatarUrl = resolvePackAssetUrl(obj.avatarUrl, packBaseUrl);
  const color =
    typeof obj.color === 'string' && obj.color.trim() ? obj.color.trim() : '#10b981';
  const position: 'left' | 'right' | 'center' =
    obj.position === 'left' || obj.position === 'right' || obj.position === 'center'
      ? obj.position
      : 'center';

  return {
    key: charKey,
    displayName,
    avatarUrl,
    color,
    position,
  };
}

function normalizeItem(
  key: string,
  raw: unknown,
  packBaseUrl: string
): ItemConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const itemKey = typeof obj.key === 'string' && obj.key.trim() ? obj.key.trim() : key;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : itemKey;
  const imageUrl = resolvePackAssetUrl(obj.imageUrl, packBaseUrl);
  if (!imageUrl) return null;

  return {
    key: itemKey,
    name,
    imageUrl,
  };
}

function normalizeScenarioConfig(
  fallbackId: string,
  raw: unknown,
  packBaseUrl: string
): ScenarioConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const hasContentFields =
    typeof obj.characters === 'object' ||
    typeof obj.scenes === 'object' ||
    typeof obj.items === 'object';
  if (!hasContentFields) return null;

  const id =
    typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : fallbackId.trim();
  if (!id) return null;

  const characters: Record<string, CharacterConfig> = {};
  if (obj.characters && typeof obj.characters === 'object' && !Array.isArray(obj.characters)) {
    for (const [k, v] of Object.entries(obj.characters as Record<string, unknown>)) {
      const normalized = normalizeCharacter(k, v, packBaseUrl);
      if (normalized) {
        characters[normalized.key] = normalized;
      }
    }
  }

  const scenes: Record<string, string> = {};
  if (obj.scenes && typeof obj.scenes === 'object' && !Array.isArray(obj.scenes)) {
    for (const [sceneName, sceneUrl] of Object.entries(obj.scenes as Record<string, unknown>)) {
      const resolved = resolvePackAssetUrl(sceneUrl, packBaseUrl);
      if (resolved) {
        scenes[sceneName] = resolved;
      }
    }
  }

  const items: Record<string, ItemConfig> = {};
  if (obj.items && typeof obj.items === 'object' && !Array.isArray(obj.items)) {
    for (const [itemKey, itemVal] of Object.entries(obj.items as Record<string, unknown>)) {
      const normalized = normalizeItem(itemKey, itemVal, packBaseUrl);
      if (normalized) {
        items[normalized.key] = normalized;
      }
    }
  }

  return {
    id,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : id,
    themeColor:
      typeof obj.themeColor === 'string' && obj.themeColor.trim()
        ? obj.themeColor.trim()
        : 'indigo',
    characters,
    scenes,
    ...(Object.keys(items).length > 0 ? { items } : {}),
  };
}

/**
 * Normalizes any supported external asset pack JSON structure into Record<string, ScenarioConfig>:
 * - Single ScenarioConfig: { id, characters, scenes, items }
 * - Wrapper object: { scenarios: { ... } } or { packs: [ ... ] }
 * - Array of ScenarioConfig: [ { id, ... }, ... ]
 * - Scenario map (same format as JSON export): { "シナリオID": { id, ... }, ... }
 */
export function normalizePackPayload(
  payload: unknown,
  packBaseUrl: string
): Record<string, ScenarioConfig> {
  const result: Record<string, ScenarioConfig> = {};
  if (!payload || typeof payload !== 'object') return result;

  if (Array.isArray(payload)) {
    payload.forEach((entry, idx) => {
      const normalized = normalizeScenarioConfig(`pack-${idx + 1}`, entry, packBaseUrl);
      if (normalized) result[normalized.id] = normalized;
    });
    return result;
  }

  const obj = payload as Record<string, unknown>;

  // 1. Wrapper with `scenarios`
  if (obj.scenarios && typeof obj.scenarios === 'object') {
    return normalizePackPayload(obj.scenarios, packBaseUrl);
  }

  // 2. Wrapper with `packs`
  if (Array.isArray(obj.packs)) {
    return normalizePackPayload(obj.packs, packBaseUrl);
  }

  // 3. Single ScenarioConfig object
  if (
    typeof obj.id === 'string' &&
    (typeof obj.characters === 'object' || typeof obj.scenes === 'object')
  ) {
    const single = normalizeScenarioConfig(obj.id, obj, packBaseUrl);
    if (single) {
      result[single.id] = single;
      return result;
    }
  }

  // 4. Map of id -> ScenarioConfig
  for (const [key, val] of Object.entries(obj)) {
    const normalized = normalizeScenarioConfig(key, val, packBaseUrl);
    if (normalized) {
      result[normalized.id] = normalized;
    }
  }

  return result;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const separator = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${separator}_=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches an external asset pack JSON from a URL (GitHub Pages, raw.githubusercontent.com, etc.).
 * If a directory URL ending with `/` is provided, automatically tries `pack.json` then `manifest.json`.
 */
export async function fetchExternalPack(rawUrl: string): Promise<{
  resolvedUrl: string;
  scenarios: Record<string, ScenarioConfig>;
}> {
  const normalizedUrl = normalizeExternalPackUrl(rawUrl);
  if (!normalizedUrl) {
    throw new Error('有効な http:// または https:// URL を入力してください。');
  }

  const candidateUrls = normalizedUrl.endsWith('/')
    ? [`${normalizedUrl}pack.json`, `${normalizedUrl}manifest.json`]
    : [normalizedUrl];

  let lastError: unknown = null;

  for (const candidateUrl of candidateUrls) {
    try {
      const payload = await fetchJsonWithTimeout(candidateUrl, 10000);
      const scenarios = normalizePackPayload(payload, candidateUrl);
      if (Object.keys(scenarios).length === 0) {
        throw new Error('有効なシナリオ設定（characters / scenes）が見つかりませんでした。');
      }
      return {
        resolvedUrl: candidateUrl,
        scenarios,
      };
    } catch (err) {
      lastError = err;
    }
  }

  const reason =
    lastError instanceof Error ? lastError.message : '外部パックの読み込みに失敗しました。';
  throw new Error(reason);
}

/**
 * Converts an image URL to a compressed WebP Data URL for portable pack export.
 * Falls back to the original absolute URL if cross-origin canvas export is blocked.
 */
async function toPortableImageUrl(
  srcUrl: string,
  maxWidth: number,
  maxHeight: number,
  quality: number
): Promise<string> {
  if (!srcUrl) return '';
  if (srcUrl.startsWith('data:image/')) return srcUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (!width || !height) {
          resolve(srcUrl);
          return;
        }
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(srcUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/webp', quality));
      } catch {
        // Cross-origin image without CORS: preserve absolute URL if available
        try {
          resolve(new URL(srcUrl, window.location.href).toString());
        } catch {
          resolve(srcUrl);
        }
      }
    };

    img.onerror = () => {
      try {
        resolve(new URL(srcUrl, window.location.href).toString());
      } catch {
        resolve(srcUrl);
      }
    };

    img.src = srcUrl;
  });
}

/**
 * Exports a ScenarioConfig as a self-contained pack JSON (with images embedded as lightweight WebP)
 * ready to be hosted as `pack.json` on GitHub Pages and loaded by any other ADV Player instance.
 */
export async function buildPortableScenarioPack(
  scenario: ScenarioConfig
): Promise<ScenarioConfig> {
  const characters: Record<string, CharacterConfig> = {};
  for (const [key, char] of Object.entries(scenario.characters || {})) {
    characters[key] = {
      ...char,
      avatarUrl: await toPortableImageUrl(char.avatarUrl, 768, 1024, 0.85),
    };
  }

  const scenes: Record<string, string> = {};
  for (const [sceneName, sceneUrl] of Object.entries(scenario.scenes || {})) {
    scenes[sceneName] = await toPortableImageUrl(sceneUrl, 1280, 960, 0.84);
  }

  const items: Record<string, ItemConfig> = {};
  if (scenario.items) {
    for (const [itemKey, item] of Object.entries(scenario.items)) {
      items[itemKey] = {
        ...item,
        imageUrl: await toPortableImageUrl(item.imageUrl, 640, 640, 0.85),
      };
    }
  }

  return {
    id: scenario.id,
    name: scenario.name || scenario.id,
    themeColor: scenario.themeColor || 'indigo',
    characters,
    scenes,
    ...(Object.keys(items).length > 0 ? { items } : {}),
  };
}
