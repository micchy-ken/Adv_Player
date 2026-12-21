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
} from '../utils/endingDirector';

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

/** Compute clip-path or transform for the incoming background layer on beat transitions */
function getBgTransitionStyle(
  transition: MvBgTransition,
  progress01: number
): { clipPath?: string; transformOffset: string } {
  if (transition === 'hard-cut' || progress01 >= 0.999) {
    return { transformOffset: 'translate3d(0, 0, 0)' };
  }

  const e = cubicBezierSnapOut(progress01);

  switch (transition) {
    case 'diagonal-left': {
      // Diagonal blade slicing from left -> right across the viewport
      const topX = lerp(-25, 125, e);
      const bottomX = lerp(-55, 100, e);
      return {
        clipPath: `polygon(0% 0%, ${Math.max(0, Math.min(100, topX))}% 0%, ${Math.max(0, Math.min(100, bottomX))}% 100%, 0% 100%)`,
        transformOffset: 'translate3d(0, 0, 0)',
      };
    }
    case 'diagonal-right': {
      // Diagonal blade slicing from right -> left across the viewport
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

/** Find active cut in O(log n) */
function findActiveCut(cuts: MvBeatCut[], t: number): MvBeatCut | null {
  if (cuts.length === 0) return null;
  let lo = 0;
  let hi = cuts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const c = cuts[mid];
    if (t < c.startSec) {
      hi = mid - 1;
    } else if (t >= c.endSec) {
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

  const [isReady, setIsReady] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const finishedSignaledRef = useRef(false);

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

  // Preload all scenario backgrounds & portraits before starting the beat clock
  useEffect(() => {
    let cancelled = false;
    finishedSignaledRef.current = false;
    if (typeof window !== 'undefined') {
      window.__STORY_FINISHED__ = false;
    }
    setElapsedSec(0);
    setIsReady(false);

    const urls = plan.preloadUrls;
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }

    const maxWaitTimer = window.setTimeout(() => {
      if (!cancelled) setIsReady(true);
    }, 2500);

    const preloadOne = (url: string) =>
      new Promise<void>((resolve) => {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        const done = () => resolve();
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(done).catch(done);
          } else {
            done();
          }
        };
        img.onerror = done;
        img.src = url;
      });

    Promise.all(urls.map(preloadOne)).then(() => {
      if (!cancelled) {
        window.clearTimeout(maxWaitTimer);
        setIsReady(true);
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(maxWaitTimer);
    };
  }, [plan]);

  // Single master requestAnimationFrame timeline (0 -> plan.totalDurationSec)
  useEffect(() => {
    if (!isReady) return;

    let rafId: number | null = null;
    let startTs: number | null = null;

    const tick = (now: number) => {
      if (startTs === null) {
        startTs = now;
      }
      const nextElapsed = (now - startTs) / 1000;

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
          startTs = now;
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
  // Timeline calculations
  // ---------------------------------------------------------------------------
  const t = elapsedSec;
  const inMainPhase = isReady && t < plan.mainDurationSec;
  const inCreditsPhase = isReady && t >= plan.mainDurationSec;
  const activeCut = inMainPhase ? findActiveCut(plan.cuts, t) : null;

  // Per-cut local timing
  const localT = activeCut ? Math.max(0, t - activeCut.startSec) : 0;
  const cutDur = activeCut ? Math.max(0.05, activeCut.endSec - activeCut.startSec) : 1;
  const cutProgress = clamp01(localT / cutDur);

  // Per-beat micro-pulse (so every beat within 2-beat/4-beat cuts still breathes rhythmically)
  const beatLocalT = t % plan.beatSec;
  const beatKick = beatLocalT < 0.11 ? (1 - beatLocalT / 0.11) * (1 - beatLocalT / 0.11) : 0;

  // Camera impact FX on beat cuts (camera shake + zoom punch)
  let cameraShakeX = 0;
  let cameraShakeY = 0;
  let cameraScale = 1 + beatKick * 0.014;

  if (activeCut) {
    const hasShake =
      activeCut.impactFx === 'shake' || activeCut.impactFx === 'flash-shake';
    if (hasShake && localT < 0.12) {
      const decay = 1 - localT / 0.12;
      const amp = 11 * decay * decay;
      cameraShakeX = Math.sin(localT * 190 + activeCut.index * 2.1) * amp;
      cameraShakeY = Math.cos(localT * 230 + activeCut.index * 1.7) * (amp * 0.72);
    }

    if (activeCut.impactFx === 'zoom-punch' && localT < 0.12) {
      const punch = 1 - cubicBezierSnapOut(localT / 0.12);
      cameraScale += punch * 0.085;
    }
  }

  // Crisp 0.08s white flash on cut start
  let flashOpacity = 0;
  if (
    activeCut &&
    (activeCut.impactFx === 'flash' || activeCut.impactFx === 'flash-shake') &&
    localT < 0.085
  ) {
    flashOpacity = (1 - localT / 0.085) * 0.82;
  }

  // Final beat snap-to-black flash-out (0.14s crisp flash right at mainDurationSec)
  const creditsLocalT = Math.max(0, t - plan.mainDurationSec);
  const endingFlashOpacity =
    inCreditsPhase && creditsLocalT < 0.14
      ? (1 - creditsLocalT / 0.14) * 0.9
      : 0;

  // Credits opacity: appear cleanly right after flash-out, hold, fade to pure black at duration
  const creditsFadeOutStart = Math.max(
    plan.mainDurationSec + 0.6,
    plan.totalDurationSec - plan.fadeOutDurationSec
  );
  let creditsOpacity = 0;
  if (inCreditsPhase && t < plan.totalDurationSec) {
    if (creditsLocalT < 0.22) {
      creditsOpacity = cubicBezierSnapOut(creditsLocalT / 0.22);
    } else if (t < creditsFadeOutStart) {
      creditsOpacity = 1;
    } else {
      creditsOpacity =
        1 - easeInOutCubic((t - creditsFadeOutStart) / Math.max(0.2, plan.fadeOutDurationSec));
    }
  }

  // Background wipe / slide progress (snappy 0.16s transition, zero lingering fade)
  const bgTransDur = Math.min(0.16, cutDur * 0.55);
  const bgTransProgress = clamp01(localT / Math.max(0.04, bgTransDur));
  const bgTransStyle = activeCut
    ? getBgTransitionStyle(activeCut.bgTransition, bgTransProgress)
    : { transformOffset: 'translate3d(0, 0, 0)' };

  const showPrevBg =
    Boolean(
      activeCut &&
        activeCut.prevBgUrl &&
        activeCut.bgTransition !== 'hard-cut' &&
        bgTransProgress < 0.995
    );

  // Subtle dynamic drift inside the cut so images feel alive without soft crossfades
  const bgMotionScale = activeCut
    ? activeCut.zoomDir === 1
      ? lerp(1.06, 1.13, cutProgress)
      : lerp(1.13, 1.06, cutProgress)
    : 1.08;
  const bgMotionX = activeCut ? lerp(-activeCut.panDirX * 0.4, activeCut.panDirX * 0.4, cutProgress) : 0;
  const bgMotionY = activeCut ? lerp(-activeCut.panDirY * 0.4, activeCut.panDirY * 0.4, cutProgress) : 0;

  // Character cut-in motion (instant cut on beat + 0.12s cubic-bezier(0.16,1,0.3,1) slam)
  const charEnterProgress = cubicBezierSnapOut(clamp01(localT / 0.12));
  const getCharTransform = (cut: MvBeatCut): string => {
    if (!cut.character) return 'none';
    const settleDrift = lerp(0, cut.character.side === 'right' ? -10 : 10, cutProgress);
    let enterX = 0;
    let enterY = 0;
    if (cut.character.enterFrom === 'left') {
      enterX = lerp(-120, 0, charEnterProgress);
    } else if (cut.character.enterFrom === 'right') {
      enterX = lerp(120, 0, charEnterProgress);
    } else {
      enterY = lerp(110, 0, charEnterProgress);
    }
    const charScale = lerp(1.06, 1.0, charEnterProgress) + beatKick * 0.015;
    return `translate3d(${enterX + settleDrift}px, ${enterY}px, 0) scale(${charScale})`;
  };

  // Lyric cut-in motion — 3 distinct requested animation styles
  const renderKineticLyric = (cut: MvBeatCut) => {
    if (!cut.lyric) return null;
    const { text, style, accentColor, tiltDeg, anchorX, anchorY, slideDir, verticalSide } = cut.lyric;

    if (style === 'vertical-cutin') {
      // Vertical Cut-In: writing-mode: vertical-rl, bold slam in 0.12s
      const p = cubicBezierSnapOut(clamp01(localT / 0.12));
      const scale = lerp(1.55, 1.0, p);
      const slideY = lerp(-36, 0, p);
      const isLeft = verticalSide === 'left';

      return (
        <div
          key={`${cut.id}-lyric`}
          className="absolute top-1/2 z-40 pointer-events-none flex items-center gap-4 will-change-transform"
          style={{
            left: isLeft ? 'clamp(28px, 8vw, 120px)' : undefined,
            right: !isLeft ? 'clamp(28px, 8vw, 120px)' : undefined,
            transform: `translate3d(0, calc(-50% + ${slideY}px), 0) scale(${scale})`,
            transformOrigin: 'center center',
            opacity: localT < 0.015 ? 0.85 : 1,
          }}
        >
          {/* Sharp accent vertical bar */}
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
              fontSize:
                text.length <= 4
                  ? 'clamp(46px, 8.5vw, 108px)'
                  : text.length <= 7
                    ? 'clamp(36px, 6.2vw, 78px)'
                    : 'clamp(28px, 4.8vw, 60px)',
              lineHeight: 1.08,
              letterSpacing: '0.08em',
              maxHeight: '80vh',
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
      // Fast Slide-In: 0.15s off-screen slide with abrupt stop (cubic-bezier(0.16, 1, 0.3, 1))
      const p = cubicBezierSnapOut(clamp01(localT / 0.15));
      const offsetVw = lerp(slideDir * -68, 0, p);
      const topPos = anchorY === 'top' ? '22%' : anchorY === 'bottom' ? '74%' : '48%';
      const alignClass =
        anchorX === 'left'
          ? 'left-[6vw] text-left items-start'
          : anchorX === 'right'
            ? 'right-[6vw] text-right items-end'
            : 'left-1/2 -translate-x-1/2 text-center items-center';

      return (
        <div
          key={`${cut.id}-lyric`}
          className={`absolute z-40 pointer-events-none flex flex-col max-w-[78vw] will-change-transform ${alignClass}`}
          style={{
            top: topPos,
            transform: `${anchorX === 'center' ? 'translateX(-50%) ' : ''}translate3d(${offsetVw}vw, -50%, 0)`,
          }}
        >
          {/* Graphic tape-like high-contrast kinetic headline */}
          <div className="relative inline-block px-4 py-1.5">
            <div
              className="absolute inset-0 -skew-x-12 bg-black/78 border-l-4"
              style={{ borderColor: accentColor }}
            />
            <span
              className="relative block text-white whitespace-nowrap"
              style={{
                fontFamily: MV_SANS_FONT_FAMILY,
                fontWeight: 900,
                fontSize:
                  text.length <= 7
                    ? 'clamp(34px, 6.2vw, 82px)'
                    : 'clamp(26px, 4.6vw, 62px)',
                lineHeight: 1.12,
                letterSpacing: '0.04em',
                textShadow: '0 4px 16px rgba(0,0,0,0.9)',
              }}
            >
              {text}
            </span>
          </div>
        </div>
      );
    }

    // Slant & Slam: scale(1.8) -> scale(1.0) in 0.12s and snap-stop dead!
    const p = cubicBezierSnapOut(clamp01(localT / 0.12));
    const scale = lerp(1.8, 1.0, p);
    const topPos = anchorY === 'top' ? '24%' : anchorY === 'bottom' ? '72%' : '50%';
    const leftPos = anchorX === 'left' ? '34%' : anchorX === 'right' ? '66%' : '50%';

    return (
      <div
        key={`${cut.id}-lyric`}
        className="absolute z-40 pointer-events-none max-w-[86vw] text-center will-change-transform"
        style={{
          top: topPos,
          left: leftPos,
          transform: `translate3d(-50%, -50%, 0) rotate(${tiltDeg}deg) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        <div className="relative inline-block">
          {/* Hard chromatic offset echo only during the 0.12s slam impact */}
          {localT < 0.12 && (
            <span
              aria-hidden="true"
              className="absolute inset-0 select-none pointer-events-none whitespace-nowrap"
              style={{
                fontFamily: MV_SANS_FONT_FAMILY,
                fontWeight: 900,
                fontSize:
                  text.length <= 7
                    ? 'clamp(40px, 7.6vw, 96px)'
                    : 'clamp(28px, 5.4vw, 72px)',
                lineHeight: 1.1,
                letterSpacing: '0.03em',
                color: accentColor,
                opacity: (1 - p) * 0.75,
                transform: `translate3d(${(1 - p) * 14}px, ${(1 - p) * -8}px, 0)`,
              }}
            >
              {text}
            </span>
          )}
          <span
            className="relative block text-white whitespace-nowrap"
            style={{
              fontFamily: MV_SANS_FONT_FAMILY,
              fontWeight: 900,
              fontSize:
                text.length <= 7
                  ? 'clamp(40px, 7.6vw, 96px)'
                  : 'clamp(28px, 5.4vw, 72px)',
              lineHeight: 1.1,
              letterSpacing: '0.03em',
              textShadow:
                '0 5px 0 rgba(0,0,0,0.95), 0 10px 30px rgba(0,0,0,0.85), -2px -2px 0 rgba(0,0,0,0.8)',
              WebkitTextStroke: '1.5px rgba(0,0,0,0.78)',
            }}
          >
            {text}
          </span>
          {/* Sharp underline accent bar snapping under the slammed lyric */}
          <div
            className="h-1.5 mt-1.5 mx-auto"
            style={{
              backgroundColor: accentColor,
              width: `${Math.round(p * 100)}%`,
              boxShadow: `0 0 16px ${accentColor}`,
            }}
          />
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
            {/* Previous background underneath during diagonal wipe or slide-in */}
            {showPrevBg && activeCut.prevBgUrl && !failedImages[activeCut.prevBgUrl] && (
              <div className="absolute inset-0">
                <img
                  src={activeCut.prevBgUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover scale-110 brightness-75"
                />
              </div>
            )}

            {/* Incoming / Active background with crisp beat transition */}
            <div
              key={`${activeCut.id}-bg`}
              className="absolute inset-0 will-change-transform"
              style={{
                clipPath: bgTransStyle.clipPath,
                transform: bgTransStyle.transformOffset,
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
                    src={activeCut.bgUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [activeCut.bgUrl]: true }))
                    }
                    className="w-full h-full object-cover"
                    style={{
                      filter: 'contrast(1.12) saturate(1.14) brightness(0.74)',
                    }}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-black" />
                )}
              </div>
            </div>

            {/* Graphic diagonal slash edge line visible right during a diagonal wipe */}
            {(activeCut.bgTransition === 'diagonal-left' ||
              activeCut.bgTransition === 'diagonal-right') &&
              bgTransProgress < 0.92 && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(115deg, transparent 48%, rgba(255,255,255,0.65) 50%, transparent 52%)`,
                    opacity: (1 - bgTransProgress) * 0.85,
                  }}
                />
              )}

            {/* High-contrast MV scrim + dynamic beat vignette */}
            <div className="absolute inset-0 bg-black/38 pointer-events-none" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0.06) 10%, rgba(0,0,0,0.78) 100%)',
              }}
            />

            {/* Subtle top/bottom letterbox framing bars for crisp MV cinema silhouette */}
            <div className="absolute inset-x-0 top-0 h-[5vh] bg-black/90 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-[5vh] bg-black/90 pointer-events-none" />
          </div>

          {/* LAYER 1.5 (AMBIENT DENSITY): Subtle flowing horizontal & vertical background dialogue layer */}
          <div className="absolute inset-0 z-20 overflow-hidden pointer-events-none">
            {plan.ambientTracks.map((track) => {
              const p = (t - track.startSec) / track.travelSec;
              if (p < -0.02 || p > 1.02) return null;

              const progress = clamp01(p);
              const edgeFade = clamp01(progress / 0.1) * clamp01((1 - progress) / 0.1);
              const itemOpacity = track.opacity * edgeFade;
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
                  className="absolute whitespace-nowrap font-bold text-white/90 will-change-transform"
                  style={{
                    top: isVertical ? 0 : `${track.lanePercent}%`,
                    left: isVertical ? `${track.lanePercent}%` : 0,
                    writingMode: isVertical ? 'vertical-rl' : 'horizontal-tb',
                    fontSize: AMBIENT_SIZE_BY_TIER[track.sizeTier],
                    letterSpacing: isVertical ? '0.16em' : '0.1em',
                    opacity: itemOpacity,
                    transform,
                    textShadow: '0 2px 10px rgba(0, 0, 0, 0.7)',
                  }}
                >
                  {track.text}
                </div>
              );
            })}
          </div>

          {/* LAYER 2 (CHARACTER CUT-IN): Snappy beat-synced character framing (no soft fades) */}
          {activeCut.character && (
            <div
              key={`${activeCut.id}-char`}
              className="absolute inset-y-0 z-30 pointer-events-none flex items-end will-change-transform"
              style={{
                right: activeCut.character.side === 'right' ? 'clamp(12px, 5vw, 72px)' : undefined,
                left: activeCut.character.side === 'left' ? 'clamp(12px, 5vw, 72px)' : undefined,
                bottom: '5vh',
                transform: getCharTransform(activeCut),
              }}
            >
              <div className="relative">
                {/* Graphic diagonal accent backdrop slab behind portrait */}
                <div
                  className="absolute -inset-2 -skew-x-6 opacity-85"
                  style={{
                    backgroundColor: activeCut.character.color,
                    transform: `translate3d(${activeCut.character.side === 'right' ? 8 : -8}px, 8px, 0) skewX(-6deg)`,
                  }}
                />
                <div
                  className="relative aspect-[3/4] overflow-hidden border-2 border-white/80 bg-zinc-950 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
                  style={{
                    height: 'clamp(230px, 54vh, 490px)',
                  }}
                >
                  {!failedImages[activeCut.character.avatarUrl] ? (
                    <img
                      src={activeCut.character.avatarUrl}
                      alt={activeCut.character.displayName}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [activeCut.character!.avatarUrl]: true,
                        }))
                      }
                      className="w-full h-full object-cover object-top"
                      style={{ filter: 'contrast(1.06) saturate(1.08)' }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white font-black text-xl tracking-widest">
                      {activeCut.character.displayName}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                    <span className="text-xs font-black tracking-[0.22em] text-white/95 uppercase drop-shadow">
                      {activeCut.character.displayName}
                    </span>
                    <span
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ backgroundColor: activeCut.character.color }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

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

      {/* PHASE 2: Final Beat Snap-to-Black & Credits (last 5–6 seconds) */}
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

          {/* Crisp flash-out at the exact final beat */}
          {endingFlashOpacity > 0.005 && (
            <div
              className="absolute inset-0 z-50 bg-white pointer-events-none"
              style={{ opacity: endingFlashOpacity }}
            />
          )}
        </div>
      )}

      {/* Test-preview controls only when explicitly non-minimal (hidden in ?mode=ending recording) */}
      {!minimalUI && (
        <div className="absolute top-4 right-4 z-50 flex items-center gap-2 font-sans">
          <span className="px-3 py-1.5 rounded-full bg-black/70 border border-white/20 text-xs font-mono tabular-nums text-white/90">
            MV · {plan.bpm} BPM · {elapsedSec.toFixed(1)}s / {plan.totalDurationSec}s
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
