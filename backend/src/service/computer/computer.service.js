import {
  assertComputerControlAllowed,
  consumeConfirmation,
  createPendingConfirmation,
  createSecurityError,
  getSecurityState,
  isSensitiveKeyCombo,
  triggerEmergencyStop,
  updateSecurityConfig,
} from './security.service.js';
import {
  listRegisteredApps,
  openApplication,
  openWebsiteUrl,
  resolveRegisteredApp,
} from './application.service.js';
import {
  clickMouse,
  getCursorPosition,
  getScreenBounds,
  moveMouse,
  scrollMouse,
} from './mouse.service.js';
import {
  normalizeKeyList,
  pressKeys,
  releaseModifierKeys,
  typeText,
} from './keyboard.service.js';
import { captureDesktopScreenshot } from './screenshot.service.js';
import {
  analyzeDesktop,
  clickLocatedElement,
  describeDesktop,
  locateElement,
  typeIntoLocatedElement,
} from '../vision/vision.service.js';

export const AI_COMPUTER_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'describe_screen',
      description:
        'Capture the Windows desktop and return a natural-language description of visible windows, active app, tabs, dialogs, or errors.',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Optional specific question about what is on the screen.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_screen',
      description:
        'Capture the Windows desktop and return structured JSON with activeApplication, visibleWindows, summary, and interactive UI elements with bounds and screen coordinates.',
      parameters: {
        type: 'object',
        properties: {
          focus: {
            type: 'string',
            description: 'Optional area or UI control type to prioritize.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'locate_element',
      description:
        'Find a specific UI element (e.g. "Chrome address bar", "search bar", "Settings button", "Notepad text area") on the current desktop WITHOUT clicking it.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Description of the UI element to locate.',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'click_element',
      description:
        'Capture a fresh desktop screenshot, locate a UI element by description, click its center coordinates with the Phase 1 mouse tool, and capture a verification screenshot.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'UI element to click, e.g. "Chrome address bar", "Chrome menu button", "Settings".',
          },
          button: { type: 'string', enum: ['left', 'right', 'middle'] },
          doubleClick: { type: 'boolean' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'type_into_element',
      description:
        'Capture a fresh screenshot, locate an input field or search bar, click it, type literal text, and capture a verification screenshot.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Target input field description' },
          text: { type: 'string', description: 'Literal text to type' },
          pressEnter: { type: 'boolean' },
        },
        required: ['query', 'text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_app',
      description:
        'Open an installed Windows application from the allowlist (Notepad, Calculator, File Explorer, Brave Browser, Google Chrome, Microsoft Edge, Visual Studio Code, Paint, Windows Terminal, Task Manager) or open a folder/non-executable file path.',
      parameters: {
        type: 'object',
        properties: {
          app: {
            type: 'string',
            description:
              'Application name such as "Notepad", "Calculator", "Brave", "Chrome", "VS Code", "File Explorer", "Paint", or "Edge".',
          },
          targetPath: {
            type: 'string',
            description: 'Optional existing Windows folder or safe document file path to open.',
          },
          newDocument: {
            type: 'boolean',
            description:
              'Set true when the user asks for a new note, new tab, or blank file in Notepad or VS Code (sends Ctrl+N after focus).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_url',
      description:
        'Open a website or web app URL (e.g. WhatsApp Web https://web.whatsapp.com, YouTube, Gmail, ChatGPT, Notion, Instagram, or any https:// URL) as a new tab in the active browser (Brave preferred). Use this instead of open_app(chrome) whenever opening a website or web app.',
      parameters: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Valid https:// or http:// URL to open, e.g. "https://web.whatsapp.com".',
          },
          title: {
            type: 'string',
            description: 'Optional short site title such as "WhatsApp Web".',
          },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mouse_move',
      description:
        'Move the Windows mouse cursor to explicit (x, y) pixel coordinates or a named screen preset (top-left, top-right, bottom-left, bottom-right, center).',
      parameters: {
        type: 'object',
        properties: {
          x: { type: 'number', description: 'Horizontal pixel coordinate' },
          y: { type: 'number', description: 'Vertical pixel coordinate' },
          preset: {
            type: 'string',
            enum: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'],
            description: 'Named screen corner or center preset',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mouse_click',
      description: 'Click or double-click a mouse button (optionally moving to x, y first).',
      parameters: {
        type: 'object',
        properties: {
          button: { type: 'string', enum: ['left', 'right', 'middle'] },
          doubleClick: { type: 'boolean' },
          x: { type: 'number' },
          y: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mouse_scroll',
      description: 'Scroll the mouse wheel up, down, left, or right.',
      parameters: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
          amount: { type: 'number', description: 'Number of scroll steps (1-25)' },
        },
        required: ['direction'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'keyboard_type',
      description: 'Type literal text into the currently focused Windows window.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'Text to type' },
          pressEnter: {
            type: 'boolean',
            description: 'Set true to press Enter/Return immediately after typing.',
          },
        },
        required: ['text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'keyboard_press',
      description:
        'Press a single key or key combination shortcut like ["ctrl", "c"], ["ctrl", "v"], ["ctrl", "a"], ["alt", "tab"], ["win", "e"], or ["enter"].',
      parameters: {
        type: 'object',
        properties: {
          keys: {
            type: 'array',
            items: { type: 'string' },
            description: 'Key names in combination, e.g. ["ctrl", "c"] or ["win", "e"].',
          },
        },
        required: ['keys'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'take_screenshot',
      description: 'Capture a PNG screenshot of the current Windows desktop.',
      parameters: {
        type: 'object',
        properties: {
          save: { type: 'boolean', description: 'Save screenshot file to captures folder (default true).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_cursor_position',
      description: 'Get the current mouse cursor X/Y coordinates and screen dimensions.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
];

const REGISTERED_TOOL_NAMES = new Set(AI_COMPUTER_TOOLS.map((t) => t.function.name));
const READ_ONLY_VISION_TOOLS = new Set([
  'describe_screen',
  'analyze_screen',
  'locate_element',
]);

function checkSensitiveTool(toolName, args, confirmed) {
  if (confirmed) return null;

  if (toolName === 'open_app') {
    if (args?.targetPath) {
      return `Open custom local path: ${args.targetPath}`;
    }
    const appEntry = resolveRegisteredApp(args?.app);
    if (appEntry?.sensitive) {
      return `Launch sensitive system utility: ${appEntry.name}`;
    }
  }

  if (toolName === 'keyboard_press') {
    const { normalizedNames } = normalizeKeyList(args?.keys);
    if (isSensitiveKeyCombo(normalizedNames)) {
      return `Execute sensitive shortcut: ${normalizedNames.join(' + ').toUpperCase()}`;
    }
  }

  return null;
}

export async function executeComputerTool(
  toolName,
  args = {},
  { confirmed = false, signal, includeBase64 = true } = {}
) {
  if (signal?.aborted) {
    throw createSecurityError('Operation aborted by emergency stop.', 423, 'ABORTED');
  }

  if (!REGISTERED_TOOL_NAMES.has(toolName)) {
    throw createSecurityError(`Unknown computer tool "${toolName}".`, 400, 'UNKNOWN_TOOL');
  }

  if (READ_ONLY_VISION_TOOLS.has(toolName)) {
    const sec = getSecurityState();
    if (sec.emergencyStopped) {
      throw createSecurityError(
        'Emergency stop is active. Reset emergency stop before running vision tools.',
        423,
        'EMERGENCY_STOPPED'
      );
    }
  } else {
    assertComputerControlAllowed();
  }

  const sensitiveSummary = checkSensitiveTool(toolName, args, confirmed);
  if (sensitiveSummary) {
    const confirmation = createPendingConfirmation({
      summary: sensitiveSummary,
      actions: [{ tool: toolName, args }],
    });
    return {
      ok: false,
      requiresConfirmation: true,
      confirmation,
      message: `Confirmation required: ${sensitiveSummary}`,
    };
  }

  switch (toolName) {
    case 'describe_screen':
      return describeDesktop({ question: args.question, includeScreenshot: false });
    case 'analyze_screen':
      return analyzeDesktop({ focus: args.focus, includeScreenshot: false });
    case 'locate_element':
      return locateElement({ query: args.query, includeScreenshot: false });
    case 'click_element':
      return clickLocatedElement({
        query: args.query,
        button: args.button || 'left',
        doubleClick: Boolean(args.doubleClick),
        verifyAfterClick: true,
        confirmed,
      });
    case 'type_into_element':
      return typeIntoLocatedElement({
        query: args.query,
        text: args.text,
        pressEnter: Boolean(args.pressEnter),
        verifyAfter: true,
        confirmed,
      });
    case 'open_app':
      return openApplication({
        app: args.app,
        targetPath: args.targetPath,
        newDocument: Boolean(args.newDocument),
      });
    case 'open_url':
      return openWebsiteUrl({
        url: args.url,
        title: args.title,
      });
    case 'mouse_move':
      return moveMouse({ x: args.x, y: args.y, preset: args.preset });
    case 'mouse_click':
      return clickMouse({
        button: args.button,
        doubleClick: args.doubleClick,
        x: args.x,
        y: args.y,
      });
    case 'mouse_scroll':
      return scrollMouse({ direction: args.direction, amount: args.amount ?? 3 });
    case 'keyboard_type':
      return typeText({ text: args.text, pressEnter: args.pressEnter });
    case 'keyboard_press':
      return pressKeys({ keys: args.keys, confirmed });
    case 'take_screenshot':
      return captureDesktopScreenshot({
        save: args.save !== false,
        includeBase64,
      });
    case 'get_cursor_position': {
      const [cursor, screen] = await Promise.all([getCursorPosition(), getScreenBounds()]);
      return {
        ok: true,
        cursor,
        screen,
        message: `Cursor is at (${cursor.x}, ${cursor.y}) on ${screen.width}x${screen.height} screen.`,
      };
    }
    default:
      throw createSecurityError(`Unhandled tool "${toolName}".`, 400, 'UNKNOWN_TOOL');
  }
}

export async function confirmAndExecuteToken(token) {
  assertComputerControlAllowed();
  const pending = consumeConfirmation(token);
  const results = [];

  for (const step of pending.actions) {
    const result = await executeComputerTool(step.tool, step.args, { confirmed: true });
    results.push({ tool: step.tool, ...result });
  }

  return {
    ok: true,
    summary: pending.summary,
    results,
    message: `Confirmed and executed: ${pending.summary}`,
  };
}

export async function getComputerStatus() {
  const security = getSecurityState();
  let screen = null;
  let cursor = null;
  try {
    [screen, cursor] = await Promise.all([getScreenBounds(), getCursorPosition()]);
  } catch {
    // Non-fatal if display probe is temporarily unavailable
  }

  return {
    ok: true,
    platform: process.platform,
    ...security,
    screen,
    cursor,
    registeredApps: listRegisteredApps(),
  };
}

export function setComputerConfig(patch) {
  return updateSecurityConfig(patch);
}

export async function activateEmergencyStop() {
  const sec = triggerEmergencyStop();
  await releaseModifierKeys().catch(() => {});
  return {
    ok: true,
    ...sec,
    message: 'Emergency stop activated. Active computer operations aborted and modifier keys released.',
  };
}
