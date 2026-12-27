/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useState, useEffect } from 'react';
import { BlogItem, ScenarioConfig, ParsedScenario } from './types';
import { DEFAULT_BLOGS, DEFAULT_SCENARIOS } from './data/scenarios';
import BlogEditor from './components/BlogEditor';
import ScenarioManager from './components/ScenarioManager';
import AdventureGameView from './components/AdventureGameView';
import EndingModeView from './components/EndingModeView';
import MvModeView from './components/MvModeView';
import TeaserFlashView from './components/TeaserFlashView';
import ShareLinkGenerator, { CopyKey } from './components/ShareLinkGenerator';
import { parseBlogContent, extractEntryLinks } from './utils/parser';
import {
  DEFAULT_NOTE_USERNAME,
  extractNoteId,
  GeneratedPlaybackLinks,
  getShareAppBaseUrl,
  normalizeArticleUrl,
  parseNormalizedSearchParams,
  resolveStartupTargetUrl,
} from './utils/urlCodec';
import {
  ExternalPackEntry,
  fetchExternalPack,
  normalizeExternalPackUrl,
} from './utils/assetPack';
import { useLocalStorage } from './hooks/useLocalStorage';
import { BookOpen, Sliders, Play, Compass, Info, Share2, Copy, Check, Link, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

// Google Apps Script (GAS) プロキシURL（設定されている場合は外部プロキシを使わず最優先で使用）
const GAS_PROXY_URL = "https://script.google.com/macros/s/AKfycby4FEgEs6VQemtxYEwHqU8F8ENJJEX3j70OgkvBJBulP_Dk3OcQzDhMScm0mqCL-NA-/exec";

const extractTextFromHtml = (htmlContent: string) => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlContent, 'text/html');

  // アメブロ(Ameba Blog)やその他SPA形式のブログがスマホ表示になった際のJSON-LD/INITIAL_STATE抽出
  let jsonStringBody = "";
  
  // 1. ameblo init-state script tag
  const amebloInitState = doc.querySelector('#init-state[type="application/json"]');
  if (amebloInitState && amebloInitState.textContent) {
    try {
      const parsed = JSON.parse(amebloInitState.textContent);
      // ameblo state path: entryState.entry.entryText
      const bodyText = parsed?.entryState?.entry?.entryText || parsed?.entryText;
      if (bodyText) {
        jsonStringBody = bodyText;
      }
    } catch (e) {
      console.warn("Failed to parse ameblo #init-state JSON:", e);
    }
  }

  // 2. alternative: ameblo window.__INITIAL_STATE__ search from raw scripts
  if (!jsonStringBody) {
    const scripts = Array.from(doc.querySelectorAll('script'));
    for (const script of scripts) {
      const text = script.textContent || "";
      if (text.includes('__INITIAL_STATE__')) {
        // Extract JSON string from assignment
        const match = text.match(/__INITIAL_STATE__\s*=\s*(\{.*?\});?\s*$/m) || 
                      text.match(/__INITIAL_STATE__\s*=\s*(\{.*?\});/s) ||
                      text.match(/__INITIAL_STATE__\s*=\s*(.*)/);
        if (match) {
          try {
            let cleanJsonStr = match[1].trim();
            if (cleanJsonStr.endsWith(';')) cleanJsonStr = cleanJsonStr.slice(0, -1);
            const parsed = JSON.parse(cleanJsonStr);
            const bodyText = parsed?.entryState?.entry?.entryText || parsed?.entry?.entryText;
            if (bodyText) {
              jsonStringBody = bodyText;
              break;
            }
          } catch (e) {
            console.warn("Failed to parse window.__INITIAL_STATE__:", e);
          }
        }
      }
    }
  }

  // 3. Fallback: If JSON-based body was successfully extracted, use it instead of parsing empty body!
  let htmlToParse = htmlContent;
  if (jsonStringBody) {
    console.log("Successfully extracted text content from Ameblo state JSON!");
    htmlToParse = `<body>${jsonStringBody}</body>`;
  }

  // Re-create the parser using the resolved HTML (either JSON extracted body, or original html)
  const finalDoc = parser.parseFromString(htmlToParse, 'text/html');
  
  // Clean heavy non-blog content elements first (such as headers, footers, navigation, sidebars)
  Array.from(finalDoc.querySelectorAll('script, style, noscript, iframe, link, meta, header, footer, nav, aside, .sidebar, .blog-sidebar, .comment-box, .profile-provider')).forEach(el => el.remove());
  
  // Extract a hrefs into text content so parser can detect URLs
  Array.from(finalDoc.querySelectorAll('a')).forEach(a => {
    // We only care about absolute or relative links. In a real DOMParser output from HTML string, 
    // a.href might be resolved to localhost or similar if not specified.
    // The actual href attribute from HTML is a.getAttribute('href').
    const href = a.getAttribute('href');
    if (href && (href.startsWith('http') || href.startsWith('/'))) {
      a.textContent = `${a.textContent} ${href}`;
    }
  });

  // Fallback to body to parse ALL content together rather than discarding everything except the first matched container.
  // This is extremely important on main/list pages containing multiple posts!
  const rootElement = finalDoc.body;
  
  let cleanText = "";
  if (rootElement) {
    let html = rootElement.innerHTML;
    // Replace text-breaking tags with actual newlines to preserve visual structure
    html = html.replace(/<br[^>]*>/gi, '\n');
    html = html.replace(/<\/?(div|p|h[1-6]|li|tr|article|section|blockquote)[^>]*>/gi, '\n');
    
    const parser2 = new DOMParser();
    const doc2 = parser2.parseFromString(html, 'text/html');
    cleanText = doc2.body.textContent || '';
  } else {
    cleanText = htmlToParse.replace(/<[^>]*>/g, '\n');
  }
  return cleanText.replace(/&nbsp;/g, ' ').replace(/\u00A0/g, ' ');
};

