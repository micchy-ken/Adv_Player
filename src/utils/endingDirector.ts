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

// =============================================================================
// MV MODE (BPM-Synced Lyric Video when ?mode=ending&tmp=XX or ?mode=all&tmp=XX)
// =============================================================================

export type MvBgTransition =
  | 'hard-cut'
  | 'diagonal-left'
  | 'diagonal-right'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up';

export type MvImpactFx = 'flash' | 'zoom-punch' | 'shake' | 'flash-shake';

export type MvLyricStyle = 'slant-slam' | 'fast-slide' | 'vertical-cutin';

export type MvCharPreset =
  | 'left'
  | 'right'
  | 'center'
  | 'closeup-left'
  | 'closeup-right'
  | 'closeup-center';

/**
 * MV cut composition patterns for dynamic visual pacing ("間 / 余白"):
 * - 'char-lyric' (Pattern A, ~55%): Character + Kinetic Lyric cut-in
 * - 'bg-lyric'   (Pattern B, ~23%): Scenery/Background + Large Hero Lyric only
 * - 'char-only'  (Pattern C, ~19%): Character + Background only (visual breather)
 */
export type MvCutComposition = 'char-lyric' | 'bg-lyric' | 'char-only';

export interface MvBeatCut {
  id: string;
  index: number;
  startBeat: number;
  endBeat: number;
  startSec: number;
  endSec: number;
  beatCount: 1 | 2 | 4;
  isFinaleCut: boolean;
  composition: MvCutComposition;
  bgUrl: string;
  prevBgUrl: string | null;
  bgTransition: MvBgTransition;
  impactFx: MvImpactFx;
  zoomDir: 1 | -1;
  panDirX: number;
  panDirY: number;
  character: {
    key: string;
    displayName: string;
    avatarUrl: string;
    color: string;
    preset: MvCharPreset;
    enterFrom: 'left' | 'right' | 'bottom' | 'zoom';
    closeupScale: number;
  } | null;
  lyric: {
    text: string;
    speaker: string;
    style: MvLyricStyle;
    accentColor: string;
    tiltDeg: number;
    anchorX: 'left' | 'center' | 'right';
    anchorY: 'top' | 'center' | 'bottom';
    slideDir: 1 | -1;
    verticalSide: 'left' | 'right';
  } | null;
}

export interface MvPlan {
  bpm: number;
  beatSec: number;
  totalMainBeats: number;
  totalDurationSec: number;
  creditsDurationSec: number;
  fadeOutDurationSec: number;
  mainDurationSec: number;
  cuts: MvBeatCut[];
  ambientTracks: EndingDialogueTrack[];
  castNames: string[];
  preloadUrls: string[];
}

interface MvDialogueEntry {
  index: number;
  speaker: string;
  text: string;
  color: string;
  sceneUrl: string | null;
}

/** Extract a punchy 2–15 char lyric excerpt ideal for kinetic MV cut-ins */
function excerptMvLyric(rawText: string, rng: () => number, preferShortVertical: boolean): string {
  const cleaned = rawText
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[「『（(]+/, '')
    .replace(/[」』）)]+$/, '')
    .trim();

  if (!cleaned) return '';

  const clauses = cleaned
    .split(/(?<=[。！？!?…])|(?<=、)/)
    .map((s) => s.replace(/^[、。\s]+/, '').trim())
    .filter((s) => s.length >= 1);

  if (preferShortVertical) {
    const shortOnes = clauses.filter((c) => c.length >= 2 && c.length <= 9);
    if (shortOnes.length > 0) {
      return shortOnes[Math.floor(rng() * shortOnes.length)];
    }
    const base = clauses[0] || cleaned;
    const len = Math.min(base.length, 4 + Math.floor(rng() * 5)); // 4..8 chars
    return base.slice(0, len).replace(/[、,]+$/, '');
  }

  const punchy = clauses.filter((c) => c.length >= 5 && c.length <= 15);
  if (punchy.length > 0) {
    return punchy[Math.floor(rng() * punchy.length)];
  }

  const base = clauses[Math.floor(rng() * Math.max(1, clauses.length))] || cleaned;
  if (base.length <= 15) return base;
  const targetLen = 9 + Math.floor(rng() * 6); // 9..14 chars
  return base.slice(0, targetLen).replace(/[、,]+$/, '');
}

