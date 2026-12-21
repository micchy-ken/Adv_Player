/**
 * Image Optimizer & Shared Preload Cache Utility
 * 原本の高解像度画像を維持しつつ、ゲーム再生・シネマ・EG・MVモード間で
 * 軽量化（リサイズ & WebP圧縮）Blob URL とデコード済み Image インスタンスを共有保持します。
 */

export interface OptimizeOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  format?: 'image/webp' | 'image/jpeg';
}

/** Shared canonical presets so Cinema, EG, and MV modes hit the exact same cache entries */
export const SCENE_OPTIMIZE_OPTIONS: Readonly<OptimizeOptions> = {
  maxWidth: 1920,
  maxHeight: 1920,
  quality: 0.92,
};

export const CHARACTER_OPTIMIZE_OPTIONS: Readonly<OptimizeOptions> = {
  maxWidth: 1024,
  maxHeight: 1365,
  quality: 0.92,
};

export const ITEM_OPTIMIZE_OPTIONS: Readonly<OptimizeOptions> = {
  maxWidth: 512,
  maxHeight: 512,
  quality: 0.85,
};

const optimizedImageCache = new Map<string, string>();
const optimizingPromises = new Map<string, Promise<string>>();

// Retain strong references to decoded HTMLImageElement instances so the browser
// does not evict decoded bitmaps between rapid MV / EG / Cinema cuts.
const MAX_DECODED_CACHE_ENTRIES = 240;
const decodedImageCache = new Map<string, HTMLImageElement>();
const decodingPromises = new Map<string, Promise<void>>();

function buildCacheKey(srcUrl: string, options: OptimizeOptions = {}): string {
  const {
    maxWidth = 640,
    maxHeight = 960,
    quality = 0.82,
    format = 'image/webp',
  } = options;
  return `${srcUrl}_${maxWidth}x${maxHeight}_q${quality}_${format}`;
}

function retainDecodedImage(url: string, img: HTMLImageElement) {
  if (decodedImageCache.has(url)) {
    decodedImageCache.delete(url);
  }
  decodedImageCache.set(url, img);
  while (decodedImageCache.size > MAX_DECODED_CACHE_ENTRIES) {
    const oldestKey = decodedImageCache.keys().next().value;
    if (oldestKey === undefined) break;
    decodedImageCache.delete(oldestKey);
  }
}

/**
 * Synchronous lookup for an already-optimized Blob URL.
 * Returns null if not yet cached.
 */
export function getCachedOptimizedImageUrl(
  srcUrl: string,
  options: OptimizeOptions = {}
): string | null {
  if (!srcUrl) return null;
  if (srcUrl.startsWith('data:image/svg+xml') || srcUrl.startsWith('blob:')) {
    return srcUrl;
  }
  const cacheKey = buildCacheKey(srcUrl, options);
  return optimizedImageCache.get(cacheKey) ?? null;
}

/**
 * 画像URLを入力とし、指定された最大解像度と品質でリサイズ・圧縮した Blob URL を返します。
 */
export async function getOptimizedImageUrl(
  srcUrl: string,
  options: OptimizeOptions = {}
): Promise<string> {
  if (!srcUrl) return srcUrl;

  // Data URL (SVG) や Blob URL はそのまま利用
  if (srcUrl.startsWith('data:image/svg+xml') || srcUrl.startsWith('blob:')) {
    return srcUrl;
  }

  const {
    maxWidth = 640,
    maxHeight = 960,
    quality = 0.82,
    format = 'image/webp',
  } = options;

  const cacheKey = buildCacheKey(srcUrl, options);

  if (optimizedImageCache.has(cacheKey)) {
    return optimizedImageCache.get(cacheKey)!;
  }

  if (optimizingPromises.has(cacheKey)) {
    return optimizingPromises.get(cacheKey)!;
  }

  const promise = new Promise<string>((resolve) => {
    let settled = false;
    const finish = (result: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      resolve(result);
    };

    const safetyTimer = window.setTimeout(() => {
      finish(srcUrl);
    }, 12000);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width === 0 || height === 0) {
          finish(srcUrl);
          return;
        }

        // 縦横比を保ちながらリサイズを計算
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
          finish(srcUrl);
          return;
        }

        // 高品質なスケーリングフィルタ設定
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              finish(srcUrl);
              return;
            }
            const optimizedUrl = URL.createObjectURL(blob);
            optimizedImageCache.set(cacheKey, optimizedUrl);
            finish(optimizedUrl);
          },
          format,
          quality
        );
      } catch (err) {
        console.warn('Image optimization failed, falling back to original:', err);
        finish(srcUrl);
      }
    };

    img.onerror = () => {
      // 読み込みエラー・CORS非対応時は元のURLを返却
      finish(srcUrl);
    };

    img.src = srcUrl;
  });

  optimizingPromises.set(cacheKey, promise);

  try {
    const result = await promise;
    return result;
  } finally {
    optimizingPromises.delete(cacheKey);
  }
}

