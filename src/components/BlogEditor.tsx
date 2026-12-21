/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useMemo, useState } from 'react';
import { BlogItem, ParsedScenario, ScenarioConfig } from '../types';
import { parseBlogContent } from '../utils/parser';
import { FileText, Play, BookOpen, HelpCircle, Film } from 'lucide-react';
import ShareLinkGenerator from './ShareLinkGenerator';

interface BlogEditorProps {
  blogs: BlogItem[];
  selectedBlogId: string;
  onSelectBlog: (id: string) => void;
  onUpdateBlog: (id: string, updated: Partial<BlogItem>) => void;
  onCreateBlog: () => void;
  onPlayScenario: (scenario: ParsedScenario) => void;
  onPlayEndingScenario?: (scenario: ParsedScenario, durationSec: number, bpm: number | null) => void;
  onPlayAllScenario?: (scenario: ParsedScenario, durationSec: number, bpm: number | null) => void;
  scenarios: Record<string, ScenarioConfig>;
  shareArticleUrl: string;
  onShareArticleUrlChange: (url: string) => void;
  appBaseUrl: string;
  cinemaQuerySuffix: string;
  onTestFetchUrl: (url: string) => void;
  onTestEndingFetchUrl?: (url: string, durationSec: number, bpm: number | null) => void;
  noteUsername?: string;
  onNoteUsernameChange?: (username: string) => void;
}

