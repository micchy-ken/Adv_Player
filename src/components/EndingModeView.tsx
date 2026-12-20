/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ParsedScenario, ScenarioConfig } from '../types';
import { buildEndingPlan, EndingFontSizeTier } from '../utils/endingDirector';

interface EndingModeViewProps {
  scenario: ParsedScenario;
  config: ScenarioConfig;
  allConfigs?: Record<string, ScenarioConfig>;
  durationSec?: number;
  minimalUI?: boolean;
  loop?: boolean;
  onClose: () => void;
}

const FONT_SIZE_BY_TIER: Record<EndingFontSizeTier, string> = {
  sm: 'clamp(15px, 1.8vw, 22px)',
  md: 'clamp(21px, 2.8vw, 34px)',
  lg: 'clamp(29px, 4.1vw, 50px)',
};

const SERIF_FONT_FAMILY =
  '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export default function EndingModeView({
  scenario,
  config,
  allConfigs,
  durationSec = 45,
  minimalUI = true,
  loop = false,
  onClose,
}: EndingModeViewProps) {
  const plan = useMemo(
    () => buildEndingPlan(scenario, config, allConfigs, durationSec),
    [scenario, config, allConfigs, durationSec]
  );

  const [isReady, setIsReady] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const finishedSignaledRef = useRef(false);

  // Allow ESC to exit when previewing interactively
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Reset timeline + preload all scenario backgrounds & character portraits before starting clock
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

  // Master frame-accurate timeline driven by requestAnimationFrame (0 -> totalDurationSec)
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
                detail: { mode: 'ending', duration: plan.totalDurationSec },
              })
            );
            window.dispatchEvent(
              new CustomEvent('visunov:ending-finished', {
                detail: { mode: 'ending', duration: plan.totalDurationSec },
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
  // Computed phase opacities
  // ---------------------------------------------------------------------------
  const t = elapsedSec;
  const openingAlpha = isReady ? easeInOutCubic(t / 1.2) : 0;
  const mainFadeOutStart = Math.max(0, plan.mainDurationSec - 1.0);
  const mainFadeOutAlpha =
    t < mainFadeOutStart ? 1 : 1 - easeInOutCubic((t - mainFadeOutStart) / 1.0);
  const mainStageOpacity = openingAlpha * mainFadeOutAlpha;

  // Credits screen: starts dissolving in at mainDurationSec - 0.35s, holds cleanly, then fades to black in final fadeOutDurationSec
  const creditsFadeInStart = Math.max(0, plan.mainDurationSec - 0.35);
  const creditsFadeInDur = 0.95;
  const creditsFadeOutStart = Math.max(
    creditsFadeInStart + creditsFadeInDur,
    plan.totalDurationSec - plan.fadeOutDurationSec
  );

  let creditsOpacity = 0;
  if (isReady && t >= creditsFadeInStart && t < plan.totalDurationSec) {
    if (t < creditsFadeInStart + creditsFadeInDur) {
      creditsOpacity = easeInOutCubic((t - creditsFadeInStart) / creditsFadeInDur);
    } else if (t < creditsFadeOutStart) {
      creditsOpacity = 1;
    } else {
      creditsOpacity =
        1 - easeInOutCubic((t - creditsFadeOutStart) / Math.max(0.2, plan.fadeOutDurationSec));
    }
  }

  return (
    <div
      id="ending-mode-overlay"
      className="fixed inset-0 z-50 w-[100vw] h-[100vh] overflow-hidden bg-black text-white select-none"
      style={{ fontFamily: SERIF_FONT_FAMILY }}
    >
      {/* 3-Layer Anime ED Stage (fades out before Credits) */}
      {mainStageOpacity > 0.001 && (
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ opacity: mainStageOpacity }}
        >
          {/* LAYER 1 (BACK): Slowly panning / zooming scenario backgrounds with dark overlay */}
          <div className="absolute inset-0 z-10 overflow-hidden bg-zinc-950">
            {plan.backgrounds.map((slide, idx) => {
              const slideDur = Math.max(1, slide.endSec - slide.startSec);
              const crossfadeDur = Math.min(1.8, slideDur * 0.25);
              const halfFade = crossfadeDur * 0.5;

              const visibleStart = idx === 0 ? -1 : slide.startSec - halfFade;
              const visibleEnd =
                idx === plan.backgrounds.length - 1
                  ? plan.mainDurationSec + 2
                  : slide.endSec + halfFade;

              if (t < visibleStart || t > visibleEnd) return null;

              let slideAlpha = 1;
              if (idx > 0 && t < slide.startSec + halfFade) {
                slideAlpha = easeInOutCubic((t - (slide.startSec - halfFade)) / crossfadeDur);
              } else if (
                idx < plan.backgrounds.length - 1 &&
                t > slide.endSec - halfFade
              ) {
                slideAlpha = 1 - easeInOutCubic((t - (slide.endSec - halfFade)) / crossfadeDur);
              }

              const motionProgress = clamp01(
                (t - (slide.startSec - crossfadeDur)) / (slideDur + crossfadeDur * 2)
              );
              const tx = lerp(slide.panStartX, slide.panEndX, motionProgress);
              const ty = lerp(slide.panStartY, slide.panEndY, motionProgress);
              const sc = lerp(slide.scaleStart, slide.scaleEnd, motionProgress);

              return (
                <div
                  key={slide.id}
                  className="absolute inset-0 will-change-transform"
                  style={{
                    opacity: slideAlpha,
                    transform: `translate3d(${tx}%, ${ty}%, 0) scale(${sc})`,
                  }}
                >
                  {!failedImages[slide.url] ? (
                    <img
                      src={slide.url}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [slide.url]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-slate-900 to-black" />
                  )}
                </div>
              );
            })}

            {/* Dark semi-transparent atmospheric scrim + cinematic vignette */}
            <div className="absolute inset-0 bg-black/52 pointer-events-none" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.68) 100%)',
              }}
            />
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
          </div>

          {/* LAYER 2 (MIDDLE): Mixed horizontal & vertical-rl flowing dialogue excerpts */}
          <div className="absolute inset-0 z-20 overflow-hidden pointer-events-none">
            {plan.dialogueTracks.map((track) => {
              const p = (t - track.startSec) / track.travelSec;
              if (p < -0.02 || p > 1.02) return null;

              const progress = clamp01(p);
              const edgeFadeIn = clamp01(progress / 0.12);
              const edgeFadeOut = clamp01((1 - progress) / 0.14);
              const itemOpacity = track.opacity * edgeFadeIn * edgeFadeOut;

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
                  className="absolute whitespace-nowrap font-normal text-white will-change-transform"
                  style={{
                    top: isVertical ? 0 : `${track.lanePercent}%`,
                    left: isVertical ? `${track.lanePercent}%` : 0,
                    writingMode: isVertical ? 'vertical-rl' : 'horizontal-tb',
                    fontSize: FONT_SIZE_BY_TIER[track.sizeTier],
                    letterSpacing: isVertical ? '0.18em' : '0.12em',
                    lineHeight: 1.4,
                    opacity: itemOpacity,
                    transform,
                    textShadow: '0 2px 16px rgba(0, 0, 0, 0.85), 0 0 4px rgba(0, 0, 0, 0.6)',
                  }}
                >
                  {track.text}
                </div>
              );
            })}
          </div>

          {/* LAYER 3 (FRONT): Character portraits gliding cleanly along lower stage */}
          <div className="absolute inset-0 z-30 overflow-hidden pointer-events-none">
            {plan.characterTracks.map((char) => {
              const p = (t - char.startSec) / char.travelSec;
              if (p < -0.02 || p > 1.02) return null;

              const progress = clamp01(p);
              const fadeIn = easeInOutCubic(progress / 0.14);
              const fadeOut = easeInOutCubic((1 - progress) / 0.14);
              const charOpacity = fadeIn * fadeOut;

              if (charOpacity <= 0.005) return null;

              const transform =
                char.direction === -1
                  ? `translate3d(calc(${(1 - progress) * 114 - 10}vw - ${progress * 105}%), 0, 0) scale(${char.scale})`
                  : `translate3d(calc(${progress * 114 - 10}vw - ${(1 - progress) * 105}%), 0, 0) scale(${char.scale})`;

              return (
                <div
                  key={char.id}
                  className="absolute left-0 will-change-transform origin-bottom"
                  style={{
                    bottom: `${char.bottomOffsetPx}px`,
                    opacity: charOpacity,
                    transform,
                  }}
                >
                  <div
                    className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-white/15 bg-zinc-900/90 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
                    style={{
                      height: 'clamp(190px, 36vh, 360px)',
                    }}
                  >
                    {!failedImages[char.avatarUrl] ? (
                      <img
                        src={char.avatarUrl}
                        alt={char.displayName}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [char.avatarUrl]: true }))
                        }
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white/70 text-base tracking-widest">
                        {char.displayName}
                      </div>
                    )}
                    {/* Soft bottom edge blend */}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />
                    <div className="absolute inset-x-0 bottom-2.5 px-3 text-center">
                      <span
                        className="text-[11px] sm:text-xs tracking-[0.2em] text-white/85"
                        style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.9)' }}
                      >
                        {char.displayName}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PHASE 2: Closing Credits Screen (final 5.5s, fading smoothly to black) */}
      {creditsOpacity > 0.001 && (
        <div
          id="ending-credits-overlay"
          className="absolute inset-0 z-40 flex items-center justify-center px-8 text-center pointer-events-none"
          style={{ opacity: creditsOpacity }}
        >
          <div className="max-w-3xl w-full space-y-8">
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
        </div>
      )}

      {/* Subtle test-preview controls only when explicitly non-minimal (hidden in ?mode=ending recording) */}
      {!minimalUI && (
        <div className="absolute top-4 right-4 z-50 flex items-center gap-2 font-sans">
          <span className="px-3 py-1.5 rounded-full bg-black/60 border border-white/15 text-xs font-mono tabular-nums text-white/80">
            {elapsedSec.toFixed(1)}s / {plan.totalDurationSec}s
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 text-xs font-bold text-white/85 hover:text-white transition-colors cursor-pointer"
            title="エンディングを終了 (ESC)"
            aria-label="エンディングを終了"
          >
            <X className="w-3.5 h-3.5" />
            <span>閉じる</span>
          </button>
        </div>
      )}
    </div>
  );
}
