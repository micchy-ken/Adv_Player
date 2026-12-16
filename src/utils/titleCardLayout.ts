/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface TitleCardLayout {
  lines: string[];
  titleFontSize: number;
  assetFontSize: number;
  gapPx: number;
  titleLetterSpacingEm: number;
  assetLetterSpacingEm: number;
}

const TITLE_LETTER_SPACING_EM = 0.08;
const ASSET_LETTER_SPACING_EM = 0.15;
const ASSET_TO_TITLE_RATIO = 0.45;
const GAP_TO_TITLE_RATIO = 0.6;
const MAX_WIDTH_RATIO = 0.86;

const KINSOKU_START = new Set(Array.from('、。，．！？!?)）]］】」』ー〜～っゃゅょッャュョぁぃぅぇぉァィゥェォ'));
const KINSOKU_END = new Set(Array.from('(（[［【「『'));
const STRONG_AFTER_BREAK = new Set(Array.from('、，。！？!?:：／/・—―…'));
const CLOSING_BRACKETS = new Set(Array.from('」』】）)]］'));
const OPENING_PHRASE_MARKS = new Set(Array.from('「『〜～—―'));
const CLAUSE_PARTICLES = new Set(Array.from('とをにはがでへやも'));

const BRACKET_PAIRS: Record<string, string> = {
  '（': '）',
  '(': ')',
  '【': '】',
  '［': '］',
  '[': ']',
  '「': '」',
  '『': '』',
};

const STANDALONE_TAG_REGEX = /^[（(\[［【][^）)\]］】]+[）)\]］】]$/;
const TRAILING_TAG_REGEX = /[（(\[［【][^）)\]］】]{1,10}[）)\]］】]$/;

let measureCanvas: HTMLCanvasElement | null = null;

function isHalfWidthChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code <= 0x00ff || (code >= 0xff61 && code <= 0xff9f);
}

function getVisualWeight(text: string): number {
  let weight = 0;
  for (const ch of Array.from(text)) {
    weight += isHalfWidthChar(ch) ? 0.55 : 1.0;
  }
  return weight;
}

function getCharScript(ch: string): 'hiragana' | 'katakana' | 'kanji' | 'ascii' | 'other' {
  const code = ch.charCodeAt(0);
  if (code >= 0x3040 && code <= 0x309f) return 'hiragana';
  if (code >= 0x30a0 && code <= 0x30ff) return 'katakana';
  if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) || ch === '々') return 'kanji';
  if (/[A-Za-z0-9]/.test(ch)) return 'ascii';
  return 'other';
}

function findBracketSpans(chars: string[]): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const stack: Array<{ close: string; start: number }> = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (BRACKET_PAIRS[ch]) {
      stack.push({ close: BRACKET_PAIRS[ch], start: i });
    } else if (stack.length > 0 && stack[stack.length - 1].close === ch) {
      const open = stack.pop()!;
      spans.push([open.start, i]);
    }
  }
  return spans;
}

/**
 * Splits a long title into 2 semantically meaningful, visually balanced lines.
 * Strictly avoids leaving trailing parentheticals such as "（後編）" on a standalone line.
 */
