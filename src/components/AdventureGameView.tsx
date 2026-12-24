/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { ParsedScenario, ScenarioConfig, DialogueItem, CharacterConfig } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, X, ChevronRight, CornerDownLeft, Eye, MessageSquare, FastForward, Compass } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';
import {
  CHARACTER_OPTIMIZE_OPTIONS,
  ITEM_OPTIMIZE_OPTIONS,
  preloadImageBatch,
  SCENE_OPTIMIZE_OPTIONS,
} from '../utils/imageOptimizer';
import { computeTitleCardLayout } from '../utils/titleCardLayout';
import { useLocalStorage } from '../hooks/useLocalStorage';

type MessageSize = 'small' | 'medium' | 'large';

const MESSAGE_SIZE_OPTIONS: { value: MessageSize; label: string }[] = [
  { value: 'small', label: '小' },
  { value: 'medium', label: '中' },
  { value: 'large', label: '大' },
];

const MESSAGE_SIZE_STYLES: Record<
  MessageSize,
  {
    footerPadding: string;
    containerMaxWidth: string;
    boxClass: string;
    badgeClass: string;
    textClass: string;
    waitTextClass: string;
    cursorClass: string;
    logTextClass: string;
  }
> = {
  small: {
    footerPadding: 'pt-3 pb-3 sm:pt-5 sm:pb-6 px-3 sm:px-6 md:px-8',
    containerMaxWidth: 'max-w-4xl',
    boxClass: 'p-4 sm:p-5 md:p-6 h-[132px] sm:h-[156px] md:h-[176px] max-h-[34dvh] sm:max-h-[36dvh] shrink-0',
    badgeClass: '-top-3 left-4 sm:left-6 px-3 sm:px-4 py-0.5 sm:py-1 text-[10px] sm:text-xs',
    textClass: 'text-xs sm:text-sm md:text-base leading-relaxed font-semibold sm:font-bold tracking-wide mt-1.5 sm:mt-2',
    waitTextClass: 'text-[11px] sm:text-sm',
    cursorClass: 'w-1.5 h-3.5',
    logTextClass: 'text-xs',
  },
  medium: {
    footerPadding: 'pt-2 pb-2.5 sm:pt-4 sm:pb-5 px-2.5 sm:px-6 md:px-8',
    containerMaxWidth: 'max-w-5xl',
    boxClass: 'p-4 sm:p-6 md:p-7 h-[168px] sm:h-[208px] md:h-[232px] max-h-[42dvh] sm:max-h-[44dvh] shrink-0',
    badgeClass: '-top-3.5 sm:-top-4 left-4 sm:left-6 px-3.5 sm:px-5 py-0.5 sm:py-1 text-[13px] sm:text-base',
    textClass: 'text-[17px] sm:text-[22px] md:text-2xl leading-relaxed font-semibold sm:font-bold tracking-wide mt-2 sm:mt-2.5',
    waitTextClass: 'text-sm sm:text-[19px]',
    cursorClass: 'w-2 h-5 sm:h-6',
    logTextClass: 'text-base',
  },
  large: {
    footerPadding: 'pt-1.5 pb-2 sm:pt-3 sm:pb-4 px-2 sm:px-5 md:px-8',
    containerMaxWidth: 'max-w-6xl',
    boxClass: 'p-4 sm:p-7 md:p-8 h-[200px] sm:h-[248px] md:h-[276px] max-h-[48dvh] sm:max-h-[50dvh] shrink-0',
    badgeClass: '-top-3.5 sm:-top-4 left-4 sm:left-7 px-4 sm:px-5 py-1 sm:py-1.5 text-xs sm:text-base',
    textClass: 'text-base sm:text-xl md:text-2xl leading-relaxed font-bold tracking-wide mt-2 sm:mt-3',
    waitTextClass: 'text-sm sm:text-lg',
    cursorClass: 'w-2.5 h-5 sm:h-6',
    logTextClass: 'text-base',
  },
};

declare global {
  interface Window {
    __STORY_FINISHED__?: boolean;
  }
}

interface AdventureGameViewProps {
  scenario: ParsedScenario;
  config: ScenarioConfig;
  allConfigs?: Record<string, ScenarioConfig>;
  onClose: () => void;
  onContinue?: (nextUrl: string) => void;
  cinemaMode?: boolean;
  skipTitleCard?: boolean;
  titleCardVariant?: 'solid' | 'translucent-brief';
  skipEndCard?: boolean;
  minimalUI?: boolean;
  skipIntro?: boolean;
  initialAutoplay?: boolean;
  initialMuted?: boolean;
  loop?: boolean;
  suppressFinishMarker?: boolean;
  onStoryComplete?: () => void;
}

// Retro Synthesized Audio System
class RetroAudioSynth {
  private ctx: AudioContext | null = null;
  public isMuted: boolean = false;

