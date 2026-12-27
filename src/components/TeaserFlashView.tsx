/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ParsedScenario, ScenarioConfig } from '../types';
import { buildTeaserFlashPlan, TeaserFlashCut } from '../utils/endingDirector';
import {
  CHARACTER_OPTIMIZE_OPTIONS,
  getCachedOptimizedImageUrl,
  preloadImageBatch,
  SCENE_OPTIMIZE_OPTIONS,
} from '../utils/imageOptimizer';

interface TeaserFlashViewProps {
  scenario: ParsedScenario;
  config: ScenarioConfig;
  allConfigs?: Record<string, ScenarioConfig>;
  durationSec?: number;
  bpm?: number | null;
  minimalUI?: boolean;
  loop?: boolean;
  omitOutroBranding?: boolean;
  suppressFinishMarker?: boolean;
  onComplete?: () => void;
  onClose: () => void;
}

const TEASER_SANS_FONT_FAMILY =
  '"Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';

const TEASER_SERIF_FONT_FAMILY =
  '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Exact evaluation of CSS cubic-bezier(0.16, 1, 0.3, 1) for absolute-time slam animation */
function cubicBezierSlamOut(xInput: number): number {
  const x = clamp01(xInput);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const x1 = 0.16;
  const x2 = 0.3;
  // Solve B_x(u) = x via bracketed Newton-Raphson for monotone cubic curve
  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 8; i++) {
    const inv = 1 - u;
    const bx = 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u;
    const err = bx - x;
    if (Math.abs(err) < 1e-5) break;
    if (err < 0) lo = u;
    else hi = u;
    const dbx = 3 * inv * inv * x1 + 6 * inv * u * (x2 - x1) + 3 * u * u * (1 - x2);
    if (dbx > 1e-4) {
      const next = u - err / dbx;
      u = next > lo && next < hi ? next : (lo + hi) * 0.5;
    } else {
      u = (lo + hi) * 0.5;
    }
  }
  const invU = 1 - u;
  // Since y1 = 1 and y2 = 1, B_y(u) simplifies identically to 1 - (1 - u)^3
  return 1 - invU * invU * invU;
}

/** O(log n) lookup for active flash cut using absolute elapsed seconds */
function findActiveCutByTime(cuts: TeaserFlashCut[], elapsedSec: number): TeaserFlashCut | null {
  if (cuts.length === 0) return null;
  let lo = 0;
  let hi = cuts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const c = cuts[mid];
    if (elapsedSec < c.startSec) {
      hi = mid - 1;
    } else if (elapsedSec >= c.endSec) {
      lo = mid + 1;
    } else {
      return c;
    }
  }
  return cuts[cuts.length - 1];
}

