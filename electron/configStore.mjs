import fs from 'fs';
import path from 'path';

export const COLLAPSED_SIZE = { width: 108, height: 116 };
export const EXPANDED_SIZE = { width: 448, height: 576 };

export const DEFAULT_DESKTOP_CONFIG = {
  overlayBounds: { x: null, y: null },
  overlayVisible: true,
  assistantEnabled: true,
  launchOnStartup: false,
  shortcuts: {
    toggleOverlay: 'CommandOrControl+Space',
    activateVoice: 'CommandOrControl+Shift+Space',
  },
};

export function createConfigStore(userDataDir) {
  const filePath = path.join(userDataDir, 'friday-desktop-config.json');

  function load() {
    try {
      if (!fs.existsSync(filePath)) return structuredClone(DEFAULT_DESKTOP_CONFIG);
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return {
        overlayBounds: {
          x: typeof parsed?.overlayBounds?.x === 'number' ? parsed.overlayBounds.x : null,
          y: typeof parsed?.overlayBounds?.y === 'number' ? parsed.overlayBounds.y : null,
        },
        overlayVisible:
          typeof parsed?.overlayVisible === 'boolean' ? parsed.overlayVisible : true,
        assistantEnabled:
          typeof parsed?.assistantEnabled === 'boolean' ? parsed.assistantEnabled : true,
        launchOnStartup:
          typeof parsed?.launchOnStartup === 'boolean' ? parsed.launchOnStartup : false,
        shortcuts: {
          toggleOverlay:
            typeof parsed?.shortcuts?.toggleOverlay === 'string' &&
            parsed.shortcuts.toggleOverlay.trim()
              ? parsed.shortcuts.toggleOverlay.trim()
              : DEFAULT_DESKTOP_CONFIG.shortcuts.toggleOverlay,
          activateVoice:
            typeof parsed?.shortcuts?.activateVoice === 'string' &&
            parsed.shortcuts.activateVoice.trim()
              ? parsed.shortcuts.activateVoice.trim()
              : DEFAULT_DESKTOP_CONFIG.shortcuts.activateVoice,
        },
      };
    } catch {
      return structuredClone(DEFAULT_DESKTOP_CONFIG);
    }
  }

  function save(config) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf8');
  }

  return { filePath, load, save };
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function getSafeCollapsedPosition(savedBounds, screenApi) {
  const primary = screenApi.getPrimaryDisplay();
  if (
    typeof savedBounds?.x === 'number' &&
    typeof savedBounds?.y === 'number' &&
    Number.isFinite(savedBounds.x) &&
    Number.isFinite(savedBounds.y)
  ) {
    const center = {
      x: Math.round(savedBounds.x + COLLAPSED_SIZE.width / 2),
      y: Math.round(savedBounds.y + COLLAPSED_SIZE.height / 2),
    };
    const display = screenApi.getDisplayNearestPoint(center) || primary;
    const area = display.workArea;
    return {
      x: clamp(Math.round(savedBounds.x), area.x, area.x + area.width - COLLAPSED_SIZE.width),
      y: clamp(Math.round(savedBounds.y), area.y, area.y + area.height - COLLAPSED_SIZE.height),
    };
  }

  const area = primary.workArea;
  return {
    x: area.x + area.width - COLLAPSED_SIZE.width - 28,
    y: area.y + area.height - COLLAPSED_SIZE.height - 28,
  };
}

export function computeExpandedBounds(collapsedPos, screenApi) {
  const center = {
    x: Math.round(collapsedPos.x + COLLAPSED_SIZE.width / 2),
    y: Math.round(collapsedPos.y + COLLAPSED_SIZE.height / 2),
  };
  const display = screenApi.getDisplayNearestPoint(center) || screenApi.getPrimaryDisplay();
  const area = display.workArea;

  const preferredX = Math.round(center.x - EXPANDED_SIZE.width / 2);
  const preferredY = Math.round(collapsedPos.y + COLLAPSED_SIZE.height - EXPANDED_SIZE.height);

  return {
    x: clamp(preferredX, area.x + 8, Math.max(area.x + 8, area.x + area.width - EXPANDED_SIZE.width - 8)),
    y: clamp(preferredY, area.y + 8, Math.max(area.y + 8, area.y + area.height - EXPANDED_SIZE.height - 8)),
    width: Math.min(EXPANDED_SIZE.width, area.width - 16),
    height: Math.min(EXPANDED_SIZE.height, area.height - 16),
  };
}