export function splitTitleIntoTwoLines(title: string): string[] {
  const trimmed = title.trim();
  if (!trimmed) return [''];

  // Respect explicit line breaks if already present
  if (trimmed.includes('\n')) {
    const explicit = trimmed
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (explicit.length >= 2) {
      return [explicit[0], explicit.slice(1).join(' ')];
    }
  }

  const chars = Array.from(trimmed);
  if (chars.length <= 4) return [trimmed];

  // Detect any trailing short bracketed suffix such as （後編）, （前編）, （上）, [完]
  const trailingMatch = trimmed.match(TRAILING_TAG_REGEX);
  const trailingTagStart = trailingMatch
    ? chars.length - Array.from(trailingMatch[0]).length
    : -1;

  const bracketSpans = findBracketSpans(chars);

  let bestScore = -Infinity;
  let bestPair: [string, string] | null = null;

  for (let i = 1; i < chars.length; i++) {
    // Never split right before or inside a trailing tag like （後編）
    if (trailingTagStart !== -1 && i >= trailingTagStart) {
      continue;
    }

    const leftRaw = chars.slice(0, i).join('');
    const rightRaw = chars.slice(i).join('');
    const left = leftRaw.trim();
    const right = rightRaw.trim();

    if (!left || !right) continue;

    // Never allow a standalone parenthetical / bracketed tag on line 2 (e.g. "（後編）")
    if (STANDALONE_TAG_REGEX.test(right)) continue;

    const leftChars = Array.from(left);
    const rightChars = Array.from(right);
    if (leftChars.length < 2 || rightChars.length < 2) continue;

    const prevChar = leftChars[leftChars.length - 1];
    const nextChar = rightChars[0];

    // Kinsoku & ASCII word integrity
    if (KINSOKU_START.has(nextChar)) continue;
    if (KINSOKU_END.has(prevChar)) continue;
    if (/[A-Za-z0-9]/.test(prevChar) && /[A-Za-z0-9]/.test(nextChar)) continue;

    const leftWeight = getVisualWeight(left);
    const rightWeight = getVisualWeight(right);
    const totalWeight = leftWeight + rightWeight;
    if (totalWeight <= 0) continue;

    const ratio = leftWeight / totalWeight;
    if (ratio < 0.22 || ratio > 0.78) continue;

    const balanceScore = 1 - Math.abs(ratio - 0.5) * 2; // 0..1

    const isSpaceBoundary = /\s/.test(chars[i - 1]) || /\s/.test(chars[i]);
    const prevScript = getCharScript(prevChar);
    const nextScript = getCharScript(nextChar);

    let boundaryScore = 0;
    if (isSpaceBoundary) {
      boundaryScore = 105;
    } else if (STRONG_AFTER_BREAK.has(prevChar)) {
      boundaryScore = 98;
    } else if (CLOSING_BRACKETS.has(prevChar)) {
      boundaryScore = 94;
    } else if (OPENING_PHRASE_MARKS.has(nextChar)) {
      boundaryScore = 92;
    } else if (
      CLAUSE_PARTICLES.has(prevChar) &&
      (nextScript === 'kanji' || nextScript === 'katakana' || nextScript === 'ascii' || KINSOKU_END.has(nextChar))
    ) {
      boundaryScore = 84;
    } else if (CLAUSE_PARTICLES.has(prevChar)) {
      boundaryScore = 68;
    } else if (
      prevChar === 'の' &&
      (nextScript === 'kanji' || nextScript === 'katakana' || nextScript === 'ascii' || KINSOKU_END.has(nextChar))
    ) {
      boundaryScore = 58;
    } else if (prevScript === 'hiragana' && (nextScript === 'kanji' || nextScript === 'katakana')) {
      boundaryScore = 56;
    } else if (
      prevChar === 'の' ||
      (prevScript === 'katakana' && nextScript === 'kanji') ||
      (prevScript === 'kanji' && nextScript === 'katakana')
    ) {
      boundaryScore = 42;
    }

    // Penalize splitting inside an open bracketed expression
    const insideBracket = bracketSpans.some(([start, end]) => i > start && i <= end);
    if (insideBracket) {
      boundaryScore -= 45;
    }

    const totalScore = boundaryScore + balanceScore * 65;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestPair = [left, right];
    }
  }

  return bestPair ? [bestPair[0], bestPair[1]] : [trimmed];
}

function measureTextLinePx(
  text: string,
  fontSize: number,
  fontWeight: number,
  letterSpacingEm: number,
  fontFamily: string
): number {
  const chars = Array.from(text);
  if (chars.length === 0) return 0;

  const spacingWidth = chars.length > 1 ? (chars.length - 1) * fontSize * letterSpacingEm : 0;

  if (typeof document !== 'undefined') {
    if (!measureCanvas) {
      measureCanvas = document.createElement('canvas');
    }
    const ctx = measureCanvas.getContext('2d');
    if (ctx) {
      ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      const metrics = ctx.measureText(text);
      // Small 2% safety factor to prevent subpixel wrapping differences
      return (metrics.width + spacingWidth) * 1.02;
    }
  }

  // Fallback estimation if canvas is unavailable
  return (getVisualWeight(text) * fontSize + spacingWidth) * 1.02;
}

function getDefaultFontFamily(): string {
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
    const computed = window.getComputedStyle(document.body).fontFamily;
    if (computed) return computed;
  }
  return 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Hiragino Sans", "Noto Sans JP", sans-serif';
}

