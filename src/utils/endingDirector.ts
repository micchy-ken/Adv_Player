/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CharacterConfig, ParsedScenario, ScenarioConfig } from '../types';

export interface EndingBackgroundSlide {
  id: string;
  url: string;
  startSec: number;
  endSec: number;
  panStartX: number; // % offset
  panEndX: number;   // % offset
  panStartY: number; // % offset
  panEndY: number;   // % offset
  scaleStart: number;
  scaleEnd: number;
}

export type EndingFontSizeTier = 'sm' | 'md' | 'lg';
export type EndingTextOrientation = 'horizontal' | 'vertical';

export interface EndingDialogueTrack {
  id: string;
  text: string;
  speaker: string;
  orientation: EndingTextOrientation;
  sizeTier: EndingFontSizeTier;
  opacity: number;
  lanePercent: number; // Y% for horizontal, X% for vertical
  startSec: number;
  travelSec: number;
  direction: 1 | -1; // horizontal: -1 (right->left); vertical: -1 (bottom->top) or 1 (top->bottom)
}

export interface EndingCharacterTrack {
  id: string;
  key: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  startSec: number;
  travelSec: number;
  bottomOffsetPx: number;
  direction: 1 | -1; // -1: right->left, 1: left->right
  scale: number;
}

export interface EndingPlan {
  totalDurationSec: number;
  creditsDurationSec: number;
  fadeOutDurationSec: number;
  mainDurationSec: number;
  backgrounds: EndingBackgroundSlide[];
  dialogueTracks: EndingDialogueTrack[];
  characterTracks: EndingCharacterTrack[];
  castNames: string[];
  preloadUrls: string[];
}

/** Deterministic PRNG (Mulberry32) so layouts are balanced and reproducible per scenario */
function createSeededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resolve a character config using the same cross-asset & fallback rules as AdventureGameView */
function resolveCharacterConfig(
  rawName: string,
  config: ScenarioConfig,
  allConfigs?: Record<string, ScenarioConfig>
): { cleanName: string; charConfig: CharacterConfig | null } {
  const trimmed = rawName.trim();
  let targetConfig = config;
  let cleanName = trimmed;

  const assetMatch = trimmed.match(/^(?:[（(](.*?)[）)])?\s*(.*)$/);
  if (assetMatch && assetMatch[1]) {
    const assetId = assetMatch[1].trim();
    const actualChar = assetMatch[2].trim();
    if (allConfigs?.[assetId]) {
      targetConfig = allConfigs[assetId];
      cleanName = actualChar;
    }
  }

  const lookupIn = (cfg: ScenarioConfig | undefined): CharacterConfig | null => {
    if (!cfg?.characters) return null;
    if (cfg.characters[cleanName]) return cfg.characters[cleanName];
    const byDisplay = Object.values(cfg.characters).find(
      (c) => c.displayName === cleanName || c.key === cleanName
    );
    if (byDisplay) return byDisplay;
    const byPartial = Object.values(cfg.characters).find(
      (c) =>
        c.key.includes(cleanName) ||
        cleanName.includes(c.key) ||
        (c.displayName && (c.displayName.includes(cleanName) || cleanName.includes(c.displayName)))
    );
    return byPartial || null;
  };

  const found =
    lookupIn(targetConfig) ||
    (targetConfig !== config ? lookupIn(config) : null) ||
    lookupIn(allConfigs?.['汎用']);

  return { cleanName, charConfig: found };
}

/** Resolve scene URL with cross-asset support, returning null for solid black/white or missing */
function resolveSceneUrl(
  rawSceneName: string,
  config: ScenarioConfig,
  allConfigs?: Record<string, ScenarioConfig>
): string | null {
  let targetConfig = config;
  let cleanSceneName = rawSceneName.trim();

  const assetMatch = cleanSceneName.match(/^(?:[（(](.*?)[）)])?\s*(.*)$/);
  if (assetMatch && assetMatch[1]) {
    const assetId = assetMatch[1].trim();
    const actualScene = assetMatch[2].trim();
    if (allConfigs?.[assetId]) {
      targetConfig = allConfigs[assetId];
      cleanSceneName = actualScene;
    }
  }

  if (!cleanSceneName || cleanSceneName === '黒' || cleanSceneName === '白') {
    return null;
  }

  return (
    targetConfig.scenes?.[cleanSceneName] ||
    config.scenes?.[cleanSceneName] ||
    allConfigs?.['汎用']?.scenes?.[cleanSceneName] ||
    null
  );
}

/**
 * Extract an evocative 8–18 character excerpt from a character dialogue line.
 * Prefers natural clause boundaries (。！？、…) before slicing cleanly.
 */
