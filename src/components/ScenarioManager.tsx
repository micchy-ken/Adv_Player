/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef } from 'react';
import { ScenarioConfig, CharacterConfig, ItemConfig } from '../types';
import {
  ExternalPackEntry,
  buildPortableScenarioPack,
  normalizePackPayload,
} from '../utils/assetPack';
import { createOptimizedDataUrl } from '../utils/imageOptimizer';
import { OptimizedImage } from './OptimizedImage';
import {
  Plus,
  Trash2,
  Upload,
  Download,
  RefreshCw,
  Globe,
  Users,
  Image as ImageIcon,
  Package,
  FolderPlus,
  Check,
  AlertCircle,
  ExternalLink,
  Copy,
} from 'lucide-react';

interface ScenarioManagerProps {
  scenarios: Record<string, ScenarioConfig>;
  onUpdateScenarios: (updated: Record<string, ScenarioConfig>) => void;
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

const THEME_COLORS = [
  { value: 'indigo', label: 'インディゴ' },
  { value: 'emerald', label: 'エメラルド' },
  { value: 'amber', label: 'アンバー' },
  { value: 'rose', label: 'ローズ' },
  { value: 'blue', label: 'ブルー' },
  { value: 'pink', label: 'ピンク' },
  { value: 'slate', label: 'スレート' },
];

export default function ScenarioManager({
  scenarios,
  onUpdateScenarios,
  externalPackUrls = [],
  externalPackStatuses = {},
  externalScenarioIds = [],
  onAddExternalPack,
  onRemoveExternalPack,
  onRefreshExternalPack,
}: ScenarioManagerProps) {
  const scenarioIds = useMemo(() => Object.keys(scenarios), [scenarios]);
  const [selectedId, setSelectedId] = useState<string>(() => scenarioIds[0] || '');
  const [activeSection, setActiveSection] = useState<'characters' | 'scenes' | 'items' | 'packs'>(
    'characters'
  );

  // Create new scenario form
  const [newScenarioName, setNewScenarioName] = useState('');

  // Add character form
  const [newCharName, setNewCharName] = useState('');
  const [newCharColor, setNewCharColor] = useState('#6366f1');
  const [newCharPosition, setNewCharPosition] = useState<'left' | 'right' | 'center'>('left');
  const [newCharAvatarUrl, setNewCharAvatarUrl] = useState('');

  // Add scene form
  const [newSceneName, setNewSceneName] = useState('');
  const [newSceneUrl, setNewSceneUrl] = useState('');

  // Add item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemUrl, setNewItemUrl] = useState('');

  // External pack form & feedback
  const [packUrlInput, setPackUrlInput] = useState('');
  const [packMessage, setPackMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isAddingPack, setIsAddingPack] = useState(false);
  const [isExportingPack, setIsExportingPack] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveSelectedId =
    selectedId && scenarios[selectedId] ? selectedId : scenarioIds[0] || '';
  const activeScenario: ScenarioConfig | undefined = scenarios[effectiveSelectedId];
  const isExternalScenario = externalScenarioIds.includes(effectiveSelectedId);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const updateCurrentScenario = (updater: (prev: ScenarioConfig) => ScenarioConfig) => {
    if (!activeScenario) return;
    const nextScenario = updater(activeScenario);
    onUpdateScenarios({
      ...scenarios,
      [effectiveSelectedId]: nextScenario,
    });
  };

  const handleCreateScenario = (e: React.FormEvent) => {
    e.preventDefault();
    const id = newScenarioName.trim();
    if (!id) return;
    if (scenarios[id]) {
      flashNotice(`「${id}」は既に存在します。`);
      setSelectedId(id);
      return;
    }
    const created: ScenarioConfig = {
      id,
      name: id,
      themeColor: 'indigo',
      characters: {},
      scenes: {},
      items: {},
    };
    onUpdateScenarios({
      ...scenarios,
      [id]: created,
    });
    setSelectedId(id);
    setNewScenarioName('');
    flashNotice(`アセット「${id}」を作成しました。`);
  };

  const handleDeleteScenario = (id: string) => {
    if (scenarioIds.length <= 1) {
      flashNotice('最後のアセットは削除できません。');
      return;
    }
    const next = { ...scenarios };
    delete next[id];
    onUpdateScenarios(next);
    const remaining = Object.keys(next);
    setSelectedId(remaining[0] || '');
    flashNotice(`アセット「${id}」を削除しました。`);
  };

  const readAndOptimizeImage = (
    file: File,
    opts: { maxWidth: number; maxHeight: number; quality: number },
    onReady: (dataUrl: string) => void
  ) => {
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const optimized = await createOptimizedDataUrl(reader.result, {
          ...opts,
          format: 'image/webp',
        });
        onReady(optimized);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddCharacter = (e: React.FormEvent) => {
    e.preventDefault();
    const key = newCharName.trim();
    if (!key || !activeScenario) return;
    const newChar: CharacterConfig = {
      key,
      displayName: key,
      avatarUrl: newCharAvatarUrl.trim(),
      color: newCharColor,
      position: newCharPosition,
    };
    updateCurrentScenario((prev) => ({
      ...prev,
      characters: {
        ...prev.characters,
        [key]: newChar,
      },
    }));
    setNewCharName('');
    setNewCharAvatarUrl('');
    flashNotice(`キャラクター「${key}」を追加しました。`);
  };

  const handleUpdateCharacter = (charKey: string, patch: Partial<CharacterConfig>) => {
    updateCurrentScenario((prev) => {
      const existing = prev.characters[charKey];
      if (!existing) return prev;
      return {
        ...prev,
        characters: {
          ...prev.characters,
          [charKey]: { ...existing, ...patch },
        },
      };
    });
  };

  const handleDeleteCharacter = (charKey: string) => {
    updateCurrentScenario((prev) => {
      const nextChars = { ...prev.characters };
      delete nextChars[charKey];
      return { ...prev, characters: nextChars };
    });
    flashNotice(`キャラクター「${charKey}」を削除しました。`);
  };

  const handleAddScene = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSceneName.trim();
    const url = newSceneUrl.trim();
    if (!name || !url || !activeScenario) return;
    updateCurrentScenario((prev) => ({
      ...prev,
      scenes: {
        ...prev.scenes,
        [name]: url,
      },
    }));
    setNewSceneName('');
    setNewSceneUrl('');
    flashNotice(`シーン「${name}」を追加しました。`);
  };

  const handleUpdateScene = (sceneName: string, url: string) => {
    updateCurrentScenario((prev) => ({
      ...prev,
      scenes: {
        ...prev.scenes,
        [sceneName]: url,
      },
    }));
  };

  const handleDeleteScene = (sceneName: string) => {
    updateCurrentScenario((prev) => {
      const nextScenes = { ...prev.scenes };
      delete nextScenes[sceneName];
      return { ...prev, scenes: nextScenes };
    });
    flashNotice(`シーン「${sceneName}」を削除しました。`);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const key = newItemName.trim();
    const imageUrl = newItemUrl.trim();
    if (!key || !imageUrl || !activeScenario) return;
    const item: ItemConfig = {
      key,
      name: key,
      imageUrl,
    };
    updateCurrentScenario((prev) => ({
      ...prev,
      items: {
        ...(prev.items || {}),
        [key]: item,
      },
    }));
    setNewItemName('');
    setNewItemUrl('');
    flashNotice(`アイテム「${key}」を追加しました。`);
  };

  const handleUpdateItem = (itemKey: string, patch: Partial<ItemConfig>) => {
    updateCurrentScenario((prev) => {
      const existing = prev.items?.[itemKey];
      if (!existing) return prev;
      return {
        ...prev,
        items: {
          ...(prev.items || {}),
          [itemKey]: { ...existing, ...patch },
        },
      };
    });
  };

  const handleDeleteItem = (itemKey: string) => {
    updateCurrentScenario((prev) => {
      const nextItems = { ...(prev.items || {}) };
      delete nextItems[itemKey];
      return { ...prev, items: nextItems };
    });
    flashNotice(`アイテム「${itemKey}」を削除しました。`);
  };

  const handleExportPortablePack = async () => {
    if (!activeScenario) return;
    setIsExportingPack(true);
    try {
      const portable = await buildPortableScenarioPack(activeScenario);
      const json = JSON.stringify(portable, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeScenario.id.replace(/[\\/:*?"<>|]/g, '_')}_pack.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flashNotice(`「${activeScenario.id}」を pack.json として書き出しました。`);
    } catch {
      flashNotice('パックの書き出しに失敗しました。');
    } finally {
      setIsExportingPack(false);
    }
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const normalized = normalizePackPayload(parsed, window.location.href);
        const importedIds = Object.keys(normalized);
        if (importedIds.length === 0) {
          flashNotice('有効なアセットデータが見つかりませんでした。');
          return;
        }
        const merged = { ...scenarios };
        for (const [id, cfg] of Object.entries(normalized)) {
          if (merged[id]) {
            merged[id] = {
              ...merged[id],
              ...cfg,
              characters: { ...merged[id].characters, ...cfg.characters },
              scenes: { ...merged[id].scenes, ...cfg.scenes },
              items: { ...(merged[id].items || {}), ...(cfg.items || {}) },
            };
          } else {
            merged[id] = cfg;
          }
        }
        onUpdateScenarios(merged);
        setSelectedId(importedIds[0]);
        flashNotice(`${importedIds.length}件のアセットを読み込みました。`);
      } catch {
        flashNotice('JSONファイルの読み込みに失敗しました。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmitExternalPack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddExternalPack || !packUrlInput.trim()) return;
    setIsAddingPack(true);
    setPackMessage(null);
    const res = await onAddExternalPack(packUrlInput.trim());
    setIsAddingPack(false);
    if (res.ok) {
      setPackUrlInput('');
      setPackMessage({
        type: 'ok',
        text: `読み込み成功: ${(res.scenarioIds || []).join(' / ')}`,
      });
    } else {
      setPackMessage({
        type: 'err',
        text: res.error || '外部パックの読み込みに失敗しました。',
      });
    }
  };

  const charactersList = activeScenario ? Object.values(activeScenario.characters || {}) : [];
  const scenesList = activeScenario ? Object.entries(activeScenario.scenes || {}) : [];
  const itemsList = activeScenario ? Object.values(activeScenario.items || {}) : [];

  return (
    <div className="p-4 md:p-6 space-y-6" id="scenario-manager-root">
      {/* Top Status Notice */}
      {statusNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Scenario Asset List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-zinc-900">シナリオアセット一覧</h2>
            <span className="text-[11px] font-mono text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md">
              {scenarioIds.length}件
            </span>
          </div>

          <form onSubmit={handleCreateScenario} className="flex gap-1.5">
            <input
              type="text"
              value={newScenarioName}
              onChange={(e) => setNewScenarioName(e.target.value)}
              placeholder="新規アセット名（【タグ名】）"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
              title="アセットを作成"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              追加
            </button>
          </form>

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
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

          {/* Import / Export Actions */}
          <div className="pt-3 border-t border-zinc-200 space-y-2">
            <input
              ref={importFileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJsonFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importFileInputRef.current?.click()}
              className="w-full py-2 px-3 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              pack.json を読み込む
            </button>
            <button
              type="button"
              disabled={!activeScenario || isExportingPack}
              onClick={handleExportPortablePack}
              className="w-full py-2 px-3 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {isExportingPack ? '書き出し中...' : '選択中を pack.json で書き出す'}
            </button>
          </div>
        </aside>

        {/* Right Content Area */}
        <section className="lg:col-span-8 xl:col-span-9 bg-white border border-zinc-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-6">
          {activeScenario ? (
            <>
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-black text-zinc-900">
                      【{activeScenario.id}】
                    </h3>
                    {isExternalScenario && (
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                        外部パック読み込み
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    シナリオ本文の冒頭に <code className="bg-zinc-100 px-1.5 py-0.5 rounded font-mono">【{activeScenario.id}】</code> と書くとこのアセットが使われます。
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={activeScenario.themeColor || 'indigo'}
                    onChange={(e) =>
                      updateCurrentScenario((prev) => ({ ...prev, themeColor: e.target.value }))
                    }
                    className="px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg font-bold text-zinc-700"
                    title="テーマカラー"
                  >
                    {THEME_COLORS.map((c) => (
                      <option key={c.value} value={c.value}>
                        テーマ: {c.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDeleteScenario(activeScenario.id)}
                    className="p-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer transition-colors"
                    title="このアセットを削除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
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
                <button
                  type="button"
                  onClick={() => setActiveSection('packs')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeSection === 'packs'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  外部パックURL ({externalPackUrls.length})
                </button>
              </div>

              {/* Section: Characters */}
              {activeSection === 'characters' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleAddCharacter}
                    className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3"
                  >
                    <h4 className="text-xs font-black text-zinc-800">キャラクターを追加</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={newCharName}
                        onChange={(e) => setNewCharName(e.target.value)}
                        placeholder="キャラクター名（話者名）"
                        className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                      />
                      <select
                        value={newCharPosition}
                        onChange={(e) =>
                          setNewCharPosition(e.target.value as 'left' | 'right' | 'center')
                        }
                        className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                      >
                        <option value="left">立ち位置: 左</option>
                        <option value="center">立ち位置: 中央</option>
                        <option value="right">立ち位置: 右</option>
                      </select>
                      <div className="flex items-center gap-2 bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5">
                        <span className="text-[11px] text-zinc-500">名札色</span>
                        <input
                          type="color"
                          value={newCharColor}
                          onChange={(e) => setNewCharColor(e.target.value)}
                          className="w-7 h-6 cursor-pointer border-0 bg-transparent"
                        />
                      </div>
                      <label className="px-3 py-2 bg-white hover:bg-zinc-100 border border-zinc-200 rounded-lg text-xs font-bold text-zinc-700 flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        画像を選択
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              readAndOptimizeImage(
                                f,
                                { maxWidth: 640, maxHeight: 860, quality: 0.84 },
                                setNewCharAvatarUrl
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newCharAvatarUrl}
                        onChange={(e) => setNewCharAvatarUrl(e.target.value)}
                        placeholder="画像URL（または上のボタンからアップロード）"
                        className="flex-1 px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        追加
                      </button>
                    </div>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {charactersList.map((char) => (
                      <div
                        key={char.key}
                        className="border border-zinc-200 rounded-xl p-3.5 bg-white space-y-3 flex flex-col"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-20 rounded-lg bg-zinc-100 border border-zinc-200 overflow-hidden shrink-0">
                            {char.avatarUrl ? (
                              <OptimizedImage
                                src={char.avatarUrl}
                                alt={char.displayName || char.key}
                                optimizeOptions={{ maxWidth: 256, maxHeight: 340, quality: 0.8 }}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-400 text-[10px]">
                                No Image
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-black text-zinc-900 truncate">
                                {char.key}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteCharacter(char.key)}
                                className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                                title="削除"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={char.color || '#6366f1'}
                                onChange={(e) =>
                                  handleUpdateCharacter(char.key, { color: e.target.value })
                                }
                                className="w-6 h-6 rounded cursor-pointer border border-zinc-200"
                                title="名札カラー"
                              />
                              <select
                                value={char.position}
                                onChange={(e) =>
                                  handleUpdateCharacter(char.key, {
                                    position: e.target.value as 'left' | 'right' | 'center',
                                  })
                                }
                                className="flex-1 px-2 py-1 text-[11px] bg-zinc-50 border border-zinc-200 rounded"
                              >
                                <option value="left">左</option>
                                <option value="center">中央</option>
                                <option value="right">右</option>
                              </select>
                            </div>
                            <label className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 hover:text-purple-900 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              画像を差し替え
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    readAndOptimizeImage(
                                      f,
                                      { maxWidth: 640, maxHeight: 860, quality: 0.84 },
                                      (url) => handleUpdateCharacter(char.key, { avatarUrl: url })
                                    );
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section: Scenes */}
              {activeSection === 'scenes' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleAddScene}
                    className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3"
                  >
                    <h4 className="text-xs font-black text-zinc-800">シーン（背景）を追加</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={newSceneName}
                        onChange={(e) => setNewSceneName(e.target.value)}
                        placeholder="シーン名（例: 標準、森の中）"
                        className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                      />
                      <label className="px-3 py-2 bg-white hover:bg-zinc-100 border border-zinc-200 rounded-lg text-xs font-bold text-zinc-700 flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        背景画像をアップロード
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              readAndOptimizeImage(
                                f,
                                { maxWidth: 1280, maxHeight: 960, quality: 0.84 },
                                setNewSceneUrl
                              );
                            }
                          }}
                        />
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        シーンを追加
                      </button>
                    </div>
                    <input
                      type="text"
                      value={newSceneUrl}
                      onChange={(e) => setNewSceneUrl(e.target.value)}
                      placeholder="背景画像URL（または上のボタンからアップロード）"
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg font-mono"
                    />
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {scenesList.map(([sceneName, sceneUrl]) => (
                      <div
                        key={sceneName}
                        className="border border-zinc-200 rounded-xl overflow-hidden bg-white flex flex-col"
                      >
                        <div className="aspect-video bg-zinc-900 relative overflow-hidden">
                          <OptimizedImage
                            src={sceneUrl}
                            alt={sceneName}
                            optimizeOptions={{ maxWidth: 640, maxHeight: 360, quality: 0.8 }}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-3 flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-zinc-900 truncate">
                            {sceneName}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="text-[10px] font-bold text-purple-700 hover:text-purple-900 cursor-pointer flex items-center gap-1">
                              <Upload className="w-3 h-3" />
                              変更
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    readAndOptimizeImage(
                                      f,
                                      { maxWidth: 1280, maxHeight: 960, quality: 0.84 },
                                      (url) => handleUpdateScene(sceneName, url)
                                    );
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleDeleteScene(sceneName)}
                              className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                              title="削除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section: Items */}
              {activeSection === 'items' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleAddItem}
                    className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3"
                  >
                    <h4 className="text-xs font-black text-zinc-800">アイテムを追加</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        placeholder="アイテム名（例: 破滅の石）"
                        className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                      />
                      <label className="px-3 py-2 bg-white hover:bg-zinc-100 border border-zinc-200 rounded-lg text-xs font-bold text-zinc-700 flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        アイテム画像をアップロード
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              readAndOptimizeImage(
                                f,
                                { maxWidth: 640, maxHeight: 640, quality: 0.85 },
                                setNewItemUrl
                              );
                            }
                          }}
                        />
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        アイテムを追加
                      </button>
                    </div>
                    <input
                      type="text"
                      value={newItemUrl}
                      onChange={(e) => setNewItemUrl(e.target.value)}
                      placeholder="アイテム画像URL（または上のボタンからアップロード）"
                      className="w-full px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg font-mono"
                    />
                  </form>

                  {itemsList.length === 0 ? (
                    <div className="text-center py-10 text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                      このアセットにはまだアイテムが登録されていません。
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {itemsList.map((item) => (
                        <div
                          key={item.key}
                          className="border border-zinc-200 rounded-xl p-3 bg-white flex items-center gap-3"
                        >
                          <div className="w-16 h-16 rounded-lg bg-zinc-50 border border-zinc-200 overflow-hidden shrink-0">
                            <OptimizedImage
                              src={item.imageUrl}
                              alt={item.name}
                              optimizeOptions={{ maxWidth: 256, maxHeight: 256, quality: 0.85 }}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-1">
                              <span className="text-xs font-black text-zinc-900 break-all leading-snug">
                                {item.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item.key)}
                                className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer shrink-0"
                                title="削除"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <label className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 hover:text-purple-900 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              画像を差し替え
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    readAndOptimizeImage(
                                      f,
                                      { maxWidth: 640, maxHeight: 640, quality: 0.85 },
                                      (url) => handleUpdateItem(item.key, { imageUrl: url })
                                    );
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Section: External URL Packs */}
              {activeSection === 'packs' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleSubmitExternalPack}
                    className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-3"
                  >
                    <div>
                      <h4 className="text-xs font-black text-blue-950">
                        外部アセットパック（pack.json）URLを読み込む
                      </h4>
                      <p className="text-[11px] text-blue-900/80 mt-1">
                        GitHub Pages や raw.githubusercontent.com 等に公開した <code className="bg-blue-100 px-1 rounded">pack.json</code> のURLを追加できます。
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={packUrlInput}
                        onChange={(e) => setPackUrlInput(e.target.value)}
                        placeholder="https://example.github.io/my-assets/pack.json"
                        className="flex-1 px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg font-mono"
                      />
                      <button
                        type="submit"
                        disabled={isAddingPack}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shrink-0 cursor-pointer"
                      >
                        {isAddingPack ? '読込中...' : '読み込む'}
                      </button>
                    </div>
                    {packMessage && (
                      <div
                        className={`text-xs font-bold flex items-center gap-1.5 ${
                          packMessage.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {packMessage.type === 'ok' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{packMessage.text}</span>
                      </div>
                    )}
                  </form>

                  <div className="space-y-2">
                    {externalPackUrls.length === 0 ? (
                      <div className="text-center py-8 text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                        登録されている外部パックURLはありません。
                      </div>
                    ) : (
                      externalPackUrls.map((url) => {
                        const st = externalPackStatuses[url];
                        return (
                          <div
                            key={url}
                            className="border border-zinc-200 rounded-xl p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                    st?.status === 'loaded'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : st?.status === 'error'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-zinc-100 text-zinc-600'
                                  }`}
                                >
                                  {st?.status === 'loaded'
                                    ? '読込済'
                                    : st?.status === 'error'
                                      ? 'エラー'
                                      : '読込中'}
                                </span>
                                <span className="text-xs font-mono text-zinc-700 truncate">
                                  {url}
                                </span>
                              </div>
                              {st?.scenarioIds && st.scenarioIds.length > 0 && (
                                <div className="text-[11px] text-zinc-500">
                                  含まれるアセット: {st.scenarioIds.join(', ')}
                                </div>
                              )}
                              {st?.error && (
                                <div className="text-[11px] text-rose-600">{st.error}</div>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => navigator.clipboard.writeText(url)}
                                className="p-2 text-zinc-500 hover:bg-zinc-100 rounded-lg cursor-pointer"
                                title="URLをコピー"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="p-2 text-zinc-500 hover:bg-zinc-100 rounded-lg"
                                title="URLを開く"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                              {onRefreshExternalPack && (
                                <button
                                  type="button"
                                  onClick={() => onRefreshExternalPack(url)}
                                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="再読み込み"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onRemoveExternalPack && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveExternalPack(url)}
                                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                  title="削除"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-sm text-zinc-400">
              左のリストからアセットを選択するか、新しく作成してください。
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
