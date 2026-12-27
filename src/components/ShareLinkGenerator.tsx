/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Check, Play, Link2, Sparkles, X, FileText, ArrowRight, Film } from 'lucide-react';
import {
  buildPlaybackLinks,
  DEFAULT_NOTE_USERNAME,
  GeneratedPlaybackLinks,
} from '../utils/urlCodec';

interface ShareLinkGeneratorProps {
  articleUrl: string;
  onArticleUrlChange: (url: string) => void;
  appBaseUrl: string;
  cinemaQuerySuffix: string;
  cinemaMode?: boolean;
  onCinemaModeChange?: (enabled: boolean) => void;
  onTestFetch?: (url: string) => void;
  onTestEndingFetch?: (url: string) => void;
  endingTestLabel?: string;
  variant?: 'top' | 'integration' | 'compact';
  noteUsername?: string;
  onNoteUsernameChange?: (username: string) => void;
  onLinksChange?: (links: GeneratedPlaybackLinks | null) => void;
  onCopyText?: (text: string, key: CopyKey) => void;
}

export type CopyKey = 'rich' | 'standard' | 'note' | 'publicUrl';

export default function ShareLinkGenerator({
  articleUrl,
  onArticleUrlChange,
  appBaseUrl,
  cinemaQuerySuffix,
  cinemaMode,
  onCinemaModeChange,
  onTestFetch,
  onTestEndingFetch,
  endingTestLabel = 'EDテスト',
  variant = 'top',
  noteUsername = DEFAULT_NOTE_USERNAME,
  onNoteUsernameChange,
  onLinksChange,
  onCopyText,
}: ShareLinkGeneratorProps) {
  const [copiedKey, setCopiedKey] = useState<CopyKey | null>(null);

  const links = useMemo(
    () => buildPlaybackLinks(articleUrl, appBaseUrl, cinemaQuerySuffix, noteUsername),
    [articleUrl, appBaseUrl, cinemaQuerySuffix, noteUsername]
  );

  useEffect(() => {
    onLinksChange?.(links);
  }, [links, onLinksChange]);

  const handleCopyLink = async (text: string, key: CopyKey) => {
    if (!text) return;
    onCopyText?.(text, key);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const isCompact = variant === 'compact';
  const isValidInput = Boolean(links && /^https?:\/\//i.test(links.normalizedArticleUrl));
  const previewRichUrl = links?.richCardUrl || `${appBaseUrl}?u=...${cinemaQuerySuffix}`;

  const containerClass =
    variant === 'top'
      ? 'bg-white border border-zinc-200 rounded-2xl p-5 md:p-6 shadow-sm space-y-4'
      : variant === 'compact'
        ? 'bg-transparent p-1 space-y-3'
        : 'bg-white border border-zinc-200 rounded-xl p-4 space-y-3.5';

  return (
    <div className={containerClass} id={variant === 'top' ? 'top-link-generator' : 'integration-link-generator'}>
      {variant === 'top' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-black text-zinc-900 tracking-tight">
                再生リンク生成
              </h2>
              <p className="text-[11px] text-zinc-500">
                記事URL（noteの下書きURLも可）を貼り付けると、公開用アドレスへ自動変換して再生リンクを生成します
              </p>
            </div>
          </div>
          {onCinemaModeChange ? (
            <label className="inline-flex items-center gap-2 bg-zinc-50 hover:bg-emerald-50/70 border border-zinc-200 px-2.5 py-1.5 rounded-lg cursor-pointer shrink-0 select-none transition-colors">
              <input
                type="checkbox"
                checked={Boolean(cinemaMode)}
                onChange={(e) => onCinemaModeChange(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
              />
              <span className="text-[11px] font-bold text-zinc-800">シネマモード</span>
              <span className="text-[10px] font-mono text-emerald-700">+mode=cinema</span>
            </label>
          ) : cinemaQuerySuffix ? (
            <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md shrink-0">
              +mode=cinema
            </span>
          ) : null}
        </div>
      )}

      {/* Article URL Input Row */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <label className="block text-[10px] font-black uppercase text-zinc-500">
            {isCompact
              ? 'note 下書きURL / 記事URL（入力すると公開URLへ変換し予約文字へ代入）'
              : variant === 'top'
                ? 'ブログ・note記事 URL（下書きURLも自動変換）'
                : '連携させたい実際のブログ・note記事 URL（下書きURLも自動変換）'}
          </label>
          {isCompact && onCinemaModeChange && (
            <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-zinc-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(cinemaMode)}
                onChange={(e) => onCinemaModeChange(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-600 rounded cursor-pointer"
              />
              <span>シネマモード (+mode=cinema)</span>
            </label>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type="url"
              value={articleUrl}
              onChange={(e) => onArticleUrlChange(e.target.value)}
              className="w-full text-xs pl-3 pr-8 py-2.5 border border-zinc-200 rounded-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 bg-white transition-all"
              placeholder="https://editor.note.com/notes/記事ID/edit/ または記事URLを貼り付け"
              id={variant === 'top' ? 'input-top-article-url' : 'input-integration-article-url'}
            />
            {articleUrl && (
              <button
                type="button"
                onClick={() => onArticleUrlChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 rounded cursor-pointer"
                title="入力をクリア"
                aria-label="入力をクリア"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {onTestFetch && !isCompact && (
            <button
              type="button"
              disabled={!isValidInput}
              onClick={() => {
                if (links) onTestFetch(links.normalizedArticleUrl);
              }}
              className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed text-white font-bold text-xs rounded-lg transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>テスト読込</span>
            </button>
          )}
          {onTestEndingFetch && !isCompact && (
            <button
              type="button"
              disabled={!isValidInput}
              onClick={() => {
                if (links) onTestEndingFetch(links.normalizedArticleUrl);
              }}
              className={`px-3.5 py-2.5 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed text-white font-bold text-xs rounded-lg transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap ${
                endingTestLabel.startsWith('MV')
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
              title="このURLの記事をエンディング（またはBPM指定時はMV）モードでテスト再生します"
            >
              <Film className="w-3.5 h-3.5" />
              <span>{endingTestLabel}</span>
            </button>
          )}
        </div>

        {/* Auto-conversion Banner for note.com Draft URLs */}
        {links?.wasConvertedFromNoteDraft && (
          <div className="mt-2.5 bg-emerald-50/80 border border-emerald-200 rounded-xl p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>note下書きURLを公開アドレスへ自動変換しました</span>
              </div>
              {onNoteUsernameChange && (
                <label className="flex items-center gap-1.5 text-[10.5px] text-emerald-900 font-semibold">
                  <span>noteユーザー名:</span>
                  <input
                    type="text"
                    value={noteUsername}
                    onChange={(e) => onNoteUsernameChange(e.target.value)}
                    placeholder={DEFAULT_NOTE_USERNAME}
                    className="w-28 font-mono text-[11px] px-2 py-0.5 rounded border border-emerald-300 bg-white text-zinc-800 focus:outline-none focus:border-emerald-500"
                    aria-label="noteユーザー名"
                  />
                </label>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/90 border border-emerald-200/80 rounded-lg px-2.5 py-1.5">
              <span className="font-mono text-[11px] text-emerald-950 break-all select-all">
                {links.normalizedArticleUrl}
              </span>
              <button
                type="button"
                onClick={() => handleCopyLink(links.normalizedArticleUrl, 'publicUrl')}
                className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold transition-all shrink-0 flex items-center justify-center gap-1 cursor-pointer ${
                  copiedKey === 'publicUrl'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
                }`}
              >
                {copiedKey === 'publicUrl' ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>コピー済</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>公開URLをコピー</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[10.5px] text-emerald-800/80 leading-relaxed">
              ※公開前の下書き記事は「テスト読込」できませんが、下で生成された再生リンクは記事を公開した瞬間からそのまま再生できます。
            </p>
          </div>
        )}
      </div>

      {/* Primary Generated Output: Rich Card Link (?u=Base64) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase text-emerald-700 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>リッチカード用リンク（推奨・URLセーフBase64形式）</span>
          </span>
          {links?.noteId && (
            <span className="text-[10px] font-mono text-zinc-500">
              note記事ID検出: <strong className="text-zinc-700">{links.noteId}</strong>
            </span>
          )}
        </div>

        <div className="bg-zinc-50 p-2.5 rounded-xl border border-zinc-200 font-mono text-[11px] text-zinc-700 break-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className={`select-all flex-1 leading-relaxed ${isValidInput ? 'text-zinc-800' : 'text-zinc-400'}`}>
            {previewRichUrl}
          </span>
          <button
            type="button"
            disabled={!isValidInput || !links}
            onClick={() => links && handleCopyLink(links.richCardUrl, 'rich')}
            className={`px-3.5 py-2 rounded-lg font-sans font-bold text-xs transition-all shrink-0 flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed ${
              copiedKey === 'rich'
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
            }`}
            title="リッチカード用リンク (?u=...) をコピー"
          >
            {copiedKey === 'rich' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>コピーしました</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>リッチカード用リンクをコピー</span>
              </>
            )}
          </button>
        </div>

        {/* Auxiliary Copy Buttons: Standard (?url=...) & note Short (?n=...) */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={!isValidInput || !links}
            onClick={() => links && handleCopyLink(links.standardUrl, 'standard')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              copiedKey === 'standard'
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white hover:bg-zinc-100 text-zinc-700 border-zinc-300'
            }`}
            title={links?.standardUrl || '通常リンク (?url=...) をコピー'}
          >
            {copiedKey === 'standard' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>通常リンクをコピーしました</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-zinc-500" />
                <span>通常リンク（?url=...）をコピー</span>
              </>
            )}
          </button>

          {links?.noteShortUrl && (
            <button
              type="button"
              onClick={() => handleCopyLink(links.noteShortUrl!, 'note')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                copiedKey === 'note'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
              }`}
              title={links.noteShortUrl}
            >
              {copiedKey === 'note' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>note短縮リンクをコピーしました</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>note短縮リンク（?n={links.noteId}）をコピー</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Show note short URL preview subtly when detected */}
        {links?.noteShortUrl && (
          <div className="text-[10.5px] font-mono text-zinc-500 bg-blue-50/50 border border-blue-100 rounded-lg px-2.5 py-1.5 break-all">
            <span className="font-sans font-bold text-blue-700 mr-1.5">note短縮:</span>
            <span className="select-all text-zinc-700">{links.noteShortUrl}</span>
          </div>
        )}
      </div>
    </div>
  );
}
