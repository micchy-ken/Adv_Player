/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ParsedScenario, ScenarioConfig } from '../types';
import {
  buildMvPlan,
  EndingFontSizeTier,
  MvBeatCut,
  MvBgTransition,
  MvPhase,
} from '../utils/endingDirector';
import {
  CHARACTER_OPTIMIZE_OPTIONS,
  getCachedOptimizedImageUrl,
  preloadImageBatch,
  SCENE_OPTIMIZE_OPTIONS,
} from '../utils/imageOptimizer';

interface MvModeViewProps {
  scenario: ParsedScenario;
  config: ScenarioConfig;
  allConfigs?: Record<string, ScenarioConfig>;
  durationSec?: number;
  bpm: number;
  minimalUI?: boolean;
  loop?: boolean;
  onClose: () => void;
}

const MV_SANS_FONT_FAMILY =
  '"Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';

const SERIF_FONT_FAMILY =
  '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

const AMBIENT_SIZE_BY_TIER: Record<EndingFontSizeTier, string> = {
  sm: 'clamp(14px, 1.6vw, 20px)',
  md: 'clamp(20px, 2.5vw, 32px)',
  lg: 'clamp(28px, 3.8vw, 48px)',
};

const PHASE_LABEL: Record<MvPhase, string> = {
  short: '',
  intro: 'イントロ',
  verse: 'Aメロ',
  chorus: 'サビ',
  interlude: '間奏',
  'outro-finale': 'アウトロ',
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Exact solver for CSS cubic-bezier(0.16, 1, 0.3, 1) — snappy exponential out with dead-stop settle.
 */
function cubicBezierSnapOut(x: number): number {
  const target = clamp01(x);
  if (target === 0 || target === 1) return target;

  const x1 = 0.16;
  const y1 = 1.0;
  const x2 = 0.3;
  const y2 = 1.0;

  const sampleX = (t: number) =>
    3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const sampleDX = (t: number) =>
    3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
  const sampleY = (t: number) =>
    3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;

  let t = target;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(t) - target;
    if (Math.abs(err) < 1e-5) break;
    const dx = sampleDX(t);
    if (Math.abs(dx) < 1e-6) break;
    t = clamp01(t - err / dx);
  }
  return clamp01(sampleY(t));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Compute clip-path, opacity, or transform for the incoming background layer on beat transitions */
function getBgTransitionStyle(
  transition: MvBgTransition,
  progress01: number
): { clipPath?: string; transformOffset: string; opacity?: number } {
  if (transition === 'hard-cut' || progress01 >= 0.999) {
    return { transformOffset: 'translate3d(0, 0, 0)', opacity: 1 };
  }

  if (transition === 'crossfade') {
    return {
      transformOffset: 'translate3d(0, 0, 0)',
      opacity: easeInOutCubic(progress01),
    };
  }

  const e = cubicBezierSnapOut(progress01);

  switch (transition) {
    case 'diagonal-left': {
      const topX = lerp(-25, 125, e);
      const bottomX = lerp(-55, 100, e);
      return {
        clipPath: `polygon(0% 0%, ${Math.max(0, Math.min(100, topX))}% 0%, ${Math.max(0, Math.min(100, bottomX))}% 100%, 0% 100%)`,
        transformOffset: 'translate3d(0, 0, 0)',
      };
    }
    case 'diagonal-right': {
      const topX = lerp(125, -25, e);
      const bottomX = lerp(155, 0, e);
      return {
        clipPath: `polygon(${Math.max(0, Math.min(100, topX))}% 0%, 100% 0%, 100% 100%, ${Math.max(0, Math.min(100, bottomX))}% 100%)`,
        transformOffset: 'translate3d(0, 0, 0)',
      };
    }
    case 'slide-left': {
      const tx = lerp(100, 0, e);
      return { transformOffset: `translate3d(${tx}%, 0, 0)` };
    }
    case 'slide-right': {
      const tx = lerp(-100, 0, e);
      return { transformOffset: `translate3d(${tx}%, 0, 0)` };
    }
    case 'slide-up': {
      const ty = lerp(100, 0, e);
      return { transformOffset: `translate3d(0, ${ty}%, 0)` };
    }
    default:
      return { transformOffset: 'translate3d(0, 0, 0)' };
  }
}

/** Find active cut in O(log n) using exact absolute beat count (zero cumulative drift) */
function findActiveCutByBeat(cuts: MvBeatCut[], exactBeat: number): MvBeatCut | null {
  if (cuts.length === 0) return null;
  let lo = 0;
  let hi = cuts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const c = cuts[mid];
    if (exactBeat < c.startBeat) {
      hi = mid - 1;
    } else if (exactBeat >= c.endBeat) {
      lo = mid + 1;
    } else {
      return c;
    }
  }
  return cuts[cuts.length - 1];
}

