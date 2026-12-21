/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ParsedScenario, ScenarioConfig } from '../types';
import { buildEndingPlan, EndingFontSizeTier } from '../utils/endingDirector';
import {
  CHARACTER_OPTIMIZE_OPTIONS,
  getCachedOptimizedImageUrl,
  preloadImageBatch,
  SCENE_OPTIMIZE_OPTIONS,
} from '../utils/imageOptimizer';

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
  const [resolvedBgUrls, setResolvedBgUrls] = useState<Record<string, string>>({});
  const [resolvedCharUrls, setResolvedCharUrls] = useState<Record<string, string>>({});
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

  // Reset timeline + preload, optimize, and decode ALL backgrounds & portraits before starting clock
  useEffect(() => {
    let cancelled = false;
    finishedSignaledRef.current = false;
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
  // Computed phase opacities & pre-credits lingering afterglow slowdown
  // ---------------------------------------------------------------------------
  const t = elapsedSec;
  const openingAlpha = isReady ? easeInOutCubic(t / 1.3) : 0;
  const mainFadeOutDur = 1.6;
  const mainFadeOutStart = Math.max(0, plan.mainDurationSec - mainFadeOutDur);
  const mainFadeOutAlpha =
    t < mainFadeOutStart ? 1 : 1 - easeInOutCubic((t - mainFadeOutStart) / mainFadeOutDur);
  const mainStageOpacity = openingAlpha * mainFadeOutAlpha;

  // C1-continuous scroll deceleration during final pre-credits window (1.0x -> 0.42x speed)
  // so backgrounds, final dialogue excerpt, characters, and dust motes linger gracefully before fade-out
  const slowWindow = Math.max(1.5, plan.slowdownWindowSec);
  const slowStart = Math.max(0, plan.mainDurationSec - slowWindow);
  let motionT = t;
  if (t > slowStart) {
    const u = clamp01((t - slowStart) / slowWindow);
    const decelIntegral = u - (0.58 / 3) * u * u * u;
    motionT =
      slowStart +
      slowWindow * decelIntegral +
      Math.max(0, t - plan.mainDurationSec) * 0.42;
  }

  // Credits screen: starts dissolving in cleanly after stage fades into black, holds, then fades out
  const creditsFadeInStart = Math.max(0, plan.mainDurationSec - 0.3);
  const creditsFadeInDur = 1.0;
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

  // Subtle cinema progress bar opacity (fades in at start, fades to black with final credits)
  const overallProgress = clamp01(t / Math.max(1, plan.totalDurationSec));
  const progressBarFadeOut =
    t < creditsFadeOutStart
      ? 1
      : 1 - easeInOutCubic((t - creditsFadeOutStart) / Math.max(0.2, plan.fadeOutDurationSec));
  const progressBarOpacity = isReady ? openingAlpha * progressBarFadeOut : 0;

  return (
    <div
      id="ending-mode-overlay"
      className="fixed inset-0 z-50 w-[100vw] h-[100vh] overflow-hidden bg-black text-white select-none"
      style={{ fontFamily: SERIF_FONT_FAMILY }}
    >
      {/* Keep preloaded bitmaps warm in the compositor throughout Ending playback */}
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

      {/* 4-Layer Parallax Anime ED Stage (lingers & fades out before Credits) */}
      {mainStageOpacity > 0.001 && (
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ opacity: mainStageOpacity }}
        >
          {/* LAYER 1 (DEEPEST BACK): Slowly panning / zooming scenario backgrounds */}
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
                (motionT - (slide.startSec - crossfadeDur)) / (slideDur + crossfadeDur * 2)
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
                      src={getBgDisplayUrl(slide.url)}
                      alt=""
                      referrerPolicy="no-referrer"
                      decoding="sync"
                      loading="eager"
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

            {/* Dark semi-transparent atmospheric scrim + cinematic depth vignette */}
            <div className="absolute inset-0 bg-black/50 pointer-events-none" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.72) 100%)',
              }}
            />
            <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/82 via-black/38 to-transparent pointer-events-none" />
          </div>

          {/* LAYER 2 (MIDGROUND): Mixed horizontal & vertical-rl flowing dialogue excerpts */}
          <div className="absolute inset-0 z-20 overflow-hidden pointer-events-none">
            {plan.dialogueTracks.map((track) => {
              const p = (motionT - track.startSec) / track.travelSec;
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
                    letterSpacing: isVertical ? '0.18em' : track.isClosingLine ? '0.16em' : '0.12em',
                    lineHeight: 1.4,
                    opacity: itemOpacity,
                    transform,
                    textShadow: track.isClosingLine
                      ? '0 2px 24px rgba(0, 0, 0, 0.95), 0 0 18px rgba(255, 248, 232, 0.25)'
                      : '0 2px 16px rgba(0, 0, 0, 0.85), 0 0 4px rgba(0, 0, 0, 0.6)',
                  }}
                >
                  {track.text}
                </div>
              );
            })}
          </div>

          {/* LAYER 3 (FOREGROUND PARALLAX): Staggered Far (smaller/dimmer) & Near (larger/crisp) characters */}
          <div className="absolute inset-0 z-30 overflow-hidden pointer-events-none">
            {plan.characterTracks.map((char) => {
              const p = (motionT - char.startSec) / char.travelSec;
              if (p < -0.02 || p > 1.02) return null;

              const progress = clamp01(p);
              const fadeIn = easeInOutCubic(progress / 0.14);
              const fadeOut = easeInOutCubic((1 - progress) / 0.14);
              const isNear = char.depthPlane === 'near';
              const charOpacity = fadeIn * fadeOut * (isNear ? 1 : 0.84);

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
                    bottom: `calc(6vh + ${char.bottomOffsetPx}px)`,
                    zIndex: isNear ? 32 : 26,
                    opacity: charOpacity,
                    transform,
                  }}
                >
                  <div
                    className={
                      isNear
                        ? 'relative aspect-[3/4] rounded-2xl overflow-hidden border border-white/25 bg-zinc-900/95 shadow-[0_24px_60px_rgba(0,0,0,0.85)]'
                        : 'relative aspect-[3/4] rounded-2xl overflow-hidden border border-white/10 bg-zinc-950/90 shadow-[0_14px_34px_rgba(0,0,0,0.65)]'
                    }
                    style={{
                      height: 'clamp(185px, 34vh, 345px)',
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
                          setFailedImages((prev) => ({ ...prev, [char.avatarUrl]: true }))
                        }
                        className="w-full h-full object-cover object-top"
                        style={{
                          filter: isNear
                            ? 'brightness(1.03) contrast(1.04)'
                            : 'brightness(0.72) contrast(0.95) saturate(0.84) blur(0.6px)',
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white/70 text-base tracking-widest">
                        {char.displayName}
                      </div>
                    )}
                    {/* Subtle depth tint on far plane */}
                    {!isNear && (
                      <div className="absolute inset-0 bg-slate-950/20 pointer-events-none" />
                    )}
                    {/* Soft bottom edge blend */}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 via-black/28 to-transparent pointer-events-none" />
                    <div className="absolute inset-x-0 bottom-2.5 px-3 text-center">
                      <span
                        className={
                          isNear
                            ? 'text-[11px] sm:text-xs tracking-[0.22em] text-white/92'
                            : 'text-[10px] sm:text-[11px] tracking-[0.2em] text-white/65'
                        }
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

          {/* LAYER 4 (FOREGROUND AMBIENT FX): Delicate handful of drifting bokeh light & dust motes */}
          <div className="absolute inset-0 z-[35] overflow-hidden pointer-events-none">
            {plan.ambientParticles.map((pt) => {
              const norm = motionT / Math.max(1, plan.mainDurationSec);
              const xPos = ((pt.xStartPercent + pt.driftXPercent * norm) % 108 + 108) % 108 - 4;
              const yPos = ((pt.yStartPercent + pt.driftYPercent * norm) % 92 + 92) % 92 + 4;
              const swayX = Math.sin(motionT * pt.pulseSpeed + pt.pulsePhase) * 1.4;
              const shimmer =
                0.55 + 0.45 * Math.sin(motionT * pt.pulseSpeed * 1.3 + pt.pulsePhase);
              const particleOpacity = pt.maxOpacity * shimmer;

              return (
                <div
                  key={pt.id}
                  className="absolute rounded-full will-change-transform"
                  style={{
                    left: 0,
                    top: 0,
                    width: `${pt.sizePx}px`,
                    height: `${pt.sizePx}px`,
                    opacity: particleOpacity,
                    filter: `blur(${pt.blurPx}px)`,
                    background: `radial-gradient(circle, ${pt.tint} 0%, ${pt.tint}66 45%, transparent 72%)`,
                    transform: `translate3d(${(xPos + swayX).toFixed(2)}vw, ${yPos.toFixed(2)}vh, 0)`,
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Cinema Letterbox Framing Bars + Ultra-Thin Progress Hairline */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 z-[38] h-[6vh] min-h-[26px] max-h-[52px] bg-black/95 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 z-[38] h-[6vh] min-h-[26px] max-h-[52px] bg-black/95 pointer-events-none"
      >
        {progressBarOpacity > 0.005 && (
          <div
            className="absolute inset-x-0 top-0 h-[1.5px] bg-white/10 overflow-hidden"
            style={{ opacity: progressBarOpacity }}
          >
            <div
              className="h-full bg-gradient-to-r from-white/25 via-white/55 to-amber-100/80"
              style={{
                width: `${(overallProgress * 100).toFixed(2)}%`,
                boxShadow: '0 0 8px rgba(255, 248, 232, 0.55)',
              }}
            />
          </div>
        )}
      </div>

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
