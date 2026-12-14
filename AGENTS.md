# AI Developer Rules and Pending Tasks

## Pending Tasks

- **「黒い森の魔法使い」残りシーン（背景）生成・登録（11枚、すべて16:9・人物なし、`src/data/scenarios.ts` の `DEFAULT_SCENARIOS["黒い森の魔法使い"].scenes` に登録）**:
  1. **ディンドの書斎（夕暮れ）**: 中世の木造屋敷の書斎。窓から燃えるように真っ赤な夕焼けの光が強く差し込み、室内が紅く染まっている不穏な空気感。人物なし。
  2. **イシューの家の前・街道（朝）**: 晴れた朝の田舎の大きな木造屋敷の前。朝日が差し込み、未舗装の街道に木製の荷馬車が停まっている。背景に緑豊かな森。人物なし。
  3. **緑の森の奥（昼・通常）**: うっそうと針葉樹が生い茂る清涼な深い森の中。地面には草花が広がり、木漏れ日が差し込む幻想的で静かな自然風景。人物なし。
  4. **緑の森の奥（昼・マナ視覚化）**: うっそうと針葉樹が生い茂る深い森の中、空気中に青く輝く朝露や緑水晶のような光の粒（マナ）が無数に漂い、草木全体が淡く神秘的に発光している幻想的な光景。人物なし。
  5. **森の中の澄んだ湖畔（昼）**: 深い緑の森を抜けた先にある、驚くほど澄み渡った透明な湖の畔。水辺には小さな花が咲き、青空が水面に反射してきらめいている。人物なし。
  6. **夜の暗い森（深夜）**: うっそうと木々が生い茂り、月明かりもほとんど届かない漆黒の深い森の中。闇に包まれた木立と茂み、緊張感のある夜の森。人物なし。
  7. **黒い森（焼けた魔の森）**: 過剰な魔力に焼かれ、幹も枝葉も真っ黒に炭のように焦げ付いた樹木が生い茂る禍々しい森。地面は黒ずみ、不気味な霧が立ち込める異界のような光景。人物なし。
  8. **飛空挺の甲板（夕暮れ）**: 雲の上を高く飛ぶ中世ファンタジーの古代飛空挺の木製甲板。船体には灰色の龍の紋章。空は真っ赤な夕暮れに染まり、眼下に山々が見える。人物なし。
  9. **テッドの豪邸の客室（夜・炎上）**: 豪華な鏡台とベッドがある中世の富豪の客室。激しい炎が部屋中に燃え広がり、煙が立ち込める火災の室内。人物なし。
  10. **女神イシュイルの神殿・外観（荒廃）**: 黒く焦げた森を抜けた先の開けた野原に佇む古代の石造り神殿。かつて純白だった柱はところどころ崩れ落ち、黒く煤けて廃墟のようになっている。人物なし。
  11. **女神イシュイルの神殿・内部（祭壇）**: 薄暗い古代神殿の内部、壁の灯篭に柔らかな火が灯っている。奥の祭壇中央には、美しい女神の巨大な石像が荘厳にそびえ立っている。人物なし。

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

