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

export type EndingDepthPlane = 'near' | 'far';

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
  isClosingLine?: boolean;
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
  depthPlane: EndingDepthPlane;
}

export interface EndingAmbientParticle {
  id: string;
  xStartPercent: number;
  yStartPercent: number;
  driftXPercent: number;
  driftYPercent: number;
  sizePx: number;
  blurPx: number;
  maxOpacity: number;
  pulsePhase: number;
  pulseSpeed: number;
  tint: string;
}

export interface EndingPlan {
  totalDurationSec: number;
  creditsDurationSec: number;
  fadeOutDurationSec: number;
  mainDurationSec: number;
  slowdownWindowSec: number;
  backgrounds: EndingBackgroundSlide[];
  dialogueTracks: EndingDialogueTrack[];
  characterTracks: EndingCharacterTrack[];
  ambientParticles: EndingAmbientParticle[];
  castNames: string[];
  preloadUrls: string[];
  preloadBgUrls: string[];
  preloadCharUrls: string[];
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

  // Schedule Layer 3 character glides with staggered near/far parallax planes
  const characterTracks: EndingCharacterTrack[] = [];
  if (characterSprites.length > 0) {
    // Repeat sprites cleanly if mainDuration is long and cast is small (1–2 chars)
    const desiredPasses =
      characterSprites.length === 1
        ? Math.max(2, Math.min(4, Math.round(mainDurationSec / 14)))
        : characterSprites.length === 2 && mainDurationSec >= 28
          ? 2
          : 1;

    const paradeList: CharacterConfig[] = [];
    for (let p = 0; p < desiredPasses; p++) {
      characterSprites.forEach((c) => paradeList.push(c));
    }

    const count = paradeList.length;
    // Space entries with staggered timing so near (larger/faster) & far (smaller/slower) weave cleanly
    const strideSec = mainDurationSec / Math.max(1, count);
    const baseTravelSec = Math.min(20, Math.max(12, strideSec * 1.42));

    paradeList.forEach((char, idx) => {
      // Alternate foreground ('near') and background ('far') depth planes for unmistakable stereo depth
      const depthPlane: EndingDepthPlane = idx % 2 === 0 ? 'near' : 'far';
      const isNear = depthPlane === 'near';

      // Foreground moves slightly faster & sits lower/larger; midground moves slower & sits higher/smaller
      const travelSec = Number(
        (isNear ? baseTravelSec * 0.92 : baseTravelSec * 1.2).toFixed(2)
      );
      const scale = isNear
        ? Number((1.06 + rng() * 0.08).toFixed(2))
        : Number((0.78 + rng() * 0.06).toFixed(2));
      const bottomOffsetPx = isNear
        ? Math.round(6 + rng() * 14)
        : Math.round(54 + rng() * 26);

      // Stagger start times slightly between near/far planes to accentuate optical parallax
      const planeLag = isNear ? -baseTravelSec * 0.1 : strideSec * 0.14 - baseTravelSec * 0.06;
      const startSec = idx === 0 ? -travelSec * 0.1 : idx * strideSec + planeLag;

      characterTracks.push({
        id: `char-track-${idx}-${char.key}`,
        key: char.key,
        displayName: char.displayName,
        avatarUrl: char.avatarUrl,
        color: char.color,
        startSec,
        travelSec,
        bottomOffsetPx,
        direction: -1, // Unified right-to-left parade with parallax overtake
        scale,
        depthPlane,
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

    const slowdownWindowSec = Math.min(5.2, Math.max(2.6, mainDurationSec * 0.16));
    const regularSpanEnd = Math.max(2, mainDurationSec - slowdownWindowSec - 1.2);

    for (let i = 0; i < targetTrackCount; i++) {
      const sample = rawExcerpts[i % rawExcerpts.length];
      const isLastTrack = i === targetTrackCount - 1;

      // Interleave horizontal & vertical (~55% horizontal, ~45% vertical), keeping closing line horizontal for serene readability
      const orientation: EndingTextOrientation = isLastTrack
        ? 'horizontal'
        : i % 2 === 0
          ? 'horizontal'
          : 'vertical';

      // Weighted random font size: small (35%), medium (42%), large (23%)
      const sizeRoll = rng();
      const sizeTier: EndingFontSizeTier = isLastTrack
        ? 'lg'
        : sizeRoll < 0.35
          ? sizeTiers[0]
          : sizeRoll < 0.77
            ? sizeTiers[1]
            : sizeTiers[2];

      // Larger text drifts slightly slower and softer for cinematic parallax depth
      const baseSpeed =
        sizeTier === 'lg'
          ? 14.5 + rng() * 4.5
          : sizeTier === 'md'
            ? 11.5 + rng() * 4.0
            : 9.2 + rng() * 3.8;
      const travelSec = isLastTrack
        ? Math.min(mainDurationSec * 0.55, Math.max(8.5, slowdownWindowSec * 2.15))
        : Math.min(mainDurationSec * 0.72, Math.max(6.5, baseSpeed));

      const opacity = isLastTrack
        ? 0.92
        : sizeTier === 'lg'
          ? Number((0.36 + rng() * 0.22).toFixed(2))
          : sizeTier === 'md'
            ? Number((0.5 + rng() * 0.26).toFixed(2))
            : Number((0.6 + rng() * 0.26).toFixed(2));

      let lanePercent: number;
      if (isLastTrack) {
        lanePercent = 43;
      } else if (orientation === 'horizontal') {
        lanePercent = horizontalLanes[hLaneIdx % horizontalLanes.length] + (rng() * 5 - 2.5);
        hLaneIdx++;
      } else {
        lanePercent = verticalLanes[vLaneIdx % verticalLanes.length] + (rng() * 4 - 2);
        vLaneIdx++;
      }
      lanePercent = Math.max(10, Math.min(86, lanePercent));

      // Distribute regular tracks up to the slowdown window; anchor the final closing line right into the lingering finale
      const spanStart = -Math.min(3.0, travelSec * 0.28);
      const regularCount = Math.max(1, targetTrackCount - 1);
      const baseProgress = regularCount > 1 ? i / (regularCount - 1) : 0;
      const jitter = (rng() - 0.5) * (regularSpanEnd / Math.max(1, regularCount)) * 0.45;
      const startSec = isLastTrack
        ? Math.max(0, mainDurationSec - travelSec * 0.62)
        : spanStart + baseProgress * Math.max(1, regularSpanEnd - spanStart) + jitter;

      const direction: 1 | -1 = orientation === 'horizontal' ? -1 : rng() < 0.7 ? -1 : 1;

      // For the final closing track, pick the very last dialogue excerpt in the scenario for narrative resonance
      const finalSample = isLastTrack ? rawExcerpts[rawExcerpts.length - 1] : sample;

      dialogueTracks.push({
        id: `dlg-track-${i}`,
        text: finalSample.text,
        speaker: finalSample.speaker,
        orientation,
        sizeTier,
        opacity,
        lanePercent,
        startSec,
        travelSec,
        direction,
        isClosingLine: isLastTrack,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Generate a delicate handful (12) of foreground bokeh light & dust particles
  // ---------------------------------------------------------------------------
  const particleTints = ['#ffffff', '#fff7e6', '#e8f1ff', '#ffeed6'];
  const ambientParticles: EndingAmbientParticle[] = [];
  const particleCount = 12;

  for (let i = 0; i < particleCount; i++) {
    const isBokehOrb = i % 3 === 0;
    ambientParticles.push({
      id: `ed-particle-${i}`,
      xStartPercent: Number((8 + rng() * 94).toFixed(1)),
      yStartPercent: Number((14 + rng() * 76).toFixed(1)),
      driftXPercent: Number((-18 - rng() * 24).toFixed(1)),
      driftYPercent: Number((-10 - rng() * 18).toFixed(1)),
      sizePx: isBokehOrb ? Math.round(14 + rng() * 16) : Math.round(4 + rng() * 5),
      blurPx: isBokehOrb ? Number((2.2 + rng() * 2.8).toFixed(1)) : Number((0.6 + rng() * 0.9).toFixed(1)),
      maxOpacity: isBokehOrb
        ? Number((0.14 + rng() * 0.14).toFixed(2))
        : Number((0.22 + rng() * 0.18).toFixed(2)),
      pulsePhase: Number((rng() * Math.PI * 2).toFixed(2)),
      pulseSpeed: Number((0.45 + rng() * 0.55).toFixed(2)),
      tint: particleTints[i % particleTints.length],
    });
  }

  const slowdownWindowSec = Math.min(5.2, Math.max(2.6, mainDurationSec * 0.16));

  // Unique URLs to preload before starting the recording timeline
  const preloadBgSet = new Set<string>();
  const preloadCharSet = new Set<string>();
  const preloadSet = new Set<string>();
  usedBgUrls.forEach((u) => {
    preloadBgSet.add(u);
    preloadSet.add(u);
  });
  characterSprites.forEach((c) => {
    if (c.avatarUrl) {
      preloadCharSet.add(c.avatarUrl);
      preloadSet.add(c.avatarUrl);
    }
  });

  return {
    totalDurationSec,
    creditsDurationSec,
    fadeOutDurationSec,
    mainDurationSec,
    slowdownWindowSec,
    backgrounds,
    dialogueTracks,
    characterTracks,
    ambientParticles,
    castNames,
    preloadUrls: Array.from(preloadSet),
    preloadBgUrls: Array.from(preloadBgSet),
    preloadCharUrls: Array.from(preloadCharSet),
  };
}

// =============================================================================
// MV MODE (BPM-Synced Lyric Video when ?mode=ending&tmp=XX or ?mode=all&tmp=XX)
// =============================================================================

export type MvBgTransition =
  | 'hard-cut'
  | 'crossfade'
  | 'diagonal-left'
  | 'diagonal-right'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up';

export type MvImpactFx = 'none' | 'flash' | 'zoom-punch' | 'shake' | 'flash-shake';

export type MvLyricStyle = 'slant-slam' | 'fast-slide' | 'vertical-cutin';

export type MvCharPreset =
  | 'left'
  | 'right'
  | 'center'
  | 'closeup-left'
  | 'closeup-right'
  | 'closeup-center'
  | 'silhouette'
  | 'wide';

export type MvPhase =
  | 'short'
  | 'intro'
  | 'verse'
  | 'chorus'
  | 'interlude'
  | 'outro-finale';

/**
 * MV cut composition patterns for dynamic visual pacing ("間 / 余白"):
 * - 'char-lyric'  (Pattern A): Character + Kinetic Lyric cut-in
 * - 'bg-lyric'    (Pattern B): Scenery/Background + Large Hero Lyric only
 * - 'char-only'   (Pattern C): Character + Background only (visual breather)
 * - 'intro-title' (Full-version Intro): Title + Atmospheric Scenery / restrained silhouette
 * - 'interlude'   (Full-version Interlude): Quiet Background + Character + Ambient flowing text only
 */
export type MvCutComposition =
  | 'char-lyric'
  | 'bg-lyric'
  | 'bg-only'
  | 'char-only'
  | 'intro-title'
  | 'interlude';

export interface MvLyricOverlay {
  text: string;
  speaker: string;
  style: MvLyricStyle;
  accentColor: string;
  tiltDeg: number;
  anchorX: 'left' | 'center' | 'right';
  anchorY: 'top' | 'center' | 'bottom';
  slideDir: 1 | -1;
  verticalSide: 'left' | 'right';
}

export interface MvBeatCut {
  id: string;
  index: number;
  startBeat: number;
  endBeat: number;
  startSec: number;
  endSec: number;
  beatCount: number;
  phase: MvPhase;
  isFinaleCut: boolean;
  composition: MvCutComposition;
  introTitle: {
    title: string;
    subtitle?: string;
  } | null;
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
  lyric: MvLyricOverlay | null;
  /** Optional second phrase switched smoothly on the midpoint beat of an 8-beat calm Short MV cut */
  secondaryLyric?: MvLyricOverlay | null;
}

export interface MvPlan {
  bpm: number;
  beatSec: number;
  isFullVersion: boolean;
  totalMainBeats: number;
  totalDurationSec: number;
  creditsDurationSec: number;
  fadeOutDurationSec: number;
  mainDurationSec: number;
  cuts: MvBeatCut[];
  ambientTracks: EndingDialogueTrack[];
  castNames: string[];
  preloadUrls: string[];
  preloadBgUrls: string[];
  preloadCharUrls: string[];
}

interface MvDialogueEntry {
  index: number;
  speaker: string;
  text: string;
  color: string;
  sceneUrl: string | null;
}

interface MvPhraseCandidate {
  dialogueIndex: number;
  phraseOrder: number;
  speaker: string;
  text: string;
  color: string;
  sceneUrl: string | null;
  score: number;
  isIdeal: boolean;
}

const MV_PHRASE_MIN_LEN = 4;
const MV_PHRASE_MAX_LEN = 18;

const BACKCHANNEL_CORE_RE =
  /^(?:うん|うーん|ああ|あー|はい|そう|ええ|えー|えっ|へえ|へー|まあ|よし|おっ|あっ|ふーん|なるほど|えっと|あの|その|ほら|ねえ|なあ|おい|む|ぐっ|うっ|くっ|はあ|ふう|はっ|ん|え|あ|お)+$/;

/** Strip outer brackets/quotes and normalize whitespace within a single line */
function cleanDialogueSegment(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[「『（(【\s]+/, '')
    .replace(/[」』）)】\s]+$/, '')
    .replace(/^[、。,\s]+/, '')
    .trim();
}

/** Detect meaningless short interjections or pure-punctuation filler */
function isBackchannelOrFiller(text: string): boolean {
  const core = text.replace(/[。、！？!?…・ーっッ\s「」『』（）()]+/g, '');
  if (core.length < 3) return true;
  if (BACKCHANNEL_CORE_RE.test(core)) return true;
  return false;
}

/**
 * Split a non-narration dialogue into natural sentence/phrase units using
 * newlines and Japanese punctuation (。！？、…).
 * Strictly NEVER truncates text mid-word via substring/slice.
 */
function extractNaturalPhrasesFromDialogue(
  rawText: string
): { text: string; isSentence: boolean }[] {
  const lines = rawText
    .split(/\r?\n+/)
    .map((line) => cleanDialogueSegment(line))
    .filter((line) => line.length > 0);

  const results: { text: string; isSentence: boolean }[] = [];
  const seen = new Set<string>();

  const pushUnique = (candidate: string, isSentence: boolean) => {
    const normalized = candidate
      .replace(/^[、。,\s]+/, '')
      .replace(/[、,]+$/, '')
      .trim();
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    results.push({ text: normalized, isSentence });
  };

  for (const line of lines) {
    // 1. Split into sentence units keeping trailing punctuation clusters (。！？!?…) intact
    const sentences =
      line.match(/(?:[…・]+)?[^。！？!?…]+(?:[。！？!?…]+)?/g) || [line];

    for (const rawSentence of sentences) {
      const sentence = rawSentence
        .replace(/^[、。,\s]+/, '')
        .replace(/[、,]+$/, '')
        .trim();
      if (!sentence) continue;

      const hasComma = sentence.includes('、');

      if (sentence.length <= MV_PHRASE_MAX_LEN) {
        // Complete sentence already within the ideal max length — keep whole!
        pushUnique(sentence, true);
      }

      // 2. Also split on `、` into clean phrase units (essential when sentence > 18 chars,
      //    and also captures punchy ！/？ ending clauses inside medium sentences)
      if (hasComma) {
        const clauses = sentence
          .split('、')
          .map((c) => c.replace(/^[、。,\s]+/, '').replace(/[、,]+$/, '').trim())
          .filter((c) => c.length > 0);

        for (const clause of clauses) {
          if (sentence.length > MV_PHRASE_MAX_LEN || /[！？!?]$/.test(clause)) {
            pushUnique(clause, false);
          }
        }
      }
    }
  }

  return results;
}

/** Score a natural phrase candidate for MV cut-in impact */
function scoreMvPhrase(text: string, isSentence: boolean): number {
  let score = 0;

  // Strongly prioritize emotional phrases ending with ！ or ？
  if (/(?:！？|？！|!\?|\?!)$/.test(text)) {
    score += 6.2;
  } else if (/[！!]$/.test(text)) {
    score += 5.5;
  } else if (/[？?]$/.test(text)) {
    score += 4.5;
  } else if (/[！？!?]/.test(text)) {
    score += 2.0;
  } else if (/[…・]{2,}$|…$/.test(text)) {
    score += 1.8;
  }

  // Prefer self-contained complete sentences over comma-split half-clauses
  if (isSentence) {
    score += 2.2;
  }

  // Ideal MV readability window (6–14 chars is instant; 4–18 chars is solid)
  if (text.length >= 6 && text.length <= 14) {
    score += 2.0;
  } else if (text.length >= MV_PHRASE_MIN_LEN && text.length <= MV_PHRASE_MAX_LEN) {
    score += 1.0;
  } else {
    score -= 3.0;
  }

  if (isBackchannelOrFiller(text)) {
    score -= 8.0;
  }

  return score;
}

/**
 * Build the prioritized MV phrase pool from all non-narration dialogues:
 * - Strictly prefers 4–18 char natural phrases (excluding short backchannels),
 *   prioritizing emotional ！/？ punchlines.
 * - Only if ideal phrases are fewer than `minNeededCount`, supplements with
 *   shorter intact original dialogues (never truncated).
 */
function buildMvPhrasePool(
  dialogueSource: MvDialogueEntry[],
  minNeededCount: number
): MvPhraseCandidate[] {
  const idealCandidates: MvPhraseCandidate[] = [];
  const coveredDialogueIndices = new Set<number>();

  dialogueSource.forEach((entry) => {
    const phrases = extractNaturalPhrasesFromDialogue(entry.text);
    const validIdeal = phrases
      .filter(
        (p) =>
          p.text.length >= MV_PHRASE_MIN_LEN &&
          p.text.length <= MV_PHRASE_MAX_LEN &&
          !isBackchannelOrFiller(p.text)
      )
      .map((p, pIdx) => ({
        dialogueIndex: entry.index,
        phraseOrder: pIdx,
        speaker: entry.speaker,
        text: p.text,
        color: entry.color,
        sceneUrl: entry.sceneUrl,
        score: scoreMvPhrase(p.text, p.isSentence),
        isIdeal: true,
      }));

    if (validIdeal.length > 0) {
      coveredDialogueIndices.add(entry.index);
      idealCandidates.push(...validIdeal);
    }
  });

  // Rule 4: Only when ideal 4–18 char phrases are insufficient, supplement with
  // shorter original dialogues kept completely intact (zero substring/slice)
  if (idealCandidates.length >= Math.max(1, minNeededCount)) {
    return idealCandidates;
  }

  const shortage = Math.max(1, minNeededCount) - idealCandidates.length;
  const fallbackPool: MvPhraseCandidate[] = [];

  dialogueSource.forEach((entry) => {
    if (coveredDialogueIndices.has(entry.index)) return;
    const intact = cleanDialogueSegment(entry.text.replace(/\r?\n+/g, ' '));
    if (!intact) return;
    fallbackPool.push({
      dialogueIndex: entry.index,
      phraseOrder: 0,
      speaker: entry.speaker,
      text: intact,
      color: entry.color,
      sceneUrl: entry.sceneUrl,
      score: scoreMvPhrase(intact, true) - intact.length * 0.12,
      isIdeal: false,
    });
  });

  // Prefer shorter intact original dialogues first (never truncating any line)
  fallbackPool.sort((a, b) => {
    const aBack = isBackchannelOrFiller(a.text) ? 1 : 0;
    const bBack = isBackchannelOrFiller(b.text) ? 1 : 0;
    if (aBack !== bBack) return aBack - bBack;
    if (a.text.length !== b.text.length) return a.text.length - b.text.length;
    return b.score - a.score;
  });

  const combined = [...idealCandidates, ...fallbackPool.slice(0, shortage)];
  // Restore strict chronological story order
  combined.sort((a, b) =>
    a.dialogueIndex !== b.dialogueIndex
      ? a.dialogueIndex - b.dialogueIndex
      : a.phraseOrder - b.phraseOrder
  );

  // Ultimate safety fallback if every single dialogue was filtered as empty
  if (combined.length === 0 && dialogueSource.length > 0) {
    return dialogueSource
      .map((entry) => {
        const intact = cleanDialogueSegment(entry.text.replace(/\r?\n+/g, ' '));
        if (!intact) return null;
        return {
          dialogueIndex: entry.index,
          phraseOrder: 0,
          speaker: entry.speaker,
          text: intact,
          color: entry.color,
          sceneUrl: entry.sceneUrl,
          score: scoreMvPhrase(intact, true),
          isIdeal: false,
        };
      })
      .filter((x): x is MvPhraseCandidate => x !== null);
  }

  return combined;
}

/**
 * Pick the single most memorable closing punchline from the final ~25% of the pool.
 */
function pickFinalePhrase(
  pool: MvPhraseCandidate[],
  totalDialogues: number
): { candidate: MvPhraseCandidate; index: number } | null {
  if (pool.length === 0) return null;
  const finaleWindowSize = Math.max(2, Math.min(pool.length, Math.max(3, Math.ceil(pool.length * 0.25))));
  const finaleWindowStart = Math.max(0, pool.length - finaleWindowSize);

  let bestIdx = pool.length - 1;
  let bestScore = -Infinity;
  for (let i = finaleWindowStart; i < pool.length; i++) {
    const item = pool[i];
    const relPos = totalDialogues > 1 ? item.dialogueIndex / (totalDialogues - 1) : 1;
    const finalScore = item.score + (item.isIdeal ? 4.0 : 0) + relPos * 2.2;
    if (finalScore >= bestScore) {
      bestScore = finalScore;
      bestIdx = i;
    }
  }
  return { candidate: pool[bestIdx], index: bestIdx };
}

/**
 * Uniformly sample `count` phrases across a chronological slice, selecting the highest-scoring
 * (emotional ！/？ punchline) phrase inside each story window while avoiding duplicate text.
 */
function samplePhrasesChronologically(
  pool: MvPhraseCandidate[],
  count: number
): (MvPhraseCandidate | null)[] {
  if (count <= 0) return [];
  if (pool.length === 0) return Array.from({ length: count }, () => null);
  if (pool.length === 1) return Array.from({ length: count }, () => pool[0]);

  const usedTexts = new Set<string>();
  const usedDialogues = new Set<number>();
  const sampled: MvPhraseCandidate[] = [];

  for (let i = 0; i < count; i++) {
    const winStart = Math.floor((i * pool.length) / count);
    const winEnd = Math.max(winStart, Math.floor(((i + 1) * pool.length) / count) - 1);

    let best: MvPhraseCandidate | null = null;
    let bestScore = -Infinity;

    for (let j = winStart; j <= winEnd && j < pool.length; j++) {
      const c = pool[j];
      const dupTextPenalty = usedTexts.has(c.text) ? -12 : 0;
      const dupDlgPenalty = usedDialogues.has(c.dialogueIndex) ? -3.5 : 0;
      const idealBonus = c.isIdeal ? 4.0 : 0;
      const s = c.score + idealBonus + dupTextPenalty + dupDlgPenalty;
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }

    if (!best) {
      const fallbackIdx = Math.min(pool.length - 1, winStart);
      best = pool[fallbackIdx];
    }

    usedTexts.add(best.text);
    usedDialogues.add(best.dialogueIndex);
    sampled.push(best);
  }

  return sampled;
}

/**
 * Sample `cutCount` MV phrases in chronological progression with a guaranteed
 * emotional closing punchline on the final cut before credits.
 */
function samplePhrasesForShortMv(
  pool: MvPhraseCandidate[],
  cutCount: number,
  totalDialogues: number
): (MvPhraseCandidate | null)[] {
  if (cutCount <= 0) return [];
  const finalePick = pickFinalePhrase(pool, totalDialogues);
  if (!finalePick) return Array.from({ length: cutCount }, () => null);
  if (cutCount === 1) return [finalePick.candidate];

  const bodyPool = pool.slice(0, Math.max(1, finalePick.index));
  const bodySamples = samplePhrasesChronologically(bodyPool, cutCount - 1);
  return [...bodySamples, finalePick.candidate];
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

  // Full-version MV activates automatically when duration >= 61 seconds
  const isFullVersion = totalDurationSec >= 61;

  // Target credits window: 6–8s for Full Version (prefer 7.0s), 5–6s for Short Version (prefer 5.5s)
  const targetCredits = isFullVersion ? 7.0 : 5.5;
  const targetMainSec = Math.max(4, totalDurationSec - targetCredits);
  let snappedMainBeats = isFullVersion
    ? Math.max(16, Math.round(targetMainSec / beatSec))
    : Math.max(12, Math.round(targetMainSec / (beatSec * 4)) * 4);
  let mainDurationSec = snappedMainBeats * beatSec;

  const beatStepUnit = isFullVersion ? 1 : 4;
  const minCredits = isFullVersion ? 6.0 : Math.min(4.2, totalDurationSec * 0.28);
  const maxCredits = isFullVersion ? 8.0 : Math.min(6.8, totalDurationSec * 0.46);
  while (totalDurationSec - mainDurationSec < minCredits && snappedMainBeats > Math.max(12, beatStepUnit * 2)) {
    snappedMainBeats -= beatStepUnit;
    mainDurationSec = snappedMainBeats * beatSec;
  }
  while (
    totalDurationSec - mainDurationSec > maxCredits &&
    (snappedMainBeats + beatStepUnit) * beatSec < totalDurationSec - (isFullVersion ? 5.8 : 3.4)
  ) {
    snappedMainBeats += beatStepUnit;
    mainDurationSec = snappedMainBeats * beatSec;
  }

  const creditsDurationSec = Math.max(3.5, totalDurationSec - mainDurationSec);
  const fadeOutDurationSec = isFullVersion
    ? Math.min(1.8, creditsDurationSec * 0.28)
    : Math.min(1.35, creditsDurationSec * 0.28);

  const rng = createSeededRng(
    `MV4::${isFullVersion ? 'FULL' : 'SHORT_CALM'}::${bpm}::${scenario.id}::${scenario.title}::${scenario.items.length}`
  );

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

  // 2. Collect deduplicated characters & cast names (normalized base identity prevents expression duplicates)
  const getMvCharIdentity = (char: CharacterConfig): string => {
    const baseLabel = (char.displayName || char.key || '')
      .replace(/[（(][^）)]*[）)]/g, '')
      .trim();
    return baseLabel || char.key || char.avatarUrl;
  };

  const castNames: string[] = [];
  const castSet = new Set<string>();
  const characterSprites: CharacterConfig[] = [];
  const spriteIdentitySet = new Set<string>();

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
      const charIdentity = getMvCharIdentity(charConfig);
      if (!spriteIdentitySet.has(charIdentity)) {
        spriteIdentitySet.add(charIdentity);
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

  const hasChars = characterSprites.length > 0;

  // ===========================================================================
  // 3. Build cut timeline slots (beatCount + phase + composition + natural phrase)
  // ===========================================================================
  interface PlannedCutSlot {
    beatCount: number;
    phase: MvPhase;
    composition: MvCutComposition;
    isFinaleCut: boolean;
    phrase: MvPhraseCandidate | null;
    secondaryPhrase?: MvPhraseCandidate | null;
    chronoRatio: number;
  }

  const plannedSlots: PlannedCutSlot[] = [];
  let mvPhrasePool: MvPhraseCandidate[] = [];

  /**
   * Append an accelerating BPM-locked rapid flash montage right before Credits:
   * - Standard BPM (<170): first half 1-beat cuts -> second half 0.5-beat cuts (2x speed into credits)
   * - Ultra-fast BPM (>=170): first half 2-beat cuts -> second half 1-beat cuts
   */
  const pushOutroFinaleSlots = (outroFlashBeats: number) => {
    if (outroFlashBeats <= 0) return;
    const slowUnit = bpm >= 170 ? 2 : 1;
    const fastUnit = bpm >= 170 ? 1 : 0.5;
    const firstHalfBeats = Math.floor(outroFlashBeats / 2);
    const secondHalfBeats = outroFlashBeats - firstHalfBeats;

    const pushHalf = (beats: number, unit: number) => {
      let rem = beats;
      while (rem > 1e-6) {
        const step = rem >= unit - 1e-6 ? unit : rem;
        plannedSlots.push({
          beatCount: step,
          phase: 'outro-finale',
          composition: hasChars ? 'char-only' : 'bg-only',
          isFinaleCut: true,
          phrase: null,
          chronoRatio: 1,
        });
        rem = Number((rem - step).toFixed(4));
      }
    };

    pushHalf(firstHalfBeats, slowUnit);
    pushHalf(secondHalfBeats, fastUnit);
  };

  if (isFullVersion) {
    // -------------------------------------------------------------------------
    // FULL-VERSION 4-PHASE STRUCTURE + BLACK CREDITS (duration >= 61s)
    // 1. Intro (fixed 8 beats): Pure Title + smooth scrolling background only (no chars/ambient)
    // 2. Verse (to ~40%)      : First-half dialogues, 4-beat cuts, higher B & C ratio
    // 3. Chorus (40%–75%)     : Mid-to-late dialogues, 2-beat cuts, high energy FX & close-ups
    // 4. Interlude (75%–end)  : Quiet BG + char + ambient flowing text -> smooth into black credits
    //    (No pre-credits climax/buildup outro-finale cut)
    // -------------------------------------------------------------------------
    const totalBeatsApprox = totalDurationSec / beatSec;
    const bodyBeats = Math.max(16, snappedMainBeats);

    // Strictly fix Intro to 8 beats regardless of BPM
    const introEndBeat = 8;
    let verseEndBeat = Math.max(introEndBeat + 8, Math.round((totalBeatsApprox * 0.4) / 4) * 4);
    let chorusEndBeat = Math.max(verseEndBeat + 8, Math.round((totalBeatsApprox * 0.75) / 2) * 2);

    // Guarantee room for calm Interlude (at least 4–8 beats) before credits
    const minInterludeBeats = Math.max(4, Math.round((totalBeatsApprox * 0.1) / 4) * 4);
    if (chorusEndBeat > bodyBeats - minInterludeBeats) {
      chorusEndBeat = Math.max(verseEndBeat + 4, bodyBeats - minInterludeBeats);
      // Keep chorusEndBeat even so 2-beat cuts divide cleanly
      if ((chorusEndBeat - verseEndBeat) % 2 !== 0 && chorusEndBeat > verseEndBeat + 2) {
        chorusEndBeat -= 1;
      }
    }
    if (verseEndBeat > chorusEndBeat - 4) {
      verseEndBeat = Math.max(introEndBeat + 4, chorusEndBeat - 4);
    }

    const pushPhaseBeats = (beats: number, phase: MvPhase, preferredUnit: 2 | 4 | 8) => {
      let rem = Math.max(0, beats);
      while (rem > 0) {
        let step: 1 | 2 | 4 | 8;
        if (preferredUnit === 8) {
          step = rem >= 8 ? 8 : rem >= 4 ? 4 : rem >= 2 ? 2 : 1;
        } else if (preferredUnit === 4) {
          step = rem >= 4 ? 4 : rem >= 2 ? 2 : 1;
        } else {
          step = rem >= 2 ? 2 : 1;
        }
        plannedSlots.push({
          beatCount: step,
          phase,
          composition:
            phase === 'intro'
              ? 'intro-title'
              : phase === 'interlude'
                ? 'interlude'
                : 'char-lyric',
          isFinaleCut: false,
          phrase: null,
          chronoRatio: 0,
        });
        rem -= step;
      }
    };

    // Phase 1: Intro (fixed 8 beats) — single continuous title + background scroll cut (no characters)
    plannedSlots.push({
      beatCount: introEndBeat,
      phase: 'intro',
      composition: 'intro-title',
      isFinaleCut: false,
      phrase: null,
      chronoRatio: 0,
    });
    // Phase 2: Verse — strictly 4-beat cuts
    pushPhaseBeats(verseEndBeat - introEndBeat, 'verse', 4);
    // Phase 3: Chorus — strictly 2-beat cuts
    pushPhaseBeats(chorusEndBeat - verseEndBeat, 'chorus', 2);
    // Phase 4: Interlude — slow 8-beat / 4-beat cool-down cuts + accelerating outro-finale flash before credits
    const totalTailBeats = Math.max(4, bodyBeats - chorusEndBeat);
    const outroFlashBeats = totalTailBeats >= 8 ? (totalTailBeats >= 12 ? 8 : 4) : 0;
    const interludeBeats = Math.max(4, totalTailBeats - outroFlashBeats);
    pushPhaseBeats(interludeBeats, 'interlude', interludeBeats >= 16 ? 8 : 4);
    pushOutroFinaleSlots(outroFlashBeats);

    // Assign Verse & Chorus composition ratios
    let versePrev: MvCutComposition | null = null;
    let chorusPrev: MvCutComposition | null = null;
    let chorusCharLyricStreak = 0;

    plannedSlots.forEach((slot, i) => {
      slot.chronoRatio = plannedSlots.length > 1 ? i / (plannedSlots.length - 1) : 1;

      if (slot.phase === 'verse') {
        // Calm A-melody: higher ratio of Pattern B (bg-lyric ~38%) & Pattern C (char-only ~34%), selective Pattern A (~28%)
        let comp: MvCutComposition;
        if (!hasChars) {
          comp = 'bg-lyric';
        } else if (versePrev === 'char-only') {
          comp = rng() < 0.58 ? 'bg-lyric' : 'char-lyric';
        } else if (versePrev === 'bg-lyric') {
          comp = rng() < 0.56 ? 'char-only' : 'char-lyric';
        } else {
          const r = rng();
          comp = r < 0.38 ? 'bg-lyric' : r < 0.72 ? 'char-only' : 'char-lyric';
        }
        slot.composition = comp;
        versePrev = comp;
      } else if (slot.phase === 'chorus') {
        // High-energy Chorus: Pattern A (~56%), Pattern B (~24%), Pattern C (~20%) with anti-streak contrast
        let comp: MvCutComposition;
        if (!hasChars) {
          comp = 'bg-lyric';
        } else if (chorusPrev === 'char-only') {
          comp = rng() < 0.72 ? 'char-lyric' : 'bg-lyric';
        } else if (chorusPrev === 'bg-lyric') {
          comp = rng() < 0.76 ? 'char-lyric' : 'char-only';
        } else if (chorusCharLyricStreak >= 3) {
          comp = rng() < 0.56 ? 'bg-lyric' : 'char-only';
        } else {
          const r = rng();
          comp = r < 0.56 ? 'char-lyric' : r < 0.8 ? 'bg-lyric' : 'char-only';
        }
        slot.composition = comp;
        chorusPrev = comp;
        chorusCharLyricStreak = comp === 'char-lyric' ? chorusCharLyricStreak + 1 : 0;
      }
    });

    // Assign natural 4–18 char scenario phrases by act (prioritizing ！/？ emotional lines):
    // - Verse lyric cuts uniformly sample first half
    // - Chorus lyric cuts uniformly sample second half
    const verseLyricSlots = plannedSlots.filter(
      (s) => s.phase === 'verse' && s.composition !== 'char-only'
    );
    const chorusLyricSlots = plannedSlots.filter(
      (s) => s.phase === 'chorus' && s.composition !== 'char-only'
    );
    const neededFullPhrases = verseLyricSlots.length + chorusLyricSlots.length;
    mvPhrasePool = buildMvPhrasePool(dialogueSource, neededFullPhrases);

    if (mvPhrasePool.length > 0) {
      const splitIdx = Math.max(0, Math.floor((mvPhrasePool.length - 1) * 0.45));
      const versePool = mvPhrasePool.slice(0, splitIdx + 1);
      const chorusPool =
        splitIdx + 1 < mvPhrasePool.length ? mvPhrasePool.slice(splitIdx + 1) : mvPhrasePool;

      const verseSamples = samplePhrasesChronologically(versePool, verseLyricSlots.length);
      verseLyricSlots.forEach((slot, idx) => {
        slot.phrase = verseSamples[idx] || null;
      });

      const chorusSamples = samplePhrasesChronologically(chorusPool, chorusLyricSlots.length);
      chorusLyricSlots.forEach((slot, idx) => {
        slot.phrase = chorusSamples[idx] || null;
      });
    }
  } else {
    // -------------------------------------------------------------------------
    // SHORT-VERSION LINGERING MV STRUCTURE + BLACK CREDITS (16s–60s)
    // - Fixed 8-beat Title Intro followed by 4-beat to 8-beat (~2–4s) calm cuts
    // - 40–50% characterless cuts ('bg-lyric' + 'bg-only') for visual breathing room
    // - Alternating pacing prevents consecutive character face hopping
    // - No pre-credits climax buildup cut; flows calmly into black credits
    // -------------------------------------------------------------------------
    const introBeats = 8;
    plannedSlots.push({
      beatCount: introBeats,
      phase: 'intro',
      composition: 'intro-title',
      isFinaleCut: false,
      phrase: null,
      chronoRatio: 0,
    });

    const totalPostIntroBeats = Math.max(4, snappedMainBeats - introBeats);
    const shortOutroFlashBeats = totalPostIntroBeats >= 8 ? 4 : 0;
    const postIntroBeats = Math.max(4, totalPostIntroBeats - shortOutroFlashBeats);
    const fourBeatSec = 4 * beatSec;
    const eightBeatSec = 8 * beatSec;

    // Choose 4-beat vs 8-beat probability so every cut lands naturally around 2.0s–4.0s
    const eightBeatProb =
      fourBeatSec >= 2.65
        ? 0.12 // Slow BPM (<= ~90): 4 beats is already ~2.7–3.5s
        : eightBeatSec <= 3.6
          ? 0.72 // Fast BPM (>= ~133): 8 beats lands right around ~2.4–3.6s
          : 0.45; // Mid BPM (~91–132): balanced mix of 4-beat (~2s) & 8-beat (~4s)

    const cutBeatsList: (4 | 8)[] = [];
    let beatsRemaining = postIntroBeats;
    while (beatsRemaining > 0) {
      if (beatsRemaining >= 8 && (beatsRemaining === 8 ? rng() < 0.5 : rng() < eightBeatProb)) {
        cutBeatsList.push(8);
        beatsRemaining -= 8;
      } else if (beatsRemaining >= 4) {
        cutBeatsList.push(4);
        beatsRemaining -= 4;
      } else {
        // Absorb any sub-4 beat remainder cleanly into the last bar
        if (cutBeatsList.length > 0 && cutBeatsList[cutBeatsList.length - 1] === 4) {
          cutBeatsList[cutBeatsList.length - 1] = 8;
        } else {
          cutBeatsList.push(4);
        }
        beatsRemaining = 0;
      }
    }

    // Schedule compositions with 45–50% characterless breather cuts ('bg-lyric' & 'bg-only')
    // and strictly avoid back-to-back character cuts so faces never pop back-to-back
    const compositions: MvCutComposition[] = [];
    let bgOnlyCount = 0;
    let charOnlyCount = 0;

    for (let idx = 0; idx < cutBeatsList.length; idx++) {
      const isLast = idx === cutBeatsList.length - 1;
      const isFirst = idx === 0;
      let comp: MvCutComposition;

      if (!hasChars) {
        comp = isLast || isFirst ? 'bg-lyric' : idx % 3 === 1 ? 'bg-only' : 'bg-lyric';
      } else if (isLast) {
        // Closing memorable punchline cut
        const prevHadChar =
          idx > 0 && (compositions[idx - 1] === 'char-lyric' || compositions[idx - 1] === 'char-only');
        comp = prevHadChar && cutBeatsList.length >= 4 && rng() < 0.35 ? 'bg-lyric' : 'char-lyric';
      } else if (isFirst) {
        // Open calmly with atmospheric scenery + phrase so the MV breathes from beat 1
        comp = 'bg-lyric';
      } else {
        const prev = compositions[idx - 1];
        const prevHadChar = prev === 'char-lyric' || prev === 'char-only';
        if (prevHadChar) {
          // Always follow a character cut with a characterless breather cut (~45–50% total no-char)
          const wantPureBg = bgOnlyCount * 2.4 < idx && rng() < 0.38;
          comp = wantPureBg ? 'bg-only' : 'bg-lyric';
        } else {
          // After a characterless cut, bring in a calm character cut (mix char-lyric & char-only)
          const wantCharOnly = charOnlyCount * 3.2 < idx && prev === 'bg-lyric' && rng() < 0.36;
          comp = wantCharOnly ? 'char-only' : 'char-lyric';
        }
      }

      if (comp === 'bg-only') bgOnlyCount++;
      if (comp === 'char-only') charOnlyCount++;
      compositions.push(comp);
    }

    // Collect every lyric slot (8-beat non-finale lyric cuts get a 2nd phrase at beat 4 for rhythmic text pacing)
    const lyricSlotRefs: { cutIdx: number; slot: 'primary' | 'secondary' }[] = [];
    compositions.forEach((c, idx) => {
      if (c === 'char-lyric' || c === 'bg-lyric') {
        lyricSlotRefs.push({ cutIdx: idx, slot: 'primary' });
        const isLast = idx === cutBeatsList.length - 1;
        if (!isLast && cutBeatsList[idx] === 8) {
          lyricSlotRefs.push({ cutIdx: idx, slot: 'secondary' });
        }
      }
    });

    mvPhrasePool = buildMvPhrasePool(dialogueSource, lyricSlotRefs.length);
    const sampledLyricPhrases = samplePhrasesForShortMv(
      mvPhrasePool,
      lyricSlotRefs.length,
      dialogueSource.length
    );

    const primaryPhraseByCut = new Map<number, MvPhraseCandidate | null>();
    const secondaryPhraseByCut = new Map<number, MvPhraseCandidate | null>();
    lyricSlotRefs.forEach((ref, slotIdx) => {
      const candidate = sampledLyricPhrases[slotIdx] || null;
      if (ref.slot === 'primary') {
        primaryPhraseByCut.set(ref.cutIdx, candidate);
      } else {
        const primary = primaryPhraseByCut.get(ref.cutIdx);
        // Only attach secondary phrase when it is genuinely distinct from the primary phrase
        secondaryPhraseByCut.set(
          ref.cutIdx,
          candidate && primary && candidate.text !== primary.text ? candidate : null
        );
      }
    });

    cutBeatsList.forEach((beatCount, idx) => {
      const comp = compositions[idx];
      const hasLyric = comp === 'char-lyric' || comp === 'bg-lyric';
      plannedSlots.push({
        beatCount,
        phase: 'short',
        composition: comp,
        isFinaleCut: false,
        phrase: hasLyric ? primaryPhraseByCut.get(idx) || null : null,
        secondaryPhrase: hasLyric ? secondaryPhraseByCut.get(idx) || null : null,
        chronoRatio: cutBeatsList.length > 1 ? idx / (cutBeatsList.length - 1) : 1,
      });
    });

    pushOutroFinaleSlots(shortOutroFlashBeats);
  }

  const totalMainBeats = Math.round(plannedSlots.reduce((acc, s) => acc + s.beatCount, 0));
  mainDurationSec = totalMainBeats * beatSec;

  // ===========================================================================
  // 4. Materialize every MvBeatCut with phase-appropriate transitions, FX, and framing
  // ===========================================================================
  const transitions: MvBgTransition[] = [
    'hard-cut',
    'diagonal-left',
    'diagonal-right',
    'slide-left',
    'slide-right',
    'slide-up',
  ];
  const calmTransitions: MvBgTransition[] = ['hard-cut', 'slide-left', 'slide-right', 'slide-up'];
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
  const verseCharPresets: MvCharPreset[] = ['left', 'right', 'center', 'wide'];
  const chorusCharPresets: MvCharPreset[] = [
    'closeup-left',
    'closeup-right',
    'closeup-center',
    'left',
    'right',
    'center',
  ];

  const shortCalmPresets: MvCharPreset[] = ['left', 'right', 'center', 'wide'];

  const assetName =
    config.name?.trim() || config.id?.trim() || scenario.id?.trim() || '';
  const workTitle = scenario.title?.trim() || assetName;
  const workSubtitle =
    assetName && workTitle && assetName !== workTitle ? assetName : undefined;

  const cuts: MvBeatCut[] = [];
  let cursorBeat = 0;
  let prevBgUrl: string | null = null;
  let prevCharIdx = -1;
  let prevCharPreset: MvCharPreset | null = null;
  let prevShownCharId: string | null = null;
  const charShownCount = new Map<string, number>();
  characterSprites.forEach((c) => {
    charShownCount.set(getMvCharIdentity(c), 0);
  });

  const usedPhraseTexts = new Set<string>();
  plannedSlots.forEach((s) => {
    if (s.phrase?.text) usedPhraseTexts.add(s.phrase.text);
    if (s.secondaryPhrase?.text) usedPhraseTexts.add(s.secondaryPhrase.text);
  });

  const getMinCastShownCount = (): number => {
    if (characterSprites.length === 0) return 0;
    let minVal = Infinity;
    for (const c of characterSprites) {
      const cnt = charShownCount.get(getMvCharIdentity(c)) ?? 0;
      if (cnt < minVal) minVal = cnt;
    }
    return minVal === Infinity ? 0 : minVal;
  };

  const pickNextDistinctCharacter = (): CharacterConfig | null => {
    if (characterSprites.length === 0) return null;
    const eligible = characterSprites.filter(
      (c) => getMvCharIdentity(c) !== prevShownCharId
    );
    if (eligible.length === 0) return null;

    let minEligibleCount = Infinity;
    for (const c of eligible) {
      const cnt = charShownCount.get(getMvCharIdentity(c)) ?? 0;
      if (cnt < minEligibleCount) minEligibleCount = cnt;
    }
    const leastShown = eligible.filter(
      (c) => (charShownCount.get(getMvCharIdentity(c)) ?? 0) === minEligibleCount
    );
    // Rotate smoothly through least-shown distinct cast members
    for (let offset = 1; offset <= characterSprites.length; offset++) {
      const candidateIdx = (prevCharIdx + offset) % characterSprites.length;
      const candidate = characterSprites[candidateIdx];
      if (leastShown.includes(candidate)) {
        prevCharIdx = candidateIdx;
        return candidate;
      }
    }
    const fallback = leastShown[0];
    prevCharIdx = characterSprites.indexOf(fallback);
    return fallback;
  };

  const pickFallbackCharacterlessPhrase = (chronoRatio: number): MvPhraseCandidate | null => {
    if (mvPhrasePool.length === 0) return null;
    const targetIdx = Math.min(
      mvPhrasePool.length - 1,
      Math.round(chronoRatio * (mvPhrasePool.length - 1))
    );
    // Prefer an unused natural phrase closest to this story timestamp
    let bestUnused: MvPhraseCandidate | null = null;
    let bestUnusedDist = Infinity;
    for (let i = 0; i < mvPhrasePool.length; i++) {
      const item = mvPhrasePool[i];
      if (!item.text || usedPhraseTexts.has(item.text)) continue;
      const dist = Math.abs(i - targetIdx);
      if (dist < bestUnusedDist) {
        bestUnusedDist = dist;
        bestUnused = item;
      }
    }
    if (bestUnused) {
      usedPhraseTexts.add(bestUnused.text);
      return bestUnused;
    }
    return mvPhrasePool[targetIdx] || null;
  };

  plannedSlots.forEach((slot, idx) => {
    const { beatCount, phase, composition, isFinaleCut, chronoRatio } = slot;
    const isShortCalm = phase === 'short';
    const isIntro = phase === 'intro';
    const isVerse = phase === 'verse';
    const isChorus = phase === 'chorus';
    const isInterlude = phase === 'interlude';

    let effectiveComposition: MvCutComposition = composition;
    let effectivePhrase: MvPhraseCandidate | null =
      composition === 'char-lyric' || composition === 'bg-lyric' ? slot.phrase : null;

    // Intro is strictly pure Title + scrolling background only (no characters)
    const wantsChar =
      !isIntro &&
      (composition === 'char-lyric' ||
        composition === 'char-only' ||
        (isInterlude && hasChars));

    const startBeat = cursorBeat;
    const endBeat = Number((cursorBeat + beatCount).toFixed(4));
    const startSec = startBeat * beatSec;
    const endSec = endBeat * beatSec;
    cursorBeat = endBeat;

    const fallbackChronoDlg =
      dialogueSource.length > 0
        ? dialogueSource[
            Math.min(
              dialogueSource.length - 1,
              Math.round(chronoRatio * (dialogueSource.length - 1))
            )
          ]
        : null;
    const dlgSpeaker = effectivePhrase?.speaker || fallbackChronoDlg?.speaker || '';
    const dlgColor = effectivePhrase?.color || fallbackChronoDlg?.color || '#facc15';
    const dlgSceneUrl = effectivePhrase?.sceneUrl || fallbackChronoDlg?.sceneUrl || null;

    // Background selection: chronological scene, cycling rapidly on outro-finale & alternating if repeated
    let bgUrl = isFinaleCut
      ? usedBgUrls.length > 0
        ? usedBgUrls[idx % usedBgUrls.length]
        : ''
      : dlgSceneUrl || (usedBgUrls.length > 0 ? usedBgUrls[idx % usedBgUrls.length] : '');
    if (isIntro && usedBgUrls.length > 0) {
      bgUrl = usedBgUrls[idx % usedBgUrls.length];
    } else if (usedBgUrls.length > 1 && bgUrl === prevBgUrl) {
      const currentBgIdx = usedBgUrls.indexOf(bgUrl);
      bgUrl = usedBgUrls[(currentBgIdx + 1 + (idx % (usedBgUrls.length - 1))) % usedBgUrls.length];
    }

    // Character selection with strict same-character prohibition across BOTH <=60s and >=61s MV modes:
    // - Never repeat the previously shown character (prevShownCharId)
    // - Balance appearances fairly across all cast members per cycle
    // - Whenever the same character would unavoidably continue, omit the character and show a characterless lyric (bg-lyric)
    let selectedChar: CharacterConfig | null = null;
    let charPreset: MvCharPreset = 'center';
    let enterFrom: 'left' | 'right' | 'bottom' | 'zoom' = 'zoom';
    let closeupScale = 1.0;

    if (wantsChar) {
      if (composition === 'char-lyric' && dlgSpeaker) {
        const resolved = resolveCharacterConfig(dlgSpeaker, config, allConfigs).charConfig;
        if (resolved?.avatarUrl) {
          const resolvedId = getMvCharIdentity(resolved);
          const minShown = getMinCastShownCount();
          const resolvedCount = charShownCount.get(resolvedId) ?? 0;
          const isRepeated = resolvedId === prevShownCharId;
          const isOverrepresented =
            !isFinaleCut && characterSprites.length > 1 && resolvedCount > minShown;

          if (!isRepeated && !isOverrepresented) {
            selectedChar = resolved;
          } else {
            // Same character would repeat or dominate -> convert to characterless lyric (bg-lyric)
            selectedChar = null;
          }
        } else {
          selectedChar = pickNextDistinctCharacter();
        }
      } else {
        // Non-speaker-locked cuts ('char-only' / 'interlude'): pick least-shown distinct character
        selectedChar = pickNextDistinctCharacter();
      }

      if (selectedChar) {
        const shownId = getMvCharIdentity(selectedChar);
        prevShownCharId = shownId;
        charShownCount.set(shownId, (charShownCount.get(shownId) ?? 0) + 1);

        if (isShortCalm) {
          if (isFinaleCut) {
            charPreset = 'center';
          } else {
            const candidates = shortCalmPresets.filter((p) => p !== prevCharPreset);
            charPreset = candidates[Math.floor(rng() * candidates.length)] || 'center';
          }
        } else if (isFinaleCut) {
          if (idx === plannedSlots.length - 1) {
            charPreset = 'closeup-center';
          } else {
            const finalePresets: MvCharPreset[] = [
              'closeup-left',
              'closeup-right',
              'closeup-center',
              'left',
              'right',
            ];
            const candidates = finalePresets.filter((p) => p !== prevCharPreset);
            charPreset = candidates[idx % candidates.length] || 'closeup-center';
          }
        } else if (isInterlude) {
          const interludePresets: MvCharPreset[] = ['wide', 'center', 'left', 'right'];
          const candidates = interludePresets.filter((p) => p !== prevCharPreset);
          charPreset = candidates[Math.floor(rng() * candidates.length)];
        } else if (isVerse) {
          const candidates = verseCharPresets.filter((p) => p !== prevCharPreset);
          charPreset = candidates[Math.floor(rng() * candidates.length)];
        } else if (isChorus) {
          const candidates = chorusCharPresets.filter((p) => p !== prevCharPreset);
          charPreset = candidates[Math.floor(rng() * candidates.length)];
        } else if (composition === 'char-only') {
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
        closeupScale = isShortCalm
          ? isCloseup
            ? 1.22
            : 1.0
          : isFinaleCut
            ? 1.54
            : isCloseup
              ? Number((isChorus ? 1.42 + rng() * 0.16 : 1.38 + rng() * 0.14).toFixed(2))
              : 1.0;

        if (isShortCalm) {
          enterFrom =
            charPreset === 'left'
              ? 'left'
              : charPreset === 'right'
                ? 'right'
                : 'bottom';
        } else if (isInterlude) {
          enterFrom = 'bottom';
        } else if (isCloseup) {
          enterFrom =
            rng() < 0.68 || isFinaleCut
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
      } else {
        // Fallback when same character would unavoidably continue
        if (isFinaleCut) {
          // Keep rapid outro-finale visually clean (background flash without stray 0.25s lyrics)
          effectiveComposition = 'bg-only';
        } else if (composition === 'char-lyric') {
          effectiveComposition = effectivePhrase ? 'bg-lyric' : 'bg-only';
        } else if (composition === 'char-only') {
          const fallbackPhrase = pickFallbackCharacterlessPhrase(chronoRatio);
          if (fallbackPhrase) {
            effectivePhrase = fallbackPhrase;
            effectiveComposition = 'bg-lyric';
          } else {
            effectiveComposition = 'bg-only';
          }
        }
        // For 'interlude' with no distinct character left, keep quiet 'interlude' with character=null
      }
    }

    const showChar = Boolean(selectedChar);
    const showLyric =
      effectiveComposition === 'char-lyric' || effectiveComposition === 'bg-lyric';
    const lyricText = showLyric && effectivePhrase ? effectivePhrase.text : '';

    // Lyric style & placement (use vertical-cutin only for crisp <= 13 char phrases)
    const buildLyricOverlay = (
      phraseItem: MvPhraseCandidate | null | undefined,
      isSecondary: boolean
    ): MvLyricOverlay | null => {
      if (!showLyric || !phraseItem || !phraseItem.text) return null;
      const text = phraseItem.text;
      const rawStyle: MvLyricStyle = isFinaleCut
        ? 'slant-slam'
        : isShortCalm
          ? isSecondary
            ? text.length <= 12
              ? 'vertical-cutin'
              : 'fast-slide'
            : rng() < 0.45
              ? 'fast-slide'
              : rng() < 0.8
                ? 'vertical-cutin'
                : 'slant-slam'
          : isVerse
            ? rng() < 0.45
              ? 'fast-slide'
              : rng() < 0.8
                ? 'vertical-cutin'
                : 'slant-slam'
            : lyricStyles[(idx + Math.floor(rng() * 2)) % lyricStyles.length];
      const style: MvLyricStyle =
        rawStyle === 'vertical-cutin' && text.length > 13
          ? rng() < 0.5
            ? 'slant-slam'
            : 'fast-slide'
          : rawStyle;

      let anchorX: 'left' | 'center' | 'right' = 'center';
      let anchorY: 'top' | 'center' | 'bottom' = 'center';
      let verticalSide: 'left' | 'right' = 'left';
      let slideDir: 1 | -1 = 1;

      if (isFinaleCut) {
        anchorX = 'center';
        anchorY = showChar ? 'bottom' : 'center';
        verticalSide = 'right';
        slideDir = 1;
      } else if (effectiveComposition === 'bg-lyric') {
        anchorX = 'center';
        anchorY = 'center';
        verticalSide = (idx + (isSecondary ? 1 : 0)) % 2 === 0 ? 'left' : 'right';
        slideDir = (idx + (isSecondary ? 1 : 0)) % 2 === 0 ? 1 : -1;
      } else if (charPreset === 'left' || charPreset === 'closeup-left') {
        anchorX = style === 'slant-slam' && !isShortCalm && rng() < 0.35 ? 'center' : 'right';
        anchorY = isShortCalm ? 'center' : rng() < 0.45 ? 'center' : rng() < 0.72 ? 'top' : 'bottom';
        verticalSide = 'right';
        slideDir = -1;
      } else if (charPreset === 'right' || charPreset === 'closeup-right') {
        anchorX = style === 'slant-slam' && !isShortCalm && rng() < 0.35 ? 'center' : 'left';
        anchorY = isShortCalm ? 'center' : rng() < 0.45 ? 'center' : rng() < 0.72 ? 'top' : 'bottom';
        verticalSide = 'left';
        slideDir = 1;
      } else {
        anchorX = 'center';
        anchorY = isShortCalm ? 'bottom' : rng() < 0.62 ? 'bottom' : 'top';
        verticalSide = (idx + (isSecondary ? 1 : 0)) % 2 === 0 ? 'left' : 'right';
        slideDir = (idx + (isSecondary ? 1 : 0)) % 2 === 0 ? 1 : -1;
      }

      return {
        text,
        speaker: phraseItem.speaker,
        style,
        accentColor: phraseItem.color || dlgColor,
        tiltDeg: isShortCalm
          ? 0
          : isFinaleCut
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
      };
    };

    const primaryLyric = lyricText ? buildLyricOverlay(effectivePhrase, false) : null;
    const secondaryLyric =
      isShortCalm && slot.secondaryPhrase ? buildLyricOverlay(slot.secondaryPhrase, true) : null;

    // Background transition tailored to phase energy
    let bgTransition: MvBgTransition;
    if (isShortCalm) {
      // Smooth atmospheric crossfades (with occasional gentle slide) for calm 16–60s MV
      bgTransition =
        idx === 0
          ? 'hard-cut'
          : rng() < 0.78
            ? 'crossfade'
            : rng() < 0.5
              ? 'slide-left'
              : 'slide-right';
    } else if (idx === 0 || isFinaleCut) {
      bgTransition = 'hard-cut';
    } else if (isIntro || isInterlude) {
      bgTransition = 'hard-cut';
    } else if (isVerse) {
      bgTransition = calmTransitions[Math.floor(rng() * calmTransitions.length)];
    } else if (isChorus) {
      // High-energy diagonal masks, slides, and hard cuts in the Chorus
      bgTransition = transitions[Math.floor(rng() * transitions.length)];
    } else {
      bgTransition = transitions[Math.floor(rng() * transitions.length)];
    }

    // Impact FX tailored to phase energy (zero jarring strobe/shake in calm 16–60s Short MV)
    let impactFx: MvImpactFx;
    if (isShortCalm) {
      impactFx = 'none';
    } else if (isFinaleCut) {
      impactFx = 'flash-shake';
    } else if (isIntro || isInterlude) {
      impactFx = 'none';
    } else if (isVerse) {
      impactFx = rng() < 0.45 ? 'zoom-punch' : 'none';
    } else if (isChorus) {
      // High-tension white flash & light camera shake in Chorus
      const chorusImpact: MvImpactFx[] = ['flash', 'flash-shake', 'shake', 'zoom-punch', 'flash'];
      impactFx = chorusImpact[Math.floor(rng() * chorusImpact.length)];
    } else if (idx === 0) {
      impactFx = 'flash';
    } else {
      impactFx = impactModes[Math.floor(rng() * impactModes.length)];
    }

    cuts.push({
      id: `mv-cut-${idx}`,
      index: idx,
      startBeat,
      endBeat,
      startSec,
      endSec,
      beatCount,
      phase,
      isFinaleCut,
      composition: effectiveComposition,
      introTitle: isIntro && workTitle ? { title: workTitle, subtitle: workSubtitle } : null,
      bgUrl,
      prevBgUrl,
      bgTransition,
      impactFx,
      zoomDir: idx % 2 === 0 ? 1 : -1,
      panDirX: (rng() - 0.5) * (isShortCalm || isIntro || isInterlude ? 2.4 : 4.0),
      panDirY: (rng() - 0.5) * (isShortCalm || isIntro || isInterlude ? 1.4 : 2.5),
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
      lyric: primaryLyric,
      secondaryLyric,
    });

    prevBgUrl = bgUrl;
  });

  // 5. Ambient subtle flowing background text layer (uses clean natural phrases, never truncated)
  const ambientTracks: EndingDialogueTrack[] = [];
  if (mvPhrasePool.length > 0) {
    const ambientCount = isFullVersion
      ? Math.min(110, Math.max(32, Math.round(mainDurationSec / 1.9)))
      : Math.min(30, Math.max(12, Math.round(mainDurationSec / 1.5)));
    const hLanes = [10, 26, 44, 62, 78, 18, 52, 70];
    const vLanes = [8, 22, 38, 54, 70, 86, 15, 62];

    for (let i = 0; i < ambientCount; i++) {
      const uniformRatio = ambientCount > 1 ? i / (ambientCount - 1) : 0;
      const srcIdx = Math.min(
        mvPhrasePool.length - 1,
        Math.round(uniformRatio * (mvPhrasePool.length - 1))
      );
      const src = mvPhrasePool[srcIdx];
      const text = src.text;
      if (!text) continue;

      const orientation: EndingTextOrientation = i % 2 === 0 ? 'horizontal' : 'vertical';
      const sizeTier: EndingFontSizeTier = i % 3 === 0 ? 'lg' : i % 3 === 1 ? 'md' : 'sm';
      const travelSec = Math.max(5.0, (7.0 + rng() * 5.0) * Math.min(1.25, 120 / bpm));
      const opacity = Number((0.18 + rng() * 0.2).toFixed(2));
      const lanePercent =
        orientation === 'horizontal'
          ? hLanes[i % hLanes.length]
          : vLanes[i % vLanes.length];

      const introEndSec = cuts.reduce(
        (acc, c) => (c.phase === 'intro' ? Math.max(acc, c.endSec) : acc),
        0
      );
      const spanStart = introEndSec > 0 ? introEndSec : -2.0;
      const spanEnd = Math.max(spanStart + 2, mainDurationSec - 2.0);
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

  const preloadBgSet = new Set<string>();
  const preloadCharSet = new Set<string>();
  const preloadSet = new Set<string>();
  usedBgUrls.forEach((u) => {
    preloadBgSet.add(u);
    preloadSet.add(u);
  });
  characterSprites.forEach((c) => {
    if (c.avatarUrl) {
      preloadCharSet.add(c.avatarUrl);
      preloadSet.add(c.avatarUrl);
    }
  });
  cuts.forEach((cut) => {
    if (cut.character?.avatarUrl) {
      preloadCharSet.add(cut.character.avatarUrl);
      preloadSet.add(cut.character.avatarUrl);
    }
  });

  return {
    bpm,
    beatSec,
    isFullVersion,
    totalMainBeats,
    totalDurationSec,
    creditsDurationSec,
    fadeOutDurationSec,
    mainDurationSec,
    cuts,
    ambientTracks,
    castNames,
    preloadUrls: Array.from(preloadSet),
    preloadBgUrls: Array.from(preloadBgSet),
    preloadCharUrls: Array.from(preloadCharSet),
  };
}

// =============================================================================
// ULTRA-FAST FLASH TEASER MODE (duration <= 15s)
// =============================================================================

export type TeaserFlashFx = 'none' | 'white-flash' | 'black-frame';

export type TeaserCharFraming =
  | 'extreme-closeup'
  | 'edge-left'
  | 'edge-right'
  | 'center-wide'
  | 'slash-center';

export type TeaserTextOrientation = 'horizontal' | 'vertical' | 'slanted';
export type TeaserTextSizeMode = 'mega' | 'compact';

export type TeaserCutKind =
  | 'char-text'
  | 'bg-text'
  | 'pure-char'
  | 'pure-bg'
  | 'black-impact-text';

export interface TeaserFlashCut {
  id: string;
  index: number;
  startSec: number;
  endSec: number;
  kind: TeaserCutKind;
  flashFx: TeaserFlashFx;
  shakeAmp: number;
  bgUrl: string;
  bgScale: number;
  bgTiltDeg: number;
  bgBrightness: number;
  character: {
    key: string;
    displayName: string;
    avatarUrl: string;
    color: string;
    framing: TeaserCharFraming;
    scale: number;
  } | null;
  textOverlay: {
    text: string;
    accentColor: string;
    orientation: TeaserTextOrientation;
    sizeMode: TeaserTextSizeMode;
    tiltDeg: number;
    anchorX: 'left' | 'center' | 'right';
    anchorY: 'top' | 'center' | 'bottom';
  } | null;
}

export interface TeaserFlashPlan {
  totalDurationSec: number;
  isAvantMode: boolean;
  introEndSec: number;
  avantSlamStartSec: number | null;
  creditsStartSec: number;
  fadeOutDurationSec: number;
  bpm: number | null;
  title: string;
  subtitle?: string;
  introBgUrl: string;
  cuts: TeaserFlashCut[];
  castNames: string[];
  preloadUrls: string[];
  preloadBgUrls: string[];
  preloadCharUrls: string[];
}

/**
 * Extract ultra-punchy 4–10 char natural sentence/phrase candidates for <=15s flash teasers.
 * Strictly avoids mid-word truncation; widens only if scenario lacks short natural phrases.
 */
function buildTeaserPhrasePool(dialogueSource: MvDialogueEntry[]): MvPhraseCandidate[] {
  const shortIdeal: MvPhraseCandidate[] = [];
  const mediumIdeal: MvPhraseCandidate[] = [];

  dialogueSource.forEach((entry) => {
    const phrases = extractNaturalPhrasesFromDialogue(entry.text);
    phrases.forEach((p, pIdx) => {
      if (isBackchannelOrFiller(p.text)) return;
      const candidate: MvPhraseCandidate = {
        dialogueIndex: entry.index,
        phraseOrder: pIdx,
        speaker: entry.speaker,
        text: p.text,
        color: entry.color,
        sceneUrl: entry.sceneUrl,
        score: scoreMvPhrase(p.text, p.isSentence) + (p.text.length <= 10 ? 3.0 : 0),
        isIdeal: p.text.length >= 4 && p.text.length <= 10,
      };
      if (p.text.length >= 4 && p.text.length <= 10) {
        shortIdeal.push(candidate);
      } else if (p.text.length >= 4 && p.text.length <= 16) {
        mediumIdeal.push(candidate);
      }
    });
  });

  if (shortIdeal.length >= 6) {
    return shortIdeal;
  }

  const combined = [...shortIdeal, ...mediumIdeal];
  if (combined.length > 0) {
    combined.sort((a, b) =>
      a.dialogueIndex !== b.dialogueIndex
        ? a.dialogueIndex - b.dialogueIndex
        : a.phraseOrder - b.phraseOrder
    );
    return combined;
  }

  // Fallback to shortest intact original dialogues (zero substring truncation)
  return buildMvPhrasePool(dialogueSource, Math.min(8, dialogueSource.length));
}

/**
 * Build a <=15s Ultra-Fast Flash Teaser plan:
 * - 0%–15% (~1.5–2.2s): Dramatic Opening Hook (BG + giant Work Title slam)
 * - 15%–80%: Machine-gun 0.15s–0.35s (or BPM 1/2 & 1/4 beat) flash cuts
 * - 80%–100% (final 2–3s): White-flash dead stop -> sharp Credits
 */
export function buildTeaserFlashPlan(
  scenario: ParsedScenario,
  config: ScenarioConfig,
  allConfigs: Record<string, ScenarioConfig> | undefined,
  requestedDurationSec: number,
  requestedBpm?: number | null,
  options?: { omitOutroBranding?: boolean }
): TeaserFlashPlan {
  // Enforce 5s minimum duration whenever a numeric duration <= 5 is requested
  const totalDurationSec = Number.isFinite(requestedDurationSec)
    ? Math.max(5, Math.min(15, requestedDurationSec))
    : 12;

  const omitOutroBranding = Boolean(options?.omitOutroBranding);
  // Exception rule for Avant / Cold Open (duration <= 8s, or opening avant before story): omit all end credits
  const isAvantMode = omitOutroBranding || totalDurationSec <= 8;

  const bpm =
    requestedBpm && Number.isFinite(requestedBpm) && requestedBpm > 0
      ? Math.max(40, Math.min(300, requestedBpm))
      : null;

  // Phase boundaries:
  // - Opening Avant (omitOutroBranding=true): compact opening slam + continuous flash montage all the way
  //   to totalDurationSec without "制作・著作 / Towaz" or end credits, handing straight into story
  // - Standalone Avant (<= 8s): compact opening slam + continuous flash montage + final 1.2–1.5s Towaz slam-in
  // - Standalone Standard Teaser (9–15s): Opening ~15% + Flash (15%–80%) + Credits ~20%
  const introEndSec = isAvantMode
    ? Number(Math.max(0.9, Math.min(1.35, totalDurationSec * 0.21)).toFixed(3))
    : Number(Math.max(1.0, Math.min(2.2, totalDurationSec * 0.15)).toFixed(3));
  const avantSlamDurationSec =
    isAvantMode && !omitOutroBranding
      ? Number(Math.max(1.2, Math.min(1.5, totalDurationSec * 0.24)).toFixed(3))
      : 0;
  const avantSlamStartSec =
    isAvantMode && !omitOutroBranding
      ? Number(Math.max(introEndSec + 0.8, totalDurationSec - avantSlamDurationSec).toFixed(3))
      : null;
  const creditsDurationSec = isAvantMode
    ? 0
    : Number(Math.max(1.8, Math.min(3.0, totalDurationSec * 0.2)).toFixed(3));
  const creditsStartSec = isAvantMode
    ? totalDurationSec
    : Number(Math.max(introEndSec + 1.2, totalDurationSec - creditsDurationSec).toFixed(3));
  const fadeOutDurationSec = isAvantMode
    ? 0.2
    : Math.min(0.45, creditsDurationSec * 0.22);

  const rng = createSeededRng(
    `TEASER::${isAvantMode ? 'AVANT2' : 'STD'}::${totalDurationSec}::${bpm ?? 'FREE'}::${scenario.id}::${scenario.title}::${scenario.items.length}`
  );

  // 1. Collect backgrounds & non-narration dialogues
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

  // 2. Collect deduplicated cast names & character portraits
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

  const hasChars = characterSprites.length > 0;
  const phrasePool = buildTeaserPhrasePool(dialogueSource);

  // 3. Slice the middle flash montage (introEndSec .. creditsStartSec) into 0.15s–0.35s (or BPM 1/2 & 1/4 beat) cuts
  const flashSpanSec = Math.max(0.8, creditsStartSec - introEndSec);
  const cutWindows: { startSec: number; endSec: number }[] = [];
  let cursor = introEndSec;

  while (cursor < creditsStartSec - 0.08) {
    const progressInFlash = clamp01Ratio((cursor - introEndSec) / flashSpanSec);
    let stepSec: number;

    if (bpm !== null) {
      const beatSec = 60 / bpm;
      const halfBeat = beatSec * 0.5;
      const quarterBeat = beatSec * 0.25;
      // Pick 1/2-beat or 1/4-beat within crisp teaser energy, accelerating into the final third
      if (halfBeat > 0.38) {
        stepSec = Math.max(0.14, quarterBeat);
      } else if (quarterBeat < 0.12) {
        stepSec = progressInFlash > 0.68 && rng() < 0.35 ? Math.max(0.13, quarterBeat) : halfBeat;
      } else {
        const useQuarter = progressInFlash > 0.55 ? rng() < 0.55 : rng() < 0.28;
        stepSec = useQuarter ? quarterBeat : halfBeat;
      }
    } else {
      // Rhythmic acceleration: 0.23–0.35s early -> 0.15–0.24s rapid burst into climax
      const minStep = progressInFlash > 0.55 ? 0.15 : 0.21;
      const maxStep = progressInFlash > 0.55 ? 0.24 : 0.35;
      stepSec = minStep + rng() * (maxStep - minStep);
    }

    const nextEnd = Math.min(creditsStartSec, cursor + stepSec);
    // Avoid leaving a microscopic < 0.11s sliver at the end
    const finalEnd = creditsStartSec - nextEnd < 0.11 ? creditsStartSec : nextEnd;
    cutWindows.push({ startSec: cursor, endSec: finalEnd });
    cursor = finalEnd;
  }

  // Sample chronological phrases for text-bearing cuts
  const sampledPhrases = samplePhrasesChronologically(
    phrasePool,
    Math.max(1, cutWindows.length)
  );

  const charFramings: TeaserCharFraming[] = [
    'extreme-closeup',
    'edge-left',
    'edge-right',
    'center-wide',
    'slash-center',
  ];

  const cuts: TeaserFlashCut[] = [];
  let prevBgUrl: string | null = null;
  let prevCharIdx = -1;
  let prevFraming: TeaserCharFraming | null = null;
  let prevKind: TeaserCutKind | null = null;

  cutWindows.forEach((win, idx) => {
    const isDuringAvantSlam = Boolean(
      isAvantMode && avantSlamStartSec !== null && win.startSec >= avantSlamStartSec - 0.04
    );
    const isLastFlashCut = idx === cutWindows.length - 1;
    const phrase = isDuringAvantSlam ? null : sampledPhrases[idx] || null;
    const hasPhrase = Boolean(phrase && phrase.text);

    // Choose cut kind with high visual contrast so consecutive cuts pop dramatically
    // During the <=8s Avant Towaz slam-in window, keep rapid visual BG/char cuts without competing lyric text
    let kind: TeaserCutKind;
    if (isDuringAvantSlam) {
      kind = hasChars && idx % 2 === 0 ? 'pure-char' : 'pure-bg';
    } else if (isLastFlashCut && hasPhrase) {
      kind = hasChars ? 'char-text' : 'black-impact-text';
    } else {
      const r = rng();
      if (!hasChars) {
        kind = hasPhrase
          ? r < 0.5
            ? 'bg-text'
            : r < 0.78
              ? 'black-impact-text'
              : 'pure-bg'
          : 'pure-bg';
      } else if (prevKind === 'black-impact-text') {
        kind = r < 0.55 ? 'pure-char' : 'char-text';
      } else if (prevKind === 'pure-char' || prevKind === 'pure-bg') {
        kind = hasPhrase ? (r < 0.5 ? 'char-text' : r < 0.8 ? 'bg-text' : 'black-impact-text') : 'pure-char';
      } else if (r < 0.34 && hasPhrase) {
        kind = 'char-text';
      } else if (r < 0.56) {
        kind = 'pure-char';
      } else if (r < 0.74 && hasPhrase) {
        kind = 'bg-text';
      } else if (r < 0.88 && hasPhrase) {
        kind = 'black-impact-text';
      } else {
        kind = 'pure-bg';
      }
    }
    prevKind = kind;

    // Background selection (always try to switch background from previous cut)
    let bgUrl =
      phrase?.sceneUrl || (usedBgUrls.length > 0 ? usedBgUrls[idx % usedBgUrls.length] : '');
    if (usedBgUrls.length > 1 && bgUrl === prevBgUrl) {
      const curIdx = usedBgUrls.indexOf(bgUrl);
      bgUrl = usedBgUrls[(curIdx + 1 + (idx % (usedBgUrls.length - 1))) % usedBgUrls.length];
    }
    prevBgUrl = bgUrl;

    // Extreme scale contrast (alternating tight zoom vs wide pull)
    const isTightZoom = idx % 2 === 0;
    const bgScale = isTightZoom
      ? Number((1.24 + rng() * 0.22).toFixed(2))
      : Number((1.02 + rng() * 0.06).toFixed(2));
    const bgTiltDeg = rng() < 0.45 ? Number(((rng() - 0.5) * 4.5).toFixed(1)) : 0;
    const bgBrightness = kind === 'pure-bg' ? 0.92 : kind === 'bg-text' ? 0.68 : 0.74;

    // Character selection & extreme framing
    const showChar = kind === 'char-text' || kind === 'pure-char';
    let charData: TeaserFlashCut['character'] = null;
    if (showChar && hasChars) {
      let chosen: CharacterConfig | null = null;
      if (phrase) {
        const resolved = resolveCharacterConfig(phrase.speaker, config, allConfigs).charConfig;
        if (resolved?.avatarUrl && (characterSprites.length === 1 || rng() < 0.65)) {
          chosen = resolved;
        }
      }
      if (!chosen) {
        const nextIdx = (prevCharIdx + 1) % characterSprites.length;
        chosen = characterSprites[nextIdx];
        prevCharIdx = nextIdx;
      }

      const framingCandidates = charFramings.filter((f) => f !== prevFraming);
      const framing = isLastFlashCut
        ? 'extreme-closeup'
        : framingCandidates[Math.floor(rng() * framingCandidates.length)];
      prevFraming = framing;

      const scale =
        framing === 'extreme-closeup'
          ? Number((1.75 + rng() * 0.45).toFixed(2))
          : framing === 'center-wide'
            ? Number((0.92 + rng() * 0.14).toFixed(2))
            : Number((1.22 + rng() * 0.34).toFixed(2));

      charData = {
        key: chosen.key,
        displayName: chosen.displayName,
        avatarUrl: chosen.avatarUrl,
        color: chosen.color,
        framing,
        scale,
      };
    }

    // Text overlay (4–10 char punchy phrase, mixed horizontal / vertical / slanted + mega vs compact)
    const showText =
      (kind === 'char-text' || kind === 'bg-text' || kind === 'black-impact-text') &&
      Boolean(phrase?.text);
    let textOverlay: TeaserFlashCut['textOverlay'] = null;
    if (showText && phrase) {
      const canVertical = phrase.text.length <= 10;
      const orientRoll = rng();
      const orientation: TeaserTextOrientation = isLastFlashCut
        ? 'slanted'
        : canVertical && orientRoll < 0.34
          ? 'vertical'
          : orientRoll < 0.68
            ? 'slanted'
            : 'horizontal';

      // Alternate mega giant typography with tight compact graphic bars for stark rhythm contrast
      const sizeMode: TeaserTextSizeMode =
        isLastFlashCut || kind === 'black-impact-text'
          ? 'mega'
          : rng() < 0.66
            ? 'mega'
            : 'compact';

      const tiltDeg =
        orientation === 'slanted'
          ? rng() < 0.5
            ? -6
            : 5
          : 0;

      let anchorX: 'left' | 'center' | 'right' = 'center';
      let anchorY: 'top' | 'center' | 'bottom' = 'center';
      if (charData?.framing === 'edge-left') {
        anchorX = 'right';
        anchorY = rng() < 0.5 ? 'center' : 'bottom';
      } else if (charData?.framing === 'edge-right') {
        anchorX = 'left';
        anchorY = rng() < 0.5 ? 'center' : 'top';
      } else if (sizeMode === 'compact') {
        anchorX = rng() < 0.33 ? 'left' : rng() < 0.66 ? 'right' : 'center';
        anchorY = rng() < 0.5 ? 'top' : 'bottom';
      }

      textOverlay = {
        text: phrase.text,
        accentColor: phrase.color,
        orientation,
        sizeMode,
        tiltDeg,
        anchorX,
        anchorY,
      };
    }

    // Flash FX (0.05s white flash or black impact frame) + light instantaneous camera shake
    let flashFx: TeaserFlashFx = 'none';
    const fxRoll = rng();
    if (idx === 0 || isLastFlashCut) {
      flashFx = 'white-flash';
    } else if (fxRoll < 0.32) {
      flashFx = 'white-flash';
    } else if (fxRoll < 0.52) {
      flashFx = 'black-frame';
    }

    const shakeAmp =
      isLastFlashCut
        ? 14
        : flashFx === 'white-flash' || rng() < 0.48
          ? Math.round(6 + rng() * 8)
          : 0;

    cuts.push({
      id: `teaser-cut-${idx}`,
      index: idx,
      startSec: win.startSec,
      endSec: win.endSec,
      kind,
      flashFx,
      shakeAmp,
      bgUrl,
      bgScale,
      bgTiltDeg,
      bgBrightness,
      character: charData,
      textOverlay,
    });
  });

  const assetName =
    config.name?.trim() || config.id?.trim() || scenario.id?.trim() || '';
  const workTitle = scenario.title?.trim() || assetName || 'VisuNov';
  const workSubtitle =
    assetName && workTitle && assetName !== workTitle ? assetName : undefined;

  const preloadBgSet = new Set<string>();
  const preloadCharSet = new Set<string>();
  const preloadSet = new Set<string>();
  usedBgUrls.forEach((u) => {
    preloadBgSet.add(u);
    preloadSet.add(u);
  });
  characterSprites.forEach((c) => {
    if (c.avatarUrl) {
      preloadCharSet.add(c.avatarUrl);
      preloadSet.add(c.avatarUrl);
    }
  });

  return {
    totalDurationSec,
    isAvantMode,
    introEndSec,
    avantSlamStartSec,
    creditsStartSec,
    fadeOutDurationSec,
    bpm,
    title: workTitle,
    subtitle: workSubtitle,
    introBgUrl: usedBgUrls[0] || '',
    cuts,
    castNames: isAvantMode ? [] : castNames,
    preloadUrls: Array.from(preloadSet),
    preloadBgUrls: Array.from(preloadBgSet),
    preloadCharUrls: Array.from(preloadCharSet),
  };
}

function clamp01Ratio(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}