/**
 * Computes responsive, proportional Title Card typography for both portrait and landscape cinema modes.
 * - Line 2 (title): fits within 86% of viewport width; auto-shrinks on 1 line first, and splits cleanly
 *   into 2 semantic lines only when 1 line would become too small.
 * - Line 1 (asset name): ~45% of line 2's font size with 0.15em letter-spacing.
 * - Gap between line 1 and line 2: ~0.6x of line 2's font size.
 */
export function computeTitleCardLayout(
  titleText: string,
  assetName: string,
  viewportWidth: number,
  viewportHeight: number
): TitleCardLayout {
  const safeWidth = Math.max(240, viewportWidth || 1024);
  const safeHeight = Math.max(240, viewportHeight || 768);
  const vmin = Math.min(safeWidth, safeHeight);
  const maxWidthPx = safeWidth * MAX_WIDTH_RATIO;
  const fontFamily = getDefaultFontFamily();

  // Viewport-relative sizing so portrait (540x960) and landscape (1280x720) share identical visual proportions
  const baseTitleFontSize = vmin * 0.068;
  const minSingleLineFontSize = vmin * 0.042;

  const trimmedTitle = titleText.trim();
  let lines: string[] = [trimmedTitle];
  let titleFontSize = baseTitleFontSize;

  if (trimmedTitle) {
    const singleWidthAtBase = measureTextLinePx(
      trimmedTitle,
      baseTitleFontSize,
      900,
      TITLE_LETTER_SPACING_EM,
      fontFamily
    );

    if (singleWidthAtBase <= maxWidthPx) {
      lines = [trimmedTitle];
      titleFontSize = baseTitleFontSize;
    } else {
      let fittedSingle = baseTitleFontSize * (maxWidthPx / singleWidthAtBase);
      const recheckWidth = measureTextLinePx(
        trimmedTitle,
        fittedSingle,
        900,
        TITLE_LETTER_SPACING_EM,
        fontFamily
      );
      if (recheckWidth > maxWidthPx) {
        fittedSingle *= maxWidthPx / recheckWidth;
      }

      if (fittedSingle >= minSingleLineFontSize) {
        lines = [trimmedTitle];
        titleFontSize = fittedSingle;
      } else {
        const splitLines = splitTitleIntoTwoLines(trimmedTitle);
        if (splitLines.length >= 2) {
          const twoLineCap = baseTitleFontSize * 0.86;
          const widerAtCap = Math.max(
            ...splitLines.map((line) =>
              measureTextLinePx(line, twoLineCap, 900, TITLE_LETTER_SPACING_EM, fontFamily)
            )
          );
          let fittedTwoLine =
            widerAtCap <= maxWidthPx ? twoLineCap : twoLineCap * (maxWidthPx / widerAtCap);

          const recheckTwoLine = Math.max(
            ...splitLines.map((line) =>
              measureTextLinePx(line, fittedTwoLine, 900, TITLE_LETTER_SPACING_EM, fontFamily)
            )
          );
          if (recheckTwoLine > maxWidthPx) {
            fittedTwoLine *= maxWidthPx / recheckTwoLine;
          }

          lines = splitLines;
          titleFontSize = Math.max(10, fittedTwoLine);
        } else {
          lines = [trimmedTitle];
          titleFontSize = Math.max(10, fittedSingle);
        }
      }
    }
  }

  // Line 1 (asset name): 45% of line 2's font size, also constrained within 86% screen width
  let assetFontSize = titleFontSize * ASSET_TO_TITLE_RATIO;
  const trimmedAsset = assetName.trim();
  if (trimmedAsset) {
    const assetWidth = measureTextLinePx(
      trimmedAsset,
      assetFontSize,
      700,
      ASSET_LETTER_SPACING_EM,
      fontFamily
    );
    if (assetWidth > maxWidthPx) {
      assetFontSize *= maxWidthPx / assetWidth;
    }
  }

  // Gap between line 1 and line 2: 0.6x of line 2's font size
  const gapPx = titleFontSize * GAP_TO_TITLE_RATIO;

  return {
    lines,
    titleFontSize,
    assetFontSize,
    gapPx,
    titleLetterSpacingEm: TITLE_LETTER_SPACING_EM,
    assetLetterSpacingEm: ASSET_LETTER_SPACING_EM,
  };
}