export default function TeaserFlashView({
  scenario,
  config,
  allConfigs,
  durationSec = 12,
  bpm = null,
  minimalUI = true,
  loop = false,
  omitOutroBranding = false,
  suppressFinishMarker = false,
  onComplete,
  onClose,
}: TeaserFlashViewProps) {
  const plan = useMemo(
    () =>
      buildTeaserFlashPlan(scenario, config, allConfigs, durationSec, bpm, {
        omitOutroBranding,
      }),
    [scenario, config, allConfigs, durationSec, bpm, omitOutroBranding]
  );

  const [isReady, setIsReady] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [resolvedBgUrls, setResolvedBgUrls] = useState<Record<string, string>>({});
  const [resolvedCharUrls, setResolvedCharUrls] = useState<Record<string, string>>({});
  const finishedSignaledRef = useRef(false);
  const startPerfTimeRef = useRef<number | null>(null);

  // ESC closes interactive preview
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Preload, optimize, and decode ALL images (img.decode()) before starting performance.now()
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

    const fontsReadyPromise =
      typeof document !== 'undefined' && document.fonts?.ready
        ? Promise.race([
            document.fonts.ready.then(() => {}),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
          ])
        : Promise.resolve();

    const bgPreloadPromise = preloadImageBatch(
      plan.preloadBgUrls.map((url) => ({ url, options: SCENE_OPTIMIZE_OPTIONS })),
      20000
    );
    const charPreloadPromise = preloadImageBatch(
      plan.preloadCharUrls.map((url) => ({ url, options: CHARACTER_OPTIMIZE_OPTIONS })),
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
      const resolved =
        resolvedCharUrls[u] || getCachedOptimizedImageUrl(u, CHARACTER_OPTIMIZE_OPTIONS) || u;
      if (resolved) set.add(resolved);
    });
    return Array.from(set);
  }, [plan.preloadBgUrls, plan.preloadCharUrls, resolvedBgUrls, resolvedCharUrls]);

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Absolute-time clock anchored to performance.now()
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
          if (!suppressFinishMarker && typeof window !== 'undefined') {
            window.__STORY_FINISHED__ = true;
            window.dispatchEvent(
              new CustomEvent('story:finished', {
                detail: {
                  mode: 'ending',
                  variant: plan.isAvantMode ? 'avant-flash' : 'teaser-flash',
                  isAvantMode: plan.isAvantMode,
                  bpm: plan.bpm,
                  duration: plan.totalDurationSec,
                },
              })
            );
            window.dispatchEvent(
              new CustomEvent('visunov:ending-finished', {
                detail: {
                  mode: 'ending',
                  variant: plan.isAvantMode ? 'avant-flash' : 'teaser-flash',
                  isAvantMode: plan.isAvantMode,
                  bpm: plan.bpm,
                  duration: plan.totalDurationSec,
                },
              })
            );
          }
          if (onCompleteRef.current) {
            onCompleteRef.current();
            return;
          }
        }

        if (loop && !onCompleteRef.current) {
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
  // Phase determination
  // - Standard Teaser (9–15s): Opening 0–15% | Flash 15–80% | Hard Stop Credits 80–100%
  // - Avant (<= 8s): Opening | Continuous Flash to end + final 1.2–1.5s Towaz slam-in
  // ---------------------------------------------------------------------------
  const t = elapsedSec;
  const inIntroPhase = isReady && t < plan.introEndSec;
  const inFlashPhase =
    isReady &&
    t >= plan.introEndSec &&
    (plan.isAvantMode ? t <= plan.totalDurationSec : t < plan.creditsStartSec);
  const inCreditsPhase = isReady && !plan.isAvantMode && t >= plan.creditsStartSec;
  const inAvantSlam = Boolean(
    isReady &&
      plan.isAvantMode &&
      plan.avantSlamStartSec !== null &&
      t >= plan.avantSlamStartSec
  );

  const activeCut = inFlashPhase ? findActiveCutByTime(plan.cuts, t) : null;
  const cutLocalT = activeCut ? Math.max(0, t - activeCut.startSec) : 0;
  const cutDur = activeCut ? Math.max(0.05, activeCut.endSec - activeCut.startSec) : 0.2;
  const cutProgress = activeCut ? clamp01(cutLocalT / cutDur) : 0;

  // Opening impact slam ("ドーン！")
  const introImpactP = inIntroPhase ? easeOutExpo(clamp01(t / 0.14)) : 1;
  const introTitleScale = lerp(1.52, 1.0, introImpactP);
  const introBgScale = inIntroPhase ? lerp(1.16, 1.05, clamp01(t / Math.max(0.5, plan.introEndSec))) : 1.08;
  const introFlashAlpha = inIntroPhase && t < 0.08 ? (1 - t / 0.08) * 0.85 : 0;
  const introShakeDecay = inIntroPhase && t < 0.12 ? 1 - t / 0.12 : 0;
  const introShakeX = introShakeDecay > 0 ? Math.sin(t * 240) * 11 * introShakeDecay : 0;
  const introShakeY = introShakeDecay > 0 ? Math.cos(t * 280) * 8 * introShakeDecay : 0;

  // Flash cut instantaneous FX (0.05s white flash, 0.045s black impact frame, light camera shake)
  const showBlackFrame = Boolean(
    activeCut && !inAvantSlam && activeCut.flashFx === 'black-frame' && cutLocalT < 0.045
  );
  const flashWhiteAlpha =
    activeCut && activeCut.flashFx === 'white-flash' && cutLocalT < 0.055
      ? (1 - cutLocalT / 0.055) * (inAvantSlam ? 0.45 : 0.92)
      : 0;

  let flashShakeX = 0;
  let flashShakeY = 0;
  if (activeCut && activeCut.shakeAmp > 0 && cutLocalT < 0.08) {
    const decay = 1 - cutLocalT / 0.08;
    const amp = activeCut.shakeAmp * decay * decay * (inAvantSlam ? 0.45 : 1);
    flashShakeX = Math.sin(cutLocalT * 260 + activeCut.index * 3.1) * amp;
    flashShakeY = Math.cos(cutLocalT * 310 + activeCut.index * 2.3) * (amp * 0.75);
  }

  // Avant Mode (<= 8s) Towaz Slam-In over continuous flash (final 1.2–1.5s)
  const avantSlamLocalT =
    inAvantSlam && plan.avantSlamStartSec !== null
      ? Math.max(0, t - plan.avantSlamStartSec)
      : 0;
  const AVANT_SLAM_DURATION = 0.15;
  const AVANT_LANDING_AT = 0.13;
  const avantSlamP = inAvantSlam ? cubicBezierSlamOut(avantSlamLocalT / AVANT_SLAM_DURATION) : 0;
  const avantBaseScale = lerp(2.2, 1.0, avantSlamP);

  // Landing 0.05s white flash + light camera shake (a few px)
  const avantLandingLocalT = avantSlamLocalT - AVANT_LANDING_AT;
  const avantLandingFlashAlpha =
    inAvantSlam && avantLandingLocalT >= 0 && avantLandingLocalT < 0.055
      ? (1 - avantLandingLocalT / 0.055) * 0.9
      : 0;

  let avantLandingShakeX = 0;
  let avantLandingShakeY = 0;
  if (inAvantSlam && avantLandingLocalT >= 0 && avantLandingLocalT < 0.12) {
    const decay = 1 - avantLandingLocalT / 0.12;
    const amp = 5.5 * decay * decay;
    avantLandingShakeX = Math.sin(avantLandingLocalT * 300) * amp;
    avantLandingShakeY = Math.cos(avantLandingLocalT * 350) * (amp * 0.75);
  }

  // Optional final 0.2s crisp pull-out fade to black
  const avantFadeStart = Math.max(
    (plan.avantSlamStartSec ?? plan.totalDurationSec) + 0.5,
    plan.totalDurationSec - plan.fadeOutDurationSec
  );
  const avantFadeOutP =
    inAvantSlam && plan.fadeOutDurationSec > 0 && t > avantFadeStart
      ? clamp01((t - avantFadeStart) / plan.fadeOutDurationSec)
      : 0;
  const avantLogoScale = avantBaseScale * lerp(1.0, 0.94, easeInOutCubic(avantFadeOutP));
  const avantLogoOpacity = inAvantSlam ? 1 - avantFadeOutP : 0;
  const avantEndBlackoutAlpha = inAvantSlam ? avantFadeOutP : 0;

  // Sudden hard stop white flash into Credits (80%..100% for 9–15s Standard Teaser)
  const creditsLocalT = Math.max(0, t - plan.creditsStartSec);
  const stopFlashAlpha =
    inCreditsPhase && creditsLocalT < 0.075 ? (1 - creditsLocalT / 0.075) * 0.96 : 0;

  const creditsFadeOutStart = Math.max(
    plan.creditsStartSec + 0.5,
    plan.totalDurationSec - plan.fadeOutDurationSec
  );
  let creditsOpacity = 0;
  if (inCreditsPhase && t < plan.totalDurationSec) {
    if (t < creditsFadeOutStart) {
      creditsOpacity = 1; // Instant dead-stop sharp reveal right after white flash
    } else {
      creditsOpacity =
        1 -
        easeInOutCubic(
          (t - creditsFadeOutStart) / Math.max(0.15, plan.fadeOutDurationSec)
        );
    }
  }

  // Render flash cut character with extreme framing (overflow close-up, left/right edge crop, wide pull)
  const renderTeaserCharacter = (cut: TeaserFlashCut) => {
    const char = cut.character;
    if (!char) return null;

    const snapP = easeOutExpo(clamp01(cutLocalT / 0.07));
    const punchScale = lerp(1.14, 1.0, snapP);
    const imgZoom = lerp(char.scale, char.scale + 0.08, cutProgress);

    let wrapperStyle: React.CSSProperties;
    let frameClass =
      'relative overflow-hidden border-2 border-white/85 bg-zinc-950 shadow-[0_24px_70px_rgba(0,0,0,0.92)]';
    let frameStyle: React.CSSProperties;
    let clipPath: string | undefined;

    if (char.framing === 'extreme-closeup') {
      // Oversized face close-up intentionally pushing past screen boundaries
      wrapperStyle = {
        left: '50%',
        top: '50%',
        transform: `translate3d(-50%, -50%, 0) scale(${punchScale})`,
      };
      frameStyle = {
        width: 'min(92vw, 760px)',
        height: '92vh',
      };
      clipPath = 'polygon(4% 0%, 100% 0%, 96% 100%, 0% 100%)';
    } else if (char.framing === 'edge-left') {
      // Dramatic cut cropped past the left screen edge
      wrapperStyle = {
        left: '-6vw',
        bottom: '0',
        transform: `translate3d(${lerp(-60, 0, snapP)}px, 0, 0) scale(${punchScale})`,
        transformOrigin: 'left bottom',
      };
      frameStyle = {
        width: 'clamp(280px, 48vw, 600px)',
        height: '86vh',
      };
      clipPath = 'polygon(0% 0%, 100% 0%, 84% 100%, 0% 100%)';
    } else if (char.framing === 'edge-right') {
      // Dramatic cut cropped past the right screen edge
      wrapperStyle = {
        right: '-6vw',
        bottom: '0',
        transform: `translate3d(${lerp(60, 0, snapP)}px, 0, 0) scale(${punchScale})`,
        transformOrigin: 'right bottom',
      };
      frameStyle = {
        width: 'clamp(280px, 48vw, 600px)',
        height: '86vh',
      };
      clipPath = 'polygon(16% 0%, 100% 0%, 100% 100%, 0% 100%)';
    } else if (char.framing === 'slash-center') {
      wrapperStyle = {
        left: '50%',
        top: '50%',
        transform: `translate3d(-50%, -50%, 0) rotate(${cut.index % 2 === 0 ? -3 : 3}deg) scale(${punchScale})`,
      };
      frameStyle = {
        width: 'clamp(300px, 76vw, 940px)',
        height: 'clamp(220px, 52vh, 460px)',
      };
      clipPath = 'polygon(6% 0%, 100% 0%, 94% 100%, 0% 100%)';
    } else {
      // Pulled-back wide dramatic framing for stark scale contrast against extreme close-ups
      wrapperStyle = {
        left: '50%',
        bottom: '8vh',
        transform: `translate3d(-50%, 0, 0) scale(${punchScale})`,
        transformOrigin: 'center bottom',
      };
      frameStyle = {
        height: 'clamp(200px, 44vh, 380px)',
        aspectRatio: '3 / 4',
      };
      frameClass =
        'relative overflow-hidden border border-white/60 bg-zinc-950 shadow-[0_20px_50px_rgba(0,0,0,0.88)]';
    }

    return (
      <div
        className="absolute z-20 pointer-events-none will-change-transform"
        style={wrapperStyle}
      >
        <div className="relative">
          <div
            className="absolute -inset-2 opacity-80"
            style={{
              backgroundColor: char.color,
              clipPath,
              transform: `translate3d(${cut.index % 2 === 0 ? -10 : 10}px, 8px, 0)`,
            }}
          />
          <div className={frameClass} style={{ ...frameStyle, clipPath }}>
            {!failedImages[char.avatarUrl] ? (
              <img
                src={getCharDisplayUrl(char.avatarUrl)}
                alt={char.displayName}
                referrerPolicy="no-referrer"
                decoding="sync"
                loading="eager"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [char.avatarUrl]: true }))
                }
                className="w-full h-full object-cover will-change-transform"
                style={{
                  objectPosition:
                    char.framing === 'extreme-closeup' || char.framing === 'slash-center'
                      ? '50% 17%'
                      : '50% 12%',
                  transform: `scale(${imgZoom})`,
                  transformOrigin: '50% 18%',
                  filter: 'contrast(1.16) saturate(1.14)',
                }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white font-black text-2xl tracking-widest">
                {char.displayName}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Render ultra-fast kinetic typography (horizontal / vertical / slanted + mega vs compact contrast)
  const renderTeaserText = (cut: TeaserFlashCut) => {
    const ov = cut.textOverlay;
    if (!ov) return null;

    const snapP = easeOutExpo(clamp01(cutLocalT / 0.065));
    const slamScale = lerp(ov.sizeMode === 'mega' ? 1.55 : 1.18, 1.0, snapP);

    if (ov.orientation === 'vertical') {
      const sideStyle: React.CSSProperties =
        ov.anchorX === 'left'
          ? { left: 'clamp(20px, 6vw, 96px)' }
          : ov.anchorX === 'right'
            ? { right: 'clamp(20px, 6vw, 96px)' }
            : { left: '50%' };

      return (
        <div
          className="absolute top-1/2 z-30 pointer-events-none flex items-center gap-3 will-change-transform"
          style={{
            ...sideStyle,
            transform: `${ov.anchorX === 'center' ? 'translateX(-50%) ' : ''}translate3d(0, -50%, 0) scale(${slamScale})`,
            transformOrigin: 'center center',
          }}
        >
          <div
            className="w-1.5 sm:w-2 self-stretch shrink-0"
            style={{
              backgroundColor: ov.accentColor,
              boxShadow: `0 0 18px ${ov.accentColor}`,
            }}
          />
          <div
            className="text-white select-none"
            style={{
              writingMode: 'vertical-rl',
              textOrientation: 'upright',
              fontFamily: TEASER_SANS_FONT_FAMILY,
              fontWeight: 900,
              fontSize:
                ov.sizeMode === 'mega'
                  ? ov.text.length <= 5
                    ? 'clamp(58px, 11vw, 146px)'
                    : 'clamp(42px, 7.6vw, 96px)'
                  : 'clamp(20px, 3vw, 34px)',
              lineHeight: 1.05,
              letterSpacing: ov.sizeMode === 'compact' ? '0.28em' : '0.06em',
              maxHeight: '86vh',
              textShadow:
                '0 5px 0 rgba(0,0,0,0.96), 0 0 28px rgba(0,0,0,0.9), -2px -2px 0 rgba(0,0,0,0.85)',
              WebkitTextStroke: ov.sizeMode === 'mega' ? '2px rgba(0,0,0,0.82)' : '0.6px rgba(0,0,0,0.7)',
            }}
          >
            {ov.text}
          </div>
        </div>
      );
    }

    const topPos =
      ov.anchorY === 'top' ? '22%' : ov.anchorY === 'bottom' ? '78%' : '50%';
    const leftPos =
      ov.anchorX === 'left' ? '30%' : ov.anchorX === 'right' ? '70%' : '50%';

    if (ov.sizeMode === 'compact') {
      return (
        <div
          className="absolute z-30 pointer-events-none max-w-[88vw] will-change-transform"
          style={{
            top: topPos,
            left: leftPos,
            transform: `translate3d(-50%, -50%, 0) rotate(${ov.tiltDeg}deg) scale(${slamScale})`,
          }}
        >
          <div
            className="px-5 py-2 bg-black/90 border-l-4 shadow-[0_12px_32px_rgba(0,0,0,0.85)]"
            style={{ borderColor: ov.accentColor }}
          >
            <span
              className="block text-white font-black whitespace-nowrap"
              style={{
                fontFamily: TEASER_SANS_FONT_FAMILY,
                fontSize: 'clamp(17px, 2.6vw, 32px)',
                letterSpacing: '0.22em',
              }}
            >
              {ov.text}
            </span>
          </div>
        </div>
      );
    }

    // Mega giant overflowing impact typography
    const megaFontSize =
      ov.text.length <= 5
        ? 'clamp(56px, 12vw, 158px)'
        : ov.text.length <= 9
          ? 'clamp(42px, 8.8vw, 118px)'
          : 'clamp(30px, 6vw, 82px)';

    return (
      <div
        className="absolute z-30 pointer-events-none max-w-[94vw] text-center will-change-transform"
        style={{
          top: topPos,
          left: leftPos,
          transform: `translate3d(-50%, -50%, 0) rotate(${ov.tiltDeg}deg) scale(${slamScale})`,
          transformOrigin: 'center center',
        }}
      >
        <div className="relative inline-block px-4 py-1">
          {cutLocalT < 0.07 && (
            <span
              aria-hidden="true"
              className={`absolute inset-0 flex items-center justify-center select-none pointer-events-none ${
                ov.text.length <= 10 ? 'whitespace-nowrap' : 'whitespace-normal'
              }`}
              style={{
                fontFamily: TEASER_SANS_FONT_FAMILY,
                fontWeight: 900,
                fontSize: megaFontSize,
                lineHeight: 1.04,
                letterSpacing: '0.02em',
                color: ov.accentColor,
                opacity: (1 - snapP) * 0.85,
                transform: `translate3d(${(1 - snapP) * 16}px, ${(1 - snapP) * -10}px, 0)`,
              }}
            >
              {ov.text}
            </span>
          )}
          <span
            className={`relative block text-white ${
              ov.text.length <= 10 ? 'whitespace-nowrap' : 'whitespace-normal'
            }`}
            style={{
              fontFamily: TEASER_SANS_FONT_FAMILY,
              fontWeight: 900,
              fontSize: megaFontSize,
              lineHeight: 1.04,
              letterSpacing: '0.02em',
              textWrap: 'balance',
              textShadow:
                '0 6px 0 rgba(0,0,0,0.96), 0 14px 36px rgba(0,0,0,0.92), -2px -2px 0 rgba(0,0,0,0.88)',
              WebkitTextStroke: '2px rgba(0,0,0,0.82)',
            }}
          >
            {ov.text}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      id="teaser-flash-overlay"
      className="fixed inset-0 z-50 w-[100vw] h-[100vh] overflow-hidden bg-black text-white select-none"
      style={{ fontFamily: TEASER_SANS_FONT_FAMILY }}
    >
      {/* Keep all preloaded & decoded bitmaps resident in the compositor for 0.15s machine-gun cuts */}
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

      {/* PHASE 1 (0%–15% / ~1.5–2s): High-Impact Title Hook ("ドーン！") */}
      {inIntroPhase && (
        <div
          className="absolute inset-0 overflow-hidden will-change-transform"
          style={{
            transform: `translate3d(${introShakeX}px, ${introShakeY}px, 0)`,
          }}
        >
          <div className="absolute inset-0 bg-zinc-950 overflow-hidden">
            {plan.introBgUrl && !failedImages[plan.introBgUrl] ? (
              <img
                src={getBgDisplayUrl(plan.introBgUrl)}
                alt=""
                referrerPolicy="no-referrer"
                decoding="sync"
                loading="eager"
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [plan.introBgUrl]: true }))
                }
                className="w-full h-full object-cover will-change-transform"
                style={{
                  transform: `scale(${introBgScale})`,
                  filter: 'contrast(1.16) saturate(1.12) brightness(0.62)',
                }}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-black" />
            )}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.84) 100%)',
              }}
            />
          </div>

          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center pointer-events-none">
            <div
              className="max-w-5xl will-change-transform"
              style={{
                transform: `scale(${introTitleScale})`,
                transformOrigin: 'center center',
              }}
            >
              {plan.subtitle && (
                <p
                  className="font-bold text-amber-200/95 leading-snug mb-3"
                  style={{
                    fontSize: 'clamp(20px, 3.2vw, 40px)',
                    letterSpacing: '0.24em',
                    paddingLeft: '0.24em',
                    textWrap: 'balance',
                    textShadow: '0 3px 16px rgba(0,0,0,0.95), 0 1px 3px rgba(0,0,0,0.9)',
                  }}
                >
                  {plan.subtitle}
                </p>
              )}
              <h1
                className="font-black text-white leading-tight"
                style={{
                  fontSize: 'clamp(34px, 7.6vw, 104px)',
                  letterSpacing: '0.1em',
                  textWrap: 'balance',
                  textShadow:
                    '0 6px 0 rgba(0,0,0,0.95), 0 14px 44px rgba(0,0,0,0.92), -2px -2px 0 rgba(0,0,0,0.85)',
                  WebkitTextStroke: '1.5px rgba(0,0,0,0.75)',
                }}
              >
                {plan.title}
              </h1>
              <div
                className="h-1 bg-white/90 mx-auto mt-4"
                style={{
                  width: `${Math.round(introImpactP * 140)}px`,
                  boxShadow: '0 0 18px rgba(255,255,255,0.7)',
                }}
              />
            </div>
          </div>

          {introFlashAlpha > 0.005 && (
            <div
              className="absolute inset-0 z-40 bg-white pointer-events-none"
              style={{ opacity: introFlashAlpha }}
            />
          )}
        </div>
      )}

      {/* PHASE 2: Ultra-Fast Machine-Gun Flash Montage (continues to end in <=8s Avant Mode) */}
      {inFlashPhase && activeCut && (
        <div
          className="absolute inset-0 overflow-hidden bg-black will-change-transform"
          style={{
            transform: `translate3d(${flashShakeX + avantLandingShakeX}px, ${flashShakeY + avantLandingShakeY}px, 0)`,
          }}
        >
          {/* Flashing background & character layer — subtly blurred (3px) when Towaz slams in */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{
              filter: inAvantSlam ? 'blur(3px)' : undefined,
              transform: inAvantSlam ? 'scale(1.03)' : undefined,
            }}
          >
            {!showBlackFrame && (
              <>
                {/* Background layer (omitted on stark black-impact-text cards) */}
                {activeCut.kind !== 'black-impact-text' ? (
                  <div className="absolute inset-0 z-10 overflow-hidden bg-zinc-950">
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
                        className="w-full h-full object-cover will-change-transform"
                        style={{
                          transform: `scale(${activeCut.bgScale}) rotate(${activeCut.bgTiltDeg}deg)`,
                          filter: `contrast(1.18) saturate(1.18) brightness(${activeCut.bgBrightness})`,
                        }}
                      />
                    ) : (
                      <div className="w-full h-full bg-zinc-950" />
                    )}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(ellipse at center, rgba(0,0,0,0.08) 12%, rgba(0,0,0,0.78) 100%)',
                      }}
                    />
                  </div>
                ) : (
                  <div className="absolute inset-0 z-10 bg-black" />
                )}

                {/* Extreme character framing */}
                {renderTeaserCharacter(activeCut)}

                {/* High-contrast kinetic short phrase */}
                {renderTeaserText(activeCut)}
              </>
            )}

            {/* Crisp 0.05s white strobe flash on montage cuts */}
            {flashWhiteAlpha > 0.005 && (
              <div
                className="absolute inset-0 z-40 bg-white pointer-events-none"
                style={{ opacity: flashWhiteAlpha }}
              />
            )}
          </div>

          {/* Avant Mode (<=8s) dark veil + "制作・著作 / Towaz" impact slam-in */}
          {inAvantSlam && (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-0 z-[41] pointer-events-none"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
              />

              <div
                id="avant-towaz-slam-overlay"
                className="absolute inset-0 z-[44] flex flex-col items-center justify-center px-6 text-center pointer-events-none"
              >
                <div
                  className="flex flex-col items-center will-change-transform"
                  style={{
                    transform: `scale(${avantLogoScale})`,
                    opacity: avantLogoOpacity,
                    transformOrigin: 'center center',
                  }}
                >
                  <span
                    className="text-white/95 font-bold tracking-[0.44em] mb-1 sm:mb-2 pl-[0.44em]"
                    style={{
                      fontFamily: TEASER_SANS_FONT_FAMILY,
                      fontSize: 'clamp(13px, 2vw, 22px)',
                      textShadow: '0 2px 12px rgba(0,0,0,0.95)',
                    }}
                  >
                    制作・著作
                  </span>
                  <span
                    className="text-white font-black leading-none tracking-[0.06em]"
                    style={{
                      fontFamily: TEASER_SANS_FONT_FAMILY,
                      fontWeight: 900,
                      fontSize: 'clamp(58px, 13vw, 152px)',
                      textShadow:
                        '0 8px 0 rgba(0,0,0,0.92), 0 18px 46px rgba(0,0,0,0.92), 0 0 28px rgba(255,255,255,0.22)',
                      WebkitTextStroke: '2px rgba(0,0,0,0.72)',
                    }}
                  >
                    Towaz
                  </span>
                </div>
              </div>

              {/* Landing 0.05s white impact flash */}
              {avantLandingFlashAlpha > 0.005 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 z-[46] bg-white pointer-events-none"
                  style={{ opacity: avantLandingFlashAlpha }}
                />
              )}

              {/* Crisp final 0.2s blackout fade-out */}
              {avantEndBlackoutAlpha > 0.005 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 z-[48] bg-black pointer-events-none"
                  style={{ opacity: avantEndBlackoutAlpha }}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* Cinema framing letterbox bars during Intro & Flash */}
      {(inIntroPhase || inFlashPhase) && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 z-[42] h-[4.5vh] bg-black/95 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 z-[42] h-[4.5vh] bg-black/95 pointer-events-none"
          />
        </>
      )}

      {/* PHASE 3: Dead-Stop White Flash -> Sharp Credits (omitted completely in <=8s Avant Mode) */}
      {inCreditsPhase && (
        <div
          id="teaser-credits-overlay"
          className="absolute inset-0 z-40 bg-black flex items-center justify-center px-8 text-center pointer-events-none"
          style={{ fontFamily: TEASER_SERIF_FONT_FAMILY }}
        >
          {!plan.isAvantMode && creditsOpacity > 0.001 && (
            <div
              className="max-w-3xl w-full space-y-6"
              style={{ opacity: creditsOpacity }}
            >
              {plan.title && (
                <p className="text-xs sm:text-sm tracking-[0.34em] text-white/55">
                  {plan.title}
                </p>
              )}

              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm tracking-[0.3em] text-white/60">
                  キャスト
                </p>
                <p
                  className="text-base sm:text-xl md:text-2xl tracking-[0.16em] text-white leading-relaxed"
                  style={{ textWrap: 'balance' }}
                >
                  {plan.castNames.length > 0 ? plan.castNames.join('　・　') : '—'}
                </p>
              </div>

              <div className="w-16 h-px bg-white/35 mx-auto" aria-hidden="true" />

              <p className="text-sm sm:text-base md:text-lg tracking-[0.28em] text-white/90">
                制作・著作　Towaz
              </p>
            </div>
          )}

          {stopFlashAlpha > 0.005 && (
            <div
              className="absolute inset-0 z-50 bg-white pointer-events-none"
              style={{ opacity: stopFlashAlpha }}
            />
          )}
        </div>
      )}

      {/* Preview badge & close button when non-minimal */}
      {!minimalUI && (
        <div className="absolute top-4 right-4 z-50 flex items-center gap-2 font-sans">
          <span className="px-3 py-1.5 rounded-full bg-black/75 border border-white/20 text-xs font-mono tabular-nums text-white/90">
            {plan.isAvantMode ? 'AVANT FLASH' : 'TEASER FLASH'}
            {plan.bpm ? ` · ${plan.bpm} BPM` : ''} · {elapsedSec.toFixed(1)}s / {plan.totalDurationSec}s
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/95 border border-white/20 text-xs font-bold text-white/90 hover:text-white transition-colors cursor-pointer"
            title="ティザープレビューを終了 (ESC)"
            aria-label="ティザープレビューを終了"
          >
            <X className="w-3.5 h-3.5" />
            <span>閉じる</span>
          </button>
        </div>
      )}
    </div>
  );
}