/**
 * Decode a single image URL and keep its HTMLImageElement strongly referenced in memory
 * so subsequent DOM mounts paint immediately with zero blank frames.
 */
export async function decodeAndCacheImage(url: string, timeoutMs = 12000): Promise<void> {
  if (!url) return;

  const existing = decodedImageCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    // Refresh LRU position
    retainDecodedImage(url, existing);
    return;
  }

  const inflight = decodingPromises.get(url);
  if (inflight) {
    return inflight;
  }

  const task = new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, timeoutMs);

    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    const onReady = () => {
      if (img.naturalWidth > 0) {
        retainDecodedImage(url, img);
      }
      finish();
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(onReady).catch(onReady);
      } else {
        onReady();
      }
    };

    img.onerror = finish;
    img.src = url;

    // If already synchronously cached by the browser
    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img.decode().then(onReady).catch(onReady);
      } else {
        onReady();
      }
    }
  });

  decodingPromises.set(url, task);
  try {
    await task;
  } finally {
    decodingPromises.delete(url);
  }
}

/**
 * Optimize (when possible), download, decode, and retain in memory a single image asset.
 * Always returns the displayable URL (optimized Blob URL or fallback original URL).
 */
export async function preloadAndDecodeImage(
  srcUrl: string,
  options: OptimizeOptions = {}
): Promise<string> {
  if (!srcUrl) return srcUrl;
  let finalUrl = srcUrl;
  try {
    const optimized = await getOptimizedImageUrl(srcUrl, options);
    if (optimized) {
      finalUrl = optimized;
    }
  } catch {
    finalUrl = srcUrl;
  }
  await decodeAndCacheImage(finalUrl);
  return finalUrl;
}

export interface PreloadBatchEntry {
  url: string;
  options: OptimizeOptions;
}

/**
 * Preload & decode a batch of scenario assets in parallel, waiting until all complete
 * (up to a generous maxWaitMs safety cap) and returning a map of original URL -> display URL.
 */
export async function preloadImageBatch(
  entries: PreloadBatchEntry[],
  maxWaitMs = 20000
): Promise<Record<string, string>> {
  const resolvedMap: Record<string, string> = {};
  const uniqueEntries: PreloadBatchEntry[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    if (!entry.url) continue;
    const dedupKey = `${entry.url}::${buildCacheKey(entry.url, entry.options)}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    uniqueEntries.push(entry);

    // Seed with any synchronously cached URL right away
    const cached = getCachedOptimizedImageUrl(entry.url, entry.options);
    if (cached) {
      resolvedMap[entry.url] = cached;
    }
  }

  if (uniqueEntries.length === 0) {
    return resolvedMap;
  }

  const allWork = Promise.allSettled(
    uniqueEntries.map(async ({ url, options }) => {
      const displayUrl = await preloadAndDecodeImage(url, options);
      resolvedMap[url] = displayUrl || url;
    })
  ).then(() => {});

  let timeoutId: number | null = null;
  const maxWaitPromise = new Promise<void>((resolve) => {
    timeoutId = window.setTimeout(resolve, maxWaitMs);
  });

  await Promise.race([allWork, maxWaitPromise]);
  if (timeoutId !== null) {
    window.clearTimeout(timeoutId);
  }

  return resolvedMap;
}

/**
 * データURL (base64) を直接リサイズ・圧縮して新しいDataURLを生成します。
 * （アセット追加時やストレージ保存用）
 */
export async function createOptimizedDataUrl(
  dataUrl: string,
  options: OptimizeOptions = {}
): Promise<string> {
  const {
    maxWidth = 640,
    maxHeight = 960,
    quality = 0.82,
    format = 'image/webp',
  } = options;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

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
        resolve(dataUrl);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      const resDataUrl = canvas.toDataURL(format, quality);
      resolve(resDataUrl);
    };

    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