  private init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playBeep(freq: number, duration: number, type: 'sine' | 'square' | 'triangle' = 'sine', gainVal: number = 0.05) {
    if (this.isMuted) return;
    try {
      this.init();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      
      gainNode.gain.setValueAtTime(gainVal, this.ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.00001, this.ctx.currentTime + duration);

      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {
      // Audio failed gracefully (unsupported, permissions, etc.)
    }
  }

  playDialogueType() {
    // Soft high-frequency typewriter tick
    this.playBeep(800 + Math.random() * 200, 0.03, 'sine', 0.015);
  }

  playNext() {
    // Lovely double chord advance sound
    this.playBeep(523.25, 0.1, 'sine', 0.03); // C5
    setTimeout(() => {
      this.playBeep(659.25, 0.15, 'sine', 0.03); // E5
    }, 60);
  }

  playWait() {
    // Soft click-wait event sound
    this.playBeep(330, 0.2, 'triangle', 0.02); // E4
  }

  playIntro() {
    // Beautiful upward intro arpeggio
    const freqs = [261.63, 329.63, 392.00, 523.25]; // C major chord
    freqs.forEach((f, idx) => {
      setTimeout(() => {
        this.playBeep(f, 0.25, 'sine', 0.02);
      }, idx * 100);
    });
  }
}

// Helper to calculate text color based on background luminance
function getRelativeLuminance(r: number, g: number, b: number) {
  const rs = r / 255;
  const gs = g / 255;
  const bs = b / 255;
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function getTextColorForBackground(bgColor: string): string {
  if (!bgColor) return '#ffffff';
  let r = 0, g = 0, b = 0;
  if (/^#([A-Fa-f0-9]{3}){1,2}$/.test(bgColor)) {
    let c = bgColor.substring(1).split('');
    if (c.length === 3) {
      c = [c[0], c[0], c[1], c[1], c[2], c[2]];
    }
    const hex = c.join('');
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
  } else {
    return '#ffffff';
  }
  return getRelativeLuminance(r, g, b) > 0.65 ? '#18181b' : '#ffffff';
}

export default function AdventureGameView({
  scenario,
  config,
  allConfigs = {},
  onClose,
  onContinue,
  cinemaMode = false,
  skipTitleCard = false,
  titleCardVariant = 'solid',
  skipEndCard,
  minimalUI = false,
  skipIntro = false,
  initialAutoplay = false,
  initialMuted = false,
  loop = false,
  suppressFinishMarker = false,
  onStoryComplete,
}: AdventureGameViewProps) {
  const [isStarted, setIsStarted] = useState(() => Boolean(skipIntro || cinemaMode));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isMuted, setIsMuted] = useState(() => Boolean(initialMuted));
  const [isAutoplay, setIsAutoplay] = useState(() => Boolean(initialAutoplay));
  const [isSkip, setIsSkip] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [canClose, setCanClose] = useState(false);
  const [cinemaPhase, setCinemaPhase] = useState<'title' | 'playing' | 'end'>(() =>
    cinemaMode && !skipTitleCard ? 'title' : 'playing'
  );
  const [windowSize, setWindowSize] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768
  });
  const isSmartphone =
    windowSize.width < 640 || (windowSize.height < 500 && windowSize.width < 960);
  const isPortrait = windowSize.height > windowSize.width;
  const shouldSkipEndCard = skipEndCard !== undefined ? skipEndCard : isPortrait;
  const isPcScreen =
    !isSmartphone && windowSize.width > windowSize.height && windowSize.width >= 768;

  const [rawMessageSize, setMessageSize] = useLocalStorage<MessageSize>('adventure-message-size', 'small');
  const messageSize: MessageSize = cinemaMode
    ? isPcScreen
      ? 'medium'
      : 'large'
    : rawMessageSize === 'small' || rawMessageSize === 'medium' || rawMessageSize === 'large'
      ? rawMessageSize
      : 'small';
  const msgStyle = MESSAGE_SIZE_STYLES[messageSize];

  const isMainStoryActive = isStarted && !isEnded && (!cinemaMode || cinemaPhase === 'playing');
  const cinemaAssetName =
    (config.name && config.name.trim()) ||
    (config.id && config.id.trim()) ||
    (scenario.id && scenario.id.trim()) ||
    '';
  const cinemaTitleText = (scenario.title && scenario.title.trim()) || cinemaAssetName;
  const showCinemaAssetName = Boolean(cinemaAssetName && cinemaTitleText !== cinemaAssetName);
  const [fontsReadyTick, setFontsReadyTick] = useState(0);

  useEffect(() => {
    if (!cinemaMode || typeof document === 'undefined' || !document.fonts?.ready) return;
    let active = true;
    document.fonts.ready.then(() => {
      if (active) setFontsReadyTick((prev) => prev + 1);
    });
    return () => {
      active = false;
    };
  }, [cinemaMode]);

  const cinemaTitleLayout = useMemo(
    () =>
      computeTitleCardLayout(
        cinemaTitleText,
        showCinemaAssetName ? cinemaAssetName : '',
        windowSize.width,
        windowSize.height
      ),
    [cinemaTitleText, showCinemaAssetName, cinemaAssetName, windowSize.width, windowSize.height, fontsReadyTick]
  );

  // Reset global story completion flag and playback state whenever a new scenario loads
  const prevScenarioRef = useRef(scenario);
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__STORY_FINISHED__ = false;
    }
    if (prevScenarioRef.current !== scenario) {
      prevScenarioRef.current = scenario;
      if (typewriterTimer.current) {
        clearInterval(typewriterTimer.current);
        typewriterTimer.current = null;
      }
      setCurrentIndex(0);
      setSegmentIndex(0);
      setTypedText('');
      setIsTyping(false);
      setBacklog([]);
      setIsEnded(false);
      setIsSkip(false);
      setIsAutoplay(Boolean(initialAutoplay));
      setIsStarted(Boolean(skipIntro || cinemaMode));
      setCinemaPhase(cinemaMode && !skipTitleCard ? 'title' : 'playing');
    }
  }, [scenario, cinemaMode, skipTitleCard, skipIntro, initialAutoplay]);

  // Index of the first dialogue message in the scenario (for cinemaMode +1s first message hold)
  const firstDialogueIndex = useMemo(
    () => scenario.items.findIndex((item) => item.type === 'dialogue'),
    [scenario.items]
  );

  // Keep screen awake via Screen Wake Lock API during cinemaMode until scenario finishes
  useEffect(() => {
    if (!cinemaMode || !isStarted || isEnded) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let isCancelled = false;
    let wakeLockSentinel: WakeLockSentinel | null = null;

    const requestWakeLock = async () => {
      if (isCancelled || document.visibilityState !== 'visible') return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (isCancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', () => {
          if (wakeLockSentinel === sentinel) {
            wakeLockSentinel = null;
          }
        });
      } catch {
        // Wake Lock may be rejected due to browser policy, low battery, or unsupported environment
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !wakeLockSentinel) {
        requestWakeLock();
      }
    };

    requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
        wakeLockSentinel = null;
      }
    };
  }, [cinemaMode, isStarted, isEnded]);

  // Prevent accidental quick double clicks/touches from instantly skipping ending screen
  useEffect(() => {
    if (isEnded) {
      const timer = setTimeout(() => {
        setCanClose(true);
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      setCanClose(false);
    }
  }, [isEnded]);

  const typewriterTimer = useRef<NodeJS.Timeout | null>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const audioSynth = useMemo(() => new RetroAudioSynth(), []);

  // Backlog logs previous dialogue strings (deduplicated by stepKey)
  const [backlog, setBacklog] = useState<{ stepKey: string; speakerName?: string; text: string; color?: string }[]>([]);

  const appendToBacklog = useCallback(
    (stepKey: string, speakerName: string | undefined, text: string, color: string | undefined) => {
      if (!text) return;
      setBacklog(prev => {
        if (prev.some(entry => entry.stepKey === stepKey)) {
          return prev;
        }
        return [
          ...prev,
          {
            stepKey,
            speakerName,
            text,
            color,
          },
        ];
      });
    },
    []
  );

  // Dynamically populated up to 4 characters from scenario configurations or dialogues
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

  // Segment pagination state
  const [segmentIndex, setSegmentIndex] = useState(0);

  // Inner message scroll container refs & handlers (window stays fixed; only inner text scrolls)
  const messageScrollRef = useRef<HTMLDivElement | null>(null);
  const userScrolledUpRef = useRef(false);
  const touchStartYRef = useRef<number | null>(null);
  const didDragScrollRef = useRef(false);

  const handleMessageScroll = useCallback(() => {
    const el = messageScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.clientHeight - el.scrollTop;
    userScrolledUpRef.current = distanceFromBottom > 12;
  }, []);

  // Reset inner text scroll to top whenever advancing to a new message or segment
  useEffect(() => {
    userScrolledUpRef.current = false;
    if (messageScrollRef.current) {
      messageScrollRef.current.scrollTop = 0;
    }
  }, [currentIndex, segmentIndex, scenario]);

  // Keep latest typed line visible inside the fixed-height message window while typing
  useEffect(() => {
    const el = messageScrollRef.current;
    if (!el || !isTyping || userScrolledUpRef.current) return;
    if (el.scrollHeight > el.clientHeight) {
      el.scrollTop = el.scrollHeight - el.clientHeight;
    }
  }, [typedText, isTyping]);

  // Resize listener + ResizeObserver on stage area so character face windows adapt
  // whenever viewport size, message box size (小/中/大), or wrapped text height changes
  useEffect(() => {
    const updateMeasurements = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
      if (mainRef.current) {
        setStageSize({
          width: mainRef.current.clientWidth,
          height: mainRef.current.clientHeight,
        });
      }
    };

    updateMeasurements();
    window.addEventListener('resize', updateMeasurements);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mainRef.current) {
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          setStageSize((prev) =>
            Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
              ? prev
              : { width, height }
          );
        }
      });
      observer.observe(mainRef.current);
    }

    return () => {
      window.removeEventListener('resize', updateMeasurements);
      if (observer) observer.disconnect();
    };
  }, []);


  // Sync mute setting
  useEffect(() => {
    audioSynth.isMuted = isMuted;
  }, [isMuted, audioSynth]);

  // Current dialogue step item
  const currentStep = useMemo(() => {
    if (currentIndex < 0 || currentIndex >= scenario.items.length) {
      return null;
    }
    return scenario.items[currentIndex];
  }, [scenario, currentIndex]);

  // Total dialog lines count (excluding blank click-wait separators for display metrics)
  const dialogueLinesLeftCount = useMemo(() => {
    const totalLines = scenario.items.filter(item => item.type === 'dialogue').length;
    const completedLines = scenario.items.slice(0, currentIndex + 1).filter(item => item.type === 'dialogue').length;
    return { completed: completedLines, total: totalLines };
  }, [scenario, currentIndex]);

  // Helper to find character config by speaker key or displayName
  const findCharacterConfig = useCallback((speaker: string | undefined): CharacterConfig | null => {
    if (!speaker) return null;
    let cleanSpeaker = speaker.trim();

    // Check for optional cross-asset reference e.g., "（上司と部下）上司"
    const assetMatch = cleanSpeaker.match(/^(?:[（\(](.*?)[）\)])?\s*(.*)$/);
    let targetConfig = config;
    let fallbackConfigs = allConfigs || {};
    
    if (assetMatch && assetMatch[1]) {
      const assetInfo = assetMatch[1].trim();
      const actualSpeaker = assetMatch[2].trim();
      if (fallbackConfigs[assetInfo]) {
        targetConfig = fallbackConfigs[assetInfo];
        cleanSpeaker = actualSpeaker;
      }
    }

    // Exact key match
    if (targetConfig.characters[cleanSpeaker]) {
      return targetConfig.characters[cleanSpeaker];
    }
    // Match by displayName
    const foundByDisplayName = Object.values(targetConfig.characters).find(
      c => c.displayName && (c.displayName.includes(cleanSpeaker) || cleanSpeaker.includes(c.displayName))
    );
    if (foundByDisplayName) return foundByDisplayName;

    // Fuzzy fallbacks for specific default scenarios (including full English translation support)
    const lowerSpeaker = cleanSpeaker.toLowerCase();
    if (targetConfig.id === "上司と部下" || targetConfig.id.includes("上司") || targetConfig.id.includes("boss") || targetConfig.id.includes("subordinate")) {
      if (
        lowerSpeaker.includes("上司") || 
        lowerSpeaker.includes("佐藤") || 
        lowerSpeaker.includes("部長") || 
        lowerSpeaker.includes("ボス") || 
        lowerSpeaker.includes("boss") || 
        lowerSpeaker.includes("sato") || 
        lowerSpeaker.includes("manager") || 
        lowerSpeaker.includes("supervisor")
      ) {
        return Object.values(targetConfig.characters).find(c => c.key === "上司" || c.key === "佐藤" || c.position === "left") || null;
      }
      if (
        lowerSpeaker.includes("部下") || 
        lowerSpeaker.includes("鈴木") || 
        lowerSpeaker.includes("社員") || 
        lowerSpeaker.includes("くん") || 
        lowerSpeaker.includes("subordinate") || 
        lowerSpeaker.includes("suzuki") || 
        lowerSpeaker.includes("employee") || 
        lowerSpeaker.includes("staff") || 
        lowerSpeaker.includes("junior")
      ) {
        return Object.values(targetConfig.characters).find(c => c.key === "部下" || c.key === "鈴木" || c.position === "right") || null;
      }
    }
    if (targetConfig.id === "ファンタジー遭遇" || targetConfig.id.includes("fantasy") || targetConfig.id.includes("encounter")) {
      if (
        lowerSpeaker.includes("勇者") || 
        lowerSpeaker.includes("アルス") || 
        lowerSpeaker.includes("hero") || 
        lowerSpeaker.includes("arus") || 
        lowerSpeaker.includes("arthur")
      ) {
        return Object.values(targetConfig.characters).find(c => c.key === "勇者" || c.position === "left") || null;
      }
      if (
        lowerSpeaker.includes("魔王") || 
        lowerSpeaker.includes("ルシファー") || 
        lowerSpeaker.includes("demon") || 
        lowerSpeaker.includes("lucifer") || 
        lowerSpeaker.includes("satan") || 
        lowerSpeaker.includes("devil")
      ) {
        return Object.values(targetConfig.characters).find(c => c.key === "魔王" || c.position === "right") || null;
      }
    }
    if (targetConfig.id === "幼馴染の図書室" || targetConfig.id.includes("childhood") || targetConfig.id.includes("friend") || targetConfig.id.includes("library")) {
      if (
        lowerSpeaker.includes("葵") || 
        lowerSpeaker.includes("あおい") || 
        lowerSpeaker.includes("aoi")
      ) {
        return Object.values(targetConfig.characters).find(c => c.key === "葵" || c.position === "left") || null;
      }
      if (
        lowerSpeaker.includes("颯太") || 
        lowerSpeaker.includes("そうた") || 
        lowerSpeaker.includes("sota") || 
        lowerSpeaker.includes("souta")
      ) {
        return Object.values(targetConfig.characters).find(c => c.key === "颯太" || c.position === "right") || null;
      }
    }

    // Default: find any character whose key matches or is close
    const foundByKeyMatch = Object.values(targetConfig.characters).find(
      c => c.key.includes(cleanSpeaker) || cleanSpeaker.includes(c.key)
    );
    if (foundByKeyMatch) return foundByKeyMatch;

    // If a cross-asset prefix was applied (e.g. "（ファンタジー）姫、部下"), fall back to the active scenario config
    if (targetConfig !== config) {
      if (config.characters[cleanSpeaker]) {
        return config.characters[cleanSpeaker];
      }
      const baseMatch = Object.values(config.characters).find(
        c =>
          c.key.includes(cleanSpeaker) ||
          cleanSpeaker.includes(c.key) ||
          (c.displayName && (c.displayName.includes(cleanSpeaker) || cleanSpeaker.includes(c.displayName)))
      );
      if (baseMatch) return baseMatch;
    }

    // Fallback to 汎用 (General) characters if available
    const genericConfig = allConfigs?.["汎用"];
    if (genericConfig) {
      if (genericConfig.characters[cleanSpeaker]) {
        return genericConfig.characters[cleanSpeaker];
      }
      const genericMatch = Object.values(genericConfig.characters).find(
        c => c.key.includes(cleanSpeaker) || cleanSpeaker.includes(c.key) || (c.displayName && (c.displayName.includes(cleanSpeaker) || cleanSpeaker.includes(c.displayName)))
      );
      if (genericMatch) return genericMatch;
    }

    return null;
  }, [config, allConfigs]);

  const activeCharacters = useMemo(() => {
    let charKeys: string[] = [];

    if (scenario.initialCharacters && scenario.initialCharacters.length > 0) {
      if (scenario.initialCharacters[0] !== 'なし' && scenario.initialCharacters[0] !== '無し') {
        charKeys = [...scenario.initialCharacters];
      }
    }

    const scannedKeys = new Set<string>(charKeys);
    
    // Only scan up to the current index, so characters "scheduled to appear" later don't show up early.
    scenario.items.slice(0, currentIndex + 1).forEach(item => {
      if (item.speaker) {
        const cleanSpeaker = item.speaker.trim();
        const configMatch = findCharacterConfig(cleanSpeaker);
        if (configMatch) {
          scannedKeys.add(configMatch.key);
        } else {
          scannedKeys.add(cleanSpeaker);
        }
      }
    });

    charKeys = Array.from(scannedKeys);

    // Overrides: Check up to currentIndex for 'characters-change' items
    for (let i = 0; i <= currentIndex; i++) {
        const item = scenario.items[i];
        if (item && item.type === 'characters-change' && item.characters) {
            if (item.characters.length === 1 && (item.characters[0] === 'なし' || item.characters[0] === '無し')) {
                charKeys = [];
            } else {
                charKeys = [...item.characters];
            }
        }
    }

    const resolved: CharacterConfig[] = [];
    charKeys.slice(0, 4).forEach(key => {
      const configMatch = findCharacterConfig(key);
      if (configMatch) {
        resolved.push(configMatch);
      } else {
        resolved.push({
          key,
          displayName: key,
          avatarUrl: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
          color: "#10b981",
          position: "center"
        });
      }
    });

    return resolved;
  }, [scenario, config, currentIndex, findCharacterConfig]);

  // Derive segments synchronously from currentStep so effect never observes stale text from previous step
  const currentSegments = useMemo(() => {
    if (!currentStep) return [];
    if (currentStep.type === 'click-wait') return ['（クリックして次に進む）'];
    return [currentStep.text || ''];
  }, [currentStep]);

  useEffect(() => {
    setSegmentIndex(0);
  }, [currentIndex]);

  // Close on ESC during start gate or in cinemaMode (where top icons are hidden)
  useEffect(() => {
    if (isStarted && !cinemaMode) return;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isStarted, cinemaMode, onClose]);

  // Cinema mode Title Card: preload all images used by the scenario (min 1.5s display, max 5s wait)
  useEffect(() => {
    if (!cinemaMode || cinemaPhase !== 'title') return;

    let cancelled = false;
    let minTimer: ReturnType<typeof setTimeout> | null = null;
    let maxTimer: ReturnType<typeof setTimeout> | null = null;

    const sceneUrls = new Set<string>();
    const charUrls = new Set<string>();
    const itemUrls = new Set<string>();

    // Default background
    if (config.scenes?.['標準']) {
      sceneUrls.add(config.scenes['標準']);
    }

    // Initial characters
    if (scenario.initialCharacters && scenario.initialCharacters.length > 0) {
      if (scenario.initialCharacters[0] !== 'なし' && scenario.initialCharacters[0] !== '無し') {
        scenario.initialCharacters.forEach((name) => {
          const charCfg = findCharacterConfig(name);
          if (charCfg?.avatarUrl) charUrls.add(charCfg.avatarUrl);
        });
      }
    }

    // Scan every step in the scenario for scenes, characters, and items
    scenario.items.forEach((item) => {
      if (item.type === 'scene-change' && item.sceneName) {
        let targetSceneConfig = config;
        let cleanSceneName = item.sceneName.trim();
        const assetMatch = cleanSceneName.match(/^(?:[（\(](.*?)[）\)])?\s*(.*)$/);
        if (assetMatch && assetMatch[1]) {
          const assetInfo = assetMatch[1].trim();
          const actualScene = assetMatch[2].trim();
          if (allConfigs?.[assetInfo]) {
            targetSceneConfig = allConfigs[assetInfo];
            cleanSceneName = actualScene;
          }
        }
        if (cleanSceneName !== '白' && cleanSceneName !== '黒') {
          const resolvedBg =
            targetSceneConfig.scenes?.[cleanSceneName] ||
            allConfigs?.['汎用']?.scenes?.[cleanSceneName];
          if (resolvedBg) sceneUrls.add(resolvedBg);
        }
      }

      if (item.speaker) {
        const charCfg = findCharacterConfig(item.speaker);
        if (charCfg?.avatarUrl) charUrls.add(charCfg.avatarUrl);
      }

      if (item.type === 'characters-change' && item.characters) {
        item.characters.forEach((name) => {
          if (name === 'なし' || name === '無し') return;
          const charCfg = findCharacterConfig(name);
          if (charCfg?.avatarUrl) charUrls.add(charCfg.avatarUrl);
        });
      }

      if (item.type === 'show-item' && item.itemName) {
        const itemCfg =
          config.items?.[item.itemName] || allConfigs?.['汎用']?.items?.[item.itemName];
        if (itemCfg?.imageUrl) itemUrls.add(itemCfg.imageUrl);
      }
    });

    const preloadEntries = [
      ...Array.from(sceneUrls).map((url) => ({ url, options: SCENE_OPTIMIZE_OPTIONS })),
      ...Array.from(charUrls).map((url) => ({ url, options: CHARACTER_OPTIMIZE_OPTIONS })),
      ...Array.from(itemUrls).map((url) => ({ url, options: ITEM_OPTIMIZE_OPTIONS })),
    ];

    const minDisplayMs = titleCardVariant === 'translucent-brief' ? 900 : 1500;
    const minDisplayPromise = new Promise<void>((resolve) => {
      minTimer = setTimeout(resolve, minDisplayMs);
    });
    const maxWaitPromise = new Promise<void>((resolve) => {
      maxTimer = setTimeout(resolve, 20000);
    });
    const preloadAllPromise = preloadImageBatch(preloadEntries, 20000).then(() => {});

    Promise.race([
      Promise.all([preloadAllPromise, minDisplayPromise]).then(() => {}),
      maxWaitPromise,
    ]).then(() => {
      if (!cancelled) {
        setCinemaPhase('playing');
      }
    });

    return () => {
      cancelled = true;
      if (minTimer) clearTimeout(minTimer);
      if (maxTimer) clearTimeout(maxTimer);
    };
  }, [cinemaMode, cinemaPhase, titleCardVariant, scenario, config, allConfigs, findCharacterConfig]);

  const onStoryCompleteRef = useRef(onStoryComplete);
  useEffect(() => {
    onStoryCompleteRef.current = onStoryComplete;
  }, [onStoryComplete]);

  // Cinema mode End Card: show "End" for 2 seconds, then advance to Ending/MV (mode=all) or mark window.__STORY_FINISHED__ = true
  useEffect(() => {
    if (!cinemaMode || cinemaPhase !== 'end') return;
    const timer = setTimeout(() => {
      if (onStoryCompleteRef.current) {
        onStoryCompleteRef.current();
        return;
      }
      if (!suppressFinishMarker && typeof window !== 'undefined') {
        window.__STORY_FINISHED__ = true;
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [cinemaMode, cinemaPhase, suppressFinishMarker]);

  // Preload asset images to ensure smooth transitions (normal mode start gate)
  useEffect(() => {
    if (!isStarted && !cinemaMode) {
      const imagesToLoad: string[] = [];
      activeCharacters.forEach(c => {
         if (c.avatarUrl) imagesToLoad.push(c.avatarUrl);
      });
      if (config.scenes) {
         Object.values(config.scenes).forEach(bg => {
            if (bg) imagesToLoad.push(bg);
         });
      }
      const distinctImages = Array.from(new Set(imagesToLoad));
      distinctImages.forEach(src => {
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = src;
      });
    }
  }, [activeCharacters, config.scenes, isStarted, cinemaMode]);

  // Play intro sound on start
  useEffect(() => {
    // Trigger on first render of the overlay only after main story starts
    if (isMainStoryActive) {
      audioSynth.playIntro();
    }
    return () => {
      if (typewriterTimer.current) clearInterval(typewriterTimer.current);
    };
  }, [isMainStoryActive]);

  // Trigger typed content update on step and segment changes
  useEffect(() => {
    if (!isMainStoryActive) return;

    if (typewriterTimer.current) {
      clearInterval(typewriterTimer.current);
      typewriterTimer.current = null;
    }

    if (!currentStep) {
      setTypedText('');
      setIsTyping(false);
      return;
    }

    if (currentStep.type === 'scene-change' || currentStep.type === 'characters-change' || currentStep.type === 'spotlight' || currentStep.type === 'spotlight-end') {
      setTypedText('');
      setIsTyping(false);
      
      let timer: any;
      if (currentStep.type === 'scene-change' && currentStep.sceneTitle) {
        // Show chapter/scene title until click or auto-advance via autoplay effect
        setTypedText(`【 ${currentStep.sceneTitle} 】\n\n（クリックして次に進む）`);
        if (isSkip) {
          timer = setTimeout(() => handleNextRef.current(), 350);
        }
      } else {
        // Instant visual transition, auto-advance immediately.
        timer = setTimeout(() => handleNextRef.current(), 50);
      }
      return () => { if (timer) clearTimeout(timer); };
    }

    if (currentStep.type === 'show-item') {
      setTypedText('');
      setIsTyping(false);

      const nextItem = scenario.items[currentIndex + 1];
      const isNextDescription = nextItem && (
        (nextItem.type === 'dialogue' && !nextItem.speaker) ||
        nextItem.type === 'click-wait'
      );

      let timer: any;
      if (isNextDescription) {
        timer = setTimeout(() => handleNextRef.current(), 50);
      } else {
        setTypedText('（クリックして次に進む）');
        if (isSkip) {
          timer = setTimeout(() => handleNextRef.current(), 350);
        }
      }
      return () => { if (timer) clearTimeout(timer); };
    }

    if (currentStep.type === 'click-wait') {
      // Clear or display scenic wait
      setTypedText('（クリックして次に進む）');
      setIsTyping(false);
      
      // Auto advance or play wait beep
      audioSynth.playWait();
      let timer: any;
      if (isSkip) {
        timer = setTimeout(() => handleNextRef.current(), 350);
      }
      return () => { if (timer) clearTimeout(timer); };
    }

    // Handle segmented dialogue types
    const textToType = currentSegments[segmentIndex] || '';
    const stepKey = `${currentIndex}:${segmentIndex}`;
    setTypedText('');
    setIsTyping(true);

    // Skip typing animations if in SKIP mode
    if (isSkip) {
      setTypedText(textToType);
      setIsTyping(false);

      // Append to backlog (deduplicated by stepKey)
      const speakerData = findCharacterConfig(currentStep.speaker);
      appendToBacklog(
        stepKey,
        speakerData?.displayName || currentStep.speaker,
        textToType,
        speakerData?.color
      );

      // Automatically advance after a short latency
      const timer = setTimeout(() => handleNextRef.current(), 150);
      return () => clearTimeout(timer);
    }

    let charIdx = 0;
    const speed = 40; // 40ms per char

    typewriterTimer.current = setInterval(() => {
      charIdx++;
      setTypedText(textToType.substring(0, charIdx));
      
      // Retro typing sound on every even character to prevent overwhelming beeps
      if (charIdx % 2 === 0) {
        audioSynth.playDialogueType();
      }

      if (charIdx >= textToType.length) {
        if (typewriterTimer.current) {
          clearInterval(typewriterTimer.current);
          typewriterTimer.current = null;
        }
        setIsTyping(false);

        // Record to backlog (deduplicated by stepKey)
        const speakerData = findCharacterConfig(currentStep.speaker);
        appendToBacklog(
          stepKey,
          speakerData?.displayName || currentStep.speaker,
          textToType,
          speakerData?.color
        );
      }
    }, speed);

    return () => {
      if (typewriterTimer.current) clearInterval(typewriterTimer.current);
    };
  }, [currentIndex, segmentIndex, currentSegments, isSkip, scenario, isMainStoryActive, appendToBacklog]);

  // Handle unified auto-advance triggers when autoplay is active
  useEffect(() => {
    if (!isMainStoryActive || isSkip || !isAutoplay || isTyping || !currentStep) return;

    // Instant visual transition steps already auto-advance in 50ms in the main step effect
    const isInstantTransition =
      currentStep.type === 'characters-change' ||
      currentStep.type === 'spotlight' ||
      currentStep.type === 'spotlight-end' ||
      (currentStep.type === 'scene-change' && !currentStep.sceneTitle);
    if (isInstantTransition) return;

    if (currentStep.type === 'show-item') {
      const nextItem = scenario.items[currentIndex + 1];
      const isNextDescription = nextItem && (
        (nextItem.type === 'dialogue' && !nextItem.speaker) ||
        nextItem.type === 'click-wait'
      );
      if (isNextDescription) return;
    }

    const displayedText = (currentSegments[segmentIndex] || currentStep.text || '').replace(/\s+/g, '');
    const excessChars = Math.max(0, displayedText.length - 25);
    const dialogueWaitTime = Math.min(6500, 1800 + excessChars * 45);

    const isFirstCinemaMessage =
      cinemaMode &&
      currentStep.type === 'dialogue' &&
      currentIndex === firstDialogueIndex &&
      segmentIndex === 0;
    const firstMessageBonusMs = isFirstCinemaMessage ? 1000 : 0;

    const waitTime =
      (currentStep.type === 'click-wait'
        ? 1200
        : currentStep.type === 'scene-change' || currentStep.type === 'show-item'
          ? 2000
          : dialogueWaitTime) + firstMessageBonusMs;

    const t = setTimeout(() => {
      handleNextRef.current();
    }, waitTime);
    return () => clearTimeout(t);
  }, [isAutoplay, isTyping, currentIndex, segmentIndex, currentSegments, isMainStoryActive, isSkip, currentStep, scenario.items, cinemaMode, firstDialogueIndex]);

  // Advance story
  const handleNext = () => {
    if (!isMainStoryActive) return;

    const isSpeechType = currentStep && (currentStep.type === 'dialogue' || currentStep.type === 'spotlight' || currentStep.type === 'spotlight-end');

    if (isTyping && currentStep && isSpeechType) {
      // Click during typewriter skips/instant-displays the text
      if (typewriterTimer.current) {
        clearInterval(typewriterTimer.current);
        typewriterTimer.current = null;
      }
      const targetTxt = currentSegments[segmentIndex] || '';
      setTypedText(targetTxt);
      setIsTyping(false);

      const speakerData = findCharacterConfig(currentStep.speaker);
      appendToBacklog(
        `${currentIndex}:${segmentIndex}`,
        speakerData?.displayName || currentStep.speaker,
        targetTxt,
        speakerData?.color
      );
      return;
    }

    // Is there a pending inner segment left? (Plain text pagination / narrator newlines)
    if (currentStep && isSpeechType && segmentIndex < currentSegments.length - 1) {
      audioSynth.playNext();
      setSegmentIndex(prev => prev + 1);
      return;
    }
 
    // Go to next item
    if (currentIndex < scenario.items.length - 1) {
      audioSynth.playNext();
      setSegmentIndex(0);
      setCurrentIndex(prev => prev + 1);
    } else if (loop) {
      // Loop playback seamlessly from the beginning
      setCurrentIndex(0);
      setSegmentIndex(0);
      setTypedText('');
      setIsTyping(false);
      setBacklog([]);
    } else {
      // Reached physical end of dialogue events
      setIsAutoplay(false);
      setIsSkip(false);
      setIsEnded(true);
      if (cinemaMode && !shouldSkipEndCard) {
        // Landscape cinema mode: show 2-second End card first; window.__STORY_FINISHED__ (or onStoryComplete in mode=all) fires after End card finishes
        setCinemaPhase('end');
      } else if (onStoryCompleteRef.current) {
        // Portrait (short-form) or non-cinema mode=all: jump straight into ED without black End card
        onStoryCompleteRef.current();
      } else if (!suppressFinishMarker && typeof window !== 'undefined') {
        window.__STORY_FINISHED__ = true;
      }
    }
  };

  const handleReset = () => {
    if (typewriterTimer.current) clearInterval(typewriterTimer.current);
    setCurrentIndex(0);
    setSegmentIndex(0);
    setTypedText('');
    setIsTyping(false);
    setBacklog([]);
    setIsAutoplay(Boolean(initialAutoplay));
    setCinemaPhase(cinemaMode && !skipTitleCard ? 'title' : 'playing');
    if (typeof window !== 'undefined') {
      window.__STORY_FINISHED__ = false;
    }
    if (!cinemaMode) {
      audioSynth.playIntro();
    }
  };

  const handleNextRef = useRef(handleNext);
  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Space key acts like click
      if (e.key === ' ' || e.code === 'Space') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return;
        
        e.preventDefault();
        handleNextRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeSpeakerKey = currentStep?.speaker;
  
  const resolvedSpeakerConfig = useMemo(() => {
    if (!activeSpeakerKey) return null;
    const cleanKey = activeSpeakerKey.trim();
    const matchFromActive = activeCharacters.find(
      c => c.key === cleanKey || c.displayName === cleanKey || c.key.includes(cleanKey) || cleanKey.includes(c.key)
    );
    if (matchFromActive) return matchFromActive;
    
    return findCharacterConfig(activeSpeakerKey);
  }, [activeSpeakerKey, activeCharacters, findCharacterConfig]);

  const activeSpotlightKey = useMemo(() => {
    let spotlight: string | undefined = undefined;
    for (let i = 0; i <= currentIndex; i++) {
        const item = scenario.items[i];
        if (item && item.type === 'spotlight') {
            spotlight = item.speaker;
        } else if (item && item.type === 'spotlight-end') {
            spotlight = undefined;
        } else if (item && item.type === 'dialogue' && item.speaker && spotlight) {
            const speakingNames = item.speaker.split(/[、,，・\.．\s\u3000]+/g);
            const isSame = speakingNames.some(n => n.includes(spotlight!) || spotlight!.includes(n));
            if (!isSame) {
                spotlight = undefined;
            }
        }
    }
    return spotlight;
  }, [currentIndex, scenario]);

  const activeItemName = useMemo(() => {
    let itemName: string | undefined = undefined;
    for (let i = 0; i <= currentIndex; i++) {
      const item = scenario.items[i];
      if (item && item.type === 'show-item' && item.itemName) {
        itemName = item.itemName;
      } else if (item && item.type === 'dialogue' && item.speaker) {
        itemName = undefined; // hide on speech
      } else if (item && item.type === 'scene-change') {
        itemName = undefined; // hide on scene change
      }
    }
    return itemName;
  }, [currentIndex, scenario]);

  // Old active character slot updaters removed

  // Calculate dynamic responsive positions (proportional & overlap preventer)
  const getCharStyle = (index: number, total: number) => {
    let leftPercent = 50;
    let topPx: number | string = 0;
    
    const isLandscape = windowSize.width > windowSize.height;
    const isMobile = windowSize.width < 640;
    const isLargeScreen = cinemaMode
      ? isLandscape
      : !isMobile && (isLandscape || windowSize.width >= 768);
    const isCompactStage = stageSize.height > 0 && stageSize.height < 280;

    let widthPx = 280; // default max width
    let alignY: 'center' | 'bottom' = 'center';

    if (isLargeScreen) {
      // Large screens: Always center vertically regardless of character count!
      alignY = 'center';

      if (total === 1) {
        leftPercent = 50;
        widthPx = 320;
        topPx = 0;
      } else if (total === 2) {
        leftPercent = index === 0 ? 25 : 75;
        widthPx = 310;
        topPx = 0;
      } else if (total === 3) {
        // Spread 3 characters across left, center, right
        leftPercent = index === 0 ? 15 : index === 1 ? 50 : 85;
        widthPx = 285;
        topPx = 0;
      } else if (total === 4) {
        // Spread 4 characters evenly across large screen
        leftPercent = index === 0 ? 10 : index === 1 ? 36.6 : index === 2 ? 63.3 : 90;
        widthPx = 260;
        topPx = 0;
      } else {
        // 5 or more characters
        const step = 82 / (total - 1);
        leftPercent = 9 + index * step;
        widthPx = Math.max(160, 240 - (total - 4) * 20);
        topPx = 0;
      }
    } else {
      // Portrait / Mobile - Use center alignment with stacked or grid positioning
      alignY = 'center';
      
      if (total === 1) { 
        leftPercent = 50; 
        topPx = "0%"; // Exactly center
        widthPx = windowSize.width * 0.70; 
      } else if (total === 2) {
        // When stage height is tight (e.g. large message window on mobile), place side-by-side cleanly
        leftPercent = index === 0 ? 27 : 73;
        topPx = isCompactStage ? "0%" : (index === 0 ? "-12%" : "12%");
        widthPx = windowSize.width * (isCompactStage ? 0.44 : 0.52);
      } else if (total === 3) {
        // 3 characters: Top 2, Bottom center 1
        const isTop = index < 2;
        if (isTop) {
          leftPercent = index === 0 ? 26 : 74;
          topPx = "-23%";
        } else {
          leftPercent = 50; // Bottom center
          topPx = "21%";
        }
        widthPx = windowSize.width * 0.48;
      } else {
        // 4 characters: 2x2 Grid
        const isLeft = index % 2 === 0;
        const isTop = index < 2;
        leftPercent = isLeft ? 26 : 74;
        topPx = isTop ? "-23%" : "21%";
        widthPx = windowSize.width * 0.46;
      }
    }

    // Apply strict stageSize boundaries for adaptive scaling (accounts for avatar 3:4 aspect + name badge)
    if (stageSize.width > 0 && stageSize.height > 0) {
       const labelHeight = isMobile ? 26 : 34;

       // Determine safe max height per character based on vertical row count
       let maxRowHeightRatio = 0.90;
       if (!isLargeScreen) {
         if (total === 2 && !isCompactStage) {
           maxRowHeightRatio = 0.72;
         } else if (total >= 3) {
           maxRowHeightRatio = 0.46;
         }
       }

       const maxAvatarHeight = Math.max(56, stageSize.height * maxRowHeightRatio - labelHeight);
       let expectedHeight = widthPx * 1.3333; // 4/3 ratio
       
       if (expectedHeight > maxAvatarHeight) {
          expectedHeight = maxAvatarHeight;
          widthPx = expectedHeight * 0.75;
       }

       if (isLargeScreen) {
          // Fit horizontal row comfortably within stage width
          const requiredWidth = widthPx * total * 1.08;
          if (requiredWidth > stageSize.width) {
             const scaleRate = Math.max(0.45, stageSize.width / requiredWidth);
             widthPx *= scaleRate;
          }
       } else {
          // If portrait grid width is too narrow, shrink width
          const cols = total >= 2 ? 2 : 1;
          const requiredWidth = widthPx * cols * 1.12;
          if (requiredWidth > stageSize.width) {
             widthPx = (stageSize.width / cols) * 0.88;
          }
       }
    }

    // Cap width to sensible min/max limits (allow full-resolution scaling in cinemaMode for 1080x1920 recording)
    const maxCharWidth = cinemaMode
      ? Math.max(420, windowSize.width * 0.72)
      : (isMobile ? 320 : 420);
    widthPx = Math.max(48, Math.min(widthPx, maxCharWidth));

    return {
      left: `${leftPercent}%`,
      topPx,
      widthPx,
      alignY
    };
  };

  // Derive active background and scene title
  const currentSceneState = useMemo(() => {
    let currentBg = (config.scenes && config.scenes['標準']) || '';
    let solidColor: string | undefined = undefined;
    let currentTitle: string | undefined = undefined;

    for (let i = 0; i <= currentIndex; i++) {
        const item = scenario.items[i];
        if (item && item.type === 'scene-change' && item.sceneName) {
           let targetSceneConfig = config;
           let cleanSceneName = item.sceneName.trim();
           const assetMatch = cleanSceneName.match(/^(?:[（\(](.*?)[）\)])?\s*(.*)$/);
           
           if (assetMatch && assetMatch[1]) {
             const assetInfo = assetMatch[1].trim();
             const actualScene = assetMatch[2].trim();
             const fallbackConfigs = allConfigs || {};
             if (fallbackConfigs[assetInfo]) {
               targetSceneConfig = fallbackConfigs[assetInfo];
               cleanSceneName = actualScene;
             }
           }

          if (cleanSceneName === '白') {
            solidColor = '#ffffff';
            currentBg = '';
          } else if (cleanSceneName === '黒') {
            solidColor = '#000000';
            currentBg = '';
          } else if (targetSceneConfig.scenes && targetSceneConfig.scenes[cleanSceneName]) {
            currentBg = targetSceneConfig.scenes[cleanSceneName];
            solidColor = undefined;
          } else if (allConfigs?.["汎用"]?.scenes?.[cleanSceneName]) {
            currentBg = allConfigs["汎用"].scenes[cleanSceneName];
            solidColor = undefined;
          }
          
          if (item.sceneTitle !== undefined) {
             currentTitle = item.sceneTitle;
          } else {
             currentTitle = undefined;
          }
        }
    }
    
    // Clear title if we move forward to a dialogue item for the same scene?
    // Wait, scene title is expected to stay until we move to next dialogue?
    // If it's a scene change it shows Title, then next click goes to dialogue.
    // If currentStep is not scene-change, should we clear title? The prompt said "if '白「冒頭」' it darkens and shows name".
    // Usually it signifies a chapter intro. We can check if currentStep IS a scene-change with a title.
    if (currentStep && currentStep.type === 'scene-change') {
       if (currentStep.sceneTitle !== undefined) currentTitle = currentStep.sceneTitle;
    } else {
       currentTitle = undefined; // Title only displays DURING the scene-change step
    }

    return { bgUrl: currentBg, solidColor, title: currentTitle };
  }, [currentIndex, scenario, config, currentStep, allConfigs]);


  // Render character entries dynamically on absolute coordinate positions
  const renderCharacter = (charConfig: CharacterConfig, index: number, total: number) => {
    let isSpeaking = false;
    if (activeSpeakerKey) {
      // Split speaking names by common delimiters to prevent substring matching issues 
      // (e.g. matching "アル" inside "アルス") unless it's an exact match in the delimited list, 
      // but simple 'includes' is requested. Let's just do a robust include or split.
      const speakingNames = activeSpeakerKey.split(/[、,，・\.．\s\u3000]+/g);
      isSpeaking = speakingNames.some(name => name.includes(charConfig.key) || name.includes(charConfig.displayName));
    }

    let isSpotlighted = false;
    if (activeSpotlightKey) {
        const spotlightNames = activeSpotlightKey.split(/[、,，・\.．\s\u3000]+/g);
        isSpotlighted = spotlightNames.some(name => name.includes(charConfig.key) || name.includes(charConfig.displayName));
    }

    const { left, topPx, widthPx, alignY } = getCharStyle(index, total);

    let resolvedLeft = left;
    let resolvedTopPx = topPx;
    let resolvedWidthPx = widthPx;
    let resolvedAlignY = alignY;

    if (activeSpotlightKey && isSpotlighted) {
        resolvedLeft = '50%';
        resolvedTopPx = 0;
        const labelHeight = windowSize.width < 640 ? 26 : 34;
        const maxSpotlightWidth =
          stageSize.height > 0
            ? Math.max(72, (stageSize.height * 0.90 - labelHeight) * 0.75)
            : widthPx * 1.15;
        resolvedWidthPx = Math.min(widthPx * 1.15, maxSpotlightWidth);
        resolvedAlignY = 'center';
    }

    const representsSceneTransition = currentStep?.type === 'scene-change';
    const existsOnStage = currentStep?.type === 'dialogue' || currentStep?.type === 'spotlight' || currentStep?.type === 'spotlight-end' || currentStep?.type === 'click-wait' || currentStep?.type === 'characters-change'; 
    const hasSpeaker = !!activeSpeakerKey;

    let targetOpacity = representsSceneTransition ? 0 : (existsOnStage ? 1 : 0.6);
    if (activeSpotlightKey && !isSpotlighted) {
        targetOpacity = 0; // Hide others during spotlight
    }

    // Decide sprite classes based on active state (Talking: highlighted, listening: dimmed, plain text narrator: deeply dimmed)
    let highlightClass = '';
    if (activeSpotlightKey) {
        if (isSpotlighted) {
            highlightClass = 'brightness-100 contrast-100 scale-100 z-30 shadow-[0_0_80px_rgba(255,255,255,0.4)] ring-4 sm:ring-8 ring-white/50 rounded-xl sm:rounded-2xl';
        } else {
            highlightClass = 'brightness-[0.1] contrast-[0.5] scale-90 z-0'; 
        }
    } else {
        highlightClass = isSpeaking
          ? 'brightness-100 contrast-100 scale-105 z-20 shadow-2xl ring-2 sm:ring-4 ring-white/50 rounded-xl sm:rounded-2xl'
          : hasSpeaker
            ? 'brightness-50 contrast-90 scale-95 z-10 rounded-xl sm:rounded-2xl' // some other character is speaking
            : 'brightness-[0.22] contrast-[0.80] saturate-[0.35] scale-95 z-10 rounded-xl sm:rounded-2xl'; // plain narrator text mode: deeply dimmed
    }


    return (
      <motion.div
        key={charConfig.key}
        style={{ 
          left: resolvedLeft,
          top: resolvedAlignY === 'center' ? `calc(50% + ${typeof resolvedTopPx === 'number' ? `${resolvedTopPx}px` : resolvedTopPx})` : 'auto',
          bottom: resolvedAlignY === 'center' ? 'auto' : '0'
        }}
        initial={{ opacity: 0, scale: 0.8, x: "-50%", y: resolvedAlignY === 'center' ? "-45%" : resolvedTopPx }}
        animate={{ opacity: targetOpacity, scale: 1, x: "-50%", y: resolvedAlignY === 'center' ? "-50%" : resolvedTopPx }}
        exit={{ opacity: 0 }}
        transition={{ type: 'spring', stiffness: 90, damping: 16 }}
        className={`absolute flex flex-col items-center pointer-events-none select-none transition-all duration-500 ${highlightClass}`}
      >
        {/* Spotlight background glow effect */}
        {activeSpotlightKey && isSpotlighted && (
            <div className="absolute top-[40%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350%] aspect-square bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.7)_0%,rgba(255,255,255,0.3)_35%,transparent_70%)] blur-2xl -z-10 animate-pulse" />
        )}

        {/* Avatar frame */}
        {charConfig.avatarUrl ? (
          <div style={{ width: resolvedWidthPx }} className="relative rounded-xl sm:rounded-2xl overflow-hidden border-2 sm:border-4 border-zinc-900 bg-zinc-800 aspect-[3/4] transition-[width] duration-300 ease-out">
            <OptimizedImage
              src={charConfig.avatarUrl}
              alt={charConfig.displayName}
              optimizeOptions={cinemaMode ? CHARACTER_OPTIMIZE_OPTIONS : { maxWidth: 512, maxHeight: 768, quality: 0.85 }}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
        ) : (
          <div style={{ width: resolvedWidthPx }} className="relative aspect-[3/4] pointer-events-none transition-[width] duration-300 ease-out" />
        )}

        {/* Label banner */}
        {charConfig.displayName && charConfig.displayName.trim().length > 0 && (
          <div
            style={{ backgroundColor: charConfig.color, color: getTextColorForBackground(charConfig.color || '#3f3f46') }}
            className="mt-1 px-1.5 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-lg font-bold text-[8px] min-[400px]:text-[10px] sm:text-xs tracking-wide shadow-md border border-white/20 whitespace-nowrap min-w-[50px] min-[400px]:min-w-[70px] text-center"
          >
            {charConfig.displayName}
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden overscroll-none flex flex-col justify-between bg-zinc-950 font-sans text-zinc-100 ${
        cinemaMode ? 'w-[100vw] h-[100vh] max-w-none' : 'h-[100dvh]'
      }`}
      id="adventure-game-overlay"
      onClick={handleNext}
    >
      {/* Cinema Mode Title Card Overlay */}
      <AnimatePresence>
        {cinemaMode && cinemaPhase === 'title' && (
          <motion.div
            key="cinema-title-card"
            initial={titleCardVariant === 'translucent-brief' ? { opacity: 0 } : { opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: titleCardVariant === 'translucent-brief' ? 0.28 : 0.45,
              ease: 'easeInOut',
            }}
            className={`absolute inset-0 z-[110] flex items-center justify-center px-[7vw] text-center select-none cursor-default ${
              titleCardVariant === 'translucent-brief'
                ? 'bg-black/55 backdrop-blur-[3px]'
                : 'bg-black'
            }`}
            id="cinema-title-card-overlay"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.div
              initial={
                titleCardVariant === 'translucent-brief'
                  ? { opacity: 0, scale: 0.96, y: 6 }
                  : { opacity: 0, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{
                duration: titleCardVariant === 'translucent-brief' ? 0.24 : 0.45,
                ease: 'easeOut',
              }}
              style={{
                gap: `${showCinemaAssetName ? cinemaTitleLayout.gapPx * 0.5 : cinemaTitleLayout.gapPx}px`,
              }}
              className={`flex flex-col items-center justify-center max-w-[86vw] ${
                titleCardVariant === 'translucent-brief'
                  ? 'drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]'
                  : ''
              }`}
            >
              {showCinemaAssetName && (
                <>
                  <p
                    style={{
                      fontSize: `${cinemaTitleLayout.assetFontSize}px`,
                      letterSpacing: `${cinemaTitleLayout.assetLetterSpacingEm}em`,
                      paddingLeft: `${cinemaTitleLayout.assetLetterSpacingEm}em`,
                    }}
                    className="font-bold text-zinc-300 leading-snug whitespace-nowrap max-w-[86vw]"
                  >
                    {cinemaAssetName}
                  </p>
                  <div
                    aria-hidden="true"
                    className="w-[20vw] h-px bg-white/35 shrink-0"
                  />
                </>
              )}
              <h1
                style={{
                  fontSize: `${cinemaTitleLayout.titleFontSize}px`,
                  letterSpacing: `${cinemaTitleLayout.titleLetterSpacingEm}em`,
                  paddingLeft: `${cinemaTitleLayout.titleLetterSpacingEm}em`,
                }}
                className="font-black text-white leading-snug max-w-[86vw]"
              >
                {cinemaTitleLayout.lines.map((line, idx) => (
                  <span key={idx} className="block whitespace-nowrap">
                    {line}
                  </span>
                ))}
              </h1>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click-to-Start Title Cover Overlay */}
      <AnimatePresence>
        {!isStarted && !cinemaMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[90] flex flex-col items-center justify-center bg-zinc-950/90 backdrop-blur-md px-6 text-center select-none cursor-default"
            id="start-gate-overlay"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, type: "spring", stiffness: 95, damping: 18 }}
              className="w-full max-w-sm space-y-7 bg-zinc-900/60 p-6 sm:p-8 rounded-3xl border border-white/5 shadow-2xl relative"
            >
              <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-16 h-16 bg-emerald-600 rounded-2xl border-4 border-zinc-950 flex items-center justify-center shadow-lg animate-bounce">
                <Compass className="w-8 h-8 text-white" />
              </div>

              <div className="space-y-2.5 pt-6">
                <span className="text-[9px] text-emerald-400 tracking-[0.25em] font-black uppercase block animate-pulse">
                  Ready to Simulate
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-wider leading-tight">
                  {scenario.title || config.name}
                </h2>
                <div className="w-16 h-0.5 bg-gradient-to-r from-emerald-500 to-teal-500 mx-auto rounded-full mt-2" />
              </div>

              <p className="text-zinc-400 text-[11px] leading-relaxed max-w-[260px] mx-auto">
                ブログから会話劇シミュレーターを生成しました。BGM演出や文字送りと合わせて楽しむには、下のボタンを押してください。
              </p>

              <button
                onClick={() => {
                  setIsStarted(true);
                }}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs tracking-widest uppercase rounded-xl shadow-xl shadow-emerald-950/40 active:translate-y-px cursor-pointer transition-all duration-150"
                id="btn-gate-start"
              >
                スタート
              </button>
              
              <button
                onClick={() => {
                  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  }
                  setIsStarted(true);
                }}
                className="w-full py-3.5 mt-2 bg-zinc-800 hover:bg-zinc-700 text-white font-black text-xs tracking-widest uppercase rounded-xl shadow-xl active:translate-y-px cursor-pointer transition-all duration-150"
                id="btn-gate-start-fullscreen"
              >
                全画面でスタート
              </button>

              <button
                onClick={() => {
                  onClose();
                }}
                className="w-full py-3.5 mt-2 bg-zinc-950/60 border border-zinc-800 hover:bg-zinc-900 text-rose-300 hover:text-rose-200 font-bold text-xs tracking-widest uppercase rounded-xl shadow-xl active:translate-y-px cursor-pointer transition-all duration-150"
                id="btn-gate-close"
              >
                中断 (キャンセル)
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Background with zoom in effect */}
      <div className={`absolute inset-0 z-0 transition-colors duration-1000 ${currentSceneState.solidColor ? 'bg-white' : 'bg-black'}`}>
        <div className={`absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/60 z-10 transition-opacity duration-1000 ${currentSceneState.solidColor ? 'opacity-0' : 'opacity-100'}`} />
        <AnimatePresence>
          {currentSceneState.solidColor ? (
            <motion.div
              key={currentSceneState.solidColor}
              className="w-full h-full absolute inset-0 z-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.0 }}
              style={{ backgroundColor: currentSceneState.solidColor }}
            />
          ) : currentSceneState.bgUrl ? (
            <motion.div
              key={currentSceneState.bgUrl}
              initial={{ scale: 1.15, filter: 'blur(4px)', opacity: 0 }}
              animate={{ scale: 1, filter: 'blur(0px)', opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.0 }}
              className="w-full h-full absolute inset-0 z-0 overflow-hidden"
            >
              <OptimizedImage
                src={currentSceneState.bgUrl}
                alt="Adventure Game Background"
                optimizeOptions={cinemaMode ? SCENE_OPTIMIZE_OPTIONS : { maxWidth: 1280, maxHeight: 800, quality: 0.85 }}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover select-none pointer-events-none"
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Spotlight Dark Overlay */}
        <AnimatePresence>
          {activeSpotlightKey && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8 }}
              className="absolute inset-0 z-20 bg-black/85 pointer-events-none"
            />
          )}
        </AnimatePresence>
      </div>

      <div className="relative z-10 flex flex-col flex-1 min-h-0 w-full h-full overflow-hidden">
        {/* Top Header Grid (Hidden completely in cinemaMode; Minimal Floating Bar vs Full Header otherwise) */}
        {cinemaMode ? null : minimalUI ? (
          <div
            className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-30 flex items-center gap-1 bg-black/55 hover:bg-black/80 backdrop-blur-md border border-white/10 rounded-full p-1 transition-opacity opacity-70 hover:opacity-100 shadow-lg"
            onClick={(e) => e.stopPropagation()}
            id="minimal-control-bar"
          >
            <button
              type="button"
              onClick={() => {
                setIsSkip(false);
                setIsAutoplay(!isAutoplay);
              }}
              className={`px-2 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                isAutoplay
                  ? 'bg-amber-600/90 text-white'
                  : 'text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
              title={isAutoplay ? "オート再生を一時停止" : "オート再生を再開"}
            >
              {isAutoplay ? (
                <Pause className="w-3 h-3 fill-current" />
              ) : (
                <Play className="w-3 h-3 fill-current" />
              )}
              <span className="hidden sm:inline">{isAutoplay ? "AUTO" : "PAUSE"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMuted(!isMuted)}
              className="p-1.5 rounded-full text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              title={isMuted ? "ミュート解除" : "ミュート"}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement && document.exitFullscreen) {
                  document.exitFullscreen().catch(() => {});
                }
                onClose();
              }}
              className="p-1.5 rounded-full bg-rose-600/80 hover:bg-rose-600 text-white transition-colors cursor-pointer"
              title="終了"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <header 
            className="relative z-20 flex items-center justify-between p-3 sm:p-4 md:px-6 bg-gradient-to-b from-black/80 to-transparent"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col">
              <span className="text-[9px] sm:text-[10px] text-emerald-400 font-bold tracking-wider uppercase flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Adventure Mode Active
              </span>
              <h1 className="text-xs sm:text-sm md:text-base font-black tracking-tight text-white drop-shadow truncate max-w-[150px] min-[380px]:max-w-[200px] sm:max-w-xs md:max-w-none">
                {scenario.title || config.name}
              </h1>
            </div>

            {/* Dashboard Tools */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Fullscreen Tool */}
              <button
                onClick={() => {
                  if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  } else if (document.exitFullscreen) {
                    document.exitFullscreen();
                  }
                }}
                className="p-1.5 sm:p-2 bg-black/40 hover:bg-black/60 border border-white/10 rounded-lg text-zinc-300 transition-colors cursor-pointer flex"
                title="全画面表示"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
              </button>
              {/* Backlog viewer button */}
              <button
                onClick={() => setShowLog(!showLog)}
                className={`p-1.5 sm:p-2 rounded-lg border text-[11px] sm:text-xs gap-1 flex items-center transition-colors cursor-pointer ${
                  showLog ? 'bg-zinc-800 text-white border-zinc-600' : 'bg-black/40 text-zinc-300 border-white/10 hover:bg-black/60'
                }`}
                title="会話ログ"
              >
                <MessageSquare className="w-3.5 h-3.5 sm:w-4 h-4" />
                <span className="hidden min-[400px]:inline">ログ({backlog.length})</span>
              </button>

              {/* Mute button */}
              <button
                onClick={() => setIsMuted(!isMuted)}
                className="p-1.5 sm:p-2 bg-black/40 hover:bg-black/60 border border-white/10 rounded-lg text-zinc-300 transition-colors cursor-pointer"
                title={isMuted ? "ミュート解除" : "ミュート"}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 h-4 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 h-4" />}
              </button>

              {/* Close adventure game button */}
              <button
                onClick={() => {
                  if (document.fullscreenElement && document.exitFullscreen) {
                    document.exitFullscreen().catch(() => {});
                  }
                  onClose();
                }}
                className="p-1.5 sm:p-2 bg-rose-600/90 hover:bg-rose-700 text-white rounded-lg transition-all shadow-lg hover:rotate-90 duration-200 cursor-pointer"
                title="ゲームを終了"
              >
                <X className="w-3.5 h-3.5 sm:w-4 h-4" />
              </button>
            </div>
          </header>
        )}

        {/* Stage: Character Area */}
        <main
          ref={mainRef}
          className={`relative z-10 flex-1 w-full mx-auto select-none min-h-[110px] sm:min-h-[160px] ${
            cinemaMode ? 'max-w-none px-4 sm:px-8' : 'max-w-[1400px] px-2 sm:px-4'
          }`}
        >
          {/* Absolute Wrapper to hold all responsive characters */}
          <div className="absolute inset-x-0 bottom-0 top-0 overflow-visible pointer-events-none">
            <AnimatePresence>
              {isStarted && activeItemName && (() => {
                const itemConfig = config.items?.[activeItemName] || allConfigs?.["汎用"]?.items?.[activeItemName];
                if (itemConfig) {
                  return (
                    <motion.div
                      key={`item-${activeItemName}`}
                      initial={{ opacity: 0, scale: 0.8, x: "-50%", y: "-30%" }}
                      animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
                      exit={{ opacity: 0, scale: 0.9, y: "-60%" }}
                      transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                      className="absolute top-1/2 left-1/2 z-50 pointer-events-none flex flex-col items-center drop-shadow-[0_20px_40px_rgba(0,0,0,0.8)]"
                    >
                      <div className="bg-black/20 p-2 sm:p-4 rounded-3xl backdrop-blur-sm border border-white/10">
                        <OptimizedImage 
                          src={itemConfig.imageUrl} 
                          alt={itemConfig.name}
                          optimizeOptions={ITEM_OPTIMIZE_OPTIONS}
                          className="max-h-[38dvh] sm:max-h-[44dvh] max-w-[80vw] object-contain rounded-2xl border-2 border-white/20"
                        />
                      </div>
                    </motion.div>
                  );
                }
                return null;
              })()}

              {isStarted && activeCharacters.map((char, index) => 
                renderCharacter(char, index, activeCharacters.length)
              )}
            </AnimatePresence>
          </div>
          
          {/* Scene Title Overlay Component */}
          {currentSceneState.title && (
             <div className="absolute inset-0 bg-black/40 flex items-center justify-center pointer-events-none z-50">
               <motion.div
                 initial={{ opacity: 0, scale: 0.9, letterSpacing: '0.1em' }}
                 animate={{ opacity: 1, scale: 1, letterSpacing: '0.25em' }}
                 transition={{ duration: 1 }}
                 className="text-white text-3xl sm:text-5xl md:text-6xl font-black drop-shadow-[0_0_15px_rgba(0,0,0,0.8)]"
               >
                 {currentSceneState.title}
               </motion.div>
             </div>
          )}
        </main>

      {/* Bottom segment for dialog box (no extra offset on PC screens; +180px safe zone on smartphone/portrait cinemaMode) */}
      <footer
        className={`relative z-20 shrink-0 flex flex-col justify-end pointer-events-none transition-all duration-300 ${
          cinemaMode
            ? isPcScreen
              ? msgStyle.footerPadding
              : 'pt-2 pb-[188px] sm:pt-3 sm:pb-[196px] px-4 sm:px-8'
            : msgStyle.footerPadding
        }`}
      >
        <div
          className={`w-full mx-auto flex flex-col gap-2 sm:gap-2.5 pointer-events-auto transition-all duration-300 ${msgStyle.containerMaxWidth}`}
        >
          
          {/* Sub-Controller Rails (hidden in minimalUI mode) */}
          {!minimalUI && (
            <div 
              className="flex gap-2 min-[520px]:items-center min-[520px]:justify-between flex-col min-[520px]:flex-row px-1"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Progress counter */}
              <div className="text-[9px] sm:text-[10px] font-mono text-zinc-400 bg-black/60 px-3 py-1 rounded-full border border-white/5 self-start min-[520px]:self-auto">
                PROGRESS:{' '}
                <span className="text-yellow-400 font-bold">
                  {dialogueLinesLeftCount.completed}
                </span>{' '}
                /{' '}
                <span className="text-zinc-500">
                  {dialogueLinesLeftCount.total}
                </span>{' '}
                LINES
              </div>

              {/* Novel mode options */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {/* Message window size selector (小 / 中 / 大) */}
                <div
                  className="flex items-center bg-zinc-900 border border-zinc-800 rounded-full p-0.5 text-[9px] sm:text-[10px] font-bold"
                  role="group"
                  aria-label="メッセージサイズ"
                  title="メッセージウインドウの大きさ（ブラウザに保存されます）"
                >
                  <span className="text-zinc-500 pl-2 pr-1 hidden min-[380px]:inline select-none">文字</span>
                  {MESSAGE_SIZE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setMessageSize(option.value)}
                      aria-pressed={messageSize === option.value}
                      className={`px-2 sm:px-2.5 py-0.5 rounded-full transition-all cursor-pointer ${
                        messageSize === option.value
                          ? 'bg-emerald-600 text-white font-black shadow-sm'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => {
                    setIsSkip(false);
                    setIsAutoplay(!isAutoplay);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold transition-all border cursor-pointer ${
                    isAutoplay
                      ? 'bg-amber-600 text-white border-amber-500 font-black animate-pulse'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  <Play className="w-2.5 h-2.5 sm:w-3 h-3 fill-current" />
                  <span>オート: {isAutoplay ? "ON" : "OFF"}</span>
                </button>

                <button
                  onClick={() => {
                    setIsAutoplay(false);
                    setIsSkip(!isSkip);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[9px] sm:text-[10px] font-bold transition-all border cursor-pointer ${
                    isSkip
                      ? 'bg-rose-600 text-white border-rose-500 font-black'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                  title="セリフ演出をスキップして高速で進めます"
                >
                  <FastForward className="w-2.5 h-2.5 sm:w-3 h-3" />
                  <span>スキップ: {isSkip ? "ON" : "OFF"}</span>
                </button>

                <button
                  onClick={handleReset}
                  className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white px-2.5 sm:px-3 py-1 rounded-full text-[9px] sm:text-[10px] transition-colors cursor-pointer animate-fade"
                >
                  <RotateCcw className="w-2.5 h-2.5 sm:w-3 h-3" />
                  <span>最初から</span>
                </button>
              </div>
            </div>
          )}

          {/* Interactive Dialogue container */}
          <div
            className={`group relative rounded-xl sm:rounded-2xl shadow-2xl transition-all duration-300 cursor-pointer select-none backdrop-blur border bg-black/75 hover:bg-black/85 flex flex-col ${msgStyle.boxClass} ${
              resolvedSpeakerConfig ? 'border-zinc-700 ring-2 ring-white/5 shadow-white/5' : 'border-zinc-800'
            }`}
            id="dialogue-click-box"
          >
          {/* Speaker title badge block */}
          <AnimatePresence mode="wait">
            {activeSpeakerKey ? (
              <motion.div
                key={activeSpeakerKey}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                style={{ 
                  backgroundColor: resolvedSpeakerConfig?.color || '#3f3f46',
                  color: getTextColorForBackground(resolvedSpeakerConfig?.color || '#3f3f46')
                }}
                className={`absolute rounded-md sm:rounded-lg font-black tracking-wider shadow-md border border-white/20 whitespace-nowrap transition-all duration-300 ${msgStyle.badgeClass}`}
              >
                {activeSpeakerKey}
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Main Text Content */}
          <div 
            ref={messageScrollRef}
            style={{ overflowWrap: 'anywhere' }}
            onScroll={handleMessageScroll}
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
              didDragScrollRef.current = false;
            }}
            onTouchMove={(e) => {
              if (touchStartYRef.current !== null) {
                const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
                if (Math.abs(currentY - touchStartYRef.current) > 8) {
                  didDragScrollRef.current = true;
                }
              }
            }}
            onClick={(e) => {
              const el = messageScrollRef.current;
              if (el) {
                const rect = el.getBoundingClientRect();
                if (e.clientX > rect.left + el.clientWidth) {
                  e.stopPropagation();
                  return;
                }
              }
              if (didDragScrollRef.current) {
                didDragScrollRef.current = false;
                e.stopPropagation();
              }
            }}
            className={`flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y pr-5 sm:pr-10 pb-4 sm:pb-5 whitespace-pre-wrap [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full ${msgStyle.textClass}`}
          >
            {currentStep ? (
              currentStep.type === 'click-wait' ? (
                <span className={`text-yellow-400 font-mono italic animate-pulse ${msgStyle.waitTextClass}`}>
                  ーーー クリックでストーリーを進行 ーーー
                </span>
              ) : (
                <span>
                  {typedText}
                  {isTyping && (
                    <span className={`inline-block ml-1 bg-yellow-400 animate-pulse align-middle ${msgStyle.cursorClass}`} />
                  )}
                </span>
              )
            ) : (
              <div className="text-center py-4 sm:py-6">
                <h3 className="text-xs sm:text-sm font-bold text-zinc-400">シナリオの終わりに到達しました</h3>
                <p className="text-[10px] sm:text-[11px] text-zinc-500 mt-1">「最初から」ボタンで再度体験するか、右上の×ボタンで記事編集に戻れます。</p>
              </div>
            )}
          </div>

          {/* Glowing Advanced Trigger Icon */}
          {currentStep && (
            <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 text-zinc-400 group-hover:text-yellow-400 hover:scale-110 transition-all flex items-center gap-1 pointer-events-none">
              <span className="text-[8px] sm:text-[10px] uppercase tracking-widest font-mono hidden sm:inline group-hover:opacity-100 opacity-60">
                {isTyping ? "SKIP" : "NEXT"}
              </span>
              <ChevronRight className={`w-3.5 h-3.5 sm:w-4 h-4 ${isTyping ? 'animate-bounce' : 'animate-pulse'}`} />
            </div>
          )}
        </div>
      </div>
    </footer>
      </div>

      {/* Backlog Side Panel Modal component */}
      <AnimatePresence>
        {showLog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/80 flex justify-end cursor-default"
            id="backlog-overlay"
            onClick={(e) => {
              e.stopPropagation();
              setShowLog(false);
            }}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="w-full max-w-md bg-zinc-900 border-l border-zinc-800 h-full flex flex-col shadow-2xl"
              onClick={(e) => e.stopPropagation()} // stop click bubbling
            >
              <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                <h3 className="text-xs font-black tracking-wider uppercase text-zinc-300 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-yellow-500" />
                  会話履歴 (バックログ)
                </h3>
                <button
                  onClick={() => setShowLog(false)}
                  className="p-1 px-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded text-xs transition-colors cursor-pointer"
                >
                  閉じる
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4" id="log-list">
                {backlog.length === 0 ? (
                  <div className="text-center py-20 text-zinc-500 text-xs">
                    まだログはありません。
                  </div>
                ) : (
                  backlog.map((log) => (
                    <div key={log.stepKey} className="text-xs space-y-1 pb-3 border-b border-zinc-800/30">
                      {log.speakerName ? (
                        <div
                          style={{ color: log.color || '#9ca3af' }}
                          className="font-black text-[11px] uppercase tracking-wider"
                        >
                          {log.speakerName}
                        </div>
                      ) : (
                        <div className="text-zinc-500 font-bold text-[10px] tracking-widest">
                          [天の声 / ナレーション]
                        </div>
                      )}
                      <p className={`text-zinc-200 leading-relaxed font-medium ${msgStyle.logTextClass}`}>{log.text}</p>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Cinema Mode End Card Overlay */}
      <AnimatePresence>
        {cinemaMode && isEnded && cinemaPhase === 'end' && (
          <motion.div
            key="cinema-end-card"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeInOut' }}
            className="absolute inset-0 z-[110] flex items-center justify-center bg-black px-[8vw] text-center select-none cursor-default"
            id="cinema-end-card-overlay"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.h2
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="text-[clamp(2.5rem,9vmin,6rem)] font-black text-white tracking-[0.2em] leading-none"
            >
              End
            </motion.h2>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ending Overlay (Normal mode only) */}
      <AnimatePresence>
        {isEnded && !cinemaMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-zinc-950/95 backdrop-blur-md px-6 text-center select-none"
            id="ending-screen-overlay"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 100 }}
              className="w-full max-w-sm space-y-6 bg-zinc-900/40 p-8 rounded-3xl border border-white/5 shadow-2xl"
              id="ending-screen-card"
            >
              <div className="space-y-2">
                <span className="text-[10px] text-emerald-400 tracking-widest font-black uppercase block animate-pulse">
                  Story Completed
                </span>
                <h2 className="text-3xl sm:text-4xl font-black text-white tracking-widest uppercase">
                  SCENE END
                </h2>
                <div className="w-16 h-1 bg-emerald-500 mx-auto rounded-full mt-1.5" />
              </div>
              
              <p className="text-zinc-400 text-xs leading-relaxed">
                お疲れ様でした！このシナリオの最後まで到達しました。
              </p>

              <div className="pt-4 flex flex-col gap-3 items-center">
                {scenario.nextScenarioUrl && (
                  <button
                    disabled={!canClose}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canClose) {
                        if (onContinue) {
                          onContinue(scenario.nextScenarioUrl!);
                        } else {
                          try {
                            const url = new URL(window.location.href);
                            url.searchParams.set('url', scenario.nextScenarioUrl!);
                            window.location.href = url.toString();
                          } catch (e) {
                            window.open(scenario.nextScenarioUrl, '_blank');
                          }
                        }
                      }
                    }}
                    className={`w-full py-3 rounded-xl font-bold text-xs transition-all tracking-wider uppercase cursor-pointer ${
                      canClose
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-900/20 hover:-translate-y-0.5 active:translate-y-0'
                        : 'bg-zinc-850 text-zinc-500 cursor-not-allowed opacity-80'
                    }`}
                    id="btn-ending-continue"
                  >
                    {canClose ? "続きを読む" : "まもなく終了..."}
                  </button>
                )}

                <button
                  disabled={!canClose}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canClose) onClose();
                  }}
                  className={`w-full py-3 rounded-xl font-bold text-xs transition-all tracking-wider uppercase cursor-pointer ${
                    canClose
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-900/20 hover:-translate-y-0.5 active:translate-y-0'
                      : 'bg-zinc-850 text-zinc-500 cursor-not-allowed opacity-80'
                  }`}
                  id="btn-ending-close"
                >
                  {canClose ? "終了" : "まもなく終了..."}
                </button>
                
                <button
                  disabled={!canClose}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canClose) {
                      handleReset();
                      setIsEnded(false);
                    }
                  }}
                  className={`w-full py-2.5 bg-transparent border border-zinc-800 hover:bg-zinc-850 rounded-xl font-bold text-[11px] transition-all tracking-wider ${
                    canClose
                      ? 'text-zinc-300 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer'
                      : 'text-zinc-650 cursor-not-allowed'
                  }`}
                  id="btn-ending-reset"
                >
                  最初からやり直す
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