/**
 * Score a dialogue line in the final act of the scenario to pick the most memorable
 * closing punchline for the finale cut right before credits.
 */
function scoreFinaleDialogue(entry: MvDialogueEntry, totalCount: number): number {
  const cleaned = entry.text
    .replace(/\r?\n+/g, ' ')
    .replace(/^[「『（(]+|[」』）)]+$/g, '')
    .trim();
  let score = 0;

  // Favor expressive punctuation (exclamation, question, dramatic ellipsis)
  if (/[！!]/.test(cleaned)) score += 3.2;
  if (/[？?]/.test(cleaned)) score += 2.2;
  if (/[…・]{2,}|……/.test(cleaned)) score += 1.6;

  // Favor memorable mid-short length over tiny filler or overly verbose lines
  if (cleaned.length >= 6 && cleaned.length <= 24) {
    score += 2.5;
  } else if (cleaned.length >= 4 && cleaned.length <= 36) {
    score += 1.2;
  } else if (cleaned.length <= 3) {
    score -= 3.0;
  }

  // Penalize generic minimal backchannel responses
  if (/^(うん|ああ|はい|そう|ええ|へえ|まあ|よし|おっ|あっ)[。！？!?…]*$/.test(cleaned)) {
    score -= 4.0;
  }

  // Gentle bias toward the very end of the scenario
  const relativePos = totalCount > 1 ? entry.index / (totalCount - 1) : 1;
  score += relativePos * 2.0;

  return score;
}

/**
 * Pick an array of `cutCount` dialogue entries in chronological progression using
 * uniform sampling across the whole scenario (preventing opening bias), while guaranteeing
 * that the final cut features an impressive line from the ending/climax act.
 */
function sampleDialoguesForMv(
  dialogueSource: MvDialogueEntry[],
  cutCount: number
): (MvDialogueEntry | null)[] {
  if (cutCount <= 0) return [];
  if (dialogueSource.length === 0) {
    return Array.from({ length: cutCount }, () => null);
  }
  if (dialogueSource.length === 1) {
    return Array.from({ length: cutCount }, () => dialogueSource[0]);
  }

  // 1. Identify the finale line from the last ~25% of dialogue lines (minimum last 3 lines)
  const total = dialogueSource.length;
  const finaleWindowSize = Math.max(2, Math.min(total, Math.max(3, Math.ceil(total * 0.25))));
  const finaleWindowStart = Math.max(0, total - finaleWindowSize);

  let bestFinaleIdx = total - 1;
  let bestScore = -Infinity;
  for (let i = finaleWindowStart; i < total; i++) {
    const s = scoreFinaleDialogue(dialogueSource[i], total);
    if (s >= bestScore) {
      bestScore = s;
      bestFinaleIdx = i;
    }
  }
  const finaleEntry = dialogueSource[bestFinaleIdx];

  if (cutCount === 1) {
    return [finaleEntry];
  }

  // 2. Uniformly sample the remaining (cutCount - 1) cuts across [0 .. poolEnd] in strict story order
  const bodyCount = cutCount - 1;
  const poolEnd = Math.max(0, bestFinaleIdx - 1);
  const sampled: MvDialogueEntry[] = [];

  if (poolEnd === 0) {
    for (let i = 0; i < bodyCount; i++) {
      sampled.push(dialogueSource[0]);
    }
  } else {
    for (let i = 0; i < bodyCount; i++) {
      // Uniform spacing from index 0 up to poolEnd so opening, middle, and late acts are all covered
      const ratio = bodyCount === 1 ? 0 : i / (bodyCount - 1);
      const rawIdx = Math.round(ratio * poolEnd);
      const clampedIdx = Math.max(0, Math.min(poolEnd, rawIdx));
      sampled.push(dialogueSource[clampedIdx]);
    }
  }

  // 3. Always lock the memorable finale line into the final cut before credits
  sampled.push(finaleEntry);
  return sampled;
}

