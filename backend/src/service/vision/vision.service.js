import {
  assertComputerControlAllowed,
  createPendingConfirmation,
  createSecurityError,
} from '../computer/security.service.js';
import { clickMouse } from '../computer/mouse.service.js';
import { typeText } from '../computer/keyboard.service.js';
import { captureAndProcessDesktop } from './screenshotProcessor.service.js';
import {
  getVisionConfigInfo,
  repairVisionJson,
  runVisionCompletion,
} from './visionModel.service.js';
import {
  buildAnalyzePrompt,
  buildDescribePrompt,
  buildLocatePrompt,
} from './visionPrompt.js';
import {
  validateAnalyzeResponse,
  validateLocateResponse,
} from './visionValidator.js';

const DEFAULT_MIN_CONFIDENCE = Number(process.env.FRIDAY_VISION_MIN_CONFIDENCE || 0.55);

const SENSITIVE_ELEMENT_PATTERNS = [
  /\bdelete\b/i,
  /\bremove\b/i,
  /\buninstall\b/i,
  /\bformat\b/i,
  /\bshut\s*down\b/i,
  /\brestart\b/i,
  /\bsign\s*out\b/i,
  /\blog\s*out\b/i,
  /\berase\b/i,
  /\bempty\s+recycle\b/i,
];

function isSensitiveElement(element, query) {
  const combined = `${element?.label || ''} ${element?.visibleText || ''} ${query || ''}`;
  return SENSITIVE_ELEMENT_PATTERNS.some((rx) => rx.test(combined));
}