function excerptDialogueText(rawText: string, rng: () => number): string {
  const cleaned = rawText
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[「『（(]+/, '')
    .replace(/[」』）)]+$/, '')
    .trim();

  if (!cleaned) return '';

  // Split into natural clauses while keeping trailing punctuation like ！ / ？ / …
  const rawClauses = cleaned
    .split(/(?<=[。！？!?…])|(?<=、)/)
    .map((s) => s.replace(/^[、。\s]+/, '').trim())
    .filter((s) => s.length >= 2);

  // 1. Prefer clauses already in the ideal 8–18 character window
  const idealClauses = rawClauses.filter((c) => c.length >= 8 && c.length <= 18);
  if (idealClauses.length > 0) {
    return idealClauses[Math.floor(rng() * idealClauses.length)];
  }

  // 2. Try combining consecutive short clauses to reach 8–18 chars
  if (rawClauses.length > 1) {
    for (let i = 0; i < rawClauses.length; i++) {
      let combined = rawClauses[i];
      for (let j = i + 1; j < rawClauses.length; j++) {
        const next = combined + rawClauses[j];
        if (next.length <= 18) {
          combined = next;
          if (combined.length >= 8) {
            return combined;
          }
        } else {
          break;
        }
      }
    }
  }

  // 3. If a longer clause (> 18 chars) exists, extract an 11–17 char segment cleanly
  const longClauses = rawClauses.filter((c) => c.length > 18);
  if (longClauses.length > 0) {
    const source = longClauses[Math.floor(rng() * longClauses.length)];
    const targetLen = 11 + Math.floor(rng() * 7); // 11..17
    // Prefer taking from the start or a natural mid-point
    const maxStart = Math.max(0, source.length - targetLen);
    const useStart = rng() < 0.65 || maxStart < 4 ? 0 : Math.floor(rng() * Math.min(maxStart, 10));
    let slice = source.slice(useStart, useStart + targetLen).trim();
    // Avoid ending on a dangling comma
    slice = slice.replace(/[、,]+$/, '');
    if (useStart + targetLen < source.length && !/[。！？!?…]$/.test(slice)) {
      slice = `${slice}…`;
    }
    return slice;
  }

  // 4. Short standalone line (3–7 chars) — keep as-is when nothing longer exists
  return cleaned.length <= 18 ? cleaned : `${cleaned.slice(0, 16)}…`;
}

/**
 * Build the complete deterministic animation plan for mode=ending.
 */