export default function BlogEditor({
  blogs,
  selectedBlogId,
  onSelectBlog,
  onUpdateBlog,
  onCreateBlog,
  onPlayScenario,
  onPlayEndingScenario,
  onPlayAllScenario,
  scenarios,
  shareArticleUrl,
  onShareArticleUrlChange,
  appBaseUrl,
  cinemaQuerySuffix,
  onTestFetchUrl,
  onTestEndingFetchUrl,
  noteUsername,
  onNoteUsernameChange,
}: BlogEditorProps) {
  const [endingTestDuration, setEndingTestDuration] = useState<number>(45);
  const [endingTestBpm, setEndingTestBpm] = useState<string>('');

  const currentBlog = useMemo(() => {
    return blogs.find((b) => b.id === selectedBlogId) || blogs[0];
  }, [blogs, selectedBlogId]);

  const parsedScenarios = useMemo(() => {
    if (!currentBlog) return [];
    return parseBlogContent(currentBlog.content);
  }, [currentBlog]);

  const safeDuration = Number.isFinite(endingTestDuration) && endingTestDuration > 0
    ? Math.max(5, Math.min(600, endingTestDuration))
    : 45;

  const trimmedBpm = endingTestBpm.trim();
  const parsedBpm = trimmedBpm !== '' ? Number(trimmedBpm) : NaN;
  const safeBpm: number | null =
    Number.isFinite(parsedBpm) && parsedBpm > 0
      ? Math.max(40, Math.min(300, parsedBpm))
      : null;

  const isAvantTier = safeDuration <= 8;
  const isTeaserTier = safeDuration <= 15;
  const isFullMvTier = safeDuration >= 61;
  const endingShareLabel = isAvantTier
    ? safeBpm !== null
      ? `アバン (${safeBpm})`
      : 'アバンテスト'
    : isTeaserTier
      ? safeBpm !== null
        ? `フラッシュ (${safeBpm})`
        : 'フラッシュテスト'
      : isFullMvTier
        ? `フルMV (${safeBpm ?? 128})`
        : safeBpm !== null
          ? `MVテスト (${safeBpm})`
          : 'EDテスト';

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-6 p-4 md:p-6" id="blog-editor-root">
      {/* Top-screen Playback Link Generator (?u= Base64, ?url=, ?n=) */}
      <ShareLinkGenerator
        articleUrl={shareArticleUrl}
        onArticleUrlChange={onShareArticleUrlChange}
        appBaseUrl={appBaseUrl}
        cinemaQuerySuffix={cinemaQuerySuffix}
        onTestFetch={onTestFetchUrl}
        onTestEndingFetch={
          onTestEndingFetchUrl
            ? (url) => onTestEndingFetchUrl(url, safeDuration, safeBpm)
            : undefined
        }
        endingTestLabel={endingShareLabel}
        variant="top"
        noteUsername={noteUsername}
        onNoteUsernameChange={onNoteUsernameChange}
      />

      {/* Editor & Scenario Play Area */}
      <div className="flex flex-col gap-6 bg-white border border-zinc-200 rounded-2xl p-5 md:p-8 shadow-sm" id="blog-editor-main">
        {currentBlog ? (
          <>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              {parsedScenarios.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {parsedScenarios.map((scenario) => {
                    const config = scenarios[scenario.id];
                    const matchedName = config ? config.name : `カスタム(${scenario.id})`;
                    return (
                      <React.Fragment key={scenario.id}>
                        <button
                          onClick={() => onPlayScenario(scenario)}
                          className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-xs hover:shadow transition-all cursor-pointer transform hover:-translate-y-0.5 whitespace-nowrap"
                          id={`btn-play-scenario-${scenario.id}`}
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>{scenario.title || matchedName} を再生</span>
                        </button>
                        {onPlayEndingScenario && (
                          <div className="flex flex-wrap items-center gap-1.5 bg-zinc-50 border border-zinc-200 rounded-xl p-1">
                            <label className="flex items-center gap-1 pl-2 text-[11px] font-semibold text-zinc-600 whitespace-nowrap">
                              <input
                                type="number"
                                min={5}
                                max={600}
                                value={endingTestDuration}
                                onChange={(e) => setEndingTestDuration(Number(e.target.value))}
                                className="w-12 text-center font-mono tabular-nums text-xs py-1 px-1 rounded-md border border-zinc-200 bg-white text-zinc-800 focus:outline-none focus:border-indigo-500"
                                aria-label="エンディング再生秒数"
                              />
                              <span>秒</span>
                            </label>
                            <label
                              className="flex items-center gap-1 pl-1 text-[11px] font-semibold text-zinc-600 whitespace-nowrap"
                              title="8秒以下=アバン（キャスト省略・ラストに制作・著作 Towaz スラムイン・最短5秒）/ 9〜15秒=超高速フラッシュ / 16〜60秒=通常ED（BPM入力でMV）/ 61秒以上=フルMV（空欄時はBPM128）"
                            >
                              <span className="text-[10px] font-mono text-zinc-500">BPM</span>
                              <input
                                type="number"
                                min={40}
                                max={300}
                                placeholder="任意"
                                value={endingTestBpm}
                                onChange={(e) => setEndingTestBpm(e.target.value)}
                                className="w-16 text-center font-mono tabular-nums text-xs py-1 px-1 rounded-md border border-zinc-200 bg-white text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-rose-500"
                                aria-label="MV・ティザー用BPM（tmpオプション）"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => onPlayEndingScenario(scenario, safeDuration, safeBpm)}
                              className={`flex items-center gap-1.5 text-xs text-white font-bold py-2 px-3.5 rounded-lg shadow-xs transition-all cursor-pointer whitespace-nowrap ${
                                isTeaserTier
                                  ? 'bg-amber-600 hover:bg-amber-700'
                                  : isFullMvTier || safeBpm !== null
                                    ? 'bg-rose-600 hover:bg-rose-700'
                                    : 'bg-indigo-600 hover:bg-indigo-700'
                              }`}
                              id={`btn-test-ending-${scenario.id}`}
                              title={
                                isAvantTier
                                  ? `${safeDuration}秒のアバン用フラッシュ（ラストに「制作・著作 Towaz」スラムイン・最短5秒）をテスト再生します`
                                  : isTeaserTier
                                    ? safeBpm !== null
                                      ? `${safeDuration}秒・BPM ${safeBpm}同期の超高速フラッシュモードをテスト再生します`
                                      : `${safeDuration}秒の超高速フラッシュ・ティザーモード（15秒以下自動判定）をテスト再生します`
                                    : isFullMvTier
                                      ? `${safeDuration}秒・BPM ${safeBpm ?? 128}のフルバージョンMV（5フェーズ構成）をテスト再生します`
                                      : safeBpm !== null
                                        ? `BPM ${safeBpm}（tmp=${safeBpm}）のMVモードでテスト再生します`
                                        : 'アニメED風のエンディングモード（mode=ending）をテスト再生します'
                              }
                            >
                              <Film className="w-3.5 h-3.5" />
                              <span>
                                {isAvantTier
                                  ? 'アバンテスト'
                                  : isTeaserTier
                                    ? 'フラッシュテスト'
                                    : isFullMvTier
                                      ? 'フルMVテスト'
                                      : safeBpm !== null
                                        ? 'MVテスト再生'
                                        : 'EDテスト再生'}
                              </span>
                            </button>
                            {onPlayAllScenario && (
                              <button
                                type="button"
                                onClick={() => onPlayAllScenario(scenario, safeDuration, safeBpm)}
                                className="flex items-center gap-1.5 text-xs bg-zinc-800 hover:bg-zinc-900 text-white font-bold py-2 px-3 rounded-lg shadow-xs transition-all cursor-pointer whitespace-nowrap"
                                id={`btn-test-all-${scenario.id}`}
                                title={
                                  isAvantTier
                                    ? `本編から${safeDuration}秒のアバン演出（クレジット省略）まで連続再生します（mode=all）`
                                    : isTeaserTier
                                      ? `本編から${safeDuration}秒の超高速フラッシュ演出まで連続再生します（mode=all）`
                                      : isFullMvTier
                                        ? `本編から${safeDuration}秒のフルバージョンMV演出まで連続再生します（mode=all）`
                                        : safeBpm !== null
                                          ? `本編からBPM ${safeBpm}のMV演出まで連続再生します（mode=all&tmp=${safeBpm}）`
                                          : '本編からエンディング演出まで連続再生します（mode=all）'
                                }
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>
                                  {isAvantTier
                                    ? '本編+アバン'
                                    : isTeaserTier
                                      ? '本編+フラッシュ'
                                      : isFullMvTier
                                        ? '本編+フルMV'
                                        : safeBpm !== null
                                          ? '本編+MV'
                                          : '本編+ED'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Content Textarea */}
            <div className="flex flex-col notranslate" id="editor-body" translate="no">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-zinc-500" />
                  ブログ本文 (編集可能)
                </span>
                <span className="text-[11px] text-zinc-400 font-mono">
                  {currentBlog.content.length} 文字
                </span>
              </div>
              <textarea
                value={currentBlog.content}
                onChange={(e) => onUpdateBlog(currentBlog.id, { content: e.target.value })}
                placeholder="ここにブログの本文を自由に入力してください。会話パートを挟み込むことでゲーム風UIが起動できるようになります。"
                className="w-full min-h-[380px] text-xs font-mono p-4 rounded-xl border border-zinc-200 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/20 bg-zinc-50/60 hover:bg-zinc-50/30 leading-relaxed text-zinc-800 notranslate"
                style={{ tabSize: 2 }}
                translate="no"
                id="textarea-blog-content"
              />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-zinc-400">
            <BookOpen className="w-12 h-12 mb-3 stroke-1" />
            <p className="text-xs">表示可能なブログ記事がありません。新規作成してください。</p>
          </div>
        )}

        {/* Updated How to Use guide at the bottom of the editor */}
        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 text-xs text-zinc-750 space-y-3" id="editor-instructions-panel">
          <div className="flex items-center gap-1.5 font-bold text-zinc-900 border-b border-zinc-250 pb-2">
            <HelpCircle className="w-4 h-4 text-emerald-600" />
            <span>ビジュノベ（VisuNov）ゲームタグの書き方・再生方法</span>
          </div>
          <p className="leading-relaxed text-[11px] text-zinc-650">
            ブログのHTML編集や文章中に以下の会話劇タグを記述すると、ビジュノベ（VisuNov）が自動で読み取って豪華演出で再生します。
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <span className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider">記述ルール</span>
              <ul className="space-y-2 text-[11px] text-zinc-600">
                <li className="flex items-start gap-2">
                  <span className="bg-emerald-100 text-emerald-800 font-mono font-bold px-1 py-0.5 rounded text-[10.5px] select-all shrink-0">【タイトル】</span>
                  <span className="leading-relaxed">
                    次の行に会話ゲームのタイトル（例: 「佐藤部長の抜き打ちチェック」など）を設定します。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="bg-emerald-100 text-emerald-800 font-mono font-bold px-1 py-0.5 rounded text-[10.5px] select-all shrink-0">【上司と部下】</span>
                  <span className="leading-relaxed">
                    アセット設定済みのシーン名で行を開始し、会話劇を始めます（他には：<code className="bg-zinc-200 px-0.5">【ファンタジー遭遇】</code>、<code className="bg-zinc-200 px-0.5">【幼馴染の図書室】</code>）。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="bg-emerald-100 text-emerald-800 font-mono font-bold px-1 py-0.5 rounded text-[10.5px] select-all shrink-0">役名: 台詞</span>
                  <span className="leading-relaxed">
                    「名前: セリフ」のように記述します（例「部下: おはようございます」）。名前がない行はナレーションになります。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="bg-emerald-100 text-emerald-800 font-mono font-bold px-1 py-0.5 rounded text-[10.5px] select-all shrink-0">【スポット】役名</span>
                  <span className="leading-relaxed">
                    指定したキャラを中央に移動させスポットを当てます。<code className="bg-zinc-200 px-0.5 font-bold">【スポット終了】</code> または他キャラが話すと解除されます。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="bg-emerald-100 text-emerald-800 font-mono font-bold px-1 py-0.5 rounded text-[10.5px] select-all shrink-0">【おわり】</span>
                  <span className="leading-relaxed">
                    または <code className="bg-zinc-200 px-0.5 font-bold">【終了】</code> を記載した時点で、会話ゲームを終了させ地文（ブログ通常文）に戻します。
                  </span>
                </li>
              </ul>
            </div>
            
            <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-2">
              <span className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider">記述例</span>
              <pre className="text-[10.5px] leading-relaxed font-mono text-zinc-700 bg-zinc-50 p-2.5 rounded border overflow-x-auto select-all">
{`【タイトル】
サンプル会話劇（サンプル）

【上司と部下】
上司: 部下さん、よくやってくれたね。

部下: ありがとうございます！
【おわり】`}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
