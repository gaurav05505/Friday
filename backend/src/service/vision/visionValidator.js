const VALID_ELEMENT_TYPES = new Set([
  'button',
  'text_field',
  'search_bar',
  'dropdown',
  'checkbox',
  'radio_button',
  'tab',
  'icon',
  'menu',
  'file_entry',
  'window',
  'dialog',
  'link',
  'status_bar',
  'other',
]);

const TYPE_ALIASES = {
  textinput: 'text_field',
  text_input: 'text_field',
  input: 'text_field',
  textarea: 'text_field',
  codeeditor: 'text_field',
  editor: 'text_field',
  search: 'search_bar',
  addressbar: 'search_bar',
  address_bar: 'search_bar',
  statusbar: 'status_bar',
  menuitem: 'menu',
  menu_item: 'menu',
  sidebar: 'window',
};

export function extractJsonFromText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Vision model returned an empty response.');
  }

  let cleaned = rawText.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('No JSON object found in vision model output.');
  }

  let slice = cleaned.slice(firstBrace, lastBrace + 1);
  // Repair common trailing commas before parsing
  slice = slice.replace(/,\s*([}\]])/g, '$1');

  return JSON.parse(slice);
}

function normalizeElementType(rawType) {
  const key = String(rawType || 'other')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (VALID_ELEMENT_TYPES.has(key)) return key;
  return TYPE_ALIASES[key] || 'other';
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function scaleFromNormalized(val, screenMax) {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  // Reject coordinates significantly outside the 0..1000 screen bounds rather than clamping to an edge
  if (num < -15 || num > 1015) return null;
  const clampedNorm = clamp(num, 0, 1000);
  return Math.round((clampedNorm / 1000) * screenMax);
}

function parseBounds(rawBounds, rawCenter, screenWidth, screenHeight) {
  let x = null;
  let y = null;
  let width = null;
  let height = null;

  if (Array.isArray(rawBounds) && rawBounds.length >= 4) {
    // [x1, y1, x2, y2] normalized 0..1000
    const x1 = scaleFromNormalized(rawBounds[0], screenWidth);
    const y1 = scaleFromNormalized(rawBounds[1], screenHeight);
    const x2 = scaleFromNormalized(rawBounds[2], screenWidth);
    const y2 = scaleFromNormalized(rawBounds[3], screenHeight);
    if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
      x = Math.min(x1, x2);
      y = Math.min(y1, y2);
      width = Math.max(4, Math.abs(x2 - x1));
      height = Math.max(4, Math.abs(y2 - y1));
    }
  } else if (rawBounds && typeof rawBounds === 'object') {
    const bx = scaleFromNormalized(rawBounds.x, screenWidth);
    const by = scaleFromNormalized(rawBounds.y, screenHeight);
    const bw = scaleFromNormalized(rawBounds.width, screenWidth);
    const bh = scaleFromNormalized(rawBounds.height, screenHeight);
    if (bx !== null && by !== null && bw !== null && bh !== null) {
      x = clamp(bx, 0, screenWidth - 1);
      y = clamp(by, 0, screenHeight - 1);
      width = clamp(bw, 4, screenWidth - x);
      height = clamp(bh, 4, screenHeight - y);
    }
  }

  let cx = null;
  let cy = null;
  if (Array.isArray(rawCenter) && rawCenter.length >= 2) {
    cx = scaleFromNormalized(rawCenter[0], screenWidth);
    cy = scaleFromNormalized(rawCenter[1], screenHeight);
  } else if (rawCenter && typeof rawCenter === 'object') {
    cx = scaleFromNormalized(rawCenter.x, screenWidth);
    cy = scaleFromNormalized(rawCenter.y, screenHeight);
  }

  if (cx === null && x !== null && width !== null) {
    cx = Math.round(x + width / 2);
  }
  if (cy === null && y !== null && height !== null) {
    cy = Math.round(y + height / 2);
  }

  if (cx === null || cy === null) return null;

  cx = clamp(cx, 0, screenWidth - 1);
  cy = clamp(cy, 0, screenHeight - 1);

  if (x === null || y === null || width === null || height === null) {
    width = 60;
    height = 28;
    x = clamp(cx - 30, 0, screenWidth - width);
    y = clamp(cy - 14, 0, screenHeight - height);
  }

  return {
    bounds: { x, y, width, height },
    center: { x: cx, y: cy },
  };
}

function validateElement(raw, idx, screenWidth, screenHeight) {
  if (!raw || typeof raw !== 'object') return null;

  const geometry = parseBounds(raw.bounds, raw.center, screenWidth, screenHeight);
  if (!geometry) return null;

  const confRaw = Number(raw.confidence);
  const confidence = Number.isFinite(confRaw)
    ? Number(clamp(confRaw, 0, 1).toFixed(2))
    : 0.5;

  const label = String(raw.label || raw.visibleText || `element_${idx + 1}`).trim();
  if (!label) return null;

  const id = String(
    raw.id ||
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') ||
      `element_${idx + 1}`
  );

  return {
    id,
    type: normalizeElementType(raw.type),
    label,
    visibleText: typeof raw.visibleText === 'string' ? raw.visibleText.trim() : '',
    bounds: geometry.bounds,
    center: geometry.center,
    confidence,
    interactive: typeof raw.interactive === 'boolean' ? raw.interactive : true,
  };
}

export function validateAnalyzeResponse(rawText, { screenWidth, screenHeight }) {
  const parsed = extractJsonFromText(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid vision analysis structure.');
  }

  const rawElements = Array.isArray(parsed.elements) ? parsed.elements : [];
  const elements = rawElements
    .map((el, idx) => validateElement(el, idx, screenWidth, screenHeight))
    .filter(Boolean);

  return {
    activeApplication: String(parsed.activeApplication || 'Unknown').trim(),
    visibleWindows: Array.isArray(parsed.visibleWindows)
      ? parsed.visibleWindows.map((w) => String(w).trim()).filter(Boolean)
      : [],
    screenWidth,
    screenHeight,
    summary: String(parsed.summary || '').trim() || 'Desktop screenshot analyzed.',
    elements,
  };
}

export function validateLocateResponse(rawText, { screenWidth, screenHeight, minConfidence = 0.55 }) {
  const parsed = extractJsonFromText(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid vision locate structure.');
  }

  const rawMatches = Array.isArray(parsed.matches) ? parsed.matches : [];
  const matches = rawMatches
    .map((el, idx) => validateElement(el, idx, screenWidth, screenHeight))
    .filter(Boolean)
    .sort((a, b) => b.confidence - a.confidence);

  const highConfidenceMatches = matches.filter((m) => m.confidence >= minConfidence);
  const found = Boolean(parsed.found) && matches.length > 0;

  return {
    activeApplication: String(parsed.activeApplication || 'Unknown').trim(),
    screenWidth,
    screenHeight,
    found,
    summary: String(parsed.summary || '').trim(),
    matches,
    confidentMatches: highConfidenceMatches,
  };
}