export function buildEndingPlan(
  scenario: ParsedScenario,
  config: ScenarioConfig,
  allConfigs: Record<string, ScenarioConfig> | undefined,
  requestedDurationSec: number
): EndingPlan {
  const totalDurationSec = Number.isFinite(requestedDurationSec) && requestedDurationSec > 0
    ? Math.max(10, Math.min(600, requestedDurationSec))
    : 45;

  // Credits occupy the final 5.5 seconds (within the requested 5–6s window)
  const creditsDurationSec = Math.min(5.5, Math.max(3.5, totalDurationSec * 0.35));
  const fadeOutDurationSec = Math.min(1.5, creditsDurationSec * 0.32);
  const mainDurationSec = Math.max(4, totalDurationSec - creditsDurationSec);

  const rng = createSeededRng(`${scenario.id}::${scenario.title}::${scenario.items.length}`);

  // ---------------------------------------------------------------------------
  // 1. Collect backgrounds actually used in this scenario
  // ---------------------------------------------------------------------------
  const usedBgUrls: string[] = [];
  const pushUniqueBg = (url: string | null | undefined) => {
    if (!url) return;
    if (!usedBgUrls.includes(url)) {
      usedBgUrls.push(url);
    }
  };

  let sawSceneChangeBeforeDialogue = false;
  for (const item of scenario.items) {
    if (item.type === 'scene-change' && item.sceneName) {
      if (usedBgUrls.length === 0) sawSceneChangeBeforeDialogue = true;
      pushUniqueBg(resolveSceneUrl(item.sceneName, config, allConfigs));
    } else if (item.type === 'dialogue' && !sawSceneChangeBeforeDialogue && usedBgUrls.length === 0) {
      pushUniqueBg(config.scenes?.['標準']);
    }
  }
  if (usedBgUrls.length === 0) {
    pushUniqueBg(config.scenes?.['標準']);
    if (usedBgUrls.length === 0 && config.scenes) {
      const firstBg = Object.values(config.scenes).find(Boolean);
      pushUniqueBg(firstBg);
    }
  }

  // Create smooth Ken Burns motion slides covering 0..mainDurationSec
  const slideCount = Math.max(usedBgUrls.length, Math.min(4, Math.max(2, Math.round(mainDurationSec / 10))));
  const sliceSec = mainDurationSec / Math.max(1, slideCount);
  const backgrounds: EndingBackgroundSlide[] = [];

  for (let i = 0; i < slideCount; i++) {
    const url = usedBgUrls[i % usedBgUrls.length] || '';
    if (!url) continue;
    const motionMode = i % 4;
    let panStartX = -2.2;
    let panEndX = 2.2;
    let panStartY = -1.0;
    let panEndY = 1.0;
    let scaleStart = 1.08;
    let scaleEnd = 1.17;

    if (motionMode === 1) {
      panStartX = 2.4;
      panEndX = -2.4;
      panStartY = 1.2;
      panEndY = -1.2;
      scaleStart = 1.16;
      scaleEnd = 1.08;
    } else if (motionMode === 2) {
      panStartX = -1.6;
      panEndX = 1.8;
      panStartY = 1.6;
      panEndY = -1.6;
      scaleStart = 1.09;
      scaleEnd = 1.18;
    } else if (motionMode === 3) {
      panStartX = 1.8;
      panEndX = -1.8;
      panStartY = -1.5;
      panEndY = 1.5;
      scaleStart = 1.17;
      scaleEnd = 1.09;
    }

    backgrounds.push({
      id: `bg-slide-${i}`,
      url,
      startSec: i * sliceSec,
      endSec: (i + 1) * sliceSec,
      panStartX,
      panEndX,
      panStartY,
      panEndY,
      scaleStart,
      scaleEnd,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Collect deduplicated characters & cast names appearing in this scenario
  // ---------------------------------------------------------------------------
  const castNames: string[] = [];
  const castSet = new Set<string>();
  const characterSprites: CharacterConfig[] = [];
  const spriteKeySet = new Set<string>();

  const registerCharacterName = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed || trimmed === 'なし' || trimmed === '無し') return;
    const { cleanName, charConfig } = resolveCharacterConfig(trimmed, config, allConfigs);
    const displayLabel = charConfig?.displayName || cleanName || trimmed;
    if (displayLabel && !castSet.has(displayLabel)) {
      castSet.add(displayLabel);
      castNames.push(displayLabel);
    }
    if (charConfig?.avatarUrl) {
      const spriteId = `${charConfig.key}::${charConfig.avatarUrl}`;
      if (!spriteKeySet.has(spriteId)) {
        spriteKeySet.add(spriteId);
        characterSprites.push(charConfig);
      }
    }
  };

  if (scenario.initialCharacters) {
    scenario.initialCharacters.forEach(registerCharacterName);
  }
  scenario.items.forEach((item) => {
    if (item.type === 'characters-change' && item.characters) {
      item.characters.forEach(registerCharacterName);
    }
    if (item.speaker) {
      registerCharacterName(item.speaker);
    }
  });

  // Schedule Layer 3 character glides with guaranteed anti-overlap spacing
  const characterTracks: EndingCharacterTrack[] = [];
  if (characterSprites.length > 0) {
    // Repeat sprites cleanly if mainDuration is long and cast is small (1–2 chars)
    const desiredPasses =
      characterSprites.length === 1
        ? Math.max(1, Math.min(3, Math.round(mainDurationSec / 18)))
        : characterSprites.length === 2 && mainDurationSec >= 34
          ? 2
          : 1;

    const paradeList: CharacterConfig[] = [];
    for (let p = 0; p < desiredPasses; p++) {
      characterSprites.forEach((c) => paradeList.push(c));
    }

    const count = paradeList.length;
    // Space entries evenly so portraits maintain wide separation and never stack
    const strideSec = mainDurationSec / count;
    const baseTravelSec = Math.min(20, Math.max(11, strideSec * 1.38));

    paradeList.forEach((char, idx) => {
      // Alternate gentle vertical anchor offset for depth without clutter
      const bottomOffsetPx = idx % 2 === 0 ? 18 : 34;
      // Start first character slightly before 0 so it enters right away smoothly
      const startSec = idx === 0 ? -baseTravelSec * 0.12 : idx * strideSec - baseTravelSec * 0.08;
      characterTracks.push({
        id: `char-track-${idx}-${char.key}`,
        key: char.key,
        displayName: char.displayName,
        avatarUrl: char.avatarUrl,
        color: char.color,
        startSec,
        travelSec: baseTravelSec,
        bottomOffsetPx,
        direction: -1, // Unified right-to-left parade prevents mid-screen collisions
        scale: idx % 2 === 0 ? 1.0 : 0.94,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Extract character dialogues ONLY (strictly exclude narration) & excerpts
  // ---------------------------------------------------------------------------
  const rawExcerpts: { speaker: string; text: string }[] = [];
  const seenExcerpts = new Set<string>();

  for (const item of scenario.items) {
    // Strictly skip narration (no speaker) and non-dialogue events
    if (item.type !== 'dialogue') continue;
    if (!item.speaker || !item.speaker.trim()) continue;
    if (!item.text || !item.text.trim()) continue;

    const excerpt = excerptDialogueText(item.text, rng);
    if (!excerpt) continue;
    if (seenExcerpts.has(excerpt)) continue;
    seenExcerpts.add(excerpt);
    rawExcerpts.push({ speaker: item.speaker.trim(), text: excerpt });
  }

  // Build balanced stream of horizontal + vertical floating dialogue lines
  const dialogueTracks: EndingDialogueTrack[] = [];
  if (rawExcerpts.length > 0) {
    // Target ~1.2–1.5 lines launched per 2.2 seconds for an airy, poetic anime ED rhythm
    const targetTrackCount = Math.max(
      Math.min(rawExcerpts.length, 28),
      Math.min(34, Math.max(10, Math.round(mainDurationSec / 1.9)))
    );

    const horizontalLanes = [12, 24, 36, 48, 60, 72, 20, 42, 66];
    const verticalLanes = [10, 22, 35, 50, 65, 78, 89, 16, 43, 72];
    let hLaneIdx = 0;
    let vLaneIdx = 0;

    const sizeTiers: EndingFontSizeTier[] = ['sm', 'md', 'lg'];

    for (let i = 0; i < targetTrackCount; i++) {
      const sample = rawExcerpts[i % rawExcerpts.length];
      // Interleave horizontal & vertical (~55% horizontal, ~45% vertical)
      const orientation: EndingTextOrientation = i % 2 === 0 ? 'horizontal' : 'vertical';

      // Weighted random font size: small (35%), medium (42%), large (23%)
      const sizeRoll = rng();
      const sizeTier: EndingFontSizeTier =
        sizeRoll < 0.35 ? sizeTiers[0] : sizeRoll < 0.77 ? sizeTiers[1] : sizeTiers[2];

      // Larger text drifts slightly slower and softer for cinematic parallax depth
      const baseSpeed =
        sizeTier === 'lg'
          ? 14.5 + rng() * 5.0
          : sizeTier === 'md'
            ? 11.5 + rng() * 4.5
            : 9.0 + rng() * 4.0;
      const travelSec = Math.min(mainDurationSec * 0.72, Math.max(6.5, baseSpeed));

      const opacity =
        sizeTier === 'lg'
          ? Number((0.38 + rng() * 0.24).toFixed(2))
          : sizeTier === 'md'
            ? Number((0.52 + rng() * 0.28).toFixed(2))
            : Number((0.62 + rng() * 0.28).toFixed(2));

      let lanePercent: number;
      if (orientation === 'horizontal') {
        lanePercent = horizontalLanes[hLaneIdx % horizontalLanes.length] + (rng() * 5 - 2.5);
        hLaneIdx++;
      } else {
        lanePercent = verticalLanes[vLaneIdx % verticalLanes.length] + (rng() * 4 - 2);
        vLaneIdx++;
      }
      lanePercent = Math.max(8, Math.min(90, lanePercent));

      // Distribute across -2.5s .. (mainDurationSec - 3.0s) so lines are flowing immediately at t=0
      const spanStart = -Math.min(3.0, travelSec * 0.28);
      const spanEnd = Math.max(spanStart + 1, mainDurationSec - Math.min(3.5, travelSec * 0.35));
      const baseProgress = targetTrackCount > 1 ? i / (targetTrackCount - 1) : 0;
      const jitter = (rng() - 0.5) * (mainDurationSec / targetTrackCount) * 0.55;
      const startSec = spanStart + baseProgress * (spanEnd - spanStart) + jitter;

      const direction: 1 | -1 = orientation === 'horizontal' ? -1 : rng() < 0.7 ? -1 : 1;

      dialogueTracks.push({
        id: `dlg-track-${i}`,
        text: sample.text,
        speaker: sample.speaker,
        orientation,
        sizeTier,
        opacity,
        lanePercent,
        startSec,
        travelSec,
        direction,
      });
    }
  }

  // Unique URLs to preload before starting the recording timeline
  const preloadSet = new Set<string>();
  usedBgUrls.forEach((u) => preloadSet.add(u));
  characterSprites.forEach((c) => {
    if (c.avatarUrl) preloadSet.add(c.avatarUrl);
  });

  return {
    totalDurationSec,
    creditsDurationSec,
    fadeOutDurationSec,
    mainDurationSec,
    backgrounds,
    dialogueTracks,
    characterTracks,
    castNames,
    preloadUrls: Array.from(preloadSet),
  };
}