/**
 * Build a BPM-synced MV / Lyric Video plan when `tmp` is a valid positive number.
 */
export function buildMvPlan(
  scenario: ParsedScenario,
  config: ScenarioConfig,
  allConfigs: Record<string, ScenarioConfig> | undefined,
  requestedDurationSec: number,
  requestedBpm: number
): MvPlan {
  const bpm = Math.max(40, Math.min(300, requestedBpm));
  const beatSec = 60 / bpm;

  const totalDurationSec =
    Number.isFinite(requestedDurationSec) && requestedDurationSec > 0
      ? Math.max(10, Math.min(600, requestedDurationSec))
      : 45;

  // Target credits to occupy the final 5–6 seconds, snapping the final cut to an exact integer beat boundary
  const targetMainSec = Math.max(4, totalDurationSec - 5.5);
  let snappedMainBeats = Math.max(4, Math.round(targetMainSec / beatSec));
  let mainDurationSec = snappedMainBeats * beatSec;

  const minCredits = Math.min(4.8, totalDurationSec * 0.32);
  const maxCredits = Math.min(6.2, totalDurationSec * 0.48);
  while (totalDurationSec - mainDurationSec < minCredits && snappedMainBeats > 4) {
    snappedMainBeats -= 1;
    mainDurationSec = snappedMainBeats * beatSec;
  }
  while (
    totalDurationSec - mainDurationSec > maxCredits &&
    (snappedMainBeats + 1) * beatSec < totalDurationSec - 3.5
  ) {
    snappedMainBeats += 1;
    mainDurationSec = snappedMainBeats * beatSec;
  }

  const creditsDurationSec = Math.max(3.5, totalDurationSec - mainDurationSec);
  const fadeOutDurationSec = Math.min(1.25, creditsDurationSec * 0.26);

  const rng = createSeededRng(`MV2::${bpm}::${scenario.id}::${scenario.title}::${scenario.items.length}`);

  // 1. Collect used backgrounds AND map each character dialogue line to its active scene URL
  const usedBgUrls: string[] = [];
  const pushUniqueBg = (url: string | null | undefined) => {
    if (!url) return;
    if (!usedBgUrls.includes(url)) usedBgUrls.push(url);
  };

  let activeSceneUrl: string | null = config.scenes?.['標準'] || null;
  const dialogueSource: MvDialogueEntry[] = [];

  for (const item of scenario.items) {
    if (item.type === 'scene-change' && item.sceneName) {
      const resolvedUrl = resolveSceneUrl(item.sceneName, config, allConfigs);
      if (resolvedUrl) {
        activeSceneUrl = resolvedUrl;
        pushUniqueBg(resolvedUrl);
      }
      continue;
    }

    if (item.type === 'dialogue') {
      if (activeSceneUrl) pushUniqueBg(activeSceneUrl);
      // Strictly exclude narration (no speaker)
      if (!item.speaker || !item.speaker.trim()) continue;
      if (!item.text || !item.text.trim()) continue;
      const { charConfig } = resolveCharacterConfig(item.speaker, config, allConfigs);
      dialogueSource.push({
        index: dialogueSource.length,
        speaker: item.speaker.trim(),
        text: item.text.trim(),
        color: charConfig?.color || '#facc15',
        sceneUrl: activeSceneUrl,
      });
    }
  }

  if (usedBgUrls.length === 0) {
    pushUniqueBg(config.scenes?.['標準']);
    if (usedBgUrls.length === 0 && config.scenes) {
      pushUniqueBg(Object.values(config.scenes).find(Boolean));
    }
  }

  // 2. Collect deduplicated characters & cast names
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

  // 3. Generate musical bar-aligned beat patterns (1/2/4-beat cuts for dynamic pacing)
  //    Reserve the final 2 or 4 beats for a memorable closing "決めカット" before credits
  const finaleBeatHold: 2 | 4 = snappedMainBeats >= 12 ? 4 : snappedMainBeats >= 6 ? 2 : 2;
  const bodyBeatsTotal = Math.max(2, snappedMainBeats - finaleBeatHold);

  const barPatterns: (1 | 2 | 4)[][] = [
    [2, 2],
    [1, 1, 2],
    [2, 1, 1],
    [4],
    [1, 2, 1],
    [2, 2],
    [1, 1, 1, 1],
  ];

  const cutBeatsList: (1 | 2 | 4)[] = [];
  let beatsRemaining = bodyBeatsTotal;
  let patternCursor = 0;

  while (beatsRemaining > 0) {
    const pattern: (1 | 2 | 4)[] =
      patternCursor === 0
        ? [2, 2]
        : barPatterns[Math.floor(rng() * barPatterns.length)];
    patternCursor++;

    for (const b of pattern) {
      if (beatsRemaining <= 0) break;
      if (b <= beatsRemaining) {
        cutBeatsList.push(b);
        beatsRemaining -= b;
      } else if (beatsRemaining >= 2) {
        cutBeatsList.push(2);
        beatsRemaining -= 2;
      } else {
        cutBeatsList.push(1);
        beatsRemaining -= 1;
      }
    }
  }

  // Append the reserved finale beat hold as the final cut right before credits
  if (snappedMainBeats > bodyBeatsTotal) {
    cutBeatsList.push(finaleBeatHold);
  }

  const totalMainBeats = cutBeatsList.reduce((acc, b) => acc + b, 0);
  mainDurationSec = totalMainBeats * beatSec;

  // 4. Assign balanced MV cut composition patterns (A: ~55% char+lyric, B: ~23% bg+lyric, C: ~19% char-only)
  //    Guarantee finale cut is ALWAYS Pattern A (or Pattern B if no character sprites exist)
  const hasChars = characterSprites.length > 0;
  const compositions: MvCutComposition[] = [];
  let charLyricStreak = 0;

  for (let idx = 0; idx < cutBeatsList.length; idx++) {
    const isFirst = idx === 0;
    const isLast = idx === cutBeatsList.length - 1;
    let comp: MvCutComposition;

    if (!hasChars) {
      comp = 'bg-lyric';
    } else if (isLast) {
      // Finale cut MUST be Pattern A (or B), never Pattern C
      comp = 'char-lyric';
    } else if (isFirst) {
      comp = rng() < 0.72 ? 'char-lyric' : 'bg-lyric';
    } else {
      const prev = compositions[idx - 1];
      if (prev === 'char-only') {
        // Never chain two lyric-less breathers back-to-back
        comp = rng() < 0.7 ? 'char-lyric' : 'bg-lyric';
      } else if (prev === 'bg-lyric') {
        // Never chain two character-less cuts back-to-back
        comp = rng() < 0.74 ? 'char-lyric' : 'char-only';
      } else if (charLyricStreak >= 3) {
        // Force visual breathing room after 3 consecutive Pattern A cuts
        comp = rng() < 0.56 ? 'bg-lyric' : 'char-only';
      } else {
        const roll = rng();
        if (roll < 0.56) {
          comp = 'char-lyric';
        } else if (roll < 0.8) {
          comp = 'bg-lyric';
        } else {
          comp = 'char-only';
        }
      }
    }

    if (comp === 'char-lyric') {
      charLyricStreak++;
    } else {
      charLyricStreak = 0;
    }
    compositions.push(comp);
  }

  // 5. Uniformly sample dialogues across ONLY lyric-bearing cuts (Pattern A & B)
  //    so zero lines are skipped and the final cut always receives the memorable finale line
  const lyricCutIndices: number[] = [];
  compositions.forEach((c, idx) => {
    if (c !== 'char-only') lyricCutIndices.push(idx);
  });
  const sampledLyricDialogues = sampleDialoguesForMv(dialogueSource, lyricCutIndices.length);
  const dialogueByCutIndex = new Map<number, MvDialogueEntry | null>();
  lyricCutIndices.forEach((cutIdx, slotIdx) => {
    dialogueByCutIndex.set(cutIdx, sampledLyricDialogues[slotIdx] || null);
  });

  const transitions: MvBgTransition[] = [
    'hard-cut',
    'diagonal-left',
    'diagonal-right',
    'slide-left',
    'slide-right',
    'slide-up',
  ];
  const impactModes: MvImpactFx[] = ['flash', 'zoom-punch', 'shake', 'flash-shake'];
  const lyricStyles: MvLyricStyle[] = ['slant-slam', 'fast-slide', 'vertical-cutin'];
  const charPresets: MvCharPreset[] = [
    'left',
    'right',
    'center',
    'closeup-left',
    'closeup-right',
    'closeup-center',
  ];

  const cuts: MvBeatCut[] = [];
  let cursorBeat = 0;
  let prevBgUrl: string | null = null;
  let prevCharIdx = -1;
  let prevCharPreset: MvCharPreset | null = null;

  cutBeatsList.forEach((beatCount, idx) => {
    const isFinaleCut = idx === cutBeatsList.length - 1;
    const composition = compositions[idx];
    const showChar = composition !== 'bg-lyric';
    const showLyric = composition !== 'char-only';

    const startBeat = cursorBeat;
    const endBeat = cursorBeat + beatCount;
    const startSec = startBeat * beatSec;
    const endSec = endBeat * beatSec;
    cursorBeat = endBeat;

    // For Pattern C ('char-only'), reference nearest chronological dialogue strictly for matching scene & speaker
    const fallbackChronoDlg =
      dialogueSource.length > 0
        ? dialogueSource[
            Math.min(
              dialogueSource.length - 1,
              Math.round((idx / Math.max(1, cutBeatsList.length - 1)) * (dialogueSource.length - 1))
            )
          ]
        : null;
    const dlgItem = showLyric ? dialogueByCutIndex.get(idx) || null : fallbackChronoDlg;

    // Choose background: prefer the dialogue's chronological scene, rotating if consecutive scenes are identical and >= 2 scenes exist
    let bgUrl = dlgItem?.sceneUrl || (usedBgUrls.length > 0 ? usedBgUrls[idx % usedBgUrls.length] : '');
    if (usedBgUrls.length > 1 && bgUrl === prevBgUrl && !isFinaleCut) {
      const currentBgIdx = usedBgUrls.indexOf(bgUrl);
      bgUrl = usedBgUrls[(currentBgIdx + 1 + (idx % (usedBgUrls.length - 1))) % usedBgUrls.length];
    }

    // Choose character only when Pattern A ('char-lyric') or Pattern C ('char-only')
    let selectedChar: CharacterConfig | null = null;
    let charPreset: MvCharPreset = 'center';
    let enterFrom: 'left' | 'right' | 'bottom' | 'zoom' = 'zoom';
    let closeupScale = 1.0;

    if (showChar) {
      if (dlgItem) {
        const resolved = resolveCharacterConfig(dlgItem.speaker, config, allConfigs).charConfig;
        if (resolved?.avatarUrl) {
          selectedChar = resolved;
        }
      }
      if (!selectedChar && characterSprites.length > 0) {
        const nextCharIdx = (prevCharIdx + 1) % characterSprites.length;
        selectedChar = characterSprites[nextCharIdx];
        prevCharIdx = nextCharIdx;
      }

      if (isFinaleCut) {
        charPreset = 'closeup-center';
      } else if (composition === 'char-only') {
        // Breather cuts shine with dramatic center or close-up character silhouettes
        const breatherPresets: MvCharPreset[] = [
          'center',
          'closeup-center',
          'closeup-left',
          'closeup-right',
        ];
        const candidates = breatherPresets.filter((p) => p !== prevCharPreset);
        charPreset = candidates[Math.floor(rng() * candidates.length)];
      } else {
        const candidates = charPresets.filter((p) => p !== prevCharPreset);
        charPreset = candidates[Math.floor(rng() * candidates.length)];
      }
      prevCharPreset = charPreset;

      const isCloseup = charPreset.startsWith('closeup-');
      closeupScale = isFinaleCut
        ? 1.52
        : isCloseup
          ? Number((1.38 + rng() * 0.16).toFixed(2))
          : 1.0;

      if (isCloseup) {
        enterFrom =
          rng() < 0.65 || isFinaleCut
            ? 'zoom'
            : charPreset === 'closeup-left'
              ? 'left'
              : charPreset === 'closeup-right'
                ? 'right'
                : 'bottom';
      } else if (charPreset === 'left') {
        enterFrom = rng() < 0.65 ? 'left' : 'bottom';
      } else if (charPreset === 'right') {
        enterFrom = rng() < 0.65 ? 'right' : 'bottom';
      } else {
        enterFrom = rng() < 0.55 ? 'bottom' : 'zoom';
      }
    }

    // Choose lyric style & position only when Pattern A ('char-lyric') or Pattern B ('bg-lyric')
    const style: MvLyricStyle = isFinaleCut
      ? 'slant-slam'
      : lyricStyles[(idx + Math.floor(rng() * 2)) % lyricStyles.length];

    const lyricText =
      showLyric && dlgItem
        ? excerptMvLyric(dlgItem.text, rng, style === 'vertical-cutin')
        : '';

    let anchorX: 'left' | 'center' | 'right' = 'center';
    let anchorY: 'top' | 'center' | 'bottom' = 'center';
    let verticalSide: 'left' | 'right' = 'left';
    let slideDir: 1 | -1 = 1;

    if (isFinaleCut) {
      anchorX = 'center';
      anchorY = showChar ? 'bottom' : 'center';
      verticalSide = 'right';
      slideDir = 1;
    } else if (composition === 'bg-lyric') {
      // Pattern B: no character on screen -> command the open center of the scenery!
      anchorX = 'center';
      anchorY = 'center';
      verticalSide = idx % 2 === 0 ? 'left' : 'right';
      slideDir = idx % 2 === 0 ? 1 : -1;
    } else if (charPreset === 'left' || charPreset === 'closeup-left') {
      anchorX = style === 'slant-slam' && rng() < 0.35 ? 'center' : 'right';
      anchorY = rng() < 0.45 ? 'center' : rng() < 0.72 ? 'top' : 'bottom';
      verticalSide = 'right';
      slideDir = -1;
    } else if (charPreset === 'right' || charPreset === 'closeup-right') {
      anchorX = style === 'slant-slam' && rng() < 0.35 ? 'center' : 'left';
      anchorY = rng() < 0.45 ? 'center' : rng() < 0.72 ? 'top' : 'bottom';
      verticalSide = 'left';
      slideDir = 1;
    } else {
      anchorX = 'center';
      anchorY = rng() < 0.62 ? 'bottom' : 'top';
      verticalSide = idx % 2 === 0 ? 'left' : 'right';
      slideDir = idx % 2 === 0 ? 1 : -1;
    }

    const bgTransition: MvBgTransition =
      idx === 0
        ? 'hard-cut'
        : isFinaleCut
          ? 'hard-cut'
          : beatCount === 1
            ? rng() < 0.6
              ? 'hard-cut'
              : transitions[1 + Math.floor(rng() * (transitions.length - 1))]
            : transitions[Math.floor(rng() * transitions.length)];

    const impactFx: MvImpactFx =
      idx === 0
        ? 'flash'
        : isFinaleCut
          ? 'flash-shake'
          : beatCount === 1
            ? rng() < 0.5
              ? 'flash-shake'
              : 'flash'
            : impactModes[Math.floor(rng() * impactModes.length)];

    cuts.push({
      id: `mv-cut-${idx}`,
      index: idx,
      startBeat,
      endBeat,
      startSec,
      endSec,
      beatCount,
      isFinaleCut,
      composition,
      bgUrl,
      prevBgUrl,
      bgTransition,
      impactFx,
      zoomDir: idx % 2 === 0 ? 1 : -1,
      panDirX: (rng() - 0.5) * 4.0,
      panDirY: (rng() - 0.5) * 2.5,
      character:
        showChar && selectedChar
          ? {
              key: selectedChar.key,
              displayName: selectedChar.displayName,
              avatarUrl: selectedChar.avatarUrl,
              color: selectedChar.color,
              preset: charPreset,
              enterFrom,
              closeupScale,
            }
          : null,
      lyric:
        showLyric && lyricText && dlgItem
          ? {
              text: lyricText,
              speaker: dlgItem.speaker,
              style,
              accentColor: dlgItem.color,
              tiltDeg: isFinaleCut
                ? -2
                : style === 'slant-slam'
                  ? rng() < 0.5
                    ? -5
                    : 4
                  : 0,
              anchorX,
              anchorY,
              slideDir,
              verticalSide,
            }
          : null,
    });

    prevBgUrl = bgUrl;
  });

  // 5. Ambient subtle flowing background text layer (uniformly sampled across the whole scenario)
  const ambientTracks: EndingDialogueTrack[] = [];
  if (dialogueSource.length > 0) {
    const ambientCount = Math.min(30, Math.max(12, Math.round(mainDurationSec / 1.5)));
    const hLanes = [10, 26, 44, 62, 78, 18, 52, 70];
    const vLanes = [8, 22, 38, 54, 70, 86, 15, 62];

    for (let i = 0; i < ambientCount; i++) {
      // Uniform index across the full dialogue array
      const uniformRatio = ambientCount > 1 ? i / (ambientCount - 1) : 0;
      const srcIdx = Math.min(
        dialogueSource.length - 1,
        Math.round(uniformRatio * (dialogueSource.length - 1))
      );
      const src = dialogueSource[srcIdx];
      const text = excerptDialogueText(src.text, rng);
      if (!text) continue;

      const orientation: EndingTextOrientation = i % 2 === 0 ? 'horizontal' : 'vertical';
      const sizeTier: EndingFontSizeTier = i % 3 === 0 ? 'lg' : i % 3 === 1 ? 'md' : 'sm';
      const travelSec = Math.max(4.5, (6.5 + rng() * 5.0) * Math.min(1.2, 120 / bpm));
      const opacity = Number((0.16 + rng() * 0.18).toFixed(2));
      const lanePercent =
        orientation === 'horizontal'
          ? hLanes[i % hLanes.length]
          : vLanes[i % vLanes.length];

      const spanStart = -2.0;
      const spanEnd = Math.max(1, mainDurationSec - 2.0);
      const startSec = spanStart + uniformRatio * (spanEnd - spanStart);

      ambientTracks.push({
        id: `mv-ambient-${i}`,
        text,
        speaker: src.speaker,
        orientation,
        sizeTier,
        opacity,
        lanePercent,
        startSec,
        travelSec,
        direction: orientation === 'horizontal' ? -1 : rng() < 0.5 ? -1 : 1,
      });
    }
  }

  const preloadSet = new Set<string>();
  usedBgUrls.forEach((u) => preloadSet.add(u));
  characterSprites.forEach((c) => {
    if (c.avatarUrl) preloadSet.add(c.avatarUrl);
  });

  return {
    bpm,
    beatSec,
    totalMainBeats,
    totalDurationSec,
    creditsDurationSec,
    fadeOutDurationSec,
    mainDurationSec,
    cuts,
    ambientTracks,
    castNames,
    preloadUrls: Array.from(preloadSet),
  };
}

