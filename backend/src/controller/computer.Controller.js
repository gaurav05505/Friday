import {
  activateEmergencyStop,
  confirmAndExecuteToken,
  executeComputerTool,
  getComputerStatus,
  setComputerConfig,
} from '../service/computer/computer.service.js';

function handleError(res, err) {
  const status = err.statusCode || 500;
  return res.status(status).json({
    ok: false,
    error: err.message || 'Computer control error.',
    code: err.code || 'COMPUTER_ERROR',
  });
}

function sendToolResult(res, result) {
  if (result?.requiresConfirmation) {
    return res.status(409).json(result);
  }
  return res.json(result);
}

export const getStatus = async (_req, res) => {
  try {
    const status = await getComputerStatus();
    return res.json(status);
  } catch (err) {
    return handleError(res, err);
  }
};

export const updateConfig = (req, res) => {
  try {
    const { enabled, emergencyStopped } = req.body || {};
    const updated = setComputerConfig({ enabled, emergencyStopped });
    return res.json({ ok: true, ...updated });
  } catch (err) {
    return handleError(res, err);
  }
};

export const emergencyStop = async (_req, res) => {
  try {
    const result = await activateEmergencyStop();
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const confirmAction = async (req, res) => {
  try {
    const { token } = req.body || {};
    const result = await confirmAndExecuteToken(token);
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const openApp = async (req, res) => {
  try {
    const { app, targetPath, newDocument, confirmed } = req.body || {};
    const result = await executeComputerTool(
      'open_app',
      { app, targetPath, newDocument: Boolean(newDocument) },
      { confirmed: Boolean(confirmed) }
    );
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const moveMouseController = async (req, res) => {
  try {
    const { x, y, preset } = req.body || {};
    const result = await executeComputerTool('mouse_move', { x, y, preset });
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const clickMouseController = async (req, res) => {
  try {
    const { button, doubleClick, x, y } = req.body || {};
    const result = await executeComputerTool('mouse_click', {
      button,
      doubleClick,
      x,
      y,
    });
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const scrollMouseController = async (req, res) => {
  try {
    const { direction, amount } = req.body || {};
    const result = await executeComputerTool('mouse_scroll', { direction, amount });
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const typeKeyboardController = async (req, res) => {
  try {
    const { text, pressEnter } = req.body || {};
    const result = await executeComputerTool('keyboard_type', { text, pressEnter });
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const pressKeyboardController = async (req, res) => {
  try {
    const { keys, confirmed } = req.body || {};
    const result = await executeComputerTool(
      'keyboard_press',
      { keys },
      { confirmed: Boolean(confirmed) }
    );
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};

export const screenshotController = async (req, res) => {
  try {
    const { save = true, includeBase64 = true } = req.body || {};
    const result = await executeComputerTool(
      'take_screenshot',
      { save },
      { includeBase64: Boolean(includeBase64) }
    );
    return sendToolResult(res, result);
  } catch (err) {
    return handleError(res, err);
  }
};
