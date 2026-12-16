import crypto from 'crypto';

const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const state = {
  enabled: process.env.FRIDAY_COMPUTER_CONTROL !== 'false',
  emergencyStopped: false,
  activeAbortControllers: new Set(),
  pendingConfirmations: new Map(),
};

const CONFIRMATION_TTL_MS = 120000;

export function createSecurityError(message, statusCode = 403, code = 'SECURITY_BLOCKED') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export function isLoopbackAddress(addr) {
  if (!addr) return false;
  return LOOPBACK_IPS.has(String(addr).trim());
}

/**
 * Express middleware: restricts computer-control endpoints to localhost clients only.
 */
export function requireLocalhost(req, res, next) {
  const remote = req.socket?.remoteAddress || req.ip;
  if (!isLoopbackAddress(remote)) {
    return res.status(403).json({
      ok: false,
      error: 'Computer control endpoints are restricted to localhost clients.',
      code: 'NON_LOCALHOST_BLOCKED',
    });
  }
  return next();
}

export function getSecurityState() {
  return {
    enabled: state.enabled,
    emergencyStopped: state.emergencyStopped,
    activeOperations: state.activeAbortControllers.size,
  };
}

export function updateSecurityConfig({ enabled, emergencyStopped }) {
  if (typeof enabled === 'boolean') {
    state.enabled = enabled;
    if (!enabled) {
      abortActiveOperations();
    }
  }
  if (typeof emergencyStopped === 'boolean') {
    state.emergencyStopped = emergencyStopped;
    if (emergencyStopped) {
      abortActiveOperations();
    }
  }
  return getSecurityState();
}

export function assertComputerControlAllowed() {
  if (state.emergencyStopped) {
    throw createSecurityError(
      'Emergency stop is active. Reset emergency stop before running computer actions.',
      423,
      'EMERGENCY_STOPPED'
    );
  }
  if (!state.enabled) {
    throw createSecurityError(
      'Computer control is disabled in FRIDAY settings.',
      403,
      'COMPUTER_CONTROL_DISABLED'
    );
  }
}

export function registerAbortController(controller) {
  state.activeAbortControllers.add(controller);
  return () => {
    state.activeAbortControllers.delete(controller);
  };
}

export function abortActiveOperations() {
  for (const controller of state.activeAbortControllers) {
    controller.abort(new Error('Emergency stop triggered'));
  }
  state.activeAbortControllers.clear();
}

export function triggerEmergencyStop() {
  state.emergencyStopped = true;
  abortActiveOperations();
  state.pendingConfirmations.clear();
  return getSecurityState();
}

const SENSITIVE_KEY_COMBOS = [
  ['alt', 'f4'],
  ['ctrl', 'alt', 'delete'],
  ['ctrl', 'alt', 'del'],
  ['win', 'l'],
  ['win', 'r'],
  ['ctrl', 'w'],
  ['shift', 'delete'],
  ['shift', 'del'],
];

export function isSensitiveKeyCombo(normalizedKeys) {
  const set = new Set(
    normalizedKeys.map((k) =>
      k === 'control' || k === 'leftcontrol' || k === 'rightcontrol'
        ? 'ctrl'
        : k === 'leftalt' || k === 'rightalt'
          ? 'alt'
          : k === 'leftshift' || k === 'rightshift'
            ? 'shift'
            : k === 'leftwin' || k === 'rightwin' || k === 'super'
              ? 'win'
              : k
    )
  );

  return SENSITIVE_KEY_COMBOS.some(
    (combo) => combo.length === set.size && combo.every((k) => set.has(k))
  );
}

export function createPendingConfirmation({ summary, actions }) {
  // Prune expired tokens
  const now = Date.now();
  for (const [token, entry] of state.pendingConfirmations.entries()) {
    if (entry.expiresAt <= now) {
      state.pendingConfirmations.delete(token);
    }
  }

  const token = crypto.randomBytes(16).toString('hex');
  state.pendingConfirmations.set(token, {
    token,
    summary,
    actions,
    expiresAt: now + CONFIRMATION_TTL_MS,
  });
  return { token, summary, expiresAt: now + CONFIRMATION_TTL_MS };
}

export function consumeConfirmation(token) {
  if (!token || typeof token !== 'string') {
    throw createSecurityError('Missing confirmation token.', 400, 'INVALID_CONFIRMATION');
  }
  const entry = state.pendingConfirmations.get(token);
  state.pendingConfirmations.delete(token);

  if (!entry || entry.expiresAt <= Date.now()) {
    throw createSecurityError(
      'Confirmation token expired or invalid.',
      400,
      'EXPIRED_CONFIRMATION'
    );
  }
  return entry;
}