export default function App() {
  const [blogs, setBlogs] = useLocalStorage<BlogItem[]>('visunov-blogs-v1', DEFAULT_BLOGS);
  const [storedScenarios, setScenarios] = useLocalStorage<Record<string, ScenarioConfig>>('adventure-scenarios-config', DEFAULT_SCENARIOS);
  const [externalPackUrls, setExternalPackUrls] = useLocalStorage<string[]>('adventure-external-pack-urls', []);
  const [externalPacksData, setExternalPacksData] = useState<Record<string, Record<string, ScenarioConfig>>>({});
  const [externalPackStatuses, setExternalPackStatuses] = useState<Record<string, ExternalPackEntry>>({});

  const loadExternalPack = React.useCallback(
    async (
      rawUrl: string,
      persist: boolean = false
    ): Promise<{ ok: boolean; error?: string; scenarioIds?: string[] }> => {
      const normalized = normalizeExternalPackUrl(rawUrl);
      if (!normalized) {
        return { ok: false, error: '有効な http:// または https:// URL を入力してください。' };
      }

      setExternalPackStatuses((prev) => ({
        ...prev,
        [normalized]: {
          url: normalized,
          scenarioIds: prev[normalized]?.scenarioIds || [],
          loadedAt: prev[normalized]?.loadedAt || '',
          status: 'loading',
        },
      }));

      try {
        const { resolvedUrl, scenarios: loadedScenarios } = await fetchExternalPack(normalized);
        const scenarioIds = Object.keys(loadedScenarios);

        setExternalPacksData((prev) => {
          const next = { ...prev };
          if (resolvedUrl !== normalized) {
            delete next[normalized];
          }
          next[resolvedUrl] = loadedScenarios;
          return next;
        });

        setExternalPackStatuses((prev) => {
          const next = { ...prev };
          if (resolvedUrl !== normalized) {
            delete next[normalized];
          }
          next[resolvedUrl] = {
            url: resolvedUrl,
            scenarioIds,
            loadedAt: new Date().toLocaleTimeString('ja-JP', { hour12: false }),
            status: 'loaded',
          };
          return next;
        });

        if (persist) {
          setExternalPackUrls((prev) => {
            const cleaned = prev.filter((u) => u !== normalized && u !== resolvedUrl);
            return [...cleaned, resolvedUrl];
          });
        }

        return { ok: true, scenarioIds };
      } catch (err: any) {
        const message = err?.message || '外部パックの読み込みに失敗しました。';
        setExternalPackStatuses((prev) => ({
          ...prev,
          [normalized]: {
            url: normalized,
            scenarioIds: prev[normalized]?.scenarioIds || [],
            loadedAt: new Date().toLocaleTimeString('ja-JP', { hour12: false }),
            status: 'error',
            error: message,
          },
        }));
        return { ok: false, error: message };
      }
    },
    [setExternalPackUrls]
  );

  const handleRemoveExternalPack = React.useCallback(
    (targetUrl: string) => {
      setExternalPackUrls((prev) => prev.filter((u) => u !== targetUrl));
      setExternalPacksData((prev) => {
        const next = { ...prev };
        delete next[targetUrl];
        return next;
      });
      setExternalPackStatuses((prev) => {
        const next = { ...prev };
        delete next[targetUrl];
        return next;
      });
    },
    [setExternalPackUrls]
  );

  // Auto-load saved external pack URLs on initial mount
  useEffect(() => {
    if (externalPackUrls.length > 0) {
      externalPackUrls.forEach((url) => {
        loadExternalPack(url, false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const externalScenarioIds = React.useMemo(() => {
    const ids = new Set<string>();
    Object.values(externalPacksData).forEach((packMap) => {
      Object.keys(packMap).forEach((id) => ids.add(id));
    });
    return Array.from(ids);
  }, [externalPacksData]);

  const scenarios = React.useMemo(() => {
    const merged: Record<string, ScenarioConfig> = { ...DEFAULT_SCENARIOS };
    for (const [id, savedConfig] of Object.entries(storedScenarios) as [string, ScenarioConfig][]) {
      if (id === '異世界オーガニックカレー' || id === '妄想会見') continue;
      if (merged[id]) {
        merged[id] = {
          ...merged[id],
          characters: {
            ...savedConfig.characters,
            ...merged[id].characters,
          },
          scenes: {
            ...(savedConfig.scenes || {}),
            ...(merged[id].scenes || {}),
          },
          items: {
            ...(savedConfig.items || {}),
            ...(merged[id].items || {}),
          },
        };
      } else {
        merged[id] = savedConfig;
      }
    }

    // Overlay loaded external URL asset packs
    for (const packMap of Object.values(externalPacksData)) {
      for (const [id, extConfig] of Object.entries(packMap)) {
        if (merged[id]) {
          merged[id] = {
            ...merged[id],
            ...extConfig,
            characters: {
              ...merged[id].characters,
              ...extConfig.characters,
            },
            scenes: {
              ...(merged[id].scenes || {}),
              ...(extConfig.scenes || {}),
            },
            items: {
              ...(merged[id].items || {}),
              ...(extConfig.items || {}),
            },
          };
        } else {
          merged[id] = extConfig;
        }
      }
    }

    return merged;
  }, [storedScenarios, externalPacksData]);
  const [selectedBlogId, setSelectedBlogId] = useState<string>(DEFAULT_BLOGS[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'editor' | 'scenarios' | 'integration'>('editor');
  const [copiedText, setCopiedText] = useState(false);
  const [integrationBlogUrl, setIntegrationBlogUrl] = useState('');
  const [noteUsername, setNoteUsername] = useLocalStorage<string>('visunov-note-username', DEFAULT_NOTE_USERNAME);
  const [lastFetchedUrl, setLastFetchedUrl] = useState('');
  const [integrationCinemaMode, setIntegrationCinemaMode] = useState(false);
  
  // Game state: when populated, shows the adventure game popup overlay over the whole screen
  const [activePlayScenario, setActivePlayScenario] = useState<ParsedScenario | null>(null);
  const [lastPlayedScenario, setLastPlayedScenario] = useState<ParsedScenario | null>(null);
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  const [urlFetchError, setUrlFetchError] = useState<string | null>(null);
  const [fetchLogs, setFetchLogs] = useState<string[]>([]);
  const [showDebugLogs, setShowDebugLogs] = useState<boolean>(false);
  const [showReferrerEndScreen, setShowReferrerEndScreen] = useState<boolean>(false);
  const [endingPreviewOverride, setEndingPreviewOverride] = useState<{
    active: boolean;
    mode: 'ending' | 'all';
    durationSec: number;
    bpm: number | null;
  } | null>(null);
  const [allModePhase, setAllModePhase] = useState<'avant' | 'story' | 'ending'>('story');

  // Playback command query options (?mode=cinema&avant=5 / ?mode=ending&duration=45&tmp=128 / ?mode=all&duration=45&avant=8 / ?mode=auto / ?kiosk=1)
  const [playerOptions, setPlayerOptions] = useState<{
    cinemaMode: boolean;
    endingMode: boolean;
    allMode: boolean;
    endingDurationSec: number;
    endingBpm: number | null;
    avantDurationSec: number | null;
    minimalUI: boolean;
    skipIntro: boolean;
    initialAutoplay: boolean;
    initialMuted: boolean;
    loop: boolean;
  }>(() => {
    const defaultOpts = {
      cinemaMode: false,
      endingMode: false,
      allMode: false,
      endingDurationSec: 45,
      endingBpm: null as number | null,
      avantDurationSec: null as number | null,
      minimalUI: false,
      skipIntro: false,
      initialAutoplay: false,
      initialMuted: false,
      loop: false,
    };
    if (typeof window === 'undefined') return defaultOpts;
    const sp = parseNormalizedSearchParams(window.location.search);
    const isTruthy = (v: string | null) => {
      if (!v) return false;
      const n = v.trim().toLowerCase();
      return n === '1' || n === 'true' || n === 'yes' || n === 'on';
    };
    const isFalsy = (v: string | null) => {
      if (!v) return false;
      const n = v.trim().toLowerCase();
      return n === '0' || n === 'false' || n === 'no' || n === 'off';
    };

    const modeParam = (sp.get('mode') || '').trim().toLowerCase();
    const allMode = modeParam === 'all';
    const endingMode = modeParam === 'ending';
    const rawDuration = sp.get('duration')?.trim() ?? '';
    const parsedDuration = rawDuration !== '' ? Number(rawDuration) : NaN;
    const endingDurationSec = Number.isFinite(parsedDuration)
      ? Math.max(5, Math.min(600, parsedDuration))
      : 45;

    const rawTmp = sp.get('tmp')?.trim() ?? '';
    const parsedTmp = rawTmp !== '' ? Number(rawTmp) : NaN;
    const endingBpm =
      Number.isFinite(parsedTmp) && parsedTmp > 0
        ? Math.max(40, Math.min(300, parsedTmp))
        : null;

    const rawAvant = sp.get('avant')?.trim() ?? '';
    const parsedAvant = rawAvant !== '' ? Number(rawAvant) : NaN;
    const avantDurationSec =
      Number.isFinite(parsedAvant) && parsedAvant > 0
        ? Math.max(5, Math.min(15, Math.round(parsedAvant)))
        : null;
    // アバン指定時は本編を必ずシネマモード（自動再生・UI最小）で繋ぐ
    const cinemaMode =
      modeParam === 'cinema' || allMode || (!endingMode && avantDurationSec !== null);

    const isPresetAutoMinimal =
      cinemaMode ||
      endingMode ||
      allMode ||
      modeParam === 'auto' ||
      modeParam === 'minimal' ||
      modeParam === 'kiosk' ||
      isTruthy(sp.get('kiosk'));

    const minimalParam = sp.get('minimal') ?? sp.get('compact');
    const uiParam = (sp.get('ui') || '').trim().toLowerCase();
    const noIntroParam = sp.get('no_intro') ?? sp.get('skip_intro') ?? sp.get('autostart');
    const autoplayParam = sp.get('autoplay');

    const minimalUI = isFalsy(minimalParam)
      ? false
      : isPresetAutoMinimal || isTruthy(minimalParam) || uiParam === 'minimal';
    const skipIntro = isFalsy(noIntroParam)
      ? false
      : isPresetAutoMinimal || isTruthy(noIntroParam);
    const initialAutoplay = isFalsy(autoplayParam)
      ? false
      : isPresetAutoMinimal || isTruthy(autoplayParam);
    const initialMuted = isTruthy(sp.get('mute') ?? sp.get('muted'));
    const loop = isTruthy(sp.get('loop'));

    return {
      cinemaMode,
      endingMode,
      allMode,
      endingDurationSec,
      endingBpm,
      avantDurationSec,
      minimalUI,
      skipIntro,
      initialAutoplay,
      initialMuted,
      loop,
    };
  });

  // Embeddable link generator mode (?embed=link-generator[&compact=1]) for ADV_Edit iframe integration
  const [embedLinkGeneratorMode] = useState<{ active: boolean; compact: boolean }>(() => {
    if (typeof window === 'undefined') return { active: false, compact: false };
    const sp = parseNormalizedSearchParams(window.location.search);
    const embed = (sp.get('embed') || '').trim().toLowerCase();
    const active = embed === 'link-generator';
    const compact =
      sp.get('compact') === '1' ||
      sp.get('compact') === 'true' ||
      sp.get('variant') === 'compact';
    return { active, compact };
  });
  const isEmbedLinkGenerator = embedLinkGeneratorMode.active;
  const isEmbedCompact = embedLinkGeneratorMode.compact;
  const embedContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Referrer / external parameter access detection:
  // When accessed via an external blog referrer or query params (?url=, ?auto=1, etc.),
  // we conceal the main editor/builder UI and run in direct player mode.
  // AI Studio preview iframe and direct development access display the main UI.
  const [isReferrerMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const searchParams = parseNormalizedSearchParams(window.location.search);
    if ((searchParams.get('embed') || '').trim().toLowerCase() === 'link-generator') {
      return false;
    }
    const hasPlayerParams = searchParams.has('n') ||
                            searchParams.has('u') ||
                            searchParams.has('url') || 
                            searchParams.has('blog_url') || 
                            searchParams.has('auto') || 
                            searchParams.has('content') || 
                            searchParams.has('blog_content');
    
    if (hasPlayerParams) return true;

    const referrer = document.referrer;
    if (referrer) {
      try {
        const refUrl = new URL(referrer);
        const host = refUrl.hostname.toLowerCase();
        const currentHost = window.location.hostname.toLowerCase();

        const isInternalOrDev = 
          host === currentHost ||
          host.includes('localhost') ||
          host.includes('127.0.0.1') ||
          host.includes('run.app') ||
          host.includes('google.com') ||
          host.includes('ai.studio');

        if (!isInternalOrDev) {
          return true;
        }
      } catch (e) {
        // Invalid URL format in referrer
      }
    }

    return false;
  });

  const startPlayingScenario = (
    parsed: ParsedScenario,
    initialPhaseOverride?: 'avant' | 'story'
  ) => {
    if (typeof window !== 'undefined') {
      window.__STORY_FINISHED__ = false;
    }
    const nextPhase =
      initialPhaseOverride ??
      (!playerOptions.endingMode && playerOptions.avantDurationSec !== null ? 'avant' : 'story');
    setAllModePhase(nextPhase);
    setActivePlayScenario(parsed);
    setLastPlayedScenario(parsed);
    setShowReferrerEndScreen(false);
  };

  const handleClosePlayer = () => {
    setActivePlayScenario(null);
    setEndingPreviewOverride(null);
    setAllModePhase('story');
    if (isReferrerMode) {
      try {
        window.close();
      } catch (e) {
        console.warn("window.close() prevented by browser security:", e);
      }
      setShowReferrerEndScreen(true);
    }
  };

  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString('ja-JP', { hour12: false });
    setFetchLogs((prev) => [...prev, `[${timestamp}] ${msg}`]);
    console.log(`[Diagnostic] ${msg}`);
  };

  const [detectedLinks, setDetectedLinks] = useState<{ url: string; title: string }[]>([]);

  const fetchScenarioFromUrl = async (blogUrlParam: string, isSecondaryAttempt: boolean = false) => {
    const normalizedNote = normalizeArticleUrl(blogUrlParam, noteUsername);
    let finalCleanUrl = normalizedNote.url || blogUrlParam.trim();
    setLastFetchedUrl(finalCleanUrl);
    
    // Clean tracking & styling parameters that trigger mobile redirection in ameblo
    try {
      const urlObj = new URL(finalCleanUrl);
      if (urlObj.hostname.includes('ameblo.jp')) {
        const keysToRemove = ['frm_id', 'device_id', 'amba', 'gamp', 'amp', 'page', 'device'];
        keysToRemove.forEach(k => urlObj.searchParams.delete(k));
        finalCleanUrl = urlObj.toString();
      }
    } catch(e: any) {
      console.warn("Could not clean tracking params:", e);
    }

    if (!isSecondaryAttempt) {
      setFetchLogs([]); // Reset diagnostic logs
      setDetectedLinks([]); // Clear previous suggestions
    }
    setIsLoadingUrl(true);
    setUrlFetchError(null);
    setShowDebugLogs(true); // Automatically expand log drawer so the user can see real-time progress!

    addLog(`=== 外部ブログのシナリオ取得プロセスを開始します ${isSecondaryAttempt ? '(自動追従フェッチ)' : ''} ===`);
    addLog(`入力URL: ${blogUrlParam}`);

    if (normalizedNote.wasConvertedFromNoteDraft) {
      addLog(`検出: note下書きURLを公開アドレスへ自動変換しました -> ${finalCleanUrl}`);
    }

    if (blogUrlParam.includes('s.ameblo.jp')) {
      addLog(`検出: アメブロモバイル専用ドメイン (s.ameblo.jp)。`);
      addLog(`PC向けデスクトップレイアウトを強制するために ameblo.jp に書き換えます。`);
      finalCleanUrl = finalCleanUrl.replace('s.ameblo.jp', 'ameblo.jp');
      addLog(`書き換え後: ${finalCleanUrl}`);
    }

    addLog(`不要なトラッキングクエリのクリーンアップ完了.`);
    
    // Always append a cache-buster timestamp query parameters to bypass CORS / allorigins proxy caches
    const cleanFetchUrl = finalCleanUrl.includes('?')
      ? `${finalCleanUrl}&_=${Date.now()}`
      : `${finalCleanUrl}?_=${Date.now()}`;

    addLog(`キャッシュバスター（クエリ末尾のタイムスタンプ）を追加: ${cleanFetchUrl}`);

    const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 8000) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url, { ...options, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    const extractTextFromReaderOutput = (rawText: string): string => {
      let text = rawText.trim();

      // Strip Jina Reader header ("Title: ...\nURL Source: ...\nMarkdown Content:\n")
      const markdownMarker = 'Markdown Content:';
      const markerIdx = text.indexOf(markdownMarker);
      if (markerIdx !== -1 && markerIdx < 500) {
        text = text.slice(markerIdx + markdownMarker.length).trim();
      }

      // Strip YAML frontmatter (used by defuddle.md: ---\n...\n---)
      if (text.startsWith('---')) {
        const fmMatch = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
        if (fmMatch) {
          text = text.slice(fmMatch[0].length).trim();
        }
      }

      // If response is note.com API JSON payload ({"data": {"body": "<p>..."}})
      if (text.startsWith('{') && text.includes('"body"')) {
        try {
          const parsed = JSON.parse(text);
          const bodyHtml = parsed?.data?.body || parsed?.body;
          if (typeof bodyHtml === 'string' && bodyHtml.length > 0) {
            return extractTextFromHtml(`<body>${bodyHtml}</body>`);
          }
        } catch {
          // Fall through to plain text handling
        }
      }

      return text.replace(/&nbsp;/g, ' ').replace(/\u00A0/g, ' ');
    };

    const tryParsingContent = (content: string, sourceName: string, isPlainText: boolean = false): boolean => {
      if (!content || content.trim().length === 0) {
        addLog(`[${sourceName}] 警告: 取得したデータが空でした。`);
        return false;
      }
      
      const displaySlice = content.substring(0, 150).replace(/\s+/g, ' ');
      addLog(`[${sourceName}] 取得成功。サイズ: ${content.length}文字。先頭部分: "${displaySlice}..."`);
      
      // Detect router blocks, typical carrier filtering or local block pages served as status 200
      if (!isPlainText && (content.includes('アクセス制限') || content.includes('アクセスが制限') || content.includes('Blocked') || content.includes('Forbidden') || content.includes('403 Forbidden') || content.includes('接続制限'))) {
        addLog(`[${sourceName}] 【警告】取得したHTMLにアクセス制限やエラー文言が含まれています。CORS規制やセキュリティ遮断の可能性があります。`);
      }

      const isJsonPayload = content.trim().startsWith('{') && content.includes('"body"');
      addLog(`[${sourceName}] ${isPlainText || isJsonPayload ? 'テキスト整形処理' : 'DOM本文抽出処理(extractTextFromHtml)'}を実行中...`);
      const cleanText = isPlainText || isJsonPayload ? extractTextFromReaderOutput(content) : extractTextFromHtml(content);
      
      const textSlice = cleanText.substring(0, 150).replace(/\s+/g, ' ');
      addLog(`[${sourceName}] 本文抽出完了。抽出サイズ: ${cleanText.length}文字。抽出先頭: "${textSlice}..."`);
      
      addLog(`[${sourceName}] 本文からシナリオタグ（【タイトル】、シーン切り替えなど）を検索・パース中...`);
      const parsed = parseBlogContent(cleanText);
      
      if (parsed && parsed.length > 0) {
        addLog(`[${sourceName}] 大成功!!! ${parsed.length}つのシナリオを検出し、パースに成功しました。ゲームを起動します！`);
        startPlayingScenario(parsed[0]);
        setIsLoadingUrl(false);
        return true;
      } else {
        addLog(`[${sourceName}] パース警告: 抽出した本文テキスト内に【タイトル】などのシナリオ構文が見つかりませんでした。`);
        
        // Scan for potential post Links to help users navigate on top/list pages!
        if (!isPlainText) {
          const links = extractEntryLinks(content, blogUrlParam);
          if (links && links.length > 0) {
            setDetectedLinks(links);
            addLog(`[${sourceName}] 【情報】ブログのトップページ、一覧ページ、またはリファラーが削られたトップが指定された可能性があります。個別記事URLを ${links.length} 件検出しました。`);
            
            if (!isSecondaryAttempt) {
              const newestLink = links[0];
              addLog(`[自動フォールバック検出] リファラー等によりトップドメイン経由でアクセスされました。最新の個別記事「${newestLink.title}」をノークリックで自動的に二次フェッチします...`);
              
              // Set integration URL to the target URL so UI stays synchronized nicely
              setIntegrationBlogUrl(newestLink.url);
              
              // Push candidate URL parameter to browser history for native refreshing to work seamlessly
              try {
                const newUrl = new URL(window.location.href);
                newUrl.searchParams.set('url', newestLink.url);
                window.history.pushState({}, '', newUrl.toString());
              } catch(e) {}

              // Direct non-blocking secondary trigger of fetchScenarioFromUrl inside a safe task trigger
              setTimeout(() => {
                fetchScenarioFromUrl(newestLink.url, true);
              }, 600);
              return true;
            }
          }
        }
        return false;
      }
    };

    const noteKey = extractNoteId(finalCleanUrl);
    const isNoteApiOrShortUrl = Boolean(
      noteKey && /^https?:\/\/(?:www\.)?note\.com\/(?:n\/|notes\/|api\/v3\/notes\/)/i.test(finalCleanUrl)
    );

    const tryNoteApiViaJina = async (label: string): Promise<boolean> => {
      if (!noteKey) return false;
      try {
        const noteApiUrl = `https://r.jina.ai/https://note.com/api/v3/notes/${noteKey}`;
        addLog(`[${label}] note.com 専用API (r.jina.ai経由) で記事本文を取得します...`);
        addLog(`プロキシーURL: ${noteApiUrl}`);

        const proxyRes = await fetchWithTimeout(noteApiUrl, { cache: 'no-store' }, 8000);
        addLog(`note.com API 応答: HTTP ${proxyRes.status}`);

        if (proxyRes.ok) {
          const textContent = await proxyRes.text();
          if (tryParsingContent(textContent, `${label}:noteAPI(jina)`, true)) return true;
        } else {
          addLog(`note.com API がエラーを返しました。HTTP ${proxyRes.status}`);
        }
      } catch (e: any) {
        addLog(`[${label} 失敗] note.com API からのエラー: ${e.message || e}`);
      }
      return false;
    };

    // --- PHASE 0: GAS PROXY (Strict priority when GAS_PROXY_URL is configured; no external fallback) ---
    const gasProxyBase = GAS_PROXY_URL.trim();
    if (gasProxyBase) {
      try {
        const separator = gasProxyBase.includes('?') ? '&' : '?';
        const gasRequestUrl = `${gasProxyBase}${separator}url=${encodeURIComponent(finalCleanUrl)}`;
        addLog(`[GASプロキシ] GAS_PROXY_URL が設定されているため、GASプロキシ経由でHTMLを取得します...`);
        addLog(`リクエスト先: ${gasRequestUrl}`);

        const gasRes = await fetchWithTimeout(gasRequestUrl, { method: 'GET', cache: 'no-store' }, 15000);
        addLog(`GASプロキシ応答: HTTP ${gasRes.status}`);

        let gasData: { status?: number; contents?: string; error?: string } | null = null;
        try {
          gasData = await gasRes.json();
        } catch (parseErr: any) {
          addLog(`[GASプロキシ 失敗] レスポンスJSONの解析に失敗しました: ${parseErr?.message || parseErr}`);
          setUrlFetchError(`GASプロキシからの応答（JSON）を解析できませんでした。（HTTP ${gasRes.status}）`);
          setIsLoadingUrl(false);
          return;
        }

        if (gasData?.error) {
          addLog(`[GASプロキシ エラー] ${gasData.error}`);
          setUrlFetchError(`GASプロキシからエラーが返却されました: ${gasData.error}`);
          setIsLoadingUrl(false);
          return;
        }

        if (!gasRes.ok) {
          addLog(`[GASプロキシ 失敗] HTTPエラー: ${gasRes.status}`);
          setUrlFetchError(`GASプロキシへのリクエストが失敗しました。（HTTP ${gasRes.status}）`);
          setIsLoadingUrl(false);
          return;
        }

        if (typeof gasData?.contents === 'string' && gasData.contents.trim().length > 0) {
          if (tryParsingContent(gasData.contents, "GASプロキシ")) return;
          setUrlFetchError("GASプロキシ経由でページを取得しましたが、【タイトル】などのシナリオ構文が見つかりませんでした。記事のタグ記述をご確認ください。");
          setIsLoadingUrl(false);
          return;
        }

        addLog(`[GASプロキシ 失敗] レスポンスに contents が含まれていないか空でした。`);
        setUrlFetchError("GASプロキシから有効なHTML（contents）を取得できませんでした。");
        setIsLoadingUrl(false);
        return;
      } catch (gasErr: any) {
        addLog(`[GASプロキシ 失敗] 通信エラー: ${gasErr?.message || gasErr}`);
        setUrlFetchError(`GASプロキシへの接続に失敗しました: ${gasErr?.message || gasErr}`);
        setIsLoadingUrl(false);
        return;
      }
    }

    // --- PHASE 1: METHOD 1 (Server-side PC Proxy) ---
    try {
      const localProxyUrl = `/api/proxy?url=${encodeURIComponent(cleanFetchUrl)}`;
      addLog(`[方法1] サーバーサイド PC User-Agent プロキシを呼び出します...`);
      addLog(`プロキシ転送先エンドポイント: ${localProxyUrl}`);
      
      const response = await fetchWithTimeout(localProxyUrl, { cache: 'no-store' }, 5000);
      addLog(`プロキシサーバーが HTTP ステータス ${response.status} で応答しました。`);
      
      if (response.ok) {
        const data = await response.json();
        if (data.logs && Array.isArray(data.logs)) {
          data.logs.forEach((backendLog: string) => {
            addLog(`[Backend] ${backendLog}`);
          });
        }

        if (data.success && data.html) {
          if (tryParsingContent(data.html, "方法1:ローカルプロキシ")) return;
        } else {
          addLog(`サーバープロキシ警告: 処理ステータスが「失敗」です。理由: ${data.error || '不明'}`);
        }
      } else {
        addLog(`ローカルプロバイダー接続エラー: HTTP ${response.status}`);
      }
    } catch (localProxyError: any) {
      addLog(`[方法1 失敗] ローカルサーバー側プロキシでエラーが発生しました。理由: ${localProxyError.message || localProxyError}`);
    }

    // --- PHASE 2: METHOD 2 (Direct Client Fetch) ---
    try {
      addLog(`[方法2] クライアント側ダイレクトフェッチを試行します (CORS制限の解除確認)...`);
      const directRes = await fetchWithTimeout(cleanFetchUrl, { cache: 'no-store' }, 5000);
      addLog(`ダイレクトフェッチ応答: HTTPステータス: ${directRes.status}`);
      
      if (directRes.ok) {
        const htmlContent = await directRes.text();
        if (tryParsingContent(htmlContent, "方法2:ダイレクトフェッチ")) return;
      } else {
        addLog(`ダイレクトフェッチ接続エラー: HTTP ${directRes.status}`);
      }
    } catch (directError: any) {
      addLog(`[方法2 失敗] ダイレクトフェッチがCORSポリシーまたは接続制限によりブロックされました。理由: ${directError.message || directError}`);
    }

    // --- PHASE 3: METHOD 3 (CORS Reader Proxy: defuddle.md) ---
    try {
      // For note.com shorthand or API URLs, use note.com/notes/{id} which 301-redirects cleanly to the article page
      const defuddleTarget =
        noteKey && isNoteApiOrShortUrl
          ? `note.com/notes/${noteKey}`
          : finalCleanUrl.replace(/^https?:\/\//, '');
      const defuddleUrl = `https://defuddle.md/${defuddleTarget}`;
      addLog(`[方法3] CORS対応リーダープロキシ (defuddle.md) 経由で取得を試みます...`);
      addLog(`プロキシーURL: ${defuddleUrl}`);
      
      const proxyRes = await fetchWithTimeout(defuddleUrl, { cache: 'no-store' }, 8000);
      addLog(`defuddle.md 応答: HTTP ${proxyRes.status}`);
      
      if (proxyRes.ok) {
        const markdownContent = await proxyRes.text();
        if (tryParsingContent(markdownContent, "方法3:defuddle.md", true)) return;
      } else {
        addLog(`defuddle.md がエラーを返しました。HTTP ${proxyRes.status}`);
      }
    } catch (e: any) {
      addLog(`[方法3 失敗] defuddle.md からのエラー: ${e.message || e}`);
    }

    // --- PHASE 4: METHOD 4 (note.com Dedicated JSON API via r.jina.ai) ---
    if (noteKey) {
      if (await tryNoteApiViaJina('方法4')) return;
    }

    // --- PHASE 5: METHOD 5 (Universal CORS Reader Proxy: r.jina.ai) ---
    try {
      const jinaUrl = `https://r.jina.ai/${finalCleanUrl}`;
      addLog(`[方法5] 汎用CORSリーダープロキシ (r.jina.ai) 経由で取得を試みます...`);
      addLog(`プロキシーURL: ${jinaUrl}`);
      
      const proxyRes = await fetchWithTimeout(jinaUrl, { cache: 'no-store' }, 10000);
      addLog(`r.jina.ai 応答: HTTP ${proxyRes.status}`);
      
      if (proxyRes.ok) {
        const markdownContent = await proxyRes.text();
        if (tryParsingContent(markdownContent, "方法5:r.jina.ai", true)) return;
      } else {
        addLog(`r.jina.ai がエラーを返しました。HTTP ${proxyRes.status}`);
      }
    } catch (e: any) {
      addLog(`[方法5 失敗] r.jina.ai からのエラー: ${e.message || e}`);
    }

    // --- PHASE 6: METHOD 6 (Backup HTML Proxy: codetabs.com) ---
    try {
      addLog(`[方法6] 汎用CORSプロキシ (codetabs.com) を使ったクライアント側迂回を試みます...`);
      const pUrl = `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(cleanFetchUrl)}`;
      addLog(`プロキシーURL: ${pUrl}`);
      
      const proxyRes = await fetchWithTimeout(pUrl, { cache: 'no-store' }, 6000);
      addLog(`codetabs.com 応答: HTTP ${proxyRes.status}`);
      
      if (proxyRes.ok) {
        const htmlContent = await proxyRes.text();
        if (tryParsingContent(htmlContent, "方法6:codetabs")) return;
      } else {
        addLog(`codetabs.com がエラーを返しました。HTTP ${proxyRes.status}`);
      }
    } catch (e: any) {
      addLog(`[方法6 失敗] codetabs.com からのエラー: ${e.message || e}`);
    }

    // --- PHASE 7: METHOD 7 (Backup HTML Proxy: allorigins.win) ---
    try {
      addLog(`[方法7] 最終バックアッププロキシ (allorigins.win) を使った迂回を試みます...`);
      const corsProxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(cleanFetchUrl)}&_=${Date.now()}`;
      addLog(`フェッチ先: ${corsProxyUrl}`);
      
      const response = await fetchWithTimeout(corsProxyUrl, { cache: 'no-store' }, 6000);
      addLog(`allorigins.win 応答: HTTP ${response.status}`);
      
      if (response.ok) {
        const data = await response.json();
        const htmlContent = data.contents;
        if (tryParsingContent(htmlContent, "方法7:allorigins")) return;
      } else {
        addLog(`alloriginsプロキシサーバーがエラーを返しました。HTTP: ${response.status}`);
      }
    } catch (err: any) {
      addLog(`[方法7 失敗] パブリックCORSプロキシも動作しません。理由: ${err.message || err}`);
    }

    // --- UNABLE TO FETCH CONTEXTS (FATAL) ---
    setUrlFetchError("ブログの自動抽出に完全に失敗しました。ブログ（note、はてなブログ、アメブロなど）に記述されている【タイトル】などのアドベンチャータグ定義が、全角括弧で正しく定義されているかご確認ください。また、手動で記事テキストをコピーして「メイン画面」に貼り付けてテストすることも可能です。");
    setIsLoadingUrl(false);
  };

  // 1. URL Query parameters initialization & 2. Window PostMessage receivers
  useEffect(() => {
    const handleUrlAndMessageInit = async () => {
      const searchParams = parseNormalizedSearchParams(window.location.search);

      // 0. Load external asset packs specified via ?pack=... or ?packs=... before starting scenario
      const rawPackParams = [
        ...searchParams.getAll('pack'),
        ...searchParams.getAll('packs'),
      ];
      const queryPackUrls = Array.from(
        new Set(
          rawPackParams
            .flatMap((v) => v.split(','))
            .map((v) => v.trim())
            .filter(Boolean)
        )
      );
      if (queryPackUrls.length > 0) {
        addLog(`外部アセットパックを ${queryPackUrls.length} 件読み込み中...`);
        await Promise.allSettled(
          queryPackUrls.map((packUrl) => loadExternalPack(packUrl, false))
        );
      }

      // A. Load from direct RAW content parameter (url-encoded or base64)
      const rawContentParam = searchParams.get('content') || searchParams.get('blog_content');
      if (rawContentParam) {
        setIsLoadingUrl(true);
        try {
          let decodedContent = '';
          if (rawContentParam.startsWith('b64:')) {
            // Safe helper for base64
            decodedContent = decodeURIComponent(escape(atob(rawContentParam.slice(4))));
          } else {
            decodedContent = decodeURIComponent(rawContentParam);
          }
          
          if (decodedContent) {
            const parsed = parseBlogContent(decodedContent);
            if (parsed && parsed.length > 0) {
              startPlayingScenario(parsed[0]);
              setIsLoadingUrl(false);
              return;
            } else {
              setUrlFetchError("渡されたテキスト内にシナリオデータ(【タイトル】 など)が見つかりませんでした。");
            }
          }
        } catch (e) {
          console.error("Failed to decode inline content query parameter:", e);
          setUrlFetchError("URLパラメータのテキスト解読に失敗しました。");
        }
        setIsLoadingUrl(false);
      }

      // B. Load from external Blog URL with priority: ?n= (note ID) > ?u= (URL-safe Base64) > ?url= (legacy)
      const resolvedStartup = resolveStartupTargetUrl(searchParams);
      if (resolvedStartup.error) {
        addLog(`起動URLパラメータ解析エラー: ${resolvedStartup.error}`);
        setUrlFetchError(resolvedStartup.error);
        setIsLoadingUrl(false);
        return;
      }

      let blogUrlParam: string | null = resolvedStartup.url;
      if (blogUrlParam && resolvedStartup.source === 'n') {
        addLog(`note記事ID短縮パラメータ (?n=${resolvedStartup.noteId}) を展開: ${blogUrlParam}`);
      } else if (blogUrlParam && resolvedStartup.source === 'u') {
        addLog(`URLセーフBase64パラメータ (?u=...) をUTF-8デコードしました: ${blogUrlParam}`);
      }
      
      // Load from Referrer optionally (if ?auto=1 is passed, useful for transitions from external blogs)
      const autoParam = searchParams.get('auto');
      if (!blogUrlParam && autoParam === '1' && document.referrer) {
        try {
          const refUrlObj = new URL(document.referrer);
          const currentUrlObj = new URL(window.location.href);
          
          // Exclude internal domain matches to prevent infinite fetch loops
          if (refUrlObj.hostname !== currentUrlObj.hostname && 
              !refUrlObj.hostname.includes('localhost') && 
              !refUrlObj.hostname.includes('127.0.0.1')) {
            addLog(`自動検出: リファラー流入 (?auto=1) を検知 (${document.referrer})。自動的にブログURLとしてセットします。`);
            blogUrlParam = document.referrer;
          }
        } catch(e) {}
      }

      if (blogUrlParam) {
        fetchScenarioFromUrl(blogUrlParam);
      } else if (!rawContentParam && (playerOptions.endingMode || playerOptions.allMode)) {
        const defaultContent = DEFAULT_BLOGS[0]?.content;
        if (defaultContent) {
          const parsedDefault = parseBlogContent(defaultContent);
          if (parsedDefault && parsedDefault.length > 0) {
            startPlayingScenario(parsedDefault[0]);
          }
        }
      }
    };

    handleUrlAndMessageInit();

    // C. postMessage communication logic (Great for embed iframe scenario inside blogs)
    const handlePostMessage = async (event: MessageEvent) => {
      // Validate incoming data schema
      if (event.data && typeof event.data === 'object') {
        const { action, content, blogText, payload, mode, duration, tmp, avant, minimal, minimalUI, skipIntro, noIntro, autoplay, mute, loop, pack, packs } = event.data;
        const targetContent = content || blogText || payload;

        const messagePackUrls: string[] = [];
        if (typeof pack === 'string' && pack.trim()) messagePackUrls.push(pack.trim());
        if (Array.isArray(packs)) {
          packs.forEach((p) => {
            if (typeof p === 'string' && p.trim()) messagePackUrls.push(p.trim());
          });
        }

        if (messagePackUrls.length > 0) {
          await Promise.allSettled(
            messagePackUrls.map((packUrl) => loadExternalPack(packUrl, false))
          );
        }

        if ((action === 'play-scenario' || action === 'load-blog') && typeof targetContent === 'string') {
          const isAll = mode === 'all';
          const isCinema = mode === 'cinema' || isAll;
          const isEnding = mode === 'ending';
          const isPreset = isCinema || isEnding || isAll || mode === 'auto' || mode === 'minimal' || mode === 'kiosk';
          const parsedMsgDuration = duration !== undefined ? Number(duration) : NaN;
          const rawMsgTmp = tmp !== undefined && tmp !== null ? String(tmp).trim() : '';
          const parsedMsgTmp = rawMsgTmp !== '' ? Number(rawMsgTmp) : NaN;
          const rawMsgAvant = avant !== undefined && avant !== null ? String(avant).trim() : '';
          const parsedMsgAvant = rawMsgAvant !== '' ? Number(rawMsgAvant) : NaN;
          const nextAvantDurationSec =
            avant !== undefined
              ? Number.isFinite(parsedMsgAvant) && parsedMsgAvant > 0
                ? Math.max(5, Math.min(15, Math.round(parsedMsgAvant)))
                : null
              : mode !== undefined
                ? null
                : playerOptions.avantDurationSec;
          const forceCinemaByAvant = !isEnding && nextAvantDurationSec !== null;
          const effectiveMsgPreset = isPreset || forceCinemaByAvant;
          if (
            effectiveMsgPreset ||
            mode !== undefined ||
            duration !== undefined ||
            tmp !== undefined ||
            avant !== undefined ||
            minimal !== undefined ||
            minimalUI !== undefined ||
            skipIntro !== undefined ||
            noIntro !== undefined ||
            autoplay !== undefined ||
            mute !== undefined ||
            loop !== undefined
          ) {
            setPlayerOptions((prev) => ({
              cinemaMode:
                forceCinemaByAvant
                  ? true
                  : mode !== undefined
                    ? isCinema
                    : prev.cinemaMode,
              endingMode: mode !== undefined ? isEnding : prev.endingMode,
              allMode: mode !== undefined ? isAll : prev.allMode,
              endingDurationSec:
                duration !== undefined && Number.isFinite(parsedMsgDuration)
                  ? Math.max(5, Math.min(600, parsedMsgDuration))
                  : prev.endingDurationSec,
              endingBpm:
                tmp !== undefined
                  ? Number.isFinite(parsedMsgTmp) && parsedMsgTmp > 0
                    ? Math.max(40, Math.min(300, parsedMsgTmp))
                    : null
                  : prev.endingBpm,
              avantDurationSec: nextAvantDurationSec,
              minimalUI: minimalUI ?? minimal ?? (effectiveMsgPreset ? true : prev.minimalUI),
              skipIntro: skipIntro ?? noIntro ?? (effectiveMsgPreset ? true : prev.skipIntro),
              initialAutoplay: autoplay ?? (effectiveMsgPreset ? true : prev.initialAutoplay),
              initialMuted: mute ?? prev.initialMuted,
              loop: loop ?? prev.loop,
            }));
          }

          const parsed = parseBlogContent(targetContent);
          if (parsed && parsed.length > 0) {
            const effectiveIsEnding = mode !== undefined ? isEnding : playerOptions.endingMode;
            startPlayingScenario(
              parsed[0],
              !effectiveIsEnding && nextAvantDurationSec !== null ? 'avant' : 'story'
            );
          }
        }
      }
    };

    window.addEventListener('message', handlePostMessage);
    return () => {
      window.removeEventListener('message', handlePostMessage);
    };
  }, []);

  // Update specific blog
  const handleUpdateBlog = (id: string, updated: Partial<BlogItem>) => {
    setBlogs((prev) =>
      prev.map((blog) => (blog.id === id ? { ...blog, ...updated } : blog))
    );
  };

  // Add new blank blog post
  const handleCreateBlog = () => {
    const newId = `blog-${Date.now()}`;
    const newBlog: BlogItem = {
      id: newId,
      title: "新しいコラム記事（サンプル）",
      category: "",
      description: "",
      content: `### 記事の導入部分

ここに日常の話を書きます。
ちょっとしたドラマ仕立ての対話を下に書いてみます。

【タイトル】
放課後の小さな相談会

【幼馴染の図書室】
葵: ねえ、ちょっと時間ある？

颯太: どうしたんだ、そんな真剣な顔して。

葵: ……別に。ただ、ちょっと相談したいことがあっただけよ。
 
颯太: そうか、なんでも聞くよ。

葵: ……やっぱりなんでもない！バカ！
【end】

このように、任意のタイミングでタグを締めくくることでブログと会話劇が自然に融合します。`
    };

    setBlogs((prev) => [newBlog, ...prev]);
    setSelectedBlogId(newId);
  };

  // Play a specific extracted scenario in standard player mode
  const handlePlayScenario = (parsed: ParsedScenario) => {
    setEndingPreviewOverride(null);
    startPlayingScenario(parsed);
  };

  // Test-play a specific extracted scenario in Ending Mode (or MV Mode when bpm is provided)
  const handlePlayEndingScenario = (
    parsed: ParsedScenario,
    durationSec: number,
    bpm: number | null = null
  ) => {
    setEndingPreviewOverride({ active: true, mode: 'ending', durationSec, bpm });
    startPlayingScenario(parsed);
  };

  // Test-play a specific extracted scenario in All Mode (Story -> End Card -> Ending/MV -> Finish Marker)
  const handlePlayAllScenario = (
    parsed: ParsedScenario,
    durationSec: number,
    bpm: number | null = null
  ) => {
    setEndingPreviewOverride({ active: true, mode: 'all', durationSec, bpm });
    startPlayingScenario(parsed);
  };

  // Test-fetch an external URL and play it directly in Ending Mode (or MV Mode when bpm is provided)
  const handleTestEndingFetchUrl = (
    url: string,
    durationSec: number = 45,
    bpm: number | null = null
  ) => {
    setEndingPreviewOverride({ active: true, mode: 'ending', durationSec, bpm });
    fetchScenarioFromUrl(url);
  };

  const handleNormalTestFetchUrl = (url: string) => {
    setEndingPreviewOverride(null);
    fetchScenarioFromUrl(url);
  };

  // Find configuration for active scenario with fuzzy matching & translation fallback support
  const resolvedConfig: ScenarioConfig = React.useMemo(() => {
    const fallbackConfig: ScenarioConfig = {
      id: activePlayScenario?.id || "temp",
      name: "一時的な会話空間",
      themeColor: "indigo",
      characters: {},
      scenes: {
        "標準": "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=1200&q=80"
      }
    };

    if (!activePlayScenario) return fallbackConfig;
    const parsedId = activePlayScenario.id;
    const cleanIdLower = parsedId.toLowerCase().trim();

    // 1. Direct match
    if (scenarios[parsedId]) return scenarios[parsedId];

    // 2. Fuzzy match on ID or name
    const fuzzyMatch = Object.values(scenarios).find((s: ScenarioConfig) => 
      cleanIdLower.includes(s.id.toLowerCase()) || 
      s.id.toLowerCase().includes(cleanIdLower) ||
      (s.name && cleanIdLower.includes(s.name.toLowerCase())) ||
      (s.name && s.name.toLowerCase().includes(cleanIdLower))
    );
    if (fuzzyMatch) return fuzzyMatch;

    // 3. Multilingual Translation keywords mapping for standard built-ins
    const standardMaps: Record<string, string[]> = {
      "上司と部下": ["boss", "subordinate", "office", "report", "employee", "supervisor", "staff", "manager", "上司", "部下", "業務報告"],
      "ファンタジー遭遇": ["fantasy", "encounter", "ruins", "hero", "demon", "clash", "confrontation", "ファンタジー", "遭遇", "遺跡", "勇者", "魔王"],
      "幼馴染の図書室": ["childhood", "friend", "library", "school", "afterschool", "after school", "aoi", "sota", "幼馴染", "図書室", "放課後", "葵", "颯太"],
      "異世界オーガニックカフェ": ["異世界オーガニックカフェ", "異世界オーガニックカレー"]
    };

    for (const [key, keywords] of Object.entries(standardMaps)) {
      if (keywords.some(keyword => cleanIdLower.includes(keyword))) {
        if (scenarios[key]) return scenarios[key];
      }
    }

    return fallbackConfig;
  }, [activePlayScenario, scenarios]);

  const isAllModeActive = Boolean(
    (endingPreviewOverride?.active && endingPreviewOverride.mode === 'all') ||
      (!endingPreviewOverride?.active && playerOptions.allMode)
  );
  const isDirectEndingModeActive = Boolean(
    (endingPreviewOverride?.active && endingPreviewOverride.mode === 'ending') ||
      (!endingPreviewOverride?.active && playerOptions.endingMode)
  );
  const activeAvantDurationSec = endingPreviewOverride?.active
    ? null
    : playerOptions.avantDurationSec;
  const shouldRenderAvantPhase =
    !isDirectEndingModeActive && activeAvantDurationSec !== null && allModePhase === 'avant';
  const shouldRenderEndingPhase =
    isDirectEndingModeActive || (isAllModeActive && allModePhase === 'ending');
  const effectiveCinemaMode = playerOptions.cinemaMode || isAllModeActive;
  const effectiveStoryMinimalUI =
    endingPreviewOverride?.active && endingPreviewOverride.mode === 'all'
      ? true
      : playerOptions.minimalUI;
  const effectiveStorySkipIntro =
    endingPreviewOverride?.active && endingPreviewOverride.mode === 'all'
      ? true
      : playerOptions.skipIntro;
  const effectiveStoryAutoplay =
    endingPreviewOverride?.active && endingPreviewOverride.mode === 'all'
      ? true
      : playerOptions.initialAutoplay;

  const activeEndingDurationSec = endingPreviewOverride?.active
    ? endingPreviewOverride.durationSec
    : playerOptions.endingDurationSec;
  const activeEndingBpm = endingPreviewOverride?.active
    ? endingPreviewOverride.bpm
    : playerOptions.endingBpm;
  const activeEndingMinimalUI = endingPreviewOverride?.active
    ? false
    : playerOptions.minimalUI;
  // 3-tier automatic ending routing by duration:
  // <= 15s: Ultra-Fast Flash Teaser | 16-60s: Anime ED (or Short MV if tmp=BPM) | >= 61s: 5-Phase Full MV
  const activeEndingVariant: 'teaser' | 'ed' | 'mv' =
    activeEndingDurationSec <= 15
      ? 'teaser'
      : activeEndingDurationSec >= 61 || activeEndingBpm !== null
        ? 'mv'
        : 'ed';
  const resolvedMvBpm = activeEndingBpm ?? 128;

  // Generate dynamic embeddable script and share links (defaults to https://towaz-pfs.github.io/Adv_Player/)
  const currentAppURL = getShareAppBaseUrl();
  
  const iframeIntegrationCode = `<iframe 
  src="${currentAppURL}" 
  id="adv-player-iframe"
  style="width: 100%; height: 600px; border: none; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08);"
  allow="autoplay; microphone;"
></iframe>

<script>
  // ブログ記事本文を取得して iframe に送信するスクリプト例
  window.addEventListener('load', function() {
    // 💡 あなたのブログの記事全体を囲うディブタグ等のIDか、または直書きテキストを指定
    const blogText = document.body.innerText || ""; 
    const iframe = document.getElementById('adv-player-iframe');
    
    if (iframe && iframe.contentWindow) {
      // ロード後にiframeにデータをプッシュ送信
      iframe.addEventListener('load', function() {
        iframe.contentWindow.postMessage({
          action: 'play-scenario',
          content: blogText
        }, '*');
      });
    }
  });
</script>`;

  const cinemaQuerySuffix = integrationCinemaMode ? '&mode=cinema' : '';

  const handleToggleCinemaMode = React.useCallback((checked: boolean) => {
    setIntegrationCinemaMode(checked);
    setPlayerOptions((prev) => ({
      ...prev,
      cinemaMode: checked,
      minimalUI: checked,
      skipIntro: checked,
      initialAutoplay: checked,
    }));
  }, []);

  const handleEmbedLinksChange = React.useCallback(
    (links: GeneratedPlaybackLinks | null) => {
      if (!isEmbedLinkGenerator || typeof window === 'undefined' || window.parent === window) {
        return;
      }
      try {
        window.parent.postMessage(
          {
            type: 'visunov:link-generator-change',
            appBaseUrl: currentAppURL,
            articleUrl: integrationBlogUrl,
            normalizedArticleUrl: links?.normalizedArticleUrl || '',
            richCardUrl: links?.richCardUrl || '',
            standardUrl: links?.standardUrl || '',
            noteShortUrl: links?.noteShortUrl || '',
            noteId: links?.noteId || null,
            wasConvertedFromNoteDraft: Boolean(links?.wasConvertedFromNoteDraft),
            cinemaMode: integrationCinemaMode,
          },
          '*'
        );
      } catch {
        // Ignore cross-origin postMessage errors
      }
    },
    [isEmbedLinkGenerator, currentAppURL, integrationBlogUrl, integrationCinemaMode]
  );

  const handleEmbedCopyText = React.useCallback(
    (text: string, key: CopyKey) => {
      if (!isEmbedLinkGenerator || typeof window === 'undefined' || window.parent === window) {
        return;
      }
      try {
        window.parent.postMessage(
          {
            type: 'visunov:link-generator-copy',
            text,
            key,
          },
          '*'
        );
      } catch {
        // Ignore cross-origin postMessage errors
      }
    },
    [isEmbedLinkGenerator]
  );

  const setNoteUsernameRef = React.useRef(setNoteUsername);
  setNoteUsernameRef.current = setNoteUsername;
  const handleToggleCinemaModeRef = React.useRef(handleToggleCinemaMode);
  handleToggleCinemaModeRef.current = handleToggleCinemaMode;
  const hasNotifiedEmbedReadyRef = React.useRef(false);

  // Parent <-> iframe bridge for ?embed=link-generator
  useEffect(() => {
    if (!isEmbedLinkGenerator || typeof window === 'undefined') return;

    const handleParentMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.action === 'visunov:set-link-input') {
        if (typeof data.articleUrl === 'string') {
          setIntegrationBlogUrl(data.articleUrl);
        }
        if (typeof data.noteUsername === 'string' && data.noteUsername.trim()) {
          setNoteUsernameRef.current(data.noteUsername.trim());
        }
        if (typeof data.cinemaMode === 'boolean') {
          handleToggleCinemaModeRef.current(data.cinemaMode);
        }
      }
    };

    window.addEventListener('message', handleParentMessage);
    if (!hasNotifiedEmbedReadyRef.current && window.parent !== window) {
      hasNotifiedEmbedReadyRef.current = true;
      try {
        window.parent.postMessage(
          {
            type: 'visunov:link-generator-ready',
            appBaseUrl: currentAppURL,
            compact: isEmbedCompact,
          },
          '*'
        );
      } catch {
        // Ignore
      }
    }
    return () => {
      window.removeEventListener('message', handleParentMessage);
    };
  }, [isEmbedLinkGenerator, isEmbedCompact, currentAppURL]);

  // Notify parent when embedded test playback overlay opens/closes
  useEffect(() => {
    if (!isEmbedLinkGenerator || typeof window === 'undefined' || window.parent === window) return;
    try {
      window.parent.postMessage(
        {
          type: 'visunov:link-generator-playing',
          isPlaying: Boolean(activePlayScenario || isLoadingUrl || urlFetchError),
        },
        '*'
      );
    } catch {
      // Ignore
    }
  }, [isEmbedLinkGenerator, activePlayScenario, isLoadingUrl, urlFetchError]);

  // Auto-report embedded link generator content height so parent iframe resizes cleanly
  useEffect(() => {
    if (!isEmbedLinkGenerator || typeof window === 'undefined' || window.parent === window) return;
    const el = embedContainerRef.current;
    if (!el) return;

    const reportHeight = () => {
      const rect = el.getBoundingClientRect();
      const nextHeight = Math.ceil(Math.max(el.scrollHeight, rect.height));
      if (nextHeight > 0) {
        try {
          window.parent.postMessage(
            {
              type: 'visunov:link-generator-resize',
              height: nextHeight,
            },
            '*'
          );
        } catch {
          // Ignore
        }
      }
    };

    reportHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(reportHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [isEmbedLinkGenerator, integrationBlogUrl, integrationCinemaMode]);

  const handleCopy = (textToCopy: string) => {
    navigator.clipboard.writeText(textToCopy);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  // --- REFERRER MODE RETURN BLOCK ---
  // If accessed from a referrer, external query params, or inside an iframe,
  // conceal the main editor/builder UI entirely and render only the player / end screen.
  if (isReferrerMode) {
    return (
      <div
        className={`bg-zinc-950 text-white flex flex-col items-center justify-center font-sans selection:bg-emerald-500 selection:text-white relative overflow-hidden ${
          effectiveCinemaMode || shouldRenderEndingPhase || shouldRenderAvantPhase
            ? 'w-[100vw] h-[100vh] max-w-none'
            : 'min-h-screen'
        }`}
        id="app-root-referrer-mode"
      >
        {/* Full-Screen Conversation Game View (optional Avant -> Story -> optional ED) */}
        <AnimatePresence>
          {activePlayScenario && (
            shouldRenderAvantPhase && activeAvantDurationSec !== null ? (
              <TeaserFlashView
                scenario={activePlayScenario}
                config={resolvedConfig}
                allConfigs={scenarios}
                durationSec={activeAvantDurationSec}
                bpm={activeEndingBpm}
                minimalUI={activeEndingMinimalUI}
                loop={false}
                omitOutroBranding={true}
                suppressFinishMarker={true}
                onComplete={() => setAllModePhase('story')}
                onClose={handleClosePlayer}
              />
            ) : shouldRenderEndingPhase ? (
              activeEndingVariant === 'teaser' ? (
                <TeaserFlashView
                  scenario={activePlayScenario}
                  config={resolvedConfig}
                  allConfigs={scenarios}
                  durationSec={activeEndingDurationSec}
                  bpm={activeEndingBpm}
                  minimalUI={activeEndingMinimalUI}
                  loop={playerOptions.loop && !isAllModeActive}
                  onClose={handleClosePlayer}
                />
              ) : activeEndingVariant === 'mv' ? (
                <MvModeView
                  scenario={activePlayScenario}
                  config={resolvedConfig}
                  allConfigs={scenarios}
                  durationSec={activeEndingDurationSec}
                  bpm={resolvedMvBpm}
                  minimalUI={activeEndingMinimalUI}
                  loop={playerOptions.loop && !isAllModeActive}
                  onClose={handleClosePlayer}
                />
              ) : (
                <EndingModeView
                  scenario={activePlayScenario}
                  config={resolvedConfig}
                  allConfigs={scenarios}
                  durationSec={activeEndingDurationSec}
                  minimalUI={activeEndingMinimalUI}
                  loop={playerOptions.loop && !isAllModeActive}
                  onClose={handleClosePlayer}
                />
              )
            ) : (
              <AdventureGameView
                scenario={activePlayScenario}
                config={resolvedConfig}
                allConfigs={scenarios}
                cinemaMode={effectiveCinemaMode}
                titleCardVariant={activeAvantDurationSec !== null ? 'translucent-brief' : 'solid'}
                minimalUI={effectiveStoryMinimalUI}
                skipIntro={effectiveStorySkipIntro}
                initialAutoplay={effectiveStoryAutoplay}
                initialMuted={playerOptions.initialMuted}
                loop={isAllModeActive ? false : playerOptions.loop}
                suppressFinishMarker={isAllModeActive}
                onStoryComplete={isAllModeActive ? () => setAllModePhase('ending') : undefined}
                onClose={handleClosePlayer}
                onContinue={(nextUrl) => {
                   setActivePlayScenario(null);
                   setShowReferrerEndScreen(false);
                   setIntegrationBlogUrl(nextUrl);
                   fetchScenarioFromUrl(nextUrl);
                }}
              />
            )
          )}
        </AnimatePresence>

        {/* Full-screen Loading Overlay */}
        <AnimatePresence>
          {isLoadingUrl && !urlFetchError && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 backdrop-blur-md px-4"
            >
              <div className="bg-zinc-900 p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-5 max-w-sm w-full text-center border border-zinc-800 animate-fade-in">
                <div className="relative flex items-center justify-center">
                  <div className="w-16 h-16 border-4 border-emerald-950 border-t-emerald-500 rounded-full animate-spin"></div>
                  <Compass className="w-6 h-6 text-emerald-400 absolute animate-pulse" />
                </div>
                <div className="space-y-2">
                  <p className="text-base font-black text-white tracking-tight">シナリオを読み込んでいます...</p>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    外部ブログの記事から会話劇プログラムを抽出しています。しばらくお待ちください。
                  </p>
                </div>
                <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden relative">
                  <div className="absolute top-0 bottom-0 left-0 bg-emerald-500 rounded-full animate-progress-bar w-[60%]"></div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Full-screen Error & Diagnostic Log Overlay */}
        <AnimatePresence>
          {urlFetchError && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/95 backdrop-blur-md px-4 overflow-y-auto py-8"
            >
              <div className="bg-zinc-900 p-6 md:p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-5 max-w-xl w-full text-center border border-red-900/50 my-auto">
                <div className="w-12 h-12 rounded-full bg-red-950 text-red-400 flex items-center justify-center shrink-0 border border-red-800/50">
                  <Info className="w-6 h-6 stroke-[2.5]" />
                </div>
                
                <div className="space-y-1.5">
                  <p className="text-lg font-black text-red-400 tracking-tight">シナリオの取得に失敗しました</p>
                  <p className="text-xs text-zinc-300 leading-relaxed text-left bg-red-950/30 p-3.5 rounded-xl border border-red-900/40 font-medium">
                    {urlFetchError}
                  </p>
                </div>

                {fetchLogs.length > 0 && (
                  <div className="w-full mt-2 text-left bg-black border border-zinc-800 rounded-xl p-3.5 space-y-2 shadow-inner">
                    <div className="flex items-center justify-between pb-1 border-b border-zinc-800 text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                      <span>障害解析デバッグログ</span>
                      <span className="text-red-500 font-mono">FAILED</span>
                    </div>
                    <div className="font-mono text-[10.5px] max-h-40 overflow-y-auto space-y-1 pr-1 text-zinc-400 select-text leading-normal scrollbar-thin scrollbar-thumb-zinc-800">
                      {fetchLogs.map((log, index) => {
                        let cls = "text-zinc-400";
                        if (log.includes('成功') || log.includes('Succeeded') || log.includes('大成功')) cls = "text-emerald-400 font-semibold";
                        if (log.includes('失敗') || log.includes('failed') || log.includes('Error') || log.includes('警告') || log.includes('エラー')) cls = "text-red-400 font-semibold";
                        return (
                          <div key={index} className={`whitespace-pre-wrap break-all ${cls}`}>
                            {log}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex gap-3 w-full mt-2">
                  <button
                    onClick={() => {
                      setUrlFetchError(null);
                      setIsLoadingUrl(false);
                      handleClosePlayer();
                    }}
                    className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                  >
                    閉じる
                  </button>
                  <button
                    onClick={() => {
                      setUrlFetchError(null);
                      const retryTarget = lastFetchedUrl || integrationBlogUrl;
                      if (retryTarget) fetchScenarioFromUrl(retryTarget);
                    }}
                    className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>再試行する</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Referrer End Screen (when player closes or finishes) */}
        {(showReferrerEndScreen || (!activePlayScenario && !isLoadingUrl && !urlFetchError)) && (
          <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-zinc-950 text-white p-6 text-center select-none animate-fade-in">
            <div className="w-full max-w-sm bg-zinc-900/90 border border-zinc-800 rounded-3xl p-8 shadow-2xl space-y-6">
              <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center mx-auto text-emerald-400 shadow-inner">
                <Compass className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <span className="text-[10px] text-emerald-400 tracking-widest font-black uppercase block animate-pulse">
                  Playback Ended
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                  ご視聴ありがとうございました
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed pt-1">
                  会話劇の再生が終了しました。<br />
                  この画面を閉じてブログにお戻りください。
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  onClick={() => {
                    try {
                      window.close();
                    } catch (e) {}
                  }}
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all shadow-lg shadow-emerald-950/50 cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                >
                  <X className="w-4 h-4" />
                  <span>画面を閉じる</span>
                </button>

                {lastPlayedScenario && (
                  <button
                    onClick={() => {
                      setShowReferrerEndScreen(false);
                      setActivePlayScenario(lastPlayedScenario);
                    }}
                    className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs rounded-xl transition-all border border-zinc-700 cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>もう一度再生する</span>
                  </button>
                )}
              </div>

              <p className="text-[10px] text-zinc-500 font-mono pt-1">
                ※ 自動で閉じない場合は、ブラウザのタブを閉じてください。
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- DIRECT ACCESS MODE RETURN BLOCK ---

  return (
    <div
      className={
        isEmbedLinkGenerator
          ? isEmbedCompact
            ? 'bg-transparent font-sans selection:bg-emerald-500 selection:text-white'
            : 'min-h-screen bg-zinc-50 font-sans selection:bg-emerald-500 selection:text-white'
          : 'min-h-screen bg-zinc-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-white'
      }
      id={isEmbedLinkGenerator ? 'app-root-embed-link-generator' : 'app-root'}
    >
      {isEmbedLinkGenerator ? (
        <div
          ref={embedContainerRef}
          className={isEmbedCompact ? 'w-full p-0.5' : 'max-w-4xl w-full mx-auto p-3 sm:p-5'}
        >
          <ShareLinkGenerator
            articleUrl={integrationBlogUrl}
            onArticleUrlChange={setIntegrationBlogUrl}
            appBaseUrl={currentAppURL}
            cinemaQuerySuffix={cinemaQuerySuffix}
            cinemaMode={integrationCinemaMode}
            onCinemaModeChange={handleToggleCinemaMode}
            onTestFetch={isEmbedCompact ? undefined : handleNormalTestFetchUrl}
            onTestEndingFetch={isEmbedCompact ? undefined : handleTestEndingFetchUrl}
            variant={isEmbedCompact ? 'compact' : 'top'}
            noteUsername={noteUsername}
            onNoteUsernameChange={setNoteUsername}
            onLinksChange={handleEmbedLinksChange}
            onCopyText={handleEmbedCopyText}
          />
        </div>
      ) : (
        <>
          {/* Top Main Navigation Header */}
          <header className="bg-white border-b border-zinc-200 sticky top-0 z-30 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-600 p-2 rounded-xl text-white shadow-md shadow-emerald-600/10 shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <h1 className="flex items-baseline gap-2 tracking-tight">
            <span className="text-base sm:text-lg font-black text-zinc-950">VisuNov</span>
            <span className="text-xs sm:text-sm font-bold text-zinc-400">ビジュノベ</span>
          </h1>
        </div>

        {/* View Switches */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Tab switches */}
          <div className="bg-zinc-100 p-1 rounded-xl flex border border-zinc-200">
            <button
              onClick={() => setActiveTab('editor')}
              className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'editor'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
              id="tab-editor"
            >
              <BookOpen className="w-3.5 h-3.5" />
              メイン画面
            </button>
            <button
              onClick={() => setActiveTab('scenarios')}
              className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'scenarios'
                  ? 'bg-white text-purple-950 shadow-xs'
                  : 'text-zinc-500 hover:text-purple-950'
              }`}
              id="tab-scenarios"
            >
              <Sliders className="w-3.5 h-3.5 text-purple-600" />
              設定
            </button>
            <button
              onClick={() => setActiveTab('integration')}
              className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'integration'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-zinc-500 hover:text-blue-950'
              }`}
              id="tab-integration"
            >
              <Share2 className="w-3.5 h-3.5 text-blue-500 animate-bounce" />
              🤝 ブログ連動
            </button>
          </div>
        </div>
      </header>

      {/* Main Container Content */}
      <div className="flex-1 max-w-[1400px] w-full mx-auto" id="app-body-container">
        {activeTab === 'editor' && (
          <BlogEditor
            blogs={blogs}
            selectedBlogId={selectedBlogId}
            onSelectBlog={setSelectedBlogId}
            onUpdateBlog={handleUpdateBlog}
            onCreateBlog={handleCreateBlog}
            onPlayScenario={handlePlayScenario}
            onPlayEndingScenario={handlePlayEndingScenario}
            onPlayAllScenario={handlePlayAllScenario}
            scenarios={scenarios}
            shareArticleUrl={integrationBlogUrl}
            onShareArticleUrlChange={setIntegrationBlogUrl}
            appBaseUrl={currentAppURL}
            cinemaQuerySuffix={cinemaQuerySuffix}
            onTestFetchUrl={handleNormalTestFetchUrl}
            onTestEndingFetchUrl={handleTestEndingFetchUrl}
            noteUsername={noteUsername}
            onNoteUsernameChange={setNoteUsername}
          />
        )}
        
        {activeTab === 'scenarios' && (
          <ScenarioManager
            scenarios={scenarios}
            onUpdateScenarios={(updated) => {
              setScenarios((prev) => {
                const next = { ...prev };
                for (const [id, cfg] of Object.entries(updated)) {
                  if (!externalScenarioIds.includes(id) || next[id]) {
                    next[id] = cfg;
                  }
                }
                return next;
              });
            }}
            externalPackUrls={externalPackUrls}
            externalPackStatuses={externalPackStatuses}
            externalScenarioIds={externalScenarioIds}
            onAddExternalPack={(url) => loadExternalPack(url, true)}
            onRemoveExternalPack={handleRemoveExternalPack}
            onRefreshExternalPack={(url) => loadExternalPack(url, true)}
          />
        )}

        {activeTab === 'integration' && (
          <div className="p-4 md:p-6" id="integration-tab-panel">
            <div className="max-w-4xl mx-auto bg-white border border-zinc-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-8 animate-fade-in">
              {/* Playback Mode Option Toggle & Query Reference */}
              <div className="border border-emerald-200 rounded-xl p-5 bg-emerald-50/60 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-black text-emerald-950 flex items-center gap-2">
                      <span>再生モード用コマンドクエリ（最小コンパネ・OP省略・オート進行）</span>
                    </h3>
                    <p className="text-[11px] text-emerald-900/80 mt-1 leading-relaxed">
                      URLクエリに <code className="bg-emerald-100 px-1.5 py-0.5 rounded font-bold">&amp;mode=cinema</code> を付けると、コンパネを最小限にし、オープニング画面を省略してオートモードで自動再生します。
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2.5 bg-white border border-emerald-200 px-3.5 py-2 rounded-xl cursor-pointer shrink-0 shadow-xs select-none">
                    <input
                      type="checkbox"
                      checked={integrationCinemaMode}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIntegrationCinemaMode(checked);
                        setPlayerOptions((prev) => ({
                          ...prev,
                          cinemaMode: checked,
                          minimalUI: checked,
                          skipIntro: checked,
                          initialAutoplay: checked,
                        }));
                      }}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-emerald-950">生成コードに付与する</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5">
                    <span className="font-bold text-emerald-700">mode=cinema</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      最小コンパネ＋OP省略＋オート再生＋PC(文字「小」・オフセット無し) / スマホ・縦画面(文字「大」・下部+180px)＋全画面フィット
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5">
                    <span className="font-bold text-emerald-700">minimal=1 / no_intro=1 / autoplay=1</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      コンパネ最小化・OP省略・オート開始を個別に組み合わせて指定可能
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5">
                    <span className="font-bold text-emerald-700">mute=1</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      初期状態をミュート（無音）で開始
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5">
                    <span className="font-bold text-emerald-700">loop=1</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      最後まで再生したら自動で最初からループ再生
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5 sm:col-span-2">
                    <span className="font-bold text-emerald-700">mode=ending&amp;duration=45（＋ tmp=128 でMVモード）</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      アニメED風の独立映像を自動再生。さらに有効なBPM数値（例: tmp=128）を指定すると、ビート同期のMV・リリックビデオ風演出に切り替わります
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5 sm:col-span-2">
                    <span className="font-bold text-emerald-700">mode=all&amp;duration=45（＋ tmp=128 で本編→MV）</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      本編シナリオとエンディング（またはMV）演出を連続再生し、エンドタイトルでは完了フラグを立てずエンディング演出終了後に完了フラグを立てます
                    </span>
                  </div>
                  <div className="bg-white border border-emerald-100 rounded-lg p-2.5 sm:col-span-2">
                    <span className="font-bold text-emerald-700">pack=https://.../pack.json</span>
                    <span className="text-zinc-500 font-sans block text-[10px] mt-0.5">
                      別リポジトリ（GitHub Pages 等）で公開した外部アセットパックを画像ごと読み込んで再生（複数指定も可）
                    </span>
                  </div>
                </div>
              </div>

              {/* Method A: Static url parameter */}
              <div className="border border-zinc-200 rounded-xl p-5 bg-zinc-50 space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 bg-blue-100 text-blue-900 border border-blue-200 px-3 py-1 rounded-full text-[10px] font-bold uppercase">
                    方式 A
                  </div>
                  <span className="text-xs font-bold text-zinc-700">記事のURLをパラメータとして引き渡す方法</span>
                </div>
                <p className="text-xs text-zinc-650/90 leading-relaxed font-semibold">
                  別画面でゲームを独立起動したい場合、URLのクエリパラメータにリッチカード対応の「<code>?u=Base64文字列</code>」、note記事ID短縮の「<code>?n=記事ID</code>」、または従来の「<code>?url=ブログ記事URL</code>」を指定して遷移させます。<br />
                  自動でターゲットリンク先のテキストを解析し、会話劇を構築します。
                </p>

                {/* Live Link generator */}
                <ShareLinkGenerator
                  articleUrl={integrationBlogUrl}
                  onArticleUrlChange={setIntegrationBlogUrl}
                  appBaseUrl={currentAppURL}
                  cinemaQuerySuffix={cinemaQuerySuffix}
                  onTestFetch={handleNormalTestFetchUrl}
                  onTestEndingFetch={(url) => handleTestEndingFetchUrl(url, 45)}
                  variant="integration"
                  noteUsername={noteUsername}
                  onNoteUsernameChange={setNoteUsername}
                />
              </div>

              {/* Method B: Referrer auto-read */}
              <div className="border border-zinc-200 rounded-xl p-5 bg-zinc-50 space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 bg-purple-100 text-purple-950 border border-purple-200 px-3 py-1 rounded-full text-[10px] font-bold uppercase">
                    方式 B (魔法のリンク・リファラー利用)
                  </div>
                  <span className="text-xs font-bold text-zinc-700">自動リファラー読み込み方式</span>
                </div>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  通常は <code>?auto=1</code> というパラメータをつけるだけで、ビジュノベ（VisuNov）は「どのブログから飛んできたのか？(Referrer)」を自動で検知し、シナリオを再生します。
                </p>

                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 space-y-2 mt-2">
                  <span className="block text-[11px] font-bold text-yellow-800 mb-1">
                    ⚠️ リファラーから生のURLが消去されてしまう場合
                  </span>
                  <p className="text-[11px] text-yellow-800/90 leading-relaxed">
                    多くのブログでは、プライバシー保護の観点からリファラー（流入元URL）がドメインのみに丸められてしまいます。<br/>
                    これを回避するには、ブログ記事内のリンクタグに <strong><code className="bg-yellow-100 px-1 py-0.5 rounded">referrerpolicy="unsafe-url"</code></strong> を追加してください。<br/>
                    <code>&lt;a href="{currentAppURL}?auto=1{cinemaQuerySuffix}" referrerpolicy="unsafe-url"&gt;ゲームを起動&lt;/a&gt;</code> <br/>
                    また、<strong><code className="bg-yellow-100 px-1 py-0.5 rounded">?utm_source=ブログ記事URL</code></strong> や <strong><code className="bg-yellow-100 px-1 py-0.5 rounded">?ref=ブログ記事URL</code></strong> などのリンクパラメータを併用しても自動取得が可能です。CMSごとの固定URLタグ（<code>{'{Permalink}'}</code>など）を用いてURLを出力してください。
                  </p>
                </div>

                <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
                  <span className="block text-[10px] font-black uppercase text-zinc-400 mb-1">
                    基本のリンク (これだけだとリファラーが丸められる事があります)
                  </span>
                  <div className="bg-zinc-50 p-2.5 rounded-lg border font-mono text-[11px] text-zinc-700 break-all flex items-center justify-between gap-4">
                    <span className="select-all flex-1 line-clamp-1">{`${currentAppURL}?auto=1${cinemaQuerySuffix}`}</span>
                    <button
                      onClick={() => handleCopy(`${currentAppURL}?auto=1${cinemaQuerySuffix}`)}
                      className="p-1.5 hover:bg-zinc-200 rounded text-zinc-500 transition-all shrink-0 cursor-pointer"
                      title="URLをコピー"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3 mt-3">
                  <span className="block text-[10px] font-black uppercase text-zinc-400 mb-1">
                    リファラー対策済みのHTMLリンクタグ (推奨)
                  </span>
                  <div className="bg-zinc-50 p-2.5 rounded-lg border font-mono text-[11px] text-zinc-700 break-all flex items-center justify-between gap-4">
                    <span className="select-all flex-1">{`<a href="${currentAppURL}?auto=1${cinemaQuerySuffix}" referrerpolicy="unsafe-url" target="_blank">プレイヤーを起動</a>`}</span>
                    <button
                      onClick={() => handleCopy(`<a href="${currentAppURL}?auto=1${cinemaQuerySuffix}" referrerpolicy="unsafe-url" target="_blank">プレイヤーを起動</a>`)}
                      className="p-1.5 hover:bg-zinc-200 rounded text-zinc-500 transition-all shrink-0 cursor-pointer"
                      title="タグをコピー"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {/* Full-Screen Conversation Game Overlay component (optional Avant -> Story -> optional ED) */}
      <AnimatePresence>
        {activePlayScenario && (
          shouldRenderAvantPhase && activeAvantDurationSec !== null ? (
            <TeaserFlashView
              scenario={activePlayScenario}
              config={resolvedConfig}
              allConfigs={scenarios}
              durationSec={activeAvantDurationSec}
              bpm={activeEndingBpm}
              minimalUI={activeEndingMinimalUI}
              loop={false}
              omitOutroBranding={true}
              suppressFinishMarker={true}
              onComplete={() => setAllModePhase('story')}
              onClose={handleClosePlayer}
            />
          ) : shouldRenderEndingPhase ? (
            activeEndingVariant === 'teaser' ? (
              <TeaserFlashView
                scenario={activePlayScenario}
                config={resolvedConfig}
                allConfigs={scenarios}
                durationSec={activeEndingDurationSec}
                bpm={activeEndingBpm}
                minimalUI={activeEndingMinimalUI}
                loop={playerOptions.loop && !isAllModeActive}
                onClose={handleClosePlayer}
              />
            ) : activeEndingVariant === 'mv' ? (
              <MvModeView
                scenario={activePlayScenario}
                config={resolvedConfig}
                allConfigs={scenarios}
                durationSec={activeEndingDurationSec}
                bpm={resolvedMvBpm}
                minimalUI={activeEndingMinimalUI}
                loop={playerOptions.loop && !isAllModeActive}
                onClose={handleClosePlayer}
              />
            ) : (
              <EndingModeView
                scenario={activePlayScenario}
                config={resolvedConfig}
                allConfigs={scenarios}
                durationSec={activeEndingDurationSec}
                minimalUI={activeEndingMinimalUI}
                loop={playerOptions.loop && !isAllModeActive}
                onClose={handleClosePlayer}
              />
            )
          ) : (
            <AdventureGameView
              scenario={activePlayScenario}
              config={resolvedConfig}
              allConfigs={scenarios}
              cinemaMode={effectiveCinemaMode}
              titleCardVariant={activeAvantDurationSec !== null ? 'translucent-brief' : 'solid'}
              minimalUI={effectiveStoryMinimalUI}
              skipIntro={effectiveStorySkipIntro}
              initialAutoplay={effectiveStoryAutoplay}
              initialMuted={playerOptions.initialMuted}
              loop={isAllModeActive ? false : playerOptions.loop}
              suppressFinishMarker={isAllModeActive}
              onStoryComplete={isAllModeActive ? () => setAllModePhase('ending') : undefined}
              onClose={handleClosePlayer}
              onContinue={(nextUrl) => {
                 setActivePlayScenario(null);
                 setIntegrationBlogUrl(nextUrl);
                 fetchScenarioFromUrl(nextUrl);
              }}
            />
          )
        )}
      </AnimatePresence>

      {/* Full-screen Loading Overlay for URL Proxy fetching */}
      <AnimatePresence>
        {isLoadingUrl && !urlFetchError && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-md px-4"
          >
            <div className="bg-white p-8 rounded-2xl shadow-2xl flex flex-col items-center gap-5 max-w-sm w-full text-center border border-zinc-100 animate-fade-in">
              <div className="relative flex items-center justify-center">
                <div className="w-16 h-16 border-4 border-emerald-100 border-t-emerald-600 rounded-full animate-spin"></div>
                <Compass className="w-6 h-6 text-emerald-600 absolute animate-pulse" />
              </div>
              <div className="space-y-2">
                <p className="text-base font-black text-zinc-900 tracking-tight">シナリオを読み込んでいます...</p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  外部ブログの記事から会話劇プログラムを抽出しています。しばらくお待ちください。
                </p>
              </div>
              <div className="w-full bg-zinc-100 h-1.5 rounded-full overflow-hidden relative">
                <div className="absolute top-0 bottom-0 left-0 bg-emerald-500 rounded-full animate-progress-bar w-[60%]"></div>
              </div>
              <div className="text-[9.5px] text-zinc-400 font-bold">
                ※CORS制限とモバイル転送の自動迂回処理を実行中
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-screen Error & Diagnostic Log Overlay */}
      <AnimatePresence>
        {urlFetchError && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 backdrop-blur-md px-4 overflow-y-auto py-8"
          >
            <div className="bg-white p-6 md:p-8 rounded-2xl shadow-2xl flex flex-col items-center gap-5 max-w-xl w-full text-center border border-red-100 my-auto">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Info className="w-6 h-6 stroke-[2.5]" />
              </div>
              
              <div className="space-y-1.5">
                <p className="text-lg font-black text-red-600 tracking-tight">シナリオの取得に失敗しました</p>
                <p className="text-xs text-zinc-650 leading-relaxed text-left bg-red-50/50 p-3.5 rounded-xl border border-red-100/60 font-medium">
                  {urlFetchError}
                </p>
              </div>

              {/* Real-time Loading Steps Log */}
              {fetchLogs.length > 0 && (
                <div className="w-full mt-2 text-left bg-zinc-950 border border-zinc-900 rounded-xl p-3.5 space-y-2 shadow-inner">
                  <div className="flex items-center justify-between pb-1 border-b border-zinc-805 text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                    <span>障害解析デバッグログ</span>
                    <span className="text-red-500 font-mono">FAILED</span>
                  </div>
                  <div className="font-mono text-[10.5px] max-h-40 overflow-y-auto space-y-1 pr-1 text-zinc-350 select-text leading-normal scrollbar-thin scrollbar-thumb-zinc-800">
                    {fetchLogs.map((log, index) => {
                      let cls = "text-zinc-400";
                      if (log.includes('成功') || log.includes('Succeeded') || log.includes('大成功')) cls = "text-emerald-400 font-semibold";
                      if (log.includes('失敗') || log.includes('failed') || log.includes('Error') || log.includes('警告') || log.includes('エラー')) cls = "text-red-400 font-semibold";
                      if (log.includes('[Backend]')) cls = "text-blue-400";
                      return (
                        <div key={index} className={`whitespace-pre-wrap break-all ${cls}`}>
                          {log}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex gap-3 w-full mt-2">
                <button
                  onClick={() => {
                    setUrlFetchError(null);
                    setIsLoadingUrl(false);
                  }}
                  className="flex-1 py-3 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-subtle"
                >
                  閉じる
                </button>
                <button
                  onClick={() => {
                    setUrlFetchError(null);
                    const retryTarget = lastFetchedUrl || integrationBlogUrl;
                    if (retryTarget) fetchScenarioFromUrl(retryTarget);
                  }}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-md inline-flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>再試行する</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!isEmbedLinkGenerator && (
        <footer className="bg-white border-t border-zinc-200 py-6 text-center text-xs text-zinc-400 mt-auto">
          <p>© 2026 VisuNov（ビジュノベ）. All rights reserved.</p>
        </footer>
      )}
    </div>
  );
}
