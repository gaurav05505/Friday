import { Button, Point, mouse, screen, straightTo } from '@nut-tree-fork/nut-js';
import { createSecurityError } from './security.service.js';

mouse.config.autoDelayMs = 60;
mouse.config.mouseSpeed = 1400;

const VALID_BUTTONS = {
  left: Button.LEFT,
  right: Button.RIGHT,
  middle: Button.MIDDLE,
};

const VALID_DIRECTIONS = new Set(['up', 'down', 'left', 'right']);

export async function getScreenBounds() {
  const [width, height] = await Promise.all([screen.width(), screen.height()]);
  return { width, height };
}

export async function getCursorPosition() {
  const pos = await mouse.getPosition();
  return { x: Math.round(pos.x), y: Math.round(pos.y) };
}

export async function resolveCoordinates({ x, y, preset }) {
  const bounds = await getScreenBounds();

  if (preset && typeof preset === 'string') {
    const p = preset.toLowerCase().trim();
    const margin = 36;
    const presetMap = {
      'top-left': { x: margin, y: margin },
      'top-right': { x: Math.max(margin, bounds.width - margin), y: margin },
      'bottom-left': { x: margin, y: Math.max(margin, bounds.height - margin) },
      'bottom-right': {
        x: Math.max(margin, bounds.width - margin),
        y: Math.max(margin, bounds.height - margin),
      },
      center: { x: Math.round(bounds.width / 2), y: Math.round(bounds.height / 2) },
    };

    if (!presetMap[p]) {
      throw createSecurityError(
        `Unknown mouse preset "${preset}". Use top-left, top-right, bottom-left, bottom-right, or center.`,
        400,
        'INVALID_COORDINATES'
      );
    }
    return { ...presetMap[p], bounds };
  }

  const numX = Number(x);
  const numY = Number(y);
  if (!Number.isFinite(numX) || !Number.isFinite(numY)) {
    throw createSecurityError(
      'Mouse coordinates x and y must be finite numbers.',
      400,
      'INVALID_COORDINATES'
    );
  }

  const intX = Math.round(numX);
  const intY = Math.round(numY);
  if (intX < 0 || intY < 0 || intX >= bounds.width || intY >= bounds.height) {
    throw createSecurityError(
      `Coordinates (${intX}, ${intY}) are outside screen bounds (${bounds.width}x${bounds.height}).`,
      400,
      'COORDINATES_OUT_OF_BOUNDS'
    );
  }

  return { x: intX, y: intY, bounds };
}

export async function moveMouse({ x, y, preset }) {
  const target = await resolveCoordinates({ x, y, preset });
  await mouse.move(straightTo(new Point(target.x, target.y)));
  const current = await getCursorPosition();
  return {
    ok: true,
    x: current.x,
    y: current.y,
    screen: target.bounds,
    message: `Moved cursor to (${current.x}, ${current.y}).`,
  };
}

export async function clickMouse({ button = 'left', doubleClick = false, x, y } = {}) {
  const btnKey = String(button || 'left').toLowerCase().trim();
  const nutButton = VALID_BUTTONS[btnKey];
  if (nutButton === undefined) {
    throw createSecurityError(
      `Invalid mouse button "${button}". Allowed: left, right, middle.`,
      400,
      'INVALID_MOUSE_BUTTON'
    );
  }

  if (x !== undefined && y !== undefined) {
    await moveMouse({ x, y });
  }

  if (doubleClick) {
    await mouse.doubleClick(nutButton);
  } else if (btnKey === 'left') {
    await mouse.leftClick();
  } else if (btnKey === 'right') {
    await mouse.rightClick();
  } else {
    await mouse.click(nutButton);
  }

  const current = await getCursorPosition();
  return {
    ok: true,
    button: btnKey,
    doubleClick: Boolean(doubleClick),
    x: current.x,
    y: current.y,
    message: `${doubleClick ? 'Double-clicked' : 'Clicked'} ${btnKey} mouse button at (${current.x}, ${current.y}).`,
  };
}

export async function scrollMouse({ direction = 'down', amount = 3 } = {}) {
  const dir = String(direction || 'down').toLowerCase().trim();
  if (!VALID_DIRECTIONS.has(dir)) {
    throw createSecurityError(
      `Invalid scroll direction "${direction}". Allowed: up, down, left, right.`,
      400,
      'INVALID_SCROLL_DIRECTION'
    );
  }

  const steps = Math.round(Number(amount));
  if (!Number.isFinite(steps) || steps < 1 || steps > 25) {
    throw createSecurityError(
      'Scroll amount must be an integer between 1 and 25.',
      400,
      'INVALID_SCROLL_AMOUNT'
    );
  }

  if (dir === 'down') await mouse.scrollDown(steps);
  else if (dir === 'up') await mouse.scrollUp(steps);
  else if (dir === 'left') await mouse.scrollLeft(steps);
  else await mouse.scrollRight(steps);

  return {
    ok: true,
    direction: dir,
    amount: steps,
    message: `Scrolled ${dir} by ${steps} steps.`,
  };
}
