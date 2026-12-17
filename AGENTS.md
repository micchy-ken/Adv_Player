# AI Developer Rules and Pending Tasks

## Pending Tasks

- **（任意）他セッションで欠損し既存画像で暫定代替している過去シナリオ画像の再生成（必要時）**:
  - 「ファンタジー」: 勇者 (`HeroUrl`), 魔王 (`DemonKingUrl`)
  - 「異世界オーガニックカフェ」: 謎の女性 (`MysteriousWomanLightUrl`), 謎の男 (`AnimeMysteriousManUrl`)
  - 「カムとムニのチキュウジン観察」: 庭 (`AnimeHouseGardenBgUrl`), 不良ABC (`AnimeDelinquentTrioUrl`)
  - 「攻装騎獣ドラゴンユンボ」: 丸雄アフター (`MaruoAfterUrl`)
  - 「ぬうぼうさん」: ヒビキ (`HibikiPortraitUrl`)

## User Rules

### Image Generation & Asset Integration Rules for Settings/Scenarios
When the user requests adding or updating characters, scenes (backgrounds), or items—even if the user does not explicitly mention "generate image"—you MUST treat it as an asset generation and code integration task and follow ALL of these rules:

1. **Always Use Real Image Generation (No Dummy URLs)**:
   - NEVER use placeholder images, dummy URLs (e.g., Picsum, Unsplash, via.placeholder), SVGs, or empty strings unless the user explicitly asks for a placeholder.
   - ALWAYS invoke the image generation tool (`generate_image`) to create original illustrations matching the user's description.
2. **End-to-End File Placement & Code Registration**:
   - Save generated images into `src/assets/images/` (using descriptive snake_case filenames).
   - Import the saved image files via static ES imports in `src/data/scenarios.ts` and register them into `DEFAULT_SCENARIOS` (characters, scenes, or items) so they are immediately playable in the app.
3. **Style Consistency**: Generate illustrations with an anime/visual-novel illustration style that closely matches the existing UI and existing image assets in `src/assets/images/`.
4. **Quota Awareness**: Always be mindful of quota limits (rate limits) when using the image generation tool. Avoid excessive generations in short periods; if a request includes many assets, generate them carefully in small batches.
5. **Portrait Framing**: Unless the user specifies otherwise, character portraits MUST be strictly "bust up" (from the chest up) for consistency.
6. **Backgrounds**: Unless the user specifically requests people, background images MUST NOT contain any characters or people.

### Asset Pack JSON Import & Hardcoding Rules (`pack.json`)
When the user attaches, pastes, or supplies an exported Asset Pack JSON (`pack.json`, scenario JSON, or a URL pointing to one) in chat to add or transfer characters, scenes, or items, you MUST permanently hardcode the assets into the repository instead of leaving them as runtime-only imports, following ALL of these rules:

1. **Preserve Original Images (Do NOT Regenerate)**:
   - NEVER invoke `generate_image` to recreate images that are already provided inside the JSON pack. Always use the exact images included in the JSON.
2. **Extract & Save Image Files to `src/assets/images/`**:
   - Decode any embedded Data URLs (`data:image/webp;base64,...`, `data:image/png;base64,...`, `data:image/jpeg;base64,...`) into actual binary image files saved under `src/assets/images/` using descriptive `snake_case` filenames (e.g., `<scenario_id>_char_<name>.webp`, `<scenario_id>_bg_<name>.webp`, `<scenario_id>_item_<name>.webp`) with the extension matching the MIME type (`.webp`, `.png`, `.jpg`).
   - If an image field is an external `https://` URL, download and save it into `src/assets/images/` as well so the repository is self-contained (unless the user explicitly asks to keep remote URLs).
   - Avoid overwriting unrelated existing files in `src/assets/images/`; deduplicate or prefix filenames with the scenario ID if a filename collision occurs.
3. **Static ES Imports Only (No Base64 in Code)**:
   - NEVER paste raw `data:image/...;base64,...` strings into `src/data/scenarios.ts`.
   - Import every extracted image file via static ES `import` statements at the top of `src/data/scenarios.ts`.
4. **Register or Merge into `DEFAULT_SCENARIOS`**:
   - Support single-scenario packs (`{ id, name, themeColor, characters, scenes, items }`) as well as multi-scenario packs (`Record<string, ScenarioConfig>`, `{ scenarios: ... }`, `{ packs: [...] }`).
   - Register each scenario into `DEFAULT_SCENARIOS` in `src/data/scenarios.ts` preserving `id`, `name`, `themeColor`, `characters` (`key`, `displayName`, `avatarUrl`, `color`, `position`), `scenes`, and `items` (`key`, `name`, `imageUrl`).
   - If the scenario `id` already exists in `DEFAULT_SCENARIOS`, merge `characters`, `scenes`, and `items` non-destructively (keeping existing untouched entries intact) unless the user explicitly asks to replace the entire scenario.
5. **Cleanup & Build Verification**:
   - Delete any temporary uploaded `pack.json` file (such as under `public/assets/aistudio/` or the workspace root) once extraction and registration are complete so no unused files remain in the repository.
   - Verify the TypeScript check and production build (`npm run lint` / `npm run build`) pass with zero errors.

## 外部記事（ブログURL）の取得仕様・プロキシ優先ルール

外部のブログ記事やWebページのHTMLを取得してノベル化する機能については、既存の外部プロキシ機能を維持しつつ、利用者が独自の Google Apps Script（GAS）プロキシを設定した場合は**GASプロキシを最優先で使用する**ハイブリッド構成を厳守すること。

### 1. 定数管理・優先順位のルール
- コード冒頭または設定箇所に、GASプロキシ用の定数（例：`const GAS_PROXY_URL = "";`）を1箇所だけ定義すること。
- ユーザーから「GASのURLを設定して」「プロキシを〇〇にして」と指示された場合は、該当の定数 `GAS_PROXY_URL` の値をそのURLに書き換えること。
- **URL取得時の優先順位：**
  1. **`GAS_PROXY_URL` にURLが設定されている場合（空文字ではない場合）：**
     既存の外部プロキシは一切使わず、必ず `GAS_PROXY_URL` を経由してHTMLを取得すること（外部プロキシへの勝手なフォールバックは行わない）。
  2. **`GAS_PROXY_URL` が空文字（`""`）の場合：**
     これまで通り、既存の外部CORSプロキシ（allorigins 等）を使用してHTMLを取得すること。

### 2. GASプロキシとの通信仕様
- **リクエスト形式:**
  `${GAS_PROXY_URL}?url=${encodeURIComponent(targetUrl)}` に対して GET リクエストを送信する。
- **レスポンス形式:**
  GASからは `{ "status": 200, "contents": "取得したHTML文字列" }` の形式で JSON が返却されるため、`data.contents` からHTMLを取り出してパースすること。
  ※エラー時は `{ "error": "エラー内容" }` が返却されるため、`data.error` がある場合は適切なエラーメッセージを表示すること。