export default function MvModeView({
  scenario,
  config,
  allConfigs,
  durationSec = 45,
  bpm,
  minimalUI = true,
  loop = false,
  onClose,
}: MvModeViewProps) {
  const plan = useMemo(
    () => buildMvPlan(scenario, config, allConfigs, durationSec, bpm),
    [scenario, config, allConfigs, durationSec, bpm]
  );

  const introPhaseEndSec = useMemo(() => {
    let end = 0;
    for (const c of plan.cuts) {
      if (c.phase === 'intro') end = c.endSec;
    }
    return end;
  }, [plan.cuts]);

  const [isReady, setIsReady] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [resolvedBgUrls, setResolvedBgUrls] = useState<Record<string, string>>({});
  const [resolvedCharUrls, setResolvedCharUrls] = useState<Record<string, string>>({});
  const finishedSignaledRef = useRef(false);
  const startPerfTimeRef = useRef<number | null>(null);

  // ESC closes when previewing interactively
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Preload, optimize, and decode ALL scenario backgrounds & portraits before starting the absolute beat clock
  useEffect(() => {
    let cancelled = false;
    finishedSignaledRef.current = false;
    startPerfTimeRef.current = null;
    if (typeof window !== 'undefined') {
      window.__STORY_FINISHED__ = false;
    }
    setElapsedSec(0);
    setFailedImages({});
    setIsReady(false);

    const bgUrls = plan.preloadBgUrls;
    const charUrls = plan.preloadCharUrls;

    const fontsReadyPromise =
      typeof document !== 'undefined' && document.fonts?.ready
        ? Promise.race([
            document.fonts.ready.then(() => {}),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
          ])
        : Promise.resolve();

    const bgPreloadPromise = preloadImageBatch(
      bgUrls.map((url) => ({ url, options: SCENE_OPTIMIZE_OPTIONS })),
      20000
    );
    const charPreloadPromise = preloadImageBatch(
      charUrls.map((url) => ({ url, options: CHARACTER_OPTIMIZE_OPTIONS })),
      20000
    );

    Promise.all([bgPreloadPromise, charPreloadPromise, fontsReadyPromise]).then(
      ([bgMap, charMap]) => {
        if (cancelled) return;
        setResolvedBgUrls(bgMap);
        setResolvedCharUrls(charMap);
        setIsReady(true);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [plan]);

  const getBgDisplayUrl = (rawUrl: string) =>
    resolvedBgUrls[rawUrl] ||
    getCachedOptimizedImageUrl(rawUrl, SCENE_OPTIMIZE_OPTIONS) ||
    rawUrl;

  const getCharDisplayUrl = (rawUrl: string) =>
    resolvedCharUrls[rawUrl] ||
    getCachedOptimizedImageUrl(rawUrl, CHARACTER_OPTIMIZE_OPTIONS) ||
    rawUrl;

  const warmAssetUrls = useMemo(() => {
    const set = new Set<string>();
    plan.preloadBgUrls.forEach((u) => {
      const resolved = resolvedBgUrls[u] || getCachedOptimizedImageUrl(u, SCENE_OPTIMIZE_OPTIONS) || u;
      if (resolved) set.add(resolved);
    });
    plan.preloadCharUrls.forEach((u) => {
      const resolved = resolvedCharUrls[u] || getCachedOptimizedImageUrl(u, CHARACTER_OPTIMIZE_OPTIONS) || u;
      if (resolved) set.add(resolved);
    });
    return Array.from(set);
  }, [plan.preloadBgUrls, plan.preloadCharUrls, resolvedBgUrls, resolvedCharUrls]);

  // Master absolute-time timeline anchored directly to performance.now() (zero BPM drift)
  useEffect(() => {
    if (!isReady) return;

    let rafId: number | null = null;
    startPerfTimeRef.current = performance.now();

    const tick = () => {
      const origin = startPerfTimeRef.current ?? performance.now();
      const nextElapsed = Math.max(0, (performance.now() - origin) / 1000);

      if (nextElapsed >= plan.totalDurationSec) {
        setElapsedSec(plan.totalDurationSec);

        if (!finishedSignaledRef.current) {
          finishedSignaledRef.current = true;
          if (typeof window !== 'undefined') {
            window.__STORY_FINISHED__ = true;
            window.dispatchEvent(
              new CustomEvent('story:finished', {
                detail: {
                  mode: 'ending',
                  variant: 'mv',
                  isFullVersion: plan.isFullVersion,
                  bpm: plan.bpm,
                  duration: plan.totalDurationSec,
                },
              })
            );
            window.dispatchEvent(
              new CustomEvent('visunov:ending-finished', {
                detail: {
                  mode: 'ending',
                  variant: 'mv',
                  isFullVersion: plan.isFullVersion,
                  bpm: plan.bpm,
                  duration: plan.totalDurationSec,
                },
              })
            );
          }
        }

        if (loop) {
          finishedSignaledRef.current = false;
          if (typeof window !== 'undefined') {
            window.__STORY_FINISHED__ = false;
          }
          startPerfTimeRef.current = performance.now();
          setElapsedSec(0);
          rafId = window.requestAnimationFrame(tick);
        }
        return;
      }

      setElapsedSec(nextElapsed);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isReady, plan, loop]);

  // ---------------------------------------------------------------------------
  // Absolute-clock beat calculations (computed fresh every frame from elapsedSec)
  // ---------------------------------------------------------------------------
  const t = elapsedSec;
  const exactBeat = (t * plan.bpm) / 60;
  const inMainPhase = isReady && exactBeat < plan.totalMainBeats;
  const inCreditsPhase = isReady && exactBeat >= plan.totalMainBeats;
  const activeCut = inMainPhase ? findActiveCutByBeat(plan.cuts, exactBeat) : null;

  // Per-cut beat-derived local timing (zero drift relative to exactBeat; supports 0.5-beat finale cuts)
  const beatWithinCut = activeCut ? Math.max(0, exactBeat - activeCut.startBeat) : 0;
  const localT = beatWithinCut * plan.beatSec;
  const cutDur = activeCut ? Math.max(0.05, activeCut.beatCount * plan.beatSec) : 1;
  const cutProgress = activeCut ? clamp01(beatWithinCut / Math.max(0.25, activeCut.beatCount)) : 0;

  // Per-beat absolute phase (0..1 inside current beat)
  const beatPhase = exactBeat - Math.floor(exactBeat);
  const beatLocalT = beatPhase * plan.beatSec;
  const beatKick = beatLocalT < 0.11 ? (1 - beatLocalT / 0.11) * (1 - beatLocalT / 0.11) : 0;

  // Soft smooth musical breathing pulse synced to every beat (used for subtle light & lyric micro-zoom in calm 16–60s MV)
  const softBeatAttack = clamp01(beatPhase / 0.08);
  const softBeatDecay = Math.pow(1 - beatPhase, 2.1);
  const softBeatPulse = softBeatAttack * softBeatDecay;

  const isShortCalmMv = !plan.isFullVersion && activeCut?.phase === 'short';
  // Decouple camera/character bounce during calm phases AND calm 16–60s Short MV
  const isCalmPhase =
    activeCut?.phase === 'intro' || activeCut?.phase === 'interlude' || isShortCalmMv;
  const effectiveBeatKick = isCalmPhase ? 0 : beatKick;

  // Camera impact FX on beat cuts (camera shake + zoom punch)
  let cameraShakeX = 0;
  let cameraShakeY = 0;
  let cameraScale = 1 + effectiveBeatKick * 0.014;

  if (activeCut) {
    const hasShake =
      activeCut.impactFx === 'shake' || activeCut.impactFx === 'flash-shake';
    if (hasShake && localT < 0.12) {
      const decay = 1 - localT / 0.12;
      const amp = (activeCut.isFinaleCut ? 15 : 11) * decay * decay;
      cameraShakeX = Math.sin(localT * 190 + activeCut.index * 2.1) * amp;
      cameraShakeY = Math.cos(localT * 230 + activeCut.index * 1.7) * (amp * 0.72);
    }

    if (activeCut.impactFx === 'zoom-punch' && localT < 0.12) {
      const punch = 1 - cubicBezierSnapOut(localT / 0.12);
      cameraScale += punch * 0.085;
    }
  }

  // Crisp white flash on cut start (scaled proportionally for 0.5-beat outro-finale cuts)
  let flashOpacity = 0;
  const cutFlashDur = Math.min(0.085, cutDur * 0.36);
  if (
    activeCut &&
    (activeCut.impactFx === 'flash' || activeCut.impactFx === 'flash-shake') &&
    localT < cutFlashDur
  ) {
    flashOpacity = (1 - localT / cutFlashDur) * (activeCut.isFinaleCut ? 0.9 : 0.82);
  }

  // White-flash landing into black Credits screen (Serif font preserved)
  const creditsLocalT = Math.max(0, t - plan.mainDurationSec);
  const creditsFadeOutStart = Math.max(
    plan.mainDurationSec + 0.6,
    plan.totalDurationSec - plan.fadeOutDurationSec
  );
  let creditsOpacity = 0;
  let creditsFlashAlpha = 0;

  if (inCreditsPhase && t < plan.totalDurationSec) {
    const flashDur = 0.24;
    if (creditsLocalT < flashDur) {
      creditsFlashAlpha = Math.pow(1 - creditsLocalT / flashDur, 1.45) * 0.96;
    }
    const enterCreditsDur = 0.2;
    if (creditsLocalT < enterCreditsDur) {
      creditsOpacity = easeInOutCubic(creditsLocalT / enterCreditsDur);
    } else if (t < creditsFadeOutStart) {
      creditsOpacity = 1;
    } else {
      creditsOpacity =
        1 - easeInOutCubic((t - creditsFadeOutStart) / Math.max(0.2, plan.fadeOutDurationSec));
    }
  }

  // Background transition progress: silky 0.55s crossfade / 0.42s slide for Short MV, snappy 0.16s for Full MV
  const bgTransDur =
    activeCut?.bgTransition === 'crossfade'
      ? Math.min(0.58, cutDur * 0.35)
      : isShortCalmMv
        ? Math.min(0.42, cutDur * 0.28)
        : Math.min(0.16, cutDur * 0.55);
  const bgTransProgress = clamp01(localT / Math.max(0.04, bgTransDur));
  const bgTransStyle = activeCut
    ? getBgTransitionStyle(activeCut.bgTransition, bgTransProgress)
    : { transformOffset: 'translate3d(0, 0, 0)', opacity: 1 };

  const showPrevBg = Boolean(
    activeCut &&
      activeCut.prevBgUrl &&
      activeCut.bgTransition !== 'hard-cut' &&
      bgTransProgress < 0.995
  );

  // Dynamic subtle background drift within each cut (Intro uses a dedicated smooth panoramic horizontal scroll)
  const isIntroCut = activeCut?.phase === 'intro';
  const bgMotionScale = activeCut
    ? isIntroCut
      ? 1.16
      : isShortCalmMv
        ? activeCut.zoomDir === 1
          ? lerp(1.03, 1.09, cutProgress)
          : lerp(1.09, 1.03, cutProgress)
        : activeCut.isFinaleCut
          ? lerp(1.08, 1.18, cutProgress)
          : isCalmPhase
            ? activeCut.zoomDir === 1
              ? lerp(1.04, 1.1, cutProgress)
              : lerp(1.1, 1.04, cutProgress)
            : activeCut.zoomDir === 1
              ? lerp(1.06, 1.13, cutProgress)
              : lerp(1.13, 1.06, cutProgress)
    : 1.08;
  const bgMotionX = activeCut
    ? isIntroCut
      ? lerp(5.5, -5.5, cutProgress)
      : lerp(-activeCut.panDirX * 0.4, activeCut.panDirX * 0.4, cutProgress)
    : 0;
  const bgMotionY = activeCut
    ? isIntroCut
      ? 0
      : lerp(-activeCut.panDirY * 0.4, activeCut.panDirY * 0.4, cutProgress)
    : 0;

  // Subtle beat-synced background brightness modulation for Short MV (keeps musical groove without busy cuts)
  const shortBeatBrightnessBoost = isShortCalmMv ? softBeatPulse * 0.06 : 0;
  const shortBeatGlowOpacity = isShortCalmMv ? 0.025 + softBeatPulse * 0.095 : 0;

  // Fixed 8-beat Intro Title overlay (calibrated cleanly to introPhaseEndSec at any BPM)
  const renderIntroTitle = (cut: MvBeatCut) => {
    if (!cut.introTitle) return null;

    const fadeInDur = Math.max(0.2, Math.min(0.75, introPhaseEndSec * 0.28));
    const fadeOutDur = Math.max(0.2, Math.min(0.55, introPhaseEndSec * 0.24));
    const fadeIn = easeInOutCubic(clamp01(t / fadeInDur));
    const fadeOut =
      introPhaseEndSec > fadeOutDur
        ? easeInOutCubic(clamp01((introPhaseEndSec - t) / fadeOutDur))
        : 1;
    const titleOpacity = clamp01(fadeIn * fadeOut);
    if (titleOpacity <= 0.005) return null;

    const riseY = lerp(12, 0, fadeIn);

    return (
      <div
        className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center px-8 text-center"
        style={{
          fontFamily: SERIF_FONT_FAMILY,
          opacity: titleOpacity,
        }}
      >
        <div
          className="relative max-w-4xl px-8 py-7 will-change-transform"
          style={{
            transform: `translate3d(0, ${riseY}px, 0)`,
          }}
        >
          <div
            className="absolute inset-0 -z-10 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.22) 58%, transparent 100%)',
            }}
          />
          {cut.introTitle.subtitle && (
            <p
              className="text-white/90 leading-snug mb-4"
              style={{
                fontSize: 'clamp(20px, 2.7vw, 36px)',
                letterSpacing: '0.24em',
                paddingLeft: '0.24em',
                textWrap: 'balance',
                textShadow: '0 2px 18px rgba(0,0,0,0.92), 0 1px 3px rgba(0,0,0,0.85)',
              }}
            >
              {cut.introTitle.subtitle}
            </p>
          )}
          <div
            className="h-px bg-white/45 mx-auto mb-5"
            style={{
              width: `clamp(48px, ${Math.round(12 * fadeIn)}vw, 132px)`,
            }}
            aria-hidden="true"
          />
          <h1
            className="text-white font-normal leading-snug"
            style={{
              fontSize: 'clamp(26px, 5.2vw, 66px)',
              letterSpacing: '0.18em',
              textShadow: '0 4px 28px rgba(0,0,0,0.92), 0 1px 4px rgba(0,0,0,0.85)',
              textWrap: 'balance',
            }}
          >
            {cut.introTitle.title}
          </h1>
          <div
            className="h-px bg-white/30 mx-auto mt-5"
            style={{
              width: `clamp(32px, ${Math.round(8 * fadeIn)}vw, 88px)`,
            }}
            aria-hidden="true"
          />
        </div>
      </div>
    );
  };

  // Character cut-in renderer with rich framing preset variations (left, right, center, close-ups, silhouette, wide)
  const renderCharacterPreset = (cut: MvBeatCut) => {
    const char = cut.character;
    if (!char) return null;

    const isShortCalmCut = cut.phase === 'short';
    const isCutCalm = cut.phase === 'intro' || cut.phase === 'interlude' || isShortCalmCut;
    const isInterludeCut = cut.phase === 'interlude';
    const isSilhouette = char.preset === 'silhouette';
    const isWide = char.preset === 'wide';
    const isCloseup = char.preset.startsWith('closeup-');
    const isCenter = char.preset === 'center' || char.preset === 'closeup-center' || isWide;
    const isLeft = char.preset === 'left' || char.preset === 'closeup-left';
    const isRight = char.preset === 'right' || char.preset === 'closeup-right' || isSilhouette;

    // 16–60s Short MV: 0.5s smooth fade-in + slow gentle horizontal slide/zoom + 0.38s lingering fade-out
    const fadeInDur = isShortCalmCut
      ? Math.min(0.52, cutDur * 0.25)
      : isCutCalm
        ? 0.42
        : cut.isFinaleCut
          ? Math.min(0.08, cutDur * 0.35)
          : 0.12;
    const fadeOutDur = isShortCalmCut ? Math.min(0.4, cutDur * 0.2) : 0;
    const enterP = isShortCalmCut
      ? easeInOutCubic(clamp01(localT / Math.max(0.12, fadeInDur)))
      : cubicBezierSnapOut(clamp01(localT / fadeInDur));
    const exitFade =
      fadeOutDur > 0 && localT > cutDur - fadeOutDur
        ? easeInOutCubic(clamp01((cutDur - localT) / fadeOutDur))
        : 1;
    const charOpacity = isShortCalmCut
      ? clamp01(enterP * exitFade)
      : isCutCalm
        ? clamp01(enterP * 1.15)
        : 1;

    let enterX = 0;
    let enterY = 0;
    let enterScale = 1;

    if (isShortCalmCut) {
      // Silky gentle entrance float instead of abrupt punch-in
      if (char.enterFrom === 'left') {
        enterX = lerp(-24, 0, enterP);
      } else if (char.enterFrom === 'right') {
        enterX = lerp(24, 0, enterP);
      } else {
        enterY = lerp(16, 0, enterP);
      }
    } else if (char.enterFrom === 'left') {
      enterX = lerp(-140, 0, enterP);
    } else if (char.enterFrom === 'right') {
      enterX = lerp(140, 0, enterP);
    } else if (char.enterFrom === 'bottom') {
      enterY = lerp(isCutCalm ? 44 : 120, 0, enterP);
    } else {
      // 'zoom' punch entrance for dramatic Full-Version center & close-up cuts
      enterScale = lerp(1.24, 1.0, enterP);
    }

    const driftX = isShortCalmCut
      ? isLeft
        ? lerp(0, 20, cutProgress)
        : isRight
          ? lerp(0, -20, cutProgress)
          : lerp(-10, 10, cutProgress)
      : isLeft
        ? lerp(0, 12, cutProgress)
        : isRight
          ? lerp(0, isSilhouette ? -8 : -12, cutProgress)
          : 0;
    const containerScale = isShortCalmCut
      ? lerp(0.99, 1.028, cutProgress)
      : enterScale + effectiveBeatKick * 0.015;

    // Inner portrait image scale: gentle lingering zoom in Short MV; dramatic close-up in Full MV
    const imgScale = isShortCalmCut
      ? lerp(char.closeupScale, char.closeupScale + 0.045, cutProgress)
      : isCloseup
        ? lerp(char.closeupScale, char.closeupScale + (cut.isFinaleCut ? 0.1 : 0.05), cutProgress)
        : lerp(1.0, isCutCalm ? 1.025 : 1.04, cutProgress);

    // Positioning container per preset
    const wrapperStyle: React.CSSProperties = isCenter
      ? {
          left: '50%',
          bottom: isCloseup ? '6vh' : '5vh',
          transform: `translate3d(calc(-50% + ${enterX + driftX}px), ${enterY}px, 0) scale(${containerScale})`,
          transformOrigin: 'center bottom',
          opacity: charOpacity,
        }
      : {
          left: isLeft ? 'clamp(14px, 4.5vw, 72px)' : undefined,
          right: isRight
            ? isSilhouette
              ? 'clamp(16px, 6vw, 96px)'
              : 'clamp(14px, 4.5vw, 72px)'
            : undefined,
          bottom: isCloseup ? '6vh' : '5vh',
          transform: `translate3d(${enterX + driftX}px, ${enterY}px, 0) scale(${containerScale})`,
          transformOrigin: isLeft ? 'left bottom' : 'right bottom',
          opacity: charOpacity,
        };

    // Frame silhouette varies by preset so every cut has distinct layout energy
    let frameStyle: React.CSSProperties;
    let frameClipPath: string | undefined;

    if (char.preset === 'closeup-center') {
      frameStyle = {
        width: cut.isFinaleCut ? 'clamp(300px, 56vw, 720px)' : 'clamp(280px, 46vw, 620px)',
        height: cut.isFinaleCut ? 'clamp(300px, 76vh, 660px)' : 'clamp(280px, 70vh, 600px)',
      };
      frameClipPath = cut.isFinaleCut
        ? 'polygon(3% 0%, 100% 0%, 97% 100%, 0% 100%)'
        : 'polygon(4% 0%, 100% 2%, 96% 100%, 0% 98%)';
    } else if (char.preset === 'closeup-left') {
      frameStyle = {
        width: 'clamp(260px, 40vw, 540px)',
        height: 'clamp(290px, 74vh, 640px)',
      };
      frameClipPath = 'polygon(0% 0%, 100% 0%, 88% 100%, 0% 100%)';
    } else if (char.preset === 'closeup-right') {
      frameStyle = {
        width: 'clamp(260px, 40vw, 540px)',
        height: 'clamp(290px, 74vh, 640px)',
      };
      frameClipPath = 'polygon(12% 0%, 100% 0%, 100% 100%, 0% 100%)';
    } else if (char.preset === 'silhouette') {
      frameStyle = {
        height: 'clamp(220px, 56vh, 480px)',
        aspectRatio: '3 / 4',
      };
    } else if (char.preset === 'wide') {
      // Pulled-back distant framing so the background scenery stays dominant
      frameStyle = {
        height: 'clamp(185px, 44vh, 370px)',
        aspectRatio: '3 / 4',
      };
    } else if (char.preset === 'center') {
      frameStyle = {
        width: 'clamp(230px, 34vw, 440px)',
        height: 'clamp(270px, 66vh, 580px)',
      };
    } else {
      // Standard left / right MV cut-in
      frameStyle = {
        height: 'clamp(230px, 56vh, 500px)',
        aspectRatio: '3 / 4',
      };
    }

    const isSoftFrame = isWide || isInterludeCut || isShortCalmCut;

    return (
      <div
        key={`${cut.id}-char`}
        className="absolute z-30 pointer-events-none flex items-end will-change-transform"
        style={wrapperStyle}
      >
        <div className="relative">
          {/* Graphic accent slab behind portrait (omitted for silhouette, muted for interlude/wide) */}
          {isSilhouette ? (
            <div
              className="absolute -inset-2 bg-black/50 blur-sm"
              style={{
                transform: 'translate3d(6px, 8px, 0)',
              }}
            />
          ) : (
            <div
              className="absolute -inset-2"
              style={{
                backgroundColor: char.color,
                opacity: isSoftFrame ? 0.34 : 0.85,
                clipPath: frameClipPath,
                transform: `translate3d(${isLeft ? -10 : isRight ? 10 : 0}px, ${isCenter ? 10 : 8}px, 0) skewX(${isLeft ? 5 : isRight ? -5 : -3}deg)`,
              }}
            />
          )}
          <div
            className={
              isSilhouette
                ? 'relative overflow-hidden border border-white/15 bg-black/80 shadow-[0_24px_60px_rgba(0,0,0,0.92)]'
                : isSoftFrame
                  ? 'relative overflow-hidden border border-white/45 bg-zinc-950 shadow-[0_24px_60px_rgba(0,0,0,0.85)]'
                  : 'relative overflow-hidden border-2 border-white/85 bg-zinc-950 shadow-[0_24px_60px_rgba(0,0,0,0.88)]'
            }
            style={{
              ...frameStyle,
              clipPath: frameClipPath,
              opacity: isSilhouette ? 0.78 : isWide ? 0.88 : 1,
            }}
          >
            {!failedImages[char.avatarUrl] ? (
              <img
                src={getCharDisplayUrl(char.avatarUrl)}
                alt={char.displayName}
                referrerPolicy="no-referrer"
                decoding="sync"
                loading="eager"
                onError={() =>
                  setFailedImages((prev) => ({
                    ...prev,
                    [char.avatarUrl]: true,
                  }))
                }
                className="w-full h-full object-cover will-change-transform"
                style={{
                  objectPosition: isCloseup ? '50% 16%' : '50% 10%',
                  transform: `scale(${imgScale})`,
                  transformOrigin: isCloseup ? '50% 18%' : '50% 12%',
                  filter: isSilhouette
                    ? 'brightness(0.16) contrast(1.45) saturate(0.15)'
                    : isInterludeCut
                      ? 'contrast(1.02) saturate(0.92) brightness(0.92)'
                      : cut.isFinaleCut
                        ? 'contrast(1.1) saturate(1.12)'
                        : 'contrast(1.06) saturate(1.08)',
                }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white font-black text-xl tracking-widest">
                {char.displayName}
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/88 via-black/38 to-transparent" />
            {!cut.isFinaleCut && !isSilhouette && (
              <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between">
                <span className="text-xs font-black tracking-[0.22em] text-white/95 uppercase drop-shadow">
                  {char.displayName}
                </span>
                <span
                  className="w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: char.color }}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Lyric cut-in motion — 3 distinct styles + beat-synced smooth switching & micro-zoom in calm 16–60s Short MV
  const renderKineticLyric = (cut: MvBeatCut) => {
    if (!cut.lyric) return null;

    const isShortCalmCut = cut.phase === 'short';
    const hasMidSwitch = Boolean(isShortCalmCut && cut.secondaryLyric && cut.beatCount === 8);
    const halfCutDur = cutDur * 0.5;
    const useSecondary = hasMidSwitch && localT >= halfCutDur;
    const activeLyric = useSecondary && cut.secondaryLyric ? cut.secondaryLyric : cut.lyric;
    const segLocalT = hasMidSwitch ? (useSecondary ? localT - halfCutDur : localT) : localT;
    const segDur = hasMidSwitch ? halfCutDur : cutDur;

    const { text, style, accentColor, tiltDeg, anchorX, anchorY, slideDir, verticalSide } =
      activeLyric;
    const isBgHero = cut.composition === 'bg-lyric';

    // Subtle beat-synced micro-zoom & graceful fade-in/out for calm 16–60s Short MV
    const calmBeatZoom = isShortCalmCut ? 1 + softBeatPulse * 0.024 : 1;
    const calmLyricFadeIn = isShortCalmCut ? easeInOutCubic(clamp01(segLocalT / 0.28)) : 1;
    const calmLyricFadeOut =
      isShortCalmCut && segLocalT > segDur - 0.26
        ? easeInOutCubic(clamp01((segDur - segLocalT) / 0.26))
        : 1;
    const calmLyricOpacity = isShortCalmCut ? clamp01(calmLyricFadeIn * calmLyricFadeOut) : 1;

    if (style === 'vertical-cutin') {
      const p = isShortCalmCut
        ? easeInOutCubic(clamp01(segLocalT / 0.3))
        : cubicBezierSnapOut(clamp01(segLocalT / 0.12));
      const scale = (isShortCalmCut ? lerp(1.06, 1.0, p) : lerp(1.55, 1.0, p)) * calmBeatZoom;
      const slideY = lerp(isShortCalmCut ? -16 : -36, 0, p);
      const isLeft = verticalSide === 'left';

      return (
        <div
          key={`${cut.id}-lyric-${useSecondary ? 'b' : 'a'}`}
          className="absolute top-1/2 z-40 pointer-events-none flex items-center gap-4 will-change-transform"
          style={
            isBgHero
              ? {
                  left: '50%',
                  transform: `translate3d(-50%, calc(-50% + ${slideY}px), 0) scale(${scale})`,
                  transformOrigin: 'center center',
                  opacity: isShortCalmCut ? calmLyricOpacity : segLocalT < 0.015 ? 0.85 : 1,
                }
              : {
                  left: isLeft ? 'clamp(28px, 7.5vw, 116px)' : undefined,
                  right: !isLeft ? 'clamp(28px, 7.5vw, 116px)' : undefined,
                  transform: `translate3d(0, calc(-50% + ${slideY}px), 0) scale(${scale})`,
                  transformOrigin: 'center center',
                  opacity: isShortCalmCut ? calmLyricOpacity : segLocalT < 0.015 ? 0.85 : 1,
                }
          }
        >
          <div
            className="w-1.5 sm:w-2 self-stretch shrink-0"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 0 18px ${accentColor}`,
              transform: `scaleY(${p})`,
              transformOrigin: 'top center',
            }}
          />
          <div
            className="text-white select-none"
            style={{
              writingMode: 'vertical-rl',
              textOrientation: 'upright',
              fontFamily: MV_SANS_FONT_FAMILY,
              fontWeight: 900,
              fontSize: isBgHero
                ? text.length <= 4
                  ? 'clamp(56px, 10.5vw, 132px)'
                  : text.length <= 8
                    ? 'clamp(44px, 7.6vw, 94px)'
                    : text.length <= 13
                      ? 'clamp(34px, 5.4vw, 68px)'
                      : 'clamp(24px, 4vw, 50px)'
                : text.length <= 4
                  ? 'clamp(46px, 8.5vw, 108px)'
                  : text.length <= 8
                    ? 'clamp(36px, 6vw, 76px)'
                    : text.length <= 13
                      ? 'clamp(28px, 4.5vw, 56px)'
                      : 'clamp(22px, 3.6vw, 44px)',
              lineHeight: 1.08,
              letterSpacing: '0.08em',
              maxHeight: '82vh',
              textShadow:
                '0 4px 0 rgba(0,0,0,0.92), 0 0 28px rgba(0,0,0,0.85), -2px -2px 0 rgba(0,0,0,0.75)',
              WebkitTextStroke: '1.5px rgba(0, 0, 0, 0.72)',
            }}
          >
            {text}
          </div>
        </div>
      );
    }

    if (style === 'fast-slide') {
      const p = isShortCalmCut
        ? easeInOutCubic(clamp01(segLocalT / 0.32))
        : cubicBezierSnapOut(clamp01(segLocalT / 0.15));
      const offsetVw = lerp(slideDir * (isShortCalmCut ? -10 : -68), 0, p);
      const topPos = isBgHero
        ? '50%'
        : anchorY === 'top'
          ? '20%'
          : anchorY === 'bottom'
            ? '76%'
            : '48%';
      const alignClass =
        anchorX === 'left'
          ? 'left-[6vw] text-left items-start'
          : anchorX === 'right'
            ? 'right-[6vw] text-right items-end'
            : 'left-1/2 -translate-x-1/2 text-center items-center';
      const slideFontSize = isBgHero
        ? text.length <= 7
          ? 'clamp(42px, 8vw, 108px)'
          : text.length <= 13
            ? 'clamp(32px, 5.8vw, 78px)'
            : text.length <= 18
              ? 'clamp(24px, 4.4vw, 60px)'
              : 'clamp(20px, 3.5vw, 46px)'
        : text.length <= 7
          ? 'clamp(34px, 6.2vw, 82px)'
          : text.length <= 13
            ? 'clamp(26px, 4.6vw, 62px)'
            : text.length <= 18
              ? 'clamp(22px, 3.8vw, 50px)'
              : 'clamp(18px, 3vw, 40px)';
      const slideWrapClass = text.length <= 14 ? 'whitespace-nowrap' : 'whitespace-normal';

      return (
        <div
          key={`${cut.id}-lyric-${useSecondary ? 'b' : 'a'}`}
          className={`absolute z-40 pointer-events-none flex flex-col max-w-[88vw] will-change-transform ${alignClass}`}
          style={{
            top: topPos,
            opacity: calmLyricOpacity,
            transform: `${anchorX === 'center' ? 'translateX(-50%) ' : ''}translate3d(${offsetVw}vw, -50%, 0) scale(${calmBeatZoom})`,
          }}
        >
          <div className="relative inline-block px-5 py-2 max-w-[86vw]">
            <div
              className="absolute inset-0 -skew-x-12 bg-black/80 border-l-4"
              style={{ borderColor: accentColor }}
            />
            <span
              className={`relative block text-white ${slideWrapClass}`}
              style={{
                fontFamily: MV_SANS_FONT_FAMILY,
                fontWeight: 900,
                fontSize: slideFontSize,
                lineHeight: 1.15,
                letterSpacing: '0.04em',
                textWrap: 'balance',
                textShadow: '0 4px 16px rgba(0,0,0,0.9)',
              }}
            >
              {text}
            </span>
          </div>
        </div>
      );
    }

    // Slant & Slam (Full MV: snappy scale(1.8)->1.0; Calm Short MV: graceful scale(1.08)->1.0 + subtle beat zoom)
    const p = isShortCalmCut
      ? easeInOutCubic(clamp01(segLocalT / 0.3))
      : cubicBezierSnapOut(clamp01(segLocalT / 0.12));
    const scale =
      (isShortCalmCut
        ? lerp(1.08, 1.0, p)
        : lerp(cut.isFinaleCut || isBgHero ? 1.9 : 1.8, 1.0, p)) * calmBeatZoom;
    const topPos = cut.isFinaleCut
      ? cut.character
        ? '75%'
        : '50%'
      : isBgHero
        ? '50%'
        : anchorY === 'top'
          ? '22%'
          : anchorY === 'bottom'
            ? '75%'
            : '50%';
    const leftPos =
      isBgHero || anchorX === 'center'
        ? '50%'
        : anchorX === 'left'
          ? '34%'
          : '66%';

    const slamFontSize = isBgHero
      ? text.length <= 7
        ? 'clamp(50px, 9.5vw, 124px)'
        : text.length <= 13
          ? 'clamp(34px, 6.4vw, 86px)'
          : text.length <= 18
            ? 'clamp(26px, 4.6vw, 64px)'
            : 'clamp(20px, 3.6vw, 48px)'
      : text.length <= 7
        ? 'clamp(42px, 8vw, 102px)'
        : text.length <= 13
          ? 'clamp(30px, 5.4vw, 74px)'
          : text.length <= 18
            ? 'clamp(24px, 4.2vw, 56px)'
            : 'clamp(19px, 3.2vw, 42px)';
    const slamWrapClass = text.length <= 14 ? 'whitespace-nowrap' : 'whitespace-normal';

    return (
      <div
        key={`${cut.id}-lyric-${useSecondary ? 'b' : 'a'}`}
        className="absolute z-40 pointer-events-none max-w-[90vw] text-center will-change-transform"
        style={{
          top: topPos,
          left: leftPos,
          opacity: calmLyricOpacity,
          transform: `translate3d(-50%, -50%, 0) rotate(${tiltDeg}deg) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        <div className="relative inline-block px-5 py-2 max-w-[86vw]">
          {cut.isFinaleCut && (
            <div
              className="absolute inset-0 -skew-x-6 bg-black/68 border-y-2"
              style={{ borderColor: accentColor }}
            />
          )}
          {!isShortCalmCut && segLocalT < 0.12 && (
            <span
              aria-hidden="true"
              className={`absolute inset-0 flex items-center justify-center select-none pointer-events-none px-5 py-2 ${slamWrapClass}`}
              style={{
                fontFamily: MV_SANS_FONT_FAMILY,
                fontWeight: 900,
                fontSize: slamFontSize,
                lineHeight: 1.12,
                letterSpacing: '0.03em',
                textWrap: 'balance',
                color: accentColor,
                opacity: (1 - p) * 0.78,
                transform: `translate3d(${(1 - p) * 14}px, ${(1 - p) * -8}px, 0)`,
              }}
            >
              {text}
            </span>
          )}
          <span
            className={`relative block text-white ${slamWrapClass}`}
            style={{
              fontFamily: MV_SANS_FONT_FAMILY,
              fontWeight: 900,
              fontSize: slamFontSize,
              lineHeight: 1.12,
              letterSpacing: '0.03em',
              textWrap: 'balance',
              textShadow:
                '0 5px 0 rgba(0,0,0,0.95), 0 10px 30px rgba(0,0,0,0.88), -2px -2px 0 rgba(0,0,0,0.82)',
              WebkitTextStroke: '1.5px rgba(0,0,0,0.78)',
            }}
          >
            {text}
          </span>
          {!cut.isFinaleCut && (
            <div
              className="h-1.5 mt-1.5 mx-auto"
              style={{
                backgroundColor: accentColor,
                width: `${Math.round(p * 100)}%`,
                boxShadow: `0 0 16px ${accentColor}`,
              }}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      id="mv-mode-overlay"
      className="fixed inset-0 z-50 w-[100vw] h-[100vh] overflow-hidden bg-black text-white select-none"
      style={{ fontFamily: MV_SANS_FONT_FAMILY }}
    >
      {/* Keep all preloaded bitmaps resident in the compositor so 2-beat MV cuts paint in 0ms */}
      {isReady && warmAssetUrls.length > 0 && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 w-px h-px overflow-hidden pointer-events-none z-0"
          style={{ opacity: 0.001 }}
        >
          {warmAssetUrls.map((url) => (
            <img
              key={url}
              src={url}
              alt=""
              referrerPolicy="no-referrer"
              decoding="sync"
              loading="eager"
              width={1}
              height={1}
            />
          ))}
        </div>
      )}

      {/* PHASE 1: BPM-Synced Kinetic MV Stage */}
      {inMainPhase && activeCut && (
        <div
          className="absolute inset-0 overflow-hidden will-change-transform"
          style={{
            transform: `translate3d(${cameraShakeX}px, ${cameraShakeY}px, 0) scale(${cameraScale})`,
            transformOrigin: 'center center',
          }}
        >
          {/* LAYER 1 (BACK): Instant Cut / Diagonal Mask / Fast Slide Backgrounds */}
          <div className="absolute inset-0 z-10 overflow-hidden bg-zinc-950">
            {showPrevBg && activeCut.prevBgUrl && !failedImages[activeCut.prevBgUrl] && (
              <div className="absolute inset-0">
                <img
                  src={getBgDisplayUrl(activeCut.prevBgUrl)}
                  alt=""
                  referrerPolicy="no-referrer"
                  decoding="sync"
                  loading="eager"
                  className="w-full h-full object-cover scale-110 brightness-75"
                />
              </div>
            )}

            <div
              key={`${activeCut.id}-bg`}
              className="absolute inset-0 will-change-transform"
              style={{
                clipPath: bgTransStyle.clipPath,
                transform: bgTransStyle.transformOffset,
                opacity: bgTransStyle.opacity ?? 1,
              }}
            >
              <div
                className="w-full h-full will-change-transform"
                style={{
                  transform: `translate3d(${bgMotionX}%, ${bgMotionY}%, 0) scale(${bgMotionScale})`,
                }}
              >
                {activeCut.bgUrl && !failedImages[activeCut.bgUrl] ? (
                  <img
                    src={getBgDisplayUrl(activeCut.bgUrl)}
                    alt=""
                    referrerPolicy="no-referrer"
                    decoding="sync"
                    loading="eager"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [activeCut.bgUrl]: true }))
                    }
                    className="w-full h-full object-cover"
                    style={{
                      filter: isShortCalmMv
                        ? `contrast(1.06) saturate(1.08) brightness(${(
                            (activeCut.composition === 'bg-only'
                              ? 0.88
                              : activeCut.composition === 'bg-lyric'
                                ? 0.82
                                : 0.76) + shortBeatBrightnessBoost
                          ).toFixed(3)})`
                        : activeCut.phase === 'intro'
                          ? 'contrast(1.06) saturate(1.06) brightness(0.76)'
                          : activeCut.phase === 'interlude'
                            ? 'contrast(1.04) saturate(0.95) brightness(0.78)'
                            : activeCut.composition === 'bg-lyric'
                              ? 'contrast(1.1) saturate(1.16) brightness(0.84)'
                              : activeCut.composition === 'char-only'
                                ? 'contrast(1.1) saturate(1.14) brightness(0.8)'
                                : 'contrast(1.12) saturate(1.14) brightness(0.74)',
                    }}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-black" />
                )}
              </div>
            </div>

            {(activeCut.bgTransition === 'diagonal-left' ||
              activeCut.bgTransition === 'diagonal-right') &&
              bgTransProgress < 0.92 && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(115deg, transparent 48%, rgba(255,255,255,0.65) 50%, transparent 52%)',
                    opacity: (1 - bgTransProgress) * 0.85,
                  }}
                />
              )}

            {/* High-contrast MV scrim + dynamic beat vignette */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundColor:
                  activeCut.composition === 'bg-only'
                    ? 'rgba(0,0,0,0.18)'
                    : isCalmPhase
                      ? 'rgba(0,0,0,0.3)'
                      : activeCut.composition === 'bg-lyric'
                        ? 'rgba(0,0,0,0.3)'
                        : activeCut.composition === 'char-only'
                          ? 'rgba(0,0,0,0.28)'
                          : 'rgba(0,0,0,0.38)',
              }}
            />

            {/* Subtle beat-synced ambient light pulse on background for calm 16–60s MV */}
            {isShortCalmMv && shortBeatGlowOpacity > 0.004 && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 44%, rgba(255,248,232,0.58) 0%, rgba(255,240,210,0.18) 46%, transparent 78%)',
                  opacity: shortBeatGlowOpacity,
                  mixBlendMode: 'screen',
                }}
              />
            )}

            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0.06) 10%, rgba(0,0,0,0.78) 100%)',
              }}
            />

            {/* Letterbox framing bars */}
            <div className="absolute inset-x-0 top-0 h-[5vh] bg-black/90 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-[5vh] bg-black/90 pointer-events-none" />
          </div>

          {/* LAYER 1.5 (AMBIENT DENSITY): Hidden during Intro; poetic cool-down during Interlude & bg-only */}
          <div
            className="absolute inset-0 z-20 overflow-hidden pointer-events-none"
            style={{
              opacity:
                activeCut.phase === 'intro'
                  ? 0
                  : activeCut.composition === 'bg-only'
                    ? 0.85
                    : activeCut.composition === 'char-only'
                      ? 0.45
                      : isShortCalmMv
                        ? 0.55
                        : 1,
            }}
          >
            {plan.ambientTracks.map((track) => {
              const p = (t - track.startSec) / track.travelSec;
              if (p < -0.02 || p > 1.02) return null;

              const progress = clamp01(p);
              const edgeFade = clamp01(progress / 0.1) * clamp01((1 - progress) / 0.1);
              const isInterludePhase = activeCut.phase === 'interlude';
              const itemOpacity = isInterludePhase
                ? Math.min(0.86, track.opacity * 2.15 * edgeFade)
                : track.opacity * edgeFade;
              if (itemOpacity <= 0.005) return null;

              const isVertical = track.orientation === 'vertical';
              const transform = isVertical
                ? track.direction === -1
                  ? `translate3d(0, calc(${(1 - progress) * 112 - 8}vh - ${progress * 105}%), 0)`
                  : `translate3d(0, calc(${progress * 112 - 8}vh - ${(1 - progress) * 105}%), 0)`
                : `translate3d(calc(${(1 - progress) * 112 - 8}vw - ${progress * 105}%), 0, 0)`;

              return (
                <div
                  key={track.id}
                  className="absolute whitespace-nowrap text-white/90 will-change-transform font-bold"
                  style={{
                    top: isVertical ? 0 : `${track.lanePercent}%`,
                    left: isVertical ? `${track.lanePercent}%` : 0,
                    writingMode: isVertical ? 'vertical-rl' : 'horizontal-tb',
                    fontFamily: MV_SANS_FONT_FAMILY,
                    fontSize: AMBIENT_SIZE_BY_TIER[track.sizeTier],
                    letterSpacing: isVertical ? '0.18em' : '0.12em',
                    opacity: itemOpacity,
                    transform,
                    textShadow: '0 2px 12px rgba(0, 0, 0, 0.78)',
                  }}
                >
                  {track.text}
                </div>
              );
            })}
          </div>

          {/* LAYER 2 (CHARACTER PRESET FRAMING): Left / Right / Center / Close-Up / Silhouette / Wide */}
          {renderCharacterPreset(activeCut)}

          {/* LAYER 2.5 (FULL-VERSION INTRO TITLE): Smooth cinematic work title during Intro */}
          {renderIntroTitle(activeCut)}

          {/* LAYER 3 (KINETIC LYRICS): Bold slammed/slid/vertical cut-in typography */}
          {renderKineticLyric(activeCut)}

          {/* Beat-cut crisp white flash overlay (0.08s) */}
          {flashOpacity > 0.005 && (
            <div
              className="absolute inset-0 z-50 bg-white pointer-events-none"
              style={{ opacity: flashOpacity }}
            />
          )}
        </div>
      )}

      {/* PHASE 2: Black Credits (Serif font preserved; white-flash landing from outro-finale) */}
      {inCreditsPhase && (
        <div
          id="mv-credits-overlay"
          className="absolute inset-0 z-40 bg-black flex items-center justify-center px-8 text-center pointer-events-none"
          style={{ fontFamily: SERIF_FONT_FAMILY }}
        >
          {creditsOpacity > 0.001 && (
            <div
              className="max-w-3xl w-full space-y-8"
              style={{ opacity: creditsOpacity }}
            >
              {scenario.title && (
                <p className="text-xs sm:text-sm tracking-[0.3em] text-white/50">
                  {scenario.title}
                </p>
              )}

              <div className="space-y-3">
                <p className="text-xs sm:text-sm tracking-[0.28em] text-white/60">
                  キャスト
                </p>
                <p
                  className="text-base sm:text-xl md:text-2xl tracking-[0.16em] text-white/95 leading-relaxed"
                  style={{ textWrap: 'balance' }}
                >
                  {plan.castNames.length > 0 ? plan.castNames.join('　・　') : '—'}
                </p>
              </div>

              <div className="w-16 h-px bg-white/25 mx-auto" aria-hidden="true" />

              <p className="text-sm sm:text-base md:text-lg tracking-[0.26em] text-white/85">
                制作・著作　Towaz
              </p>
            </div>
          )}

          {creditsFlashAlpha > 0.005 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 z-50 bg-white pointer-events-none"
              style={{ opacity: creditsFlashAlpha }}
            />
          )}
        </div>
      )}

      {/* Test-preview controls only when explicitly non-minimal (hidden in recording modes) */}
      {!minimalUI && (
        <div className="absolute top-4 right-4 z-50 flex items-center gap-2 font-sans">
          <span className="px-3 py-1.5 rounded-full bg-black/70 border border-white/20 text-xs font-mono tabular-nums text-white/90">
            {plan.isFullVersion
              ? `MV FULL · ${plan.bpm} BPM · ${
                  inCreditsPhase
                    ? 'クレジット'
                    : activeCut
                      ? PHASE_LABEL[activeCut.phase]
                      : ''
                } · Beat ${Math.min(plan.totalMainBeats, Math.floor(exactBeat) + 1)}/${plan.totalMainBeats} · ${elapsedSec.toFixed(1)}s / ${plan.totalDurationSec}s`
              : `MV · ${plan.bpm} BPM · ${
                  inCreditsPhase
                    ? 'クレジット · '
                    : activeCut && PHASE_LABEL[activeCut.phase]
                      ? `${PHASE_LABEL[activeCut.phase]} · `
                      : ''
                }Beat ${Math.min(plan.totalMainBeats, Math.floor(exactBeat) + 1)}/${plan.totalMainBeats} · ${elapsedSec.toFixed(1)}s / ${plan.totalDurationSec}s`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-xs font-bold text-white/90 hover:text-white transition-colors cursor-pointer"
            title="MVプレビューを終了 (ESC)"
            aria-label="MVプレビューを終了"
          >
            <X className="w-3.5 h-3.5" />
            <span>閉じる</span>
          </button>
        </div>
      )}
    </div>
  );
}
