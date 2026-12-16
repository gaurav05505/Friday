import { Key, keyboard } from '@nut-tree-fork/nut-js';
import { createSecurityError, isSensitiveKeyCombo } from './security.service.js';

keyboard.config.autoDelayMs = 28;

const KEY_MAP = {
  ctrl: Key.LeftControl,
  control: Key.LeftControl,
  leftcontrol: Key.LeftControl,
  rightcontrol: Key.RightControl,
  alt: Key.LeftAlt,
  leftalt: Key.LeftAlt,
  rightalt: Key.RightAlt,
  shift: Key.LeftShift,
  leftshift: Key.LeftShift,
  rightshift: Key.RightShift,
  win: Key.LeftWin,
  windows: Key.LeftWin,
  super: Key.LeftSuper,
  leftwin: Key.LeftWin,
  rightwin: Key.RightWin,
  enter: Key.Return,
  return: Key.Return,
  tab: Key.Tab,
  esc: Key.Escape,
  escape: Key.Escape,
  space: Key.Space,
  backspace: Key.Backspace,
  delete: Key.Delete,
  del: Key.Delete,
  insert: Key.Insert,
  home: Key.Home,
  end: Key.End,
  pageup: Key.PageUp,
  pagedown: Key.PageDown,
  up: Key.Up,
  down: Key.Down,
  left: Key.Left,
  right: Key.Right,
  capslock: Key.CapsLock,
  print: Key.Print,
  printscreen: Key.Print,
  plus: Key.Add,
  add: Key.Add,
  minus: Key.Minus,
  subtract: Key.Subtract,
  equal: Key.Equal,
  comma: Key.Comma,
  period: Key.Period,
  slash: Key.Slash,
  backslash: Key.Backslash,
  semicolon: Key.Semicolon,
  quote: Key.Quote,
  grave: Key.Grave,
  volumedown: Key.AudioVolDown,
  volumeup: Key.AudioVolUp,
  mute: Key.AudioMute,
  playpause: Key.AudioPlay,
};

// Populate A-Z
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  KEY_MAP[ch.toLowerCase()] = Key[ch];
}
// Populate 0-9
for (let d = 0; d <= 9; d++) {
  KEY_MAP[String(d)] = Key[`Num${d}`];
}
// Populate F1-F12
for (let f = 1; f <= 12; f++) {
  KEY_MAP[`f${f}`] = Key[`F${f}`];
}

export function normalizeKeyList(rawKeys) {
  let list = [];
  if (Array.isArray(rawKeys)) {
    list = rawKeys.map((k) => String(k).toLowerCase().trim()).filter(Boolean);
  } else if (typeof rawKeys === 'string') {
    list = rawKeys
      .split('+')
      .map((k) => k.toLowerCase().trim())
      .filter(Boolean);
  }

  if (list.length === 0 || list.length > 4) {
    throw createSecurityError(
      'Provide between 1 and 4 keys (for example ["ctrl", "c"] or "Alt+Tab").',
      400,
      'INVALID_KEYS'
    );
  }

  const mapped = list.map((name) => {
    const keyVal = KEY_MAP[name];
    if (keyVal === undefined) {
      throw createSecurityError(`Unsupported key "${name}".`, 400, 'UNSUPPORTED_KEY');
    }
    return keyVal;
  });

  return { normalizedNames: list, mappedKeys: mapped };
}

export async function typeText({ text, pressEnter = false } = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    throw createSecurityError('Text to type must be a non-empty string.', 400, 'INVALID_TEXT');
  }
  if (text.length > 2000) {
    throw createSecurityError('Text length cannot exceed 2000 characters.', 400, 'TEXT_TOO_LONG');
  }

  // Strip unsafe control characters except newline/tab
  const sanitized = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const lines = sanitized.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > 0) {
      await keyboard.type(lines[i]);
    }
    if (i < lines.length - 1) {
      await keyboard.type(Key.Return);
    }
  }

  if (pressEnter) {
    await keyboard.type(Key.Return);
  }

  return {
    ok: true,
    length: sanitized.length,
    pressedEnter: Boolean(pressEnter),
    message: `Typed ${sanitized.length} character${sanitized.length === 1 ? '' : 's'}${
      pressEnter ? ' and pressed Enter' : ''
    }.`,
  };
}

export async function pressKeys({ keys, confirmed = false } = {}) {
  const { normalizedNames, mappedKeys } = normalizeKeyList(keys);

  if (isSensitiveKeyCombo(normalizedNames) && !confirmed) {
    throw createSecurityError(
      `Shortcut ${normalizedNames.join('+').toUpperCase()} requires explicit confirmation.`,
      409,
      'CONFIRMATION_REQUIRED'
    );
  }

  if (mappedKeys.length === 1) {
    await keyboard.type(mappedKeys[0]);
  } else {
    try {
      await keyboard.pressKey(...mappedKeys);
      await new Promise((r) => setTimeout(r, 40));
    } finally {
      await keyboard.releaseKey(...[...mappedKeys].reverse()).catch(() => {});
    }
  }

  return {
    ok: true,
    keys: normalizedNames,
    message: `Executed key action: ${normalizedNames.join(' + ').toUpperCase()}.`,
  };
}

export async function releaseModifierKeys() {
  const modifiers = [
    Key.LeftControl,
    Key.RightControl,
    Key.LeftAlt,
    Key.RightAlt,
    Key.LeftShift,
    Key.RightShift,
    Key.LeftWin,
    Key.RightWin,
  ];
  await Promise.allSettled(modifiers.map((k) => keyboard.releaseKey(k)));
}