function isAmbiguousMatches(confidentMatches) {
  if (!Array.isArray(confidentMatches) || confidentMatches.length < 2) return false;
  const [first, second] = confidentMatches;
  // Two distinct positions within 0.08 confidence of each other -> ask for clarification
  const dist = Math.hypot(first.center.x - second.center.x, first.center.y - second.center.y);
  return dist > 35 && Math.abs(first.confidence - second.confidence) <= 0.08;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function getVisionStatus() {
  return {
    ok: true,
    ...getVisionConfigInfo(),
  };
}

export async function analyzeDesktop({
  focus,
  maxElements = 14,
  includeScreenshot = false,
  saveScreenshot = false,
} = {}) {
  const shot = await captureAndProcessDesktop({ save: saveScreenshot });
  const prompt = buildAnalyzePrompt({ focus, maxElements });

  const modelRes = await runVisionCompletion({
    prompt,
    imageBase64: shot.base64,
    mimeType: shot.mimeType,
    maxTokens: 1800,
    temperature: 0.1,
  });

  let validated;
  try {
    validated = validateAnalyzeResponse(modelRes.content, {
      screenWidth: shot.screenWidth,
      screenHeight: shot.screenHeight,
    });
  } catch {
    const repaired = await repairVisionJson(modelRes.content);
    try {
      validated = validateAnalyzeResponse(repaired, {
        screenWidth: shot.screenWidth,
        screenHeight: shot.screenHeight,
      });
    } catch (err) {
      throw createSecurityError(
        `Vision model returned invalid structured JSON: ${err.message}`,
        502,
        'VISION_INVALID_JSON'
      );
    }
  }

  return {
    ok: true,
    model: modelRes.model,
    capturedAt: shot.capturedAt,
    physicalWidth: shot.physicalWidth,
    physicalHeight: shot.physicalHeight,
    ...validated,
    screenshot: includeScreenshot
      ? {
          dataUrl: shot.dataUrl,
          width: shot.screenWidth,
          height: shot.screenHeight,
          sizeBytes: shot.sizeBytes,
        }
      : undefined,
  };
}

export async function locateElement({
  query,
  minConfidence = DEFAULT_MIN_CONFIDENCE,
  includeScreenshot = false,
} = {}) {
  if (!query || typeof query !== 'string' || !query.trim()) {
    throw createSecurityError('Locate query must be a non-empty string.', 400, 'INVALID_QUERY');
  }

  const shot = await captureAndProcessDesktop({ save: false });
  const prompt = buildLocatePrompt({ query: query.trim() });

  const modelRes = await runVisionCompletion({
    prompt,
    imageBase64: shot.base64,
    mimeType: shot.mimeType,
    maxTokens: 850,
    temperature: 0.1,
  });

  let validated;
  try {
    validated = validateLocateResponse(modelRes.content, {
      screenWidth: shot.screenWidth,
      screenHeight: shot.screenHeight,
      minConfidence,
    });
  } catch {
    const repaired = await repairVisionJson(modelRes.content);
    try {
      validated = validateLocateResponse(repaired, {
        screenWidth: shot.screenWidth,
        screenHeight: shot.screenHeight,
        minConfidence,
      });
    } catch (err) {
      throw createSecurityError(
        `Vision locator returned invalid JSON: ${err.message}`,
        502,
        'VISION_INVALID_JSON'
      );
    }
  }

  const bestMatch = validated.confidentMatches[0] || null;
  const ambiguous = isAmbiguousMatches(validated.confidentMatches);

  let statusReason = '';
  if (!validated.found) {
    statusReason = `Could not find "${query}" on the current screen.`;
  } else if (!bestMatch) {
    statusReason = `Found candidate(s) for "${query}", but confidence was below threshold (${minConfidence}).`;
  } else if (ambiguous) {
    statusReason = `Multiple matching elements found for "${query}". Clarification needed before clicking.`;
  } else {
    statusReason = `Located "${bestMatch.label}" at (${bestMatch.center.x}, ${bestMatch.center.y}).`;
  }

  return {
    ok: true,
    query: query.trim(),
    model: modelRes.model,
    capturedAt: shot.capturedAt,
    minConfidence,
    ...validated,
    bestMatch,
    ambiguous,
    message: statusReason,
    screenshot: includeScreenshot
      ? {
          dataUrl: shot.dataUrl,
          width: shot.screenWidth,
          height: shot.screenHeight,
          sizeBytes: shot.sizeBytes,
        }
      : undefined,
  };
}

export async function describeDesktop({ question, includeScreenshot = false } = {}) {
  const shot = await captureAndProcessDesktop({ save: false });
  const prompt = buildDescribePrompt({ question });

  const modelRes = await runVisionCompletion({
    prompt,
    imageBase64: shot.base64,
    mimeType: shot.mimeType,
    maxTokens: 320,
    temperature: 0.2,
  });

  return {
    ok: true,
    model: modelRes.model,
    capturedAt: shot.capturedAt,
    screenWidth: shot.screenWidth,
    screenHeight: shot.screenHeight,
    description: modelRes.content,
    screenshot: includeScreenshot
      ? {
          dataUrl: shot.dataUrl,
          width: shot.screenWidth,
          height: shot.screenHeight,
          sizeBytes: shot.sizeBytes,
        }
      : undefined,
  };
}

/**
 * Fresh screenshot -> locate -> confidence/ambiguity/safety checks -> click via Phase 1 -> fresh verification screenshot.
 */
export async function clickLocatedElement({
  query,
  button = 'left',
  doubleClick = false,
  minConfidence = DEFAULT_MIN_CONFIDENCE,
  verifyAfterClick = true,
  confirmed = false,
} = {}) {
  assertComputerControlAllowed();

  const located = await locateElement({ query, minConfidence, includeScreenshot: false });
  if (!located.found) {
    return {
      ok: false,
      reason: 'NOT_FOUND',
      query: located.query,
      activeApplication: located.activeApplication,
      message: located.message,
    };
  }

  if (!located.bestMatch) {
    return {
      ok: false,
      reason: 'LOW_CONFIDENCE',
      query: located.query,
      matches: located.matches,
      message: located.message,
    };
  }

  if (located.ambiguous) {
    return {
      ok: false,
      reason: 'AMBIGUOUS',
      requiresClarification: true,
      query: located.query,
      candidates: located.confidentMatches.slice(0, 4).map((m) => ({
        label: m.label,
        visibleText: m.visibleText,
        center: m.center,
        confidence: m.confidence,
      })),
      message: `Multiple elements matched "${located.query}": ${located.confidentMatches
        .slice(0, 3)
        .map((m) => `"${m.label}" (${m.center.x}, ${m.center.y})`)
        .join(', ')}. Which one should I click?`,
    };
  }

  const target = located.bestMatch;

  if (!confirmed && isSensitiveElement(target, located.query)) {
    const confirmation = createPendingConfirmation({
      summary: `Click sensitive element "${target.label}" at (${target.center.x}, ${target.center.y})`,
      actions: [
        {
          tool: 'click_element',
          args: { query: target.label, button, doubleClick, minConfidence },
        },
      ],
    });
    return {
      ok: false,
      requiresConfirmation: true,
      confirmation,
      message: `Confirmation required before clicking "${target.label}".`,
    };
  }

  // Execute real click via Phase 1 mouse service
  const clickResult = await clickMouse({
    button,
    doubleClick,
    x: target.center.x,
    y: target.center.y,
  });

  let verification = null;
  if (verifyAfterClick) {
    await wait(450);
    try {
      const postDesc = await describeDesktop({
        question: `Briefly verify the visible state after clicking "${target.label}".`,
        includeScreenshot: false,
      });
      verification = {
        ok: true,
        screenWidth: postDesc.screenWidth,
        screenHeight: postDesc.screenHeight,
        observation: postDesc.description,
      };
    } catch (err) {
      verification = { ok: false, error: err.message };
    }
  }

  return {
    ok: true,
    query: located.query,
    element: target,
    click: clickResult,
    verification,
    message: `Clicked "${target.label}" at (${target.center.x}, ${target.center.y}).${
      verification?.observation ? ` Screen check: ${verification.observation}` : ''
    }`,
  };
}

/**
 * Fresh screenshot -> locate input field -> click center -> type literal text -> fresh verification screenshot.
 */
export async function typeIntoLocatedElement({
  query,
  text,
  pressEnter = false,
  minConfidence = DEFAULT_MIN_CONFIDENCE,
  verifyAfter = true,
  confirmed = false,
} = {}) {
  assertComputerControlAllowed();

  const clickOutcome = await clickLocatedElement({
    query,
    button: 'left',
    doubleClick: false,
    minConfidence,
    verifyAfterClick: false,
    confirmed,
  });

  if (!clickOutcome.ok) {
    return clickOutcome;
  }

  await wait(260);
  const typeOutcome = await typeText({ text, pressEnter });

  let verification = null;
  if (verifyAfter) {
    await wait(pressEnter ? 1400 : 450);
    try {
      const postDesc = await describeDesktop({
        question: `Verify whether text was entered into "${clickOutcome.element.label}".`,
        includeScreenshot: false,
      });
      verification = {
        ok: true,
        observation: postDesc.description,
      };
    } catch (err) {
      verification = { ok: false, error: err.message };
    }
  }

  return {
    ok: true,
    element: clickOutcome.element,
    typed: typeOutcome,
    verification,
    message: `Clicked "${clickOutcome.element.label}" at (${clickOutcome.element.center.x}, ${clickOutcome.element.center.y}) and typed ${typeOutcome.length} characters.${
      verification?.observation ? ` Screen check: ${verification.observation}` : ''
    }`,
  };
}
