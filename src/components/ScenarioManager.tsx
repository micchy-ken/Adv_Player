/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { ScenarioConfig } from '../types';
import { ExternalPackEntry } from '../utils/assetPack';
import { OptimizedImage } from './OptimizedImage';
import {
  Download,
  Users,
  Image as ImageIcon,
  Package,
  Check,
  Copy,
  Maximize2,
  X,
} from 'lucide-react';

interface ScenarioManagerProps {
  scenarios: Record<string, ScenarioConfig>;
  onUpdateScenarios?: (updated: Record<string, ScenarioConfig>) => void;
  externalPackUrls?: string[];
  externalPackStatuses?: Record<string, ExternalPackEntry>;
  externalScenarioIds?: string[];
  onAddExternalPack?: (
    url: string
  ) => Promise<{ ok: boolean; error?: string; scenarioIds?: string[] }>;
  onRemoveExternalPack?: (url: string) => void;
  onRefreshExternalPack?: (
    url: string
  ) => Promise<{ ok: boolean; error?: string; scenarioIds?: string[] }>;
}

interface PreviewTarget {
  title: string;
  categoryLabel: string;
  imageUrl: string;
  downloadName: string;
}

export default function ScenarioManager({
  scenarios,
  externalScenarioIds = [],
}: ScenarioManagerProps) {
  const scenarioIds = useMemo(() => Object.keys(scenarios), [scenarios]);
  const [selectedId, setSelectedId] = useState<string>(() => scenarioIds[0] || '');
  const [activeSection, setActiveSection] = useState<'characters' | 'scenes' | 'items'>(
    'characters'
  );
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [previewDimensions, setPreviewDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const effectiveSelectedId =
    selectedId && scenarios[selectedId] ? selectedId : scenarioIds[0] || '';
  const activeScenario: ScenarioConfig | undefined = scenarios[effectiveSelectedId];

  // Close preview modal on Escape key
  useEffect(() => {
    if (!previewTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewTarget]);

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(id);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  const openOriginalPreview = (
    title: string,
    categoryLabel: string,
    imageUrl: string
  ) => {
    if (!imageUrl) return;
    const safeFileBase = `${effectiveSelectedId}_${title}`.replace(/[\\/:*?"<>|]/g, '_');
    setPreviewDimensions(null);
    setPreviewTarget({
      title,
      categoryLabel,
      imageUrl,
      downloadName: `${safeFileBase}.jpg`,
    });
  };

  const triggerDownload = (imageUrl: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = fileName;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const charactersList = activeScenario ? Object.values(activeScenario.characters || {}) : [];
  const scenesList = activeScenario ? Object.entries(activeScenario.scenes || {}) : [];
  const itemsList = activeScenario ? Object.values(activeScenario.items || {}) : [];

  return (
    <div className="p-4 md:p-6 space-y-6" id="scenario-manager-root">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Read-only Scenario Asset List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-zinc-900">シナリオアセット一覧</h2>
            <span className="text-[11px] font-mono text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md">
              {scenarioIds.length}件
            </span>
          </div>

          <div className="space-y-1.5 max-h-[640px] overflow-y-auto pr-1">
            {scenarioIds.map((id) => {
              const cfg = scenarios[id];
              const isSelected = id === effectiveSelectedId;
              const isExt = externalScenarioIds.includes(id);
              const charCount = Object.keys(cfg.characters || {}).length;
              const sceneCount = Object.keys(cfg.scenes || {}).length;
              const itemCount = Object.keys(cfg.items || {}).length;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedId(id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-purple-50 border-purple-300 text-purple-950 shadow-xs'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black truncate">{cfg.name || id}</span>
                    {isExt && (
                      <span className="text-[9px] font-bold bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded shrink-0">
                        外部
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-500 mt-1 flex items-center gap-2 font-mono">
                    <span>キャラ:{charCount}</span>
                    <span>背景:{sceneCount}</span>
                    <span>アイテム:{itemCount}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Content Area: Asset Gallery & Original Image Viewer */}
        <section className="lg:col-span-8 xl:col-span-9 bg-white border border-zinc-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-6">
          {activeScenario ? (
            <>
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200">
                <div>
                  <h3 className="text-lg font-black text-zinc-900">
                    【{activeScenario.id}】
                  </h3>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    画像をクリックすると原本の高解像度画像を拡大表示・ダウンロードできます。
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(`【${activeScenario.id}】`, `tag-${activeScenario.id}`)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-xs font-bold cursor-pointer transition-colors self-start sm:self-auto"
                >
                  {copiedKey === `tag-${activeScenario.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>コピーしました</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>アセットタグをコピー</span>
                    </>
                  )}
                </button>
              </div>

              {/* Sub-navigation Tabs */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('characters')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeSection === 'characters'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  キャラクター ({charactersList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('scenes')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeSection === 'scenes'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  シーン・背景 ({scenesList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('items')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeSection === 'items'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  アイテム ({itemsList.length})
                </button>
              </div>

              {/* Section: Characters */}
              {activeSection === 'characters' && (
                charactersList.length === 0 ? (
                  <div className="text-center py-10 text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                    キャラクターが登録されていません。
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {charactersList.map((char) => {
                      const copyId = `char-${char.key}`;
                      return (
                        <div
                          key={char.key}
                          className="border border-zinc-200 rounded-xl overflow-hidden bg-white flex flex-col group"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openOriginalPreview(char.displayName || char.key, 'キャラクター', char.avatarUrl)
                            }
                            disabled={!char.avatarUrl}
                            className="relative aspect-[3/4] bg-zinc-100 overflow-hidden cursor-pointer disabled:cursor-default text-left"
                            title="クリックして原本（高解像度）を表示"
                          >
                            {char.avatarUrl ? (
                              <>
                                <OptimizedImage
                                  src={char.avatarUrl}
                                  alt={char.displayName || char.key}
                                  optimizeOptions={{ maxWidth: 360, maxHeight: 480, quality: 0.82 }}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                                  <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1">
                                    <Maximize2 className="w-3 h-3" />
                                    原本を拡大
                                  </span>
                                </div>
                              </>
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-400 text-[10px]">
                                No Image
                              </div>
                            )}
                          </button>

                          <div className="p-2.5 flex items-center justify-between gap-1.5 border-t border-zinc-100">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                                style={{ backgroundColor: char.color || '#6366f1' }}
                              />
                              <span className="text-xs font-black text-zinc-900 truncate">
                                {char.key}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`${char.key}:`, copyId)}
                              className="p-1.5 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 rounded-md cursor-pointer shrink-0 transition-colors"
                              title={`「${char.key}:」をコピー`}
                            >
                              {copiedKey === copyId ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {/* Section: Scenes */}
              {activeSection === 'scenes' && (
                scenesList.length === 0 ? (
                  <div className="text-center py-10 text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                    シーン（背景）が登録されていません。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {scenesList.map(([sceneName, sceneUrl]) => {
                      const copyId = `scene-${sceneName}`;
                      return (
                        <div
                          key={sceneName}
                          className="border border-zinc-200 rounded-xl overflow-hidden bg-white flex flex-col group"
                        >
                          <button
                            type="button"
                            onClick={() => openOriginalPreview(sceneName, 'シーン・背景', sceneUrl)}
                            className="relative aspect-video bg-zinc-900 overflow-hidden cursor-pointer text-left"
                            title="クリックして原本（高解像度）を表示"
                          >
                            <OptimizedImage
                              src={sceneUrl}
                              alt={sceneName}
                              optimizeOptions={{ maxWidth: 640, maxHeight: 360, quality: 0.82 }}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                                <Maximize2 className="w-3.5 h-3.5" />
                                原本を拡大
                              </span>
                            </div>
                          </button>

                          <div className="p-3 flex items-center justify-between gap-2 border-t border-zinc-100">
                            <span className="text-xs font-black text-zinc-900 truncate">
                              {sceneName}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`【シーン:${sceneName}】`, copyId)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-md cursor-pointer shrink-0 transition-colors"
                              title={`「【シーン:${sceneName}】」をコピー`}
                            >
                              {copiedKey === copyId ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>コピー済</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>タグコピー</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {/* Section: Items */}
              {activeSection === 'items' && (
                itemsList.length === 0 ? (
                  <div className="text-center py-10 text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                    このアセットにはまだアイテムが登録されていません。
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {itemsList.map((item) => {
                      const copyId = `item-${item.key}`;
                      return (
                        <div
                          key={item.key}
                          className="border border-zinc-200 rounded-xl overflow-hidden bg-white flex flex-col group"
                        >
                          <button
                            type="button"
                            onClick={() => openOriginalPreview(item.name, 'アイテム', item.imageUrl)}
                            className="relative aspect-square bg-zinc-50 overflow-hidden cursor-pointer p-2 text-left"
                            title="クリックして原本（高解像度）を表示"
                          >
                            <OptimizedImage
                              src={item.imageUrl}
                              alt={item.name}
                              optimizeOptions={{ maxWidth: 360, maxHeight: 360, quality: 0.85 }}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1">
                                <Maximize2 className="w-3 h-3" />
                                原本を拡大
                              </span>
                            </div>
                          </button>

                          <div className="p-2.5 flex items-center justify-between gap-1.5 border-t border-zinc-100">
                            <span className="text-xs font-black text-zinc-900 truncate">
                              {item.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(`【アイテム:${item.name}】`, copyId)}
                              className="p-1.5 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 rounded-md cursor-pointer shrink-0 transition-colors"
                              title={`「【アイテム:${item.name}】」をコピー`}
                            >
                              {copiedKey === copyId ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </>
          ) : (
            <div className="text-center py-12 text-sm text-zinc-400">
              左のリストからアセットを選択してください。
            </div>
          )}
        </section>
      </div>

      {/* Original High-Resolution Image Lightbox Modal */}
      {previewTarget && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
          onClick={() => setPreviewTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label={previewTarget.title}
        >
          <div
            className="bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold bg-purple-600/30 text-purple-200 border border-purple-500/40 px-2 py-0.5 rounded">
                    {previewTarget.categoryLabel}・原本
                  </span>
                  {previewDimensions && (
                    <span className="text-[11px] font-mono text-zinc-400">
                      {previewDimensions.width} × {previewDimensions.height} px
                    </span>
                  )}
                </div>
                <h4 className="text-sm sm:text-base font-black text-white truncate mt-1">
                  {previewTarget.title}
                </h4>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(previewTarget.imageUrl, previewTarget.downloadName)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>原本を保存</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="p-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-xl cursor-pointer transition-colors"
                  title="閉じる (ESC)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Full-Resolution Original Image Display */}
            <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center bg-zinc-950/60">
              <OptimizedImage
                src={previewTarget.imageUrl}
                alt={previewTarget.title}
                useOriginal={true}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth && img.naturalHeight) {
                    setPreviewDimensions({
                      width: img.naturalWidth,
                      height: img.naturalHeight,
                    });
                  }
                }}
                className="max-w-full max-h-[74dvh] object-contain rounded-xl shadow-2xl border border-white/10"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
