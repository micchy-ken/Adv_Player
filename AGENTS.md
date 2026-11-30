# AI Developer Rules and Pending Tasks

## Pending Tasks

(現在保留中のタスクはありません)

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
